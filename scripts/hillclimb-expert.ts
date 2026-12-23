import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BenchmarkReport } from '../src/ai/benchmark';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  EXPERT_PARAM_BOUNDS,
  validateAndClampExpertParams,
  type ExpertParamGroup,
  type ExpertParams,
} from '../src/ai/expertParams';
import { EXPERT_POLICY_VERSION } from '../src/ai/expertPolicy';
import { ALL_COMBOS } from '../src/ai/rangeTracker';
import { solveRiverSubgameDCFR } from '../src/ai/riverDcfrSolver';
import { parseCardCodes } from '../src/domain/cards';
import { createXoshiro256StarStar } from '../src/domain/prng';
import {
  BenchmarkWorkerPool,
  runParallelBenchmark,
  type SerializablePolicySpec,
} from './lib/parallelBench';
import {
  buildFrozenV1Spec,
  FROZEN_V1_LEGACY_DEFAULTS,
  FROZEN_V1_VERSION,
  loadFrozenV1Params,
} from './lib/frozenBaseline';
import { PROBE_BOT_IDS } from './lib/probeBots';

const HOLDOUT_SEED = 'turnriver-expert-holdout-v1';
const ALL_GROUPS: readonly ExpertParamGroup[] = ['preflop', 'flop', 'turn', 'river'];
const TUNING_DIR = path.resolve(process.cwd(), 'ai-tuning');
const CHAMPION_PATH = path.join(TUNING_DIR, 'champion.json');
const HOF_DIR = path.join(TUNING_DIR, 'hall_of_fame');
const HISTORY_PATH = path.join(TUNING_DIR, 'history.jsonl');
const STATE_PATH = path.join(TUNING_DIR, 'runs', 'hillclimb-state.json');

interface ChampionFile {
  version: string;
  createdAt: string;
  parentVersion: string | null;
  promotionCount: number;
  params: ExpertParams;
  sixmaxSharpBaselineEvBbPer100?: number;
  sixmaxSharpBaselineCi95?: number;
}

interface HillclimbState {
  generation: number;
  sigma: number;
  stagnantGenerations: number;
}

interface ParamDelta {
  key: string;
  from: number | number[];
  to: number | number[];
}

interface Stage1Result {
  candidateIndex: number;
  group: ExpertParamGroup;
  params: ExpertParams;
  deltas: ParamDelta[];
  rejected: boolean;
  rejectReasons: string[];
  compositeScore: number;
  evVsChampion: number;
  evVsSharp: number;
  deltaVsSharp: number;
  probeEvs: Record<string, number>;
  probeDeltas: Record<string, number>;
  minProbeDelta: number;
  meanProbeDelta: number;
  maxP95Ms: number;
  huVpipPct: number;
  huPfrPct: number;
}

interface Stage2Result {
  candidateIndex: number;
  promoted: boolean;
  failReasons: string[];
  vsChampion: BenchmarkReport;
  vsChampionConfirm?: BenchmarkReport;
  pooledEvBbPer100?: number;
  pooledCi95HalfWidthBbPer100?: number;
  vsHof: Array<{ version: string; report: BenchmarkReport }>;
  hofAggregateEvBbPer100: number;
  sixmaxVsSharp: BenchmarkReport;
  riverExploitabilityMaxPctPot: number;
  maxP95Ms: number;
}

function parseArg(flag: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function ensureDirs(dryRun: boolean): void {
  if (dryRun) return;
  fs.mkdirSync(TUNING_DIR, { recursive: true });
  fs.mkdirSync(HOF_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
}

function loadOrInitChampion(dryRun: boolean): ChampionFile {
  if (fs.existsSync(CHAMPION_PATH)) {
    const raw = JSON.parse(fs.readFileSync(CHAMPION_PATH, 'utf8')) as ChampionFile;
    return {
      ...raw,
      params: validateAndClampExpertParams(raw.params),
    };
  }
  const initial: ChampionFile = {
    version: EXPERT_POLICY_VERSION,
    createdAt: new Date().toISOString(),
    parentVersion: null,
    promotionCount: 0,
    params: cloneExpertParams(DEFAULT_EXPERT_PARAMS),
  };
  if (!dryRun) {
    ensureDirs(false);
    fs.writeFileSync(CHAMPION_PATH, JSON.stringify(initial, null, 2) + '\n', 'utf8');
  }
  const v1HofPath = path.join(HOF_DIR, `${EXPERT_POLICY_VERSION}.json`);
  if (!dryRun && !fs.existsSync(v1HofPath)) {
    fs.writeFileSync(v1HofPath, JSON.stringify(initial, null, 2) + '\n', 'utf8');
  }
  return initial;
}

function loadHallOfFame(champion: ChampionFile): ChampionFile[] {
  const list: ChampionFile[] = [];
  if (fs.existsSync(HOF_DIR)) {
    const files = fs
      .readdirSync(HOF_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort();
    for (const f of files) {
      const parsed = JSON.parse(
        fs.readFileSync(path.join(HOF_DIR, f), 'utf8')
      ) as ChampionFile;
      list.push({
        ...parsed,
        params:
          parsed.version === FROZEN_V1_VERSION
            ? loadFrozenV1Params()
            : validateAndClampExpertParams(parsed.params),
      });
    }
  }
  if (!list.some((h) => h.version === FROZEN_V1_VERSION)) {
    list.unshift({
      version: FROZEN_V1_VERSION,
      createdAt: champion.createdAt,
      parentVersion: null,
      promotionCount: 0,
      params: loadFrozenV1Params(),
    });
  }
  return list;
}

function saveToHallOfFame(entry: ChampionFile): void {
  fs.mkdirSync(HOF_DIR, { recursive: true });
  const target = path.join(HOF_DIR, `${entry.version}.json`);
  fs.writeFileSync(target, JSON.stringify(entry, null, 2) + '\n', 'utf8');

  // Keep frozen expert-v1.0.0 plus up to the last 5 promoted champions
  const files = fs
    .readdirSync(HOF_DIR)
    .filter((f) => f.endsWith('.json') && f !== `${FROZEN_V1_VERSION}.json`)
    .map((f) => {
      const full = path.join(HOF_DIR, f);
      const data = JSON.parse(fs.readFileSync(full, 'utf8')) as ChampionFile;
      return { f, full, promotionCount: data.promotionCount ?? 0 };
    })
    .sort((a, b) => b.promotionCount - a.promotionCount);

  for (const extra of files.slice(5)) {
    fs.rmSync(extra.full, { force: true });
  }
}

function bumpPatchVersion(current: string, promotionCount: number): string {
  const m = current.match(/^(.*?)(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    return `${m[1]}${m[2]}.${m[3]}.${Number(m[4]) + 1}`;
  }
  return `expert-v1.0.${promotionCount}`;
}

function loadState(resume: boolean, startGen = 1): HillclimbState {
  if (resume && fs.existsSync(STATE_PATH)) {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) as HillclimbState;
  }
  return { generation: Math.max(1, Math.floor(startGen)), sigma: 1.0, stagnantGenerations: 0 };
}

function saveState(state: HillclimbState, dryRun: boolean): void {
  if (dryRun) return;
  ensureDirs(false);
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function appendHistory(entry: Record<string, unknown>, dryRun: boolean): void {
  if (dryRun) return;
  ensureDirs(false);
  fs.appendFileSync(HISTORY_PATH, JSON.stringify(entry) + '\n', 'utf8');
}

function nextGaussian(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

const OPTIONAL_FLOP_TOP_LEVEL_BOUNDS = {
  postflopBluffScale: { min: 0.25, max: 1.5, step: 0.05 },
  flopWeakCallEqrPenalty: { min: 0, max: 0.65, step: 0.04 },
  flopWeakCallEqrPivot: { min: 0.35, max: 0.65, step: 0.025 },
} as const;

const OPTIONAL_TURN_TOP_LEVEL_BOUNDS = {
  turnCounterRaiseRisk: { min: 0, max: 2.0, step: 0.15 },
  turnWeakCallEqrPenalty: { min: 0, max: 0.65, step: 0.04 },
  turnWeakCallEqrPivot: { min: 0.35, max: 0.65, step: 0.025 },
} as const;

const OPTIONAL_RIVER_TOP_LEVEL_BOUNDS = {
  riverBluffScale: { min: 0.15, max: 1.5, step: 0.05 },
  passiveLineBluffScale: { min: 0.2, max: 1.0, step: 0.05 },
} as const;

type OptionalFlopTopLevelKey = keyof typeof OPTIONAL_FLOP_TOP_LEVEL_BOUNDS;
type OptionalTurnTopLevelKey = keyof typeof OPTIONAL_TURN_TOP_LEVEL_BOUNDS;
type OptionalRiverTopLevelKey = keyof typeof OPTIONAL_RIVER_TOP_LEVEL_BOUNDS;
type OptionalTopLevelKey =
  | OptionalFlopTopLevelKey
  | OptionalTurnTopLevelKey
  | OptionalRiverTopLevelKey;

const OPTIONAL_TOP_LEVEL_BOUNDS: Readonly<
  Record<OptionalTopLevelKey, { readonly min: number; readonly max: number; readonly step: number }>
> = {
  ...OPTIONAL_FLOP_TOP_LEVEL_BOUNDS,
  ...OPTIONAL_TURN_TOP_LEVEL_BOUNDS,
  ...OPTIONAL_RIVER_TOP_LEVEL_BOUNDS,
};

function mutateGroupCandidate(
  base: ExpertParams,
  group: ExpertParamGroup,
  sigma: number,
  rng: () => number
): { params: ExpertParams; deltas: ParamDelta[] } {
  const next = cloneExpertParams(base);
  const groupKeys = Object.entries(EXPERT_PARAM_BOUNDS)
    .filter(([, b]) => b.group === group)
    .map(([k]) => k);
  const optionalKeys: OptionalTopLevelKey[] =
    group === 'flop'
      ? (Object.keys(OPTIONAL_FLOP_TOP_LEVEL_BOUNDS) as OptionalFlopTopLevelKey[]).filter(
          (k) => typeof base[k] === 'number' && Number.isFinite(base[k])
        )
      : group === 'turn'
        ? (Object.keys(OPTIONAL_TURN_TOP_LEVEL_BOUNDS) as OptionalTurnTopLevelKey[]).filter(
            (k) => typeof base[k] === 'number' && Number.isFinite(base[k])
          )
        : group === 'river'
          ? (Object.keys(OPTIONAL_RIVER_TOP_LEVEL_BOUNDS) as OptionalRiverTopLevelKey[]).filter(
              (k) => typeof base[k] === 'number' && Number.isFinite(base[k])
            )
          : [];
  const allCandidateKeys = [...groupKeys, ...optionalKeys];

  // Pick a correlated subset of 2..min(5, allCandidateKeys.length) keys (or all for small groups like river)
  const shuffled = [...allCandidateKeys].sort(() => rng() - 0.5);
  const maxPick = Math.min(5, shuffled.length);
  const minPick = Math.min(2, shuffled.length);
  const pickCount =
    shuffled.length <= 2
      ? shuffled.length
      : minPick + Math.floor(rng() * (maxPick - minPick + 1));
  const chosenKeys = shuffled.slice(0, pickCount);

  for (const fullKey of chosenKeys) {
    if (fullKey in OPTIONAL_TOP_LEVEL_BOUNDS) {
      const optKey = fullKey as OptionalTopLevelKey;
      const bound = OPTIONAL_TOP_LEVEL_BOUNDS[optKey];
      const current = next[optKey];
      if (typeof current === 'number') {
        const mutated = current + nextGaussian(rng) * bound.step * sigma;
        next[optKey] = Math.max(bound.min, Math.min(bound.max, mutated));
      }
      continue;
    }
    const [, field] = fullKey.split('.') as [ExpertParamGroup, string];
    const bound = EXPERT_PARAM_BOUNDS[fullKey];
    const targetObj = next[group] as unknown as Record<string, number | number[]>;
    const current = targetObj[field];

    if (Array.isArray(current)) {
      targetObj[field] = current.map((v) => v + nextGaussian(rng) * bound.step * sigma);
    } else if (typeof current === 'number') {
      targetObj[field] = current + nextGaussian(rng) * bound.step * sigma;
    }
  }

  const clamped = validateAndClampExpertParams(next);
  const deltas: ParamDelta[] = [];
  for (const fullKey of groupKeys) {
    const [, field] = fullKey.split('.') as [ExpertParamGroup, string];
    const a = (base[group] as unknown as Record<string, number | number[]>)[field];
    const b = (clamped[group] as unknown as Record<string, number | number[]>)[field];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      deltas.push({ key: fullKey, from: a, to: b });
    }
  }
  for (const optKey of optionalKeys) {
    const a = base[optKey];
    const b = clamped[optKey];
    if (typeof a === 'number' && typeof b === 'number' && a !== b) {
      deltas.push({ key: optKey, from: a, to: b });
    }
  }

  return { params: clamped, deltas };
}

function buildRiverRangeSlice(
  board: readonly number[],
  minStrength: number,
  maxCombos: number
) {
  const bSet = new Set(board);
  return ALL_COMBOS.filter(
    (c) => !bSet.has(c.c0) && !bSet.has(c.c1) && c.preflopStrength >= minStrength
  )
    .slice(0, maxCombos)
    .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
}

function checkRiverExploitability(params: ExpertParams): {
  pass: boolean;
  maxPctPot: number;
  bySpot: Record<string, number>;
} {
  const spots = [
    {
      name: 'dry_oop_first',
      board: parseCardCodes(['Ks', '9d', '4c', '2s', '7h']) as [number, number, number, number, number],
      potBb: 18,
      stackBb: 45,
      facingBetBb: 0,
      rootPlayer: 0 as const,
    },
    {
      name: 'flush_ip_facing_bet',
      board: parseCardCodes(['Ah', 'Qh', '8h', '3c', 'Td']) as [number, number, number, number, number],
      potBb: 26,
      stackBb: 55,
      facingBetBb: 14,
      rootPlayer: 1 as const,
    },
    {
      name: 'paired_board_polarized',
      board: parseCardCodes(['Jc', 'Jd', '6s', '2h', '9c']) as [number, number, number, number, number],
      potBb: 32,
      stackBb: 40,
      facingBetBb: 0,
      rootPlayer: 1 as const,
    },
    {
      name: 'short_stack_cup_river',
      board: parseCardCodes(['Ts', '8s', '5d', '4c', 'Kd']) as [number, number, number, number, number],
      potBb: 14,
      stackBb: 16,
      facingBetBb: 6,
      rootPlayer: 0 as const,
    },
  ];

  const bySpot: Record<string, number> = {};
  let maxPctPot = 0;

  for (const spot of spots) {
    const oop = buildRiverRangeSlice(spot.board, 0.58, 48);
    const ip = buildRiverRangeSlice(spot.board, 0.52, 48);
    const solved = solveRiverSubgameDCFR({
      boardCodes: spot.board,
      potBb: spot.potBb,
      effectiveStackBb: spot.stackBb,
      facingBetBb: spot.facingBetBb,
      rootPlayer: spot.rootPlayer,
      oopRange: oop,
      ipRange: ip,
      betFractions: params.river.betFractions,
      solveFromPreBetRoot: Boolean(params.riverSolveFromPreBetRoot),
      maxIterations: 150,
      timeBudgetMs: 220,
    });
    bySpot[spot.name] = solved.exploitabilityPctPot;
    if (solved.exploitabilityPctPot > maxPctPot) {
      maxPctPot = solved.exploitabilityPctPot;
    }
  }

  return { pass: maxPctPot < 1.0, maxPctPot, bySpot };
}

async function runHoldoutCheck(
  champion: ChampionFile,
  workers: number,
  pool: BenchmarkWorkerPool | undefined,
  dryRun: boolean
): Promise<void> {
  const champSpec: SerializablePolicySpec = {
    kind: 'expert',
    id: 'expert_champion',
    version: champion.version,
    params: champion.params,
  };
  const v1Spec: SerializablePolicySpec = buildFrozenV1Spec();

  const vsV1 = await runParallelBenchmark(
    {
      mode: 'hu_100bb',
      candidate: champSpec,
      opponent: v1Spec,
      dealSets: dryRun ? 60 : 800,
      seed: `${HOLDOUT_SEED}:vs_v1`,
      speed: dryRun ? 'instant' : 'normal',
    },
    workers,
    pool
  );
  const vsSharp = await runParallelBenchmark(
    {
      mode: 'hu_100bb',
      candidate: champSpec,
      opponent: { kind: 'sharp' },
      dealSets: dryRun ? 60 : 600,
      seed: `${HOLDOUT_SEED}:vs_sharp`,
      speed: dryRun ? 'instant' : 'normal',
    },
    workers,
    pool
  );

  const probeEvs: Record<string, number> = {};
  for (const probeId of PROBE_BOT_IDS) {
    const r = await runParallelBenchmark(
      {
        mode: 'hu_100bb',
        candidate: champSpec,
        opponent: { kind: 'probe', id: probeId },
        dealSets: dryRun ? 30 : 250,
        seed: `${HOLDOUT_SEED}:${probeId}`,
        speed: dryRun ? 'instant' : 'normal',
      },
      workers,
      pool
    );
    probeEvs[probeId] = r.evBbPer100;
  }

  console.log(
    `\n[HOLDOUT ${HOLDOUT_SEED}] ${champion.version}: vs v1.0.0 EV=${vsV1.evBbPer100.toFixed(1)}±${vsV1.evCi95HalfWidthBbPer100.toFixed(1)} | vs Sharp EV=${vsSharp.evBbPer100.toFixed(1)}±${vsSharp.evCi95HalfWidthBbPer100.toFixed(1)} | probes=${JSON.stringify(probeEvs)}`
  );

  appendHistory(
    {
      type: 'holdout_check',
      ts: new Date().toISOString(),
      holdoutSeed: HOLDOUT_SEED,
      championVersion: champion.version,
      vsV1EvBbPer100: vsV1.evBbPer100,
      vsV1EvCi95: vsV1.evCi95HalfWidthBbPer100,
      vsSharpEvBbPer100: vsSharp.evBbPer100,
      vsSharpEvCi95: vsSharp.evCi95HalfWidthBbPer100,
      probeEvs,
    },
    dryRun
  );
}

async function main() {
  const generations = Math.max(1, Number(parseArg('--generations', '10')));
  const lambda = Math.max(1, Number(parseArg('--lambda', '6')));
  const topK = Math.max(1, Math.min(2, Number(parseArg('--top-k', '1'))));
  const groupsArg = parseArg('--groups', ALL_GROUPS.join(','))!;
  const groups = groupsArg
    .split(',')
    .map((g) => g.trim() as ExpertParamGroup)
    .filter((g) => ALL_GROUPS.includes(g));
  const activeGroups = groups.length > 0 ? groups : [...ALL_GROUPS];
  const workersRaw = Number(parseArg('--workers', String(Math.max(1, os.cpus().length - 1))));
  const workers = Number.isFinite(workersRaw) && workersRaw >= 1 ? Math.floor(workersRaw) : 1;
  const startGenRaw = Number(parseArg('--start-gen', '1'));
  const startGen = Number.isFinite(startGenRaw) && startGenRaw >= 1 ? Math.floor(startGenRaw) : 1;
  const seedParamsPath = parseArg('--seed-params');
  const paramsPath = parseArg('--params');
  const resume = process.argv.includes('--resume');
  const dryRun = process.argv.includes('--dry-run');
  const holdoutOnly = process.argv.includes('--holdout-check');
  const s2ConfirmEnabled = !dryRun && !process.argv.includes('--no-s2-confirm');

  let champion = loadOrInitChampion(dryRun);
  let seedParams: ExpertParams | null = null;
  const loadParamsFile = (filePath: string): { params: ExpertParams; version?: string; abs: string } => {
    const abs = path.resolve(process.cwd(), filePath);
    const raw = JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>;
    const isWrapped =
      typeof raw === 'object' &&
      raw !== null &&
      'params' in raw &&
      typeof raw.params === 'object' &&
      raw.params !== null;
    const version = isWrapped && typeof raw.version === 'string' ? raw.version : undefined;
    const rawParams = (isWrapped ? raw.params : raw) as Partial<ExpertParams>;
    const params = validateAndClampExpertParams(
      version === FROZEN_V1_VERSION
        ? { ...FROZEN_V1_LEGACY_DEFAULTS, ...rawParams }
        : rawParams
    );
    return { params, version, abs };
  };
  if (seedParamsPath) {
    const loaded = loadParamsFile(seedParamsPath);
    seedParams = loaded.params;
    console.log(`Loaded seed params from ${loaded.abs}`);
  }
  let mutationBase: ExpertParams = seedParams ? cloneExpertParams(seedParams) : champion.params;
  let hasPromoted = false;
  const state = loadState(resume, startGen);
  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;

  const parsePositiveInt = (flag: string, fallback: number): number => {
    const raw = parseArg(flag);
    if (!raw) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
  };
  const s1Sets = dryRun
    ? { champ: 40, sharp: 25, probe: 20 }
    : {
        champ: parsePositiveInt('--s1-champ', 500),
        sharp: parsePositiveInt('--s1-sharp', 350),
        probe: parsePositiveInt('--s1-probe', 250),
      };
  const s2Sets = dryRun
    ? { champ: 60, hof: 30, sixmax: 15 }
    : {
        champ: parsePositiveInt('--s2-champ', 6000),
        hof: parsePositiveInt('--s2-hof', 500),
        sixmax: parsePositiveInt('--s2-sixmax', 250),
      };

  try {
    if (holdoutOnly) {
      const overridePath = paramsPath ?? seedParamsPath;
      const target: ChampionFile = overridePath
        ? (() => {
            const loaded = loadParamsFile(overridePath);
            console.log(`Holdout evaluating candidate params from ${loaded.abs}`);
            return {
              ...champion,
              version: loaded.version ?? path.basename(loaded.abs, '.json'),
              params: loaded.params,
            };
          })()
        : champion;
      await runHoldoutCheck(target, workers, pool, dryRun);
      return;
    }

    if (pool && !holdoutOnly) {
      await runParallelBenchmark(
        {
          mode: 'hu_100bb',
          candidate: {
            kind: 'expert',
            id: 'warmup_cand',
            version: champion.version,
            params: champion.params,
          },
          opponent: { kind: 'sharp' },
          dealSets: workers,
          seed: 'turnriver-hc-warmup',
          speed: 'instant',
        },
        workers,
        pool
      );
    }

    console.log(
      `\nTurnRiver Hill-Climber | champion=${champion.version} | generations=${generations} | lambda=${lambda} | groups=${activeGroups.join(',')} | workers=${workers}${dryRun ? ' | DRY-RUN' : ''}`
    );

    const initialGen = state.generation;
    const endGen = initialGen + generations - 1;
    for (let gen = initialGen; gen <= endGen; gen++) {
      const genT0 = Date.now();
      const genRng = createXoshiro256StarStar(`turnriver-hc-mutate-gen-${gen}`);
      const hof = loadHallOfFame(champion);
      const champSpec: SerializablePolicySpec = {
        kind: 'expert',
        id: 'expert_champion',
        version: champion.version,
        params: champion.params,
      };

      console.log(
        `\n--- Generation ${gen} (sigma=${state.sigma.toFixed(3)}, stagnant=${state.stagnantGenerations}, HoF=${hof.length}) ---`
      );

      // Stage 1: Fast Screening (with CRN champion baseline for Sharp & probes)
      const s1Seed = `turnriver-hc-s1-gen-${gen}`;
      const stage1Results: Stage1Result[] = [];

      const champVsSharp = await runParallelBenchmark(
        {
          mode: 'hu_100bb',
          candidate: champSpec,
          opponent: { kind: 'sharp' },
          dealSets: s1Sets.sharp,
          seed: `${s1Seed}:vs_sharp`,
          speed: 'instant',
        },
        workers,
        pool
      );
      const champVsSharpEv = champVsSharp.evBbPer100;
      const champProbeEvs: Record<string, number> = {};
      for (const probeId of PROBE_BOT_IDS) {
        const pr = await runParallelBenchmark(
          {
            mode: 'hu_100bb',
            candidate: champSpec,
            opponent: { kind: 'probe', id: probeId },
            dealSets: s1Sets.probe,
            seed: `${s1Seed}:${probeId}`,
            speed: 'instant',
          },
          workers,
          pool
        );
        champProbeEvs[probeId] = pr.evBbPer100;
      }
      console.log(
        `  [S1 CHAMP] vsSharp=${champVsSharpEv.toFixed(1)} | probes=${PROBE_BOT_IDS.map((id) => `${id.replace('probe_', '')}:${champProbeEvs[id].toFixed(1)}`).join(' ')}`
      );

      for (let cIdx = 0; cIdx < lambda; cIdx++) {
        const group = activeGroups[(gen + cIdx) % activeGroups.length];
        const useExactSeed =
          seedParams !== null && !hasPromoted && gen === initialGen && cIdx === 0;
        const { params, deltas } = useExactSeed
          ? { params: cloneExpertParams(mutationBase), deltas: [] as ParamDelta[] }
          : mutateGroupCandidate(
              mutationBase,
              group,
              state.sigma,
              () => genRng.nextFloat()
            );
        const candSpec: SerializablePolicySpec = {
          kind: 'expert',
          id: `hc_g${gen}_c${cIdx}`,
          version: `gen${gen}-c${cIdx}`,
          params,
        };

        const vsChamp = await runParallelBenchmark(
          {
            mode: 'hu_100bb',
            candidate: candSpec,
            opponent: champSpec,
            dealSets: s1Sets.champ,
            seed: `${s1Seed}:vs_champ`,
            speed: 'instant',
          },
          workers,
          pool
        );
        const vsSharp = await runParallelBenchmark(
          {
            mode: 'hu_100bb',
            candidate: candSpec,
            opponent: { kind: 'sharp' },
            dealSets: s1Sets.sharp,
            seed: `${s1Seed}:vs_sharp`,
            speed: 'instant',
          },
          workers,
          pool
        );

        const probeReports: BenchmarkReport[] = [];
        const probeEvs: Record<string, number> = {};
        const probeDeltas: Record<string, number> = {};
        for (const probeId of PROBE_BOT_IDS) {
          const pr = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: { kind: 'probe', id: probeId },
              dealSets: s1Sets.probe,
              seed: `${s1Seed}:${probeId}`,
              speed: 'instant',
            },
            workers,
            pool
          );
          probeReports.push(pr);
          probeEvs[probeId] = pr.evBbPer100;
          probeDeltas[probeId] = pr.evBbPer100 - champProbeEvs[probeId];
        }

        const allS1 = [vsChamp, vsSharp, ...probeReports];
        const rejectReasons: string[] = [];
        const totalIllegal = allS1.reduce((s, r) => s + r.illegalActionCount, 0);
        const totalChipErr = allS1.reduce((s, r) => s + r.chipConservationFailures, 0);
        const maxP95Ms = Math.max(...allS1.map((r) => r.latencyP95Ms));

        if (totalIllegal > 0) rejectReasons.push(`illegal=${totalIllegal}`);
        if (totalChipErr > 0) rejectReasons.push(`chipErr=${totalChipErr}`);
        if (maxP95Ms > 38) rejectReasons.push(`p95=${maxP95Ms.toFixed(1)}ms>38`);

        const deltaVsSharp = vsSharp.evBbPer100 - champVsSharpEv;
        const probeDeltaVals = Object.values(probeDeltas);
        const minProbeDelta = Math.min(...probeDeltaVals);
        const meanProbeDelta = probeDeltaVals.reduce((a, b) => a + b, 0) / probeDeltaVals.length;

        let worstProbeId: string | null = null;
        let worstProbeDelta = Infinity;
        for (const probeId of PROBE_BOT_IDS) {
          const d = probeDeltas[probeId];
          const absEv = probeEvs[probeId];
          if (((d < -40 && absEv < 20) || (d < -15 && absEv < -15) || d < -95) && d < worstProbeDelta) {
            worstProbeId = probeId;
            worstProbeDelta = d;
          }
        }
        if (worstProbeId !== null) {
          rejectReasons.push(
            `probeRegress=${worstProbeId}:${worstProbeDelta.toFixed(1)}(abs=${probeEvs[worstProbeId].toFixed(1)})`
          );
        }
        if (meanProbeDelta < -30) {
          rejectReasons.push(`meanProbeDelta=${meanProbeDelta.toFixed(1)}<-30`);
        }

        const avgVpip = (vsChamp.telemetry.vpipPct + vsSharp.telemetry.vpipPct) / 2;
        const avgPfr = (vsChamp.telemetry.pfrPct + vsSharp.telemetry.pfrPct) / 2;
        if (avgVpip < 55 || avgVpip > 92) {
          rejectReasons.push(`vpip=${avgVpip.toFixed(1)}%`);
        }
        if (avgPfr < 35) rejectReasons.push(`pfr=${avgPfr.toFixed(1)}%`);

        const compositeScore =
          0.5 * vsChamp.evBbPer100 +
          0.25 * deltaVsSharp +
          0.25 * (0.4 * minProbeDelta + 0.6 * meanProbeDelta);

        stage1Results.push({
          candidateIndex: cIdx,
          group,
          params,
          deltas,
          rejected: rejectReasons.length > 0,
          rejectReasons,
          compositeScore,
          evVsChampion: vsChamp.evBbPer100,
          evVsSharp: vsSharp.evBbPer100,
          deltaVsSharp,
          probeEvs,
          probeDeltas,
          minProbeDelta,
          meanProbeDelta,
          maxP95Ms,
          huVpipPct: avgVpip,
          huPfrPct: avgPfr,
        });

        console.log(
          `  [S1 c${cIdx} ${group.padEnd(7)}] score=${compositeScore.toFixed(1).padStart(6)} | vsChamp=${vsChamp.evBbPer100.toFixed(1)} | dSharp=${deltaVsSharp.toFixed(1)} | dProbeMin=${minProbeDelta.toFixed(1)} dProbeMean=${meanProbeDelta.toFixed(1)} | p95=${maxP95Ms.toFixed(1)}ms | ${
            rejectReasons.length > 0 ? `REJECT(${rejectReasons.join(',')})` : 'PASS'
          }`
        );
      }

      const survivors = stage1Results
        .filter((r) => !r.rejected && r.evVsChampion > 0 && r.compositeScore > 0)
        .sort((a, b) => b.compositeScore - a.compositeScore);
      const finalists =
        survivors.length > 0
          ? survivors.slice(0, topK)
          : dryRun
            ? [[...stage1Results].sort((a, b) => b.compositeScore - a.compositeScore)[0]]
            : [];

      // Stage 2: High-sample Confirmation & Promotion Gate
      const stage2Results: Stage2Result[] = [];
      let promotedEntry: ChampionFile | null = null;
      const s2Seed = `turnriver-hc-s2-gen-${gen}`;

      for (const cand of finalists) {
        if (!cand) continue;
        const candSpec: SerializablePolicySpec = {
          kind: 'expert',
          id: `hc_g${gen}_c${cand.candidateIndex}`,
          version: `gen${gen}-c${cand.candidateIndex}`,
          params: cand.params,
        };

        const vsChampion = await runParallelBenchmark(
          {
            mode: 'hu_100bb',
            candidate: candSpec,
            opponent: champSpec,
            dealSets: s2Sets.champ,
            seed: `${s2Seed}:vs_champ`,
            speed: 'normal',
          },
          workers,
          pool
        );

        const vsHof: Array<{ version: string; report: BenchmarkReport }> = [];
        for (const member of hof) {
          if (member.version === champion.version) {
            vsHof.push({ version: member.version, report: vsChampion });
            continue;
          }
          const r = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: {
                kind: 'expert',
                id: `hof_${member.version}`,
                version: member.version,
                params: member.params,
              },
              dealSets: s2Sets.hof,
              seed: `${s2Seed}:hof_${member.version}`,
              speed: 'normal',
            },
            workers,
            pool
          );
          vsHof.push({ version: member.version, report: r });
        }

        const sixmaxVsSharp = await runParallelBenchmark(
          {
            mode: 'sixmax_100bb',
            candidate: candSpec,
            opponent: { kind: 'sharp' },
            dealSets: s2Sets.sixmax,
            seed: `${s2Seed}:6m_sharp`,
            speed: 'normal',
          },
          workers,
          pool
        );

        const riverCheck = checkRiverExploitability(cand.params);

        let allS2 = [vsChampion, sixmaxVsSharp, ...vsHof.map((h) => h.report)];
        let totalIllegal = allS2.reduce((s, r) => s + r.illegalActionCount, 0);
        let totalChipErr = allS2.reduce((s, r) => s + r.chipConservationFailures, 0);
        let maxP95Ms = Math.max(...allS2.map((r) => r.latencyP95Ms));
        const hofAggregateEvBbPer100 =
          vsHof.length > 0
            ? vsHof.reduce((s, h) => s + h.report.evBbPer100, 0) / vsHof.length
            : 0;

        const failReasons: string[] = [];
        if (!(vsChampion.evBbPer100 - vsChampion.evCi95HalfWidthBbPer100 > 0)) {
          failReasons.push(
            `vsChamp_lcb=${(vsChampion.evBbPer100 - vsChampion.evCi95HalfWidthBbPer100).toFixed(1)}<=0`
          );
        }
        if (hofAggregateEvBbPer100 < 0) {
          failReasons.push(`hofAgg=${hofAggregateEvBbPer100.toFixed(1)}<0`);
        }
        if (
          champion.sixmaxSharpBaselineEvBbPer100 !== undefined &&
          sixmaxVsSharp.evBbPer100 + sixmaxVsSharp.evCi95HalfWidthBbPer100 <
            champion.sixmaxSharpBaselineEvBbPer100 - (champion.sixmaxSharpBaselineCi95 ?? 0)
        ) {
          failReasons.push(
            `6m_regressed=${sixmaxVsSharp.evBbPer100.toFixed(1)}<${champion.sixmaxSharpBaselineEvBbPer100.toFixed(1)}`
          );
        } else if (sixmaxVsSharp.evBbPer100 + sixmaxVsSharp.evCi95HalfWidthBbPer100 < 0) {
          failReasons.push(`6m_vs_sharp_ucb=${(sixmaxVsSharp.evBbPer100 + sixmaxVsSharp.evCi95HalfWidthBbPer100).toFixed(1)}<0`);
        }
        if (maxP95Ms > 80) failReasons.push(`p95=${maxP95Ms.toFixed(1)}ms>80`);
        if (totalIllegal > 0) failReasons.push(`illegal=${totalIllegal}`);
        if (totalChipErr > 0) failReasons.push(`chipErr=${totalChipErr}`);
        if (!riverCheck.pass) {
          failReasons.push(`riverExploit=${riverCheck.maxPctPot.toFixed(2)}%>=1.0%`);
        }

        let vsChampionConfirm: BenchmarkReport | undefined;
        let pooledEvBbPer100: number | undefined;
        let pooledCi95HalfWidthBbPer100: number | undefined;
        if (s2ConfirmEnabled && failReasons.length === 0 && !cand.rejected) {
          vsChampionConfirm = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: champSpec,
              dealSets: s2Sets.champ,
              seed: `${s2Seed}:vs_champ_confirm`,
              speed: 'normal',
            },
            workers,
            pool
          );
          allS2 = [...allS2, vsChampionConfirm];
          totalIllegal += vsChampionConfirm.illegalActionCount;
          totalChipErr += vsChampionConfirm.chipConservationFailures;
          maxP95Ms = Math.max(maxP95Ms, vsChampionConfirm.latencyP95Ms);
          pooledEvBbPer100 = (vsChampion.evBbPer100 + vsChampionConfirm.evBbPer100) / 2;
          pooledCi95HalfWidthBbPer100 =
            Math.hypot(
              vsChampion.evCi95HalfWidthBbPer100,
              vsChampionConfirm.evCi95HalfWidthBbPer100
            ) / 2;
          if (!(vsChampionConfirm.evBbPer100 > 0)) {
            failReasons.push(`confirm_ev=${vsChampionConfirm.evBbPer100.toFixed(1)}<=0`);
          }
          if (!(pooledEvBbPer100 - pooledCi95HalfWidthBbPer100 > 0)) {
            failReasons.push(
              `pooled_lcb=${(pooledEvBbPer100 - pooledCi95HalfWidthBbPer100).toFixed(1)}<=0`
            );
          }
          if (vsChampionConfirm.illegalActionCount > 0) {
            failReasons.push(`confirm_illegal=${vsChampionConfirm.illegalActionCount}`);
          }
          if (vsChampionConfirm.chipConservationFailures > 0) {
            failReasons.push(`confirm_chipErr=${vsChampionConfirm.chipConservationFailures}`);
          }
          if (vsChampionConfirm.latencyP95Ms > 80) {
            failReasons.push(`confirm_p95=${vsChampionConfirm.latencyP95Ms.toFixed(1)}ms>80`);
          }
        }

        const promoted = failReasons.length === 0 && !cand.rejected;
        stage2Results.push({
          candidateIndex: cand.candidateIndex,
          promoted,
          failReasons,
          vsChampion,
          vsChampionConfirm,
          pooledEvBbPer100,
          pooledCi95HalfWidthBbPer100,
          vsHof,
          hofAggregateEvBbPer100,
          sixmaxVsSharp,
          riverExploitabilityMaxPctPot: riverCheck.maxPctPot,
          maxP95Ms,
        });

        const confirmLog = vsChampionConfirm
          ? ` | confirm=${vsChampionConfirm.evBbPer100.toFixed(1)}±${vsChampionConfirm.evCi95HalfWidthBbPer100.toFixed(1)} pooled=${(pooledEvBbPer100 ?? 0).toFixed(1)}±${(pooledCi95HalfWidthBbPer100 ?? 0).toFixed(1)}`
          : '';
        console.log(
          `  [S2 c${cand.candidateIndex}] vsChamp=${vsChampion.evBbPer100.toFixed(1)}±${vsChampion.evCi95HalfWidthBbPer100.toFixed(1)}${confirmLog} | HoF=${hofAggregateEvBbPer100.toFixed(1)} | 6mSharp=${sixmaxVsSharp.evBbPer100.toFixed(1)}±${sixmaxVsSharp.evCi95HalfWidthBbPer100.toFixed(1)} | riverExpl=${riverCheck.maxPctPot.toFixed(2)}% | p95=${maxP95Ms.toFixed(1)}ms | ${
            promoted ? 'PROMOTE' : `HOLD(${failReasons.join(',')})`
          }`
        );

        if (promoted && !promotedEntry) {
          const nextCount = champion.promotionCount + 1;
          promotedEntry = {
            version: bumpPatchVersion(champion.version, nextCount),
            createdAt: new Date().toISOString(),
            parentVersion: champion.version,
            promotionCount: nextCount,
            params: cand.params,
            sixmaxSharpBaselineEvBbPer100: sixmaxVsSharp.evBbPer100,
            sixmaxSharpBaselineCi95: sixmaxVsSharp.evCi95HalfWidthBbPer100,
          };
          break;
        }
      }

      if (promotedEntry && !dryRun) {
        champion = promotedEntry;
        mutationBase = champion.params;
        hasPromoted = true;
        fs.writeFileSync(CHAMPION_PATH, JSON.stringify(champion, null, 2) + '\n', 'utf8');
        saveToHallOfFame(champion);
        state.sigma = 1.0;
        state.stagnantGenerations = 0;
        console.log(`  >>> PROMOTED ${champion.version}!`);

        if (champion.promotionCount % 5 === 0) {
          await runHoldoutCheck(champion, workers, pool, dryRun);
        }
      } else {
        state.stagnantGenerations += 1;
        if (state.stagnantGenerations >= 3) {
          state.sigma = Math.max(0.25, state.sigma * 0.75);
        }
      }

      appendHistory(
        {
          type: 'generation',
          ts: new Date().toISOString(),
          generation: gen,
          championBefore: promotedEntry?.parentVersion ?? champion.version,
          championAfter: champion.version,
          promoted: Boolean(promotedEntry),
          sigma: state.sigma,
          champVsSharpEv,
          champProbeEvs,
          stage1: stage1Results.map((r) => ({
            c: r.candidateIndex,
            group: r.group,
            deltas: r.deltas,
            rejected: r.rejected,
            rejectReasons: r.rejectReasons,
            score: Number(r.compositeScore.toFixed(2)),
            evVsChampion: r.evVsChampion,
            evVsSharp: r.evVsSharp,
            deltaVsSharp: Number(r.deltaVsSharp.toFixed(2)),
            probeEvs: r.probeEvs,
            probeDeltas: Object.fromEntries(
              Object.entries(r.probeDeltas).map(([k, v]) => [k, Number(v.toFixed(2))])
            ),
            minProbeDelta: Number(r.minProbeDelta.toFixed(2)),
            meanProbeDelta: Number(r.meanProbeDelta.toFixed(2)),
            p95Ms: r.maxP95Ms,
            huVpipPct: r.huVpipPct,
            huPfrPct: r.huPfrPct,
          })),
          stage2: stage2Results.map((s) => ({
            c: s.candidateIndex,
            promoted: s.promoted,
            failReasons: s.failReasons,
            vsChampEv: s.vsChampion.evBbPer100,
            vsChampCi95: s.vsChampion.evCi95HalfWidthBbPer100,
            ...(s.vsChampionConfirm
              ? {
                  confirmEv: s.vsChampionConfirm.evBbPer100,
                  confirmCi95: s.vsChampionConfirm.evCi95HalfWidthBbPer100,
                  pooledEv: Number((s.pooledEvBbPer100 ?? 0).toFixed(2)),
                  pooledCi95: Number((s.pooledCi95HalfWidthBbPer100 ?? 0).toFixed(2)),
                }
              : {}),
            hofAggregateEv: Number(s.hofAggregateEvBbPer100.toFixed(2)),
            sixmaxSharpEv: s.sixmaxVsSharp.evBbPer100,
            sixmaxSharpCi95: s.sixmaxVsSharp.evCi95HalfWidthBbPer100,
            riverExploitabilityMaxPctPot: s.riverExploitabilityMaxPctPot,
            p95Ms: s.maxP95Ms,
          })),
        },
        dryRun
      );

      state.generation = gen + 1;
      saveState(state, dryRun);
      console.log(
        `  Generation ${gen} finished in ${((Date.now() - genT0) / 1000).toFixed(1)}s | champion=${champion.version}`
      );
    }
  } finally {
    if (pool) await pool.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
