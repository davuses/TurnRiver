import fs from 'node:fs';
import path from 'node:path';
import type { BenchmarkReport, TelemetrySummary } from '../src/ai/benchmark';
import {
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type DeepPartialExpertParams,
  type ExpertParams,
} from '../src/ai/expertParams';
import { EXPERT_POLICY_VERSION } from '../src/ai/expertPolicy';
import type { PolicyContext, PolicyProvenance } from '../src/ai/types';
import {
  BenchmarkWorkerPool,
  runParallelBenchmark,
  type SerializablePolicySpec,
} from './lib/parallelBench';
import { PROBE_BOT_IDS } from './lib/probeBots';

interface AblationSpecInput {
  name: string;
  params: DeepPartialExpertParams;
}

interface AblationConfig {
  name: string;
  params: ExpertParams;
  isBase: boolean;
}

interface PooledMatchupSummary {
  totalHands: number;
  evBbPer100: number;
  ci95HalfWidthBbPer100: number;
  rawBbPer100: number;
  rawCi95HalfWidthBbPer100: number;
  illegalActionCount: number;
  chipConservationFailures: number;
  maxLatencyP95Ms: number;
  elapsedMs: number;
  telemetry: TelemetrySummary;
  evBbByProvenance: Partial<Record<PolicyProvenance, number>>;
  blocks: Array<{
    block: number;
    seed: string;
    totalHands: number;
    evBbPer100: number;
    evCi95HalfWidthBbPer100: number;
    rawBbPer100: number;
    latencyP95Ms: number;
    elapsedMs: number;
    illegalActionCount: number;
    chipConservationFailures: number;
    telemetry: TelemetrySummary;
    evBbByProvenance: Partial<Record<PolicyProvenance, number>>;
  }>;
}

interface ProbeSummary {
  probeId: string;
  totalHands: number;
  evBbPer100: number;
  ci95HalfWidthBbPer100: number;
  illegalActionCount: number;
  chipConservationFailures: number;
  latencyP95Ms: number;
  elapsedMs: number;
}

interface ConfigResult {
  name: string;
  isBase: boolean;
  huSharp: PooledMatchupSummary;
  huSharpProvDeltaBb: Record<string, number>;
  huH2h: PooledMatchupSummary | null;
  huH2hPositiveBlocks: number;
  huH2hTotalBlocks: number;
  sixmaxSharp: PooledMatchupSummary | null;
  probes: ProbeSummary[];
  minProbeEv: number;
  minProbeId: string;
  meanProbeEv: number;
  dMinProbeVsBase: number;
}

const BUILTIN_SPECS: AblationSpecInput[] = [
  { name: 'BASE', params: {} },
  { name: 'STRAT_FLOP', params: { stratifiedFlopEv: true, stratifiedTurnEv: false } },
  { name: 'STRAT_TURN', params: { stratifiedFlopEv: false, stratifiedTurnEv: true } },
  { name: 'STRAT_BOTH', params: { stratifiedFlopEv: true, stratifiedTurnEv: true } },
  {
    name: 'BOTH_EQR_MILD',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      flop: { eqrIp: 1.02, eqrOop: 0.87 },
      turn: { eqrIp: 1.0, eqrOop: 0.88 },
    },
  },
  {
    name: 'BOTH_EQR_MED',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      flop: { eqrIp: 0.98, eqrOop: 0.84 },
      turn: { eqrIp: 0.97, eqrOop: 0.85 },
    },
  },
  {
    name: 'BOTH_WEQR_MILD',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      flopWeakCallEqrPenalty: 0.22,
      flopWeakCallEqrPivot: 0.5,
      turnWeakCallEqrPenalty: 0.16,
      turnWeakCallEqrPivot: 0.48,
    },
  },
  {
    name: 'BOTH_WEQR_MED',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      flopWeakCallEqrPenalty: 0.34,
      flopWeakCallEqrPivot: 0.52,
      turnWeakCallEqrPenalty: 0.24,
      turnWeakCallEqrPivot: 0.5,
    },
  },
  {
    name: 'BOTH_BS042_WEQR',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      postflopBluffScale: 0.42,
      flopWeakCallEqrPenalty: 0.18,
      flopWeakCallEqrPivot: 0.5,
      turnWeakCallEqrPenalty: 0.14,
      turnWeakCallEqrPivot: 0.48,
    },
  },
  {
    name: 'BOTH_BS042_EQR',
    params: {
      stratifiedFlopEv: true,
      stratifiedTurnEv: true,
      postflopBluffScale: 0.42,
      flop: { eqrIp: 1.02, eqrOop: 0.88 },
      turn: { eqrIp: 1.0, eqrOop: 0.88 },
    },
  },
];

function parseArg(flag: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function parseIntArg(flag: string, fallback: number, min = 0): number {
  const raw = parseArg(flag);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.floor(n));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function fmtSigned(v: number, digits = 2): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
}

function mergeParams(base: ExpertParams, override: DeepPartialExpertParams): ExpertParams {
  return validateAndClampExpertParams({
    ...base,
    ...override,
    preflop: { ...base.preflop, ...(override.preflop ?? {}) },
    flop: { ...base.flop, ...(override.flop ?? {}) },
    turn: { ...base.turn, ...(override.turn ?? {}) },
    river: { ...base.river, ...(override.river ?? {}) },
  });
}

function poolReports(
  reports: Array<{ block: number; seed: string; report: BenchmarkReport }>
): PooledMatchupSummary {
  let totalHands = 0;
  let evWeightedSum = 0;
  let rawWeightedSum = 0;
  let illegalActionCount = 0;
  let chipConservationFailures = 0;
  let maxLatencyP95Ms = 0;
  let elapsedMs = 0;

  let vpipSum = 0;
  let pfrSum = 0;
  let threeBetSum = 0;
  let f3bSum = 0;
  let fcbetSum = 0;
  let ftocbSum = 0;
  let wtsdSum = 0;
  let wsdSum = 0;
  const evBbByProvenance: Partial<Record<PolicyProvenance, number>> = {};

  for (const { report } of reports) {
    const h = report.totalHands;
    totalHands += h;
    evWeightedSum += report.evBbPer100 * h;
    rawWeightedSum += report.bbPer100 * h;
    illegalActionCount += report.illegalActionCount;
    chipConservationFailures += report.chipConservationFailures;
    if (report.latencyP95Ms > maxLatencyP95Ms) maxLatencyP95Ms = report.latencyP95Ms;
    elapsedMs += report.elapsedMs;

    vpipSum += report.telemetry.vpipPct * h;
    pfrSum += report.telemetry.pfrPct * h;
    threeBetSum += report.telemetry.threeBetPct * h;
    f3bSum += report.telemetry.foldToThreeBetPct * h;
    fcbetSum += report.telemetry.flopCbetPct * h;
    ftocbSum += report.telemetry.foldToFlopCbetPct * h;
    wtsdSum += report.telemetry.wtsdPct * h;
    wsdSum += report.telemetry.wsdPct * h;

    for (const [k, v] of Object.entries(report.telemetry.evBbByProvenance)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const prov = k as PolicyProvenance;
        evBbByProvenance[prov] = round4((evBbByProvenance[prov] ?? 0) + v);
      }
    }
  }

  let evVarSum = 0;
  let rawVarSum = 0;
  if (totalHands > 0) {
    for (const { report } of reports) {
      const w = report.totalHands / totalHands;
      evVarSum += (w * report.evCi95HalfWidthBbPer100) ** 2;
      rawVarSum += (w * report.ci95HalfWidthBbPer100) ** 2;
    }
  }

  const telemetry: TelemetrySummary = {
    vpipPct: totalHands > 0 ? round4(vpipSum / totalHands) : 0,
    pfrPct: totalHands > 0 ? round4(pfrSum / totalHands) : 0,
    threeBetPct: totalHands > 0 ? round4(threeBetSum / totalHands) : 0,
    foldToThreeBetPct: totalHands > 0 ? round4(f3bSum / totalHands) : 0,
    flopCbetPct: totalHands > 0 ? round4(fcbetSum / totalHands) : 0,
    foldToFlopCbetPct: totalHands > 0 ? round4(ftocbSum / totalHands) : 0,
    wtsdPct: totalHands > 0 ? round4(wtsdSum / totalHands) : 0,
    wsdPct: totalHands > 0 ? round4(wsdSum / totalHands) : 0,
    evBbByProvenance,
  };

  return {
    totalHands,
    evBbPer100: totalHands > 0 ? round4(evWeightedSum / totalHands) : 0,
    ci95HalfWidthBbPer100: round4(Math.sqrt(evVarSum)),
    rawBbPer100: totalHands > 0 ? round4(rawWeightedSum / totalHands) : 0,
    rawCi95HalfWidthBbPer100: round4(Math.sqrt(rawVarSum)),
    illegalActionCount,
    chipConservationFailures,
    maxLatencyP95Ms: round4(maxLatencyP95Ms),
    elapsedMs: Math.round(elapsedMs),
    telemetry,
    evBbByProvenance,
    blocks: reports.map(({ block, seed, report }) => ({
      block,
      seed,
      totalHands: report.totalHands,
      evBbPer100: round4(report.evBbPer100),
      evCi95HalfWidthBbPer100: round4(report.evCi95HalfWidthBbPer100),
      rawBbPer100: round4(report.bbPer100),
      latencyP95Ms: round4(report.latencyP95Ms),
      elapsedMs: Math.round(report.elapsedMs),
      illegalActionCount: report.illegalActionCount,
      chipConservationFailures: report.chipConservationFailures,
      telemetry: report.telemetry,
      evBbByProvenance: report.telemetry.evBbByProvenance,
    })),
  };
}

function computeProvDelta(
  cand: Partial<Record<PolicyProvenance, number>>,
  base?: Partial<Record<PolicyProvenance, number>>
): Record<string, number> {
  if (!base) return {};
  const allProvs = new Set([...Object.keys(cand), ...Object.keys(base)]);
  const out: Record<string, number> = {};
  for (const p of allProvs) {
    const prov = p as PolicyProvenance;
    out[p] = round4((cand[prov] ?? 0) - (base[prov] ?? 0));
  }
  return out;
}

function sumMatchingProv(
  map: Partial<Record<PolicyProvenance, number>> | Record<string, number>,
  keyword: string
): number {
  let sum = 0;
  for (const [k, v] of Object.entries(map)) {
    if (k.toLowerCase().includes(keyword) && typeof v === 'number' && Number.isFinite(v)) {
      sum += v;
    }
  }
  return sum;
}

function loadConfigs(baseParams: ExpertParams): AblationConfig[] {
  const specFile = parseArg('--spec-file');
  let rawSpecs: AblationSpecInput[];
  if (specFile) {
    const abs = path.resolve(process.cwd(), specFile);
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    if (!Array.isArray(parsed)) {
      throw new Error(`--spec-file must contain a JSON array: ${abs}`);
    }
    rawSpecs = parsed as AblationSpecInput[];
  } else {
    rawSpecs = BUILTIN_SPECS;
  }

  const filterRaw = parseArg('--configs');
  if (filterRaw) {
    const wanted = new Set(
      filterRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    rawSpecs = rawSpecs.filter((s) => wanted.has(s.name));
  }
  if (rawSpecs.length === 0) {
    throw new Error('No ablation configs selected.');
  }

  return rawSpecs.map((s) => {
    const isBase = s.name === 'BASE';
    return {
      name: s.name,
      params: isBase ? baseParams : mergeParams(baseParams, s.params),
      isBase,
    };
  });
}

function formatSummaryTable(results: readonly ConfigResult[]): string {
  const lines: string[] = [];
  lines.push(
    '| Config | HU H2H vs v1.0.2 (EV ± CI95) | Blk+ | HU vs Sharp (EV ± CI95) | FtoCB% | FCBet% | WTSD% | WSD% | MinProbe (id) | dFlop/dTurn/dRiver H2H BB | Ill/Chip | p95ms |'
  );
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');

  for (const r of results) {
    const h2hStr = r.huH2h
      ? `${fmtSigned(r.huH2h.evBbPer100)} ± ${r.huH2h.ci95HalfWidthBbPer100.toFixed(2)}`
      : '—';
    const blkStr = r.huH2h ? `${r.huH2hPositiveBlocks}/${r.huH2hTotalBlocks}` : '—';
    const sharpStr = `${fmtSigned(r.huSharp.evBbPer100)} ± ${r.huSharp.ci95HalfWidthBbPer100.toFixed(2)}`;
    const t = r.huSharp.telemetry;
    const minProbeStr = `${fmtSigned(r.minProbeEv, 1)} (${r.minProbeId.replace('probe_', '')})`;

    const provStr = r.huH2h
      ? `${fmtSigned(sumMatchingProv(r.huH2h.evBbByProvenance, 'flop'), 1)} / ${fmtSigned(sumMatchingProv(r.huH2h.evBbByProvenance, 'turn'), 1)} / ${fmtSigned(sumMatchingProv(r.huH2h.evBbByProvenance, 'river'), 1)}`
      : '—';

    const ill =
      r.huSharp.illegalActionCount +
      (r.huH2h?.illegalActionCount ?? 0) +
      (r.sixmaxSharp?.illegalActionCount ?? 0) +
      r.probes.reduce((s, p) => s + p.illegalActionCount, 0);
    const chip =
      r.huSharp.chipConservationFailures +
      (r.huH2h?.chipConservationFailures ?? 0) +
      (r.sixmaxSharp?.chipConservationFailures ?? 0) +
      r.probes.reduce((s, p) => s + p.chipConservationFailures, 0);
    const p95 = Math.max(
      r.huSharp.maxLatencyP95Ms,
      r.huH2h?.maxLatencyP95Ms ?? 0,
      r.sixmaxSharp?.maxLatencyP95Ms ?? 0,
      ...r.probes.map((p) => p.latencyP95Ms)
    );

    lines.push(
      `| ${r.name} | ${h2hStr} | ${blkStr} | ${sharpStr} | ${t.foldToFlopCbetPct.toFixed(1)}% | ${t.flopCbetPct.toFixed(1)}% | ${t.wtsdPct.toFixed(1)}% | ${t.wsdPct.toFixed(1)}% | ${minProbeStr} | ${provStr} | ${ill}/${chip} | ${p95.toFixed(1)} |`
    );
  }
  return lines.join('\n');
}

async function main() {
  const stage = parseIntArg('--stage', 1, 1);
  const workers = parseIntArg('--workers', 12, 1);
  const speedRaw = parseArg('--speed', 'normal') ?? 'normal';
  const speed: PolicyContext['speed'] =
    speedRaw === 'instant' || speedRaw === 'fast' ? speedRaw : 'normal';
  const blocks = parseIntArg('--blocks', stage === 2 ? 5 : 3, 1);
  const huSetsPerBlock = parseIntArg('--hu-sets-per-block', stage === 2 ? 2000 : 1000, 1);
  const sharpSetsPerBlock = parseIntArg('--sharp-sets-per-block', stage === 2 ? 400 : 300, 1);
  const probeSets = parseIntArg('--probe-sets', stage === 2 ? 400 : 200, 1);
  const sixmaxSetsPerBlock = parseIntArg('--sixmax-sets-per-block', stage === 2 ? 500 : 0, 0);
  const seedPrefix = parseArg('--seed-prefix', `turnriver-strat-ablate-s${stage}-v1`)!;
  const outPath = path.resolve(
    process.cwd(),
    parseArg('--out', `ai-tuning/runs/stratified-ablation/stage${stage}.json`)!
  );

  const baseParams = validateAndClampExpertParams({ ...DEFAULT_EXPERT_PARAMS });
  const basePolicySpec: SerializablePolicySpec = {
    kind: 'expert',
    id: 'expert_base',
    version: EXPERT_POLICY_VERSION,
    params: baseParams,
  };
  const sharpSpec: SerializablePolicySpec = { kind: 'sharp' };
  const configs = loadConfigs(baseParams);

  console.log(
    `[ablate-stratified-ev] stage=${stage} workers=${workers} speed=${speed} blocks=${blocks} huSets/blk=${huSetsPerBlock} sharpSets/blk=${sharpSetsPerBlock} probeSets=${probeSets} 6mSets/blk=${sixmaxSetsPerBlock} configs=${configs.map((c) => c.name).join(',')}`
  );
  console.log(`[ablate-stratified-ev] seedPrefix=${seedPrefix} out=${outPath}`);

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const tStart = Date.now();

  const rawByConfig = new Map<
    string,
    {
      sharpReports: Array<{ block: number; seed: string; report: BenchmarkReport }>;
      h2hReports: Array<{ block: number; seed: string; report: BenchmarkReport }>;
      sixmaxReports: Array<{ block: number; seed: string; report: BenchmarkReport }>;
      probes: ProbeSummary[];
    }
  >();

  try {
    for (const cfg of configs) {
      const cfgT0 = Date.now();
      const candSpec: SerializablePolicySpec = {
        kind: 'expert',
        id: `exp_${cfg.name}`,
        version: `${EXPERT_POLICY_VERSION}+${cfg.name}`,
        params: cfg.params,
      };
      const sharpReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];
      const h2hReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];
      const sixmaxReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];
      const probes: ProbeSummary[] = [];

      for (let b = 0; b < blocks; b++) {
        const sSharp = `${seedPrefix}:b${b}:hu_sharp`;
        const rSharp = await runParallelBenchmark(
          {
            mode: 'hu_100bb',
            candidate: candSpec,
            opponent: sharpSpec,
            dealSets: sharpSetsPerBlock,
            seed: sSharp,
            speed,
          },
          workers,
          pool
        );
        sharpReports.push({ block: b, seed: sSharp, report: rSharp });

        if (!cfg.isBase) {
          const sH2h = `${seedPrefix}:b${b}:hu_h2h`;
          const rH2h = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: basePolicySpec,
              dealSets: huSetsPerBlock,
              seed: sH2h,
              speed,
            },
            workers,
            pool
          );
          h2hReports.push({ block: b, seed: sH2h, report: rH2h });
        }

        if (sixmaxSetsPerBlock > 0) {
          const s6m = `${seedPrefix}:b${b}:6m_sharp`;
          const r6m = await runParallelBenchmark(
            {
              mode: 'sixmax_100bb',
              candidate: candSpec,
              opponent: sharpSpec,
              dealSets: sixmaxSetsPerBlock,
              seed: s6m,
              speed,
            },
            workers,
            pool
          );
          sixmaxReports.push({ block: b, seed: s6m, report: r6m });
        }
      }

      if (probeSets > 0) {
        for (const probeId of PROBE_BOT_IDS) {
          const sProbe = `${seedPrefix}:probe:${probeId}`;
          const rProbe = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: { kind: 'probe', id: probeId },
              dealSets: probeSets,
              seed: sProbe,
              speed,
            },
            workers,
            pool
          );
          probes.push({
            probeId,
            totalHands: rProbe.totalHands,
            evBbPer100: round4(rProbe.evBbPer100),
            ci95HalfWidthBbPer100: round4(rProbe.evCi95HalfWidthBbPer100),
            illegalActionCount: rProbe.illegalActionCount,
            chipConservationFailures: rProbe.chipConservationFailures,
            latencyP95Ms: round4(rProbe.latencyP95Ms),
            elapsedMs: Math.round(rProbe.elapsedMs),
          });
        }
      }

      rawByConfig.set(cfg.name, { sharpReports, h2hReports, sixmaxReports, probes });

      const pooledSharp = poolReports(sharpReports);
      const pooledH2h = h2hReports.length > 0 ? poolReports(h2hReports) : null;
      const minProbe = probes.reduce(
        (acc, p) => (p.evBbPer100 < acc.ev ? { ev: p.evBbPer100, id: p.probeId } : acc),
        { ev: Infinity, id: '—' }
      );
      const cfgElapsed = ((Date.now() - cfgT0) / 1000).toFixed(1);
      console.log(
        `  [${cfg.name.padEnd(16)}] ${cfgElapsed}s | sharp=${fmtSigned(pooledSharp.evBbPer100)}±${pooledSharp.ci95HalfWidthBbPer100.toFixed(1)} FtoCB=${pooledSharp.telemetry.foldToFlopCbetPct.toFixed(1)}% FCBet=${pooledSharp.telemetry.flopCbetPct.toFixed(1)}% | h2h=${pooledH2h ? `${fmtSigned(pooledH2h.evBbPer100)}±${pooledH2h.ci95HalfWidthBbPer100.toFixed(1)}` : 'BASE'} | minProbe=${Number.isFinite(minProbe.ev) ? `${fmtSigned(minProbe.ev, 1)}(${minProbe.id.replace('probe_', '')})` : '—'}`
      );
    }
  } finally {
    if (pool) await pool.close();
  }

  const baseSharp = rawByConfig.has('BASE')
    ? poolReports(rawByConfig.get('BASE')!.sharpReports)
    : undefined;
  const baseMinProbe = rawByConfig.has('BASE')
    ? rawByConfig
        .get('BASE')!
        .probes.reduce((m, p) => Math.min(m, p.evBbPer100), Infinity)
    : 0;

  const results: ConfigResult[] = configs.map((cfg) => {
    const bucket = rawByConfig.get(cfg.name)!;
    const huSharp = poolReports(bucket.sharpReports);
    const huH2h = bucket.h2hReports.length > 0 ? poolReports(bucket.h2hReports) : null;
    const sixmaxSharp = bucket.sixmaxReports.length > 0 ? poolReports(bucket.sixmaxReports) : null;
    const huH2hPositiveBlocks = huH2h ? huH2h.blocks.filter((b) => b.evBbPer100 > 0).length : 0;
    const huH2hTotalBlocks = huH2h ? huH2h.blocks.length : 0;

    let minProbeEv = 0;
    let minProbeId = '—';
    let meanProbeEv = 0;
    if (bucket.probes.length > 0) {
      minProbeEv = Infinity;
      let sum = 0;
      for (const p of bucket.probes) {
        sum += p.evBbPer100;
        if (p.evBbPer100 < minProbeEv) {
          minProbeEv = p.evBbPer100;
          minProbeId = p.probeId;
        }
      }
      meanProbeEv = round4(sum / bucket.probes.length);
    }

    return {
      name: cfg.name,
      isBase: cfg.isBase,
      huSharp,
      huSharpProvDeltaBb: computeProvDelta(huSharp.evBbByProvenance, baseSharp?.evBbByProvenance),
      huH2h,
      huH2hPositiveBlocks,
      huH2hTotalBlocks,
      sixmaxSharp,
      probes: bucket.probes,
      minProbeEv: Number.isFinite(minProbeEv) ? round4(minProbeEv) : 0,
      minProbeId,
      meanProbeEv,
      dMinProbeVsBase:
        cfg.isBase || !Number.isFinite(baseMinProbe)
          ? 0
          : round4(minProbeEv - baseMinProbe),
    };
  });

  const totalElapsedMs = Date.now() - tStart;
  const payload = {
    stage,
    timestamp: new Date().toISOString(),
    baseVersion: EXPERT_POLICY_VERSION,
    workers,
    speed,
    blocks,
    huSetsPerBlock,
    sharpSetsPerBlock,
    probeSets,
    sixmaxSetsPerBlock,
    seedPrefix,
    totalElapsedMs,
    results,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  console.log(`\nDone in ${(totalElapsedMs / 1000).toFixed(2)}s\n`);
  console.log(formatSummaryTable(results));
  console.log(`\nSaved JSON -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
