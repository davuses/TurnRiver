import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BenchmarkMode, BenchmarkReport } from '../src/ai/benchmark';
import {
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type ExpertParams,
} from '../src/ai/expertParams';
import { EXPERT_POLICY_VERSION } from '../src/ai/expertPolicy';
import type { PolicyContext } from '../src/ai/types';
import {
  BenchmarkWorkerPool,
  runParallelBenchmark,
  type SerializablePolicySpec,
} from './lib/parallelBench';
import {
  buildFrozenV1Spec,
  FROZEN_V1_LEGACY_DEFAULTS,
  FROZEN_V1_VERSION,
} from './lib/frozenBaseline';
import { PROBE_BOT_IDS } from './lib/probeBots';

type SuiteName = 'quick' | 'standard' | 'full';

interface SuiteCounts {
  speed: PolicyContext['speed'];
  sharpHu: number;
  sharpSixmax: number;
  sharpCup: number;
  baselineHu: number;
  expertV1Hu: number;
  probeHu: number;
}

const SUITE_CONFIGS: Record<SuiteName, SuiteCounts> = {
  quick: {
    speed: 'instant',
    sharpHu: 120,
    sharpSixmax: 40,
    sharpCup: 12,
    baselineHu: 100,
    expertV1Hu: 120,
    probeHu: 80,
  },
  standard: {
    speed: 'normal',
    sharpHu: 400,
    sharpSixmax: 100,
    sharpCup: 30,
    baselineHu: 300,
    expertV1Hu: 400,
    probeHu: 200,
  },
  full: {
    speed: 'normal',
    sharpHu: 1000,
    sharpSixmax: 250,
    sharpCup: 60,
    baselineHu: 500,
    expertV1Hu: 1500,
    probeHu: 400,
  },
};

function parseArg(flag: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function loadCandidateParams(paramsPath?: string): {
  params: ExpertParams;
  version: string;
  source: string;
} {
  if (!paramsPath) {
    return {
      params: DEFAULT_EXPERT_PARAMS,
      version: EXPERT_POLICY_VERSION,
      source: 'DEFAULT_EXPERT_PARAMS',
    };
  }
  const abs = path.resolve(process.cwd(), paramsPath);
  const raw = JSON.parse(fs.readFileSync(abs, 'utf8')) as Record<string, unknown>;
  const isWrapped =
    typeof raw === 'object' &&
    raw !== null &&
    'params' in raw &&
    typeof raw.params === 'object' &&
    raw.params !== null;
  const version =
    isWrapped && typeof raw.version === 'string' ? raw.version : 'expert-custom';
  const rawParams = (isWrapped ? raw.params : raw) as Partial<ExpertParams>;
  const params = validateAndClampExpertParams(
    version === FROZEN_V1_VERSION
      ? { ...FROZEN_V1_LEGACY_DEFAULTS, ...rawParams }
      : rawParams
  );
  return { params, version, source: abs };
}

function fmtSigned(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;
}

function formatTable(reports: readonly BenchmarkReport[]): string {
  const rows: string[] = [];
  const header = [
    'Matchup'.padEnd(28),
    'Hands'.padStart(6),
    'Raw BB/100'.padStart(18),
    'EV BB/100 ± CI95'.padStart(20),
    'Beat?'.padStart(6),
    'Ill/Chip'.padStart(9),
    'p95ms'.padStart(7),
    'VPIP/PFR/3B'.padStart(15),
  ].join(' | ');
  rows.push(header);
  rows.push('-'.repeat(header.length));

  for (const r of reports) {
    const label = `${r.mode}:${r.opponentId}`.slice(0, 28);
    const rawStr =
      r.mode === 'cup_3seat'
        ? `${r.cupWinRatePct?.toFixed(1)}%±${r.cupWinRateCi95Pct?.toFixed(1)}%`
        : `${fmtSigned(r.bbPer100)}±${r.ci95HalfWidthBbPer100.toFixed(1)}`;
    const evStr =
      r.mode === 'cup_3seat'
        ? `place ${r.avgFinishPlace?.toFixed(2)}`
        : `${fmtSigned(r.evBbPer100)} ± ${r.evCi95HalfWidthBbPer100.toFixed(1)}`;
    const beat =
      r.mode === 'cup_3seat'
        ? r.statisticallyBeatsOpponent
          ? 'YES'
          : 'no'
        : r.statisticallyBeatsOpponentEv
          ? 'EV+'
          : 'no';
    const hud = `${r.telemetry.vpipPct.toFixed(0)}/${r.telemetry.pfrPct.toFixed(0)}/${r.telemetry.threeBetPct.toFixed(0)}`;
    rows.push(
      [
        label.padEnd(28),
        String(r.totalHands).padStart(6),
        rawStr.padStart(18),
        evStr.padStart(20),
        beat.padStart(6),
        `${r.illegalActionCount}/${r.chipConservationFailures}`.padStart(9),
        r.latencyP95Ms.toFixed(1).padStart(7),
        hud.padStart(15),
      ].join(' | ')
    );
  }
  return rows.join('\n');
}

function summarizeLeakFlags(reports: readonly BenchmarkReport[]): string[] {
  const flags: string[] = [];
  for (const r of reports) {
    if (r.illegalActionCount > 0) {
      flags.push(`CRITICAL [${r.mode}:${r.opponentId}]: ${r.illegalActionCount} illegal actions`);
    }
    if (r.chipConservationFailures > 0) {
      flags.push(
        `CRITICAL [${r.mode}:${r.opponentId}]: ${r.chipConservationFailures} chip conservation failures`
      );
    }
    const isProbe = PROBE_BOT_IDS.includes(r.opponentId as (typeof PROBE_BOT_IDS)[number]);
    if (isProbe && r.evBbPer100 < -10) {
      flags.push(
        `LEAK [${r.opponentId}]: EV ${fmtSigned(r.evBbPer100)} BB/100 (< -10)`
      );
    }
    if (r.mode === 'hu_100bb' && !isProbe) {
      if (r.telemetry.vpipPct < 55 || r.telemetry.vpipPct > 92) {
        flags.push(
          `HUD [${r.opponentId}]: HU VPIP ${r.telemetry.vpipPct.toFixed(1)}% outside [55, 92]`
        );
      }
      if (r.telemetry.pfrPct < 35) {
        flags.push(
          `HUD [${r.opponentId}]: HU PFR ${r.telemetry.pfrPct.toFixed(1)}% < 35%`
        );
      }
    }
  }
  return flags;
}

async function main() {
  const paramsPath = parseArg('--params');
  const suiteRaw = (parseArg('--suite', 'standard') ?? 'standard') as SuiteName;
  const suite: SuiteName =
    suiteRaw === 'quick' || suiteRaw === 'full' ? suiteRaw : 'standard';
  const workersRaw = Number(parseArg('--workers', String(Math.max(1, os.cpus().length - 1))));
  const workers = Number.isFinite(workersRaw) && workersRaw >= 1 ? Math.floor(workersRaw) : 1;
  const seed = parseArg('--seed', 'turnriver-expert-eval-v1')!;
  const jsonOut = process.argv.includes('--json');

  const cfg = SUITE_CONFIGS[suite];
  const { params, version, source } = loadCandidateParams(paramsPath);
  const candidateSpec: SerializablePolicySpec = {
    kind: 'expert',
    id: 'expert_candidate',
    version,
    params,
  };

  const matchups: Array<{
    mode: BenchmarkMode;
    opponent: SerializablePolicySpec;
    dealSets: number;
    tag: string;
  }> = [
    { mode: 'hu_100bb', opponent: { kind: 'sharp' }, dealSets: cfg.sharpHu, tag: 'sharp_hu' },
    { mode: 'sixmax_100bb', opponent: { kind: 'sharp' }, dealSets: cfg.sharpSixmax, tag: 'sharp_6m' },
    { mode: 'cup_3seat', opponent: { kind: 'sharp' }, dealSets: cfg.sharpCup, tag: 'sharp_cup' },
    {
      mode: 'hu_100bb',
      opponent: { kind: 'baseline', difficulty: 'balanced' },
      dealSets: cfg.baselineHu,
      tag: 'baseline_hu',
    },
    {
      mode: 'hu_100bb',
      opponent: buildFrozenV1Spec(),
      dealSets: cfg.expertV1Hu,
      tag: 'expert_v1_hu',
    },
    ...PROBE_BOT_IDS.map((probeId) => ({
      mode: 'hu_100bb' as BenchmarkMode,
      opponent: { kind: 'probe', id: probeId } as SerializablePolicySpec,
      dealSets: cfg.probeHu,
      tag: probeId,
    })),
  ];

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const reports: BenchmarkReport[] = [];
  const t0 = Date.now();

  try {
    for (const m of matchups) {
      const report = await runParallelBenchmark(
        {
          mode: m.mode,
          candidate: candidateSpec,
          opponent: m.opponent,
          dealSets: m.dealSets,
          seed: `${seed}:${m.tag}`,
          speed: cfg.speed,
        },
        workers,
        pool
      );
      reports.push(report);
    }
  } finally {
    if (pool) await pool.close();
  }

  const totalElapsedMs = Date.now() - t0;
  const leakFlags = summarizeLeakFlags(reports);

  if (jsonOut) {
    console.log(
      JSON.stringify(
        {
          suite,
          speed: cfg.speed,
          workers,
          seed,
          candidateVersion: version,
          paramsSource: source,
          totalElapsedMs,
          leakFlags,
          reports,
        },
        null,
        2
      )
    );
    return;
  }

  console.log(
    `\nTurnRiver Expert Eval Suite [${suite} | speed=${cfg.speed} | workers=${workers} | seed=${seed}]`
  );
  console.log(`Candidate: ${version} (${source})`);
  console.log(`Total elapsed: ${(totalElapsedMs / 1000).toFixed(2)}s\n`);
  console.log(formatTable(reports));

  const huSharp = reports.find((r) => r.mode === 'hu_100bb' && r.opponentId === 'sharp_range_ev');
  if (huSharp) {
    const t = huSharp.telemetry;
    console.log(
      `\nHU vs Sharp Telemetry: VPIP=${t.vpipPct}% | PFR=${t.pfrPct}% | 3B=${t.threeBetPct}% | F3B=${t.foldToThreeBetPct}% | FCBet=${t.flopCbetPct}% | FtoCB=${t.foldToFlopCbetPct}% | WTSD=${t.wtsdPct}% | WSD=${t.wsdPct}%`
    );
    console.log(`EV BB by provenance: ${JSON.stringify(t.evBbByProvenance)}`);
  }

  if (leakFlags.length > 0) {
    console.log('\nLeak / Integrity Flags:');
    for (const f of leakFlags) console.log(`  - ${f}`);
  } else {
    console.log('\nLeak / Integrity Flags: NONE (all gates clean)');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
