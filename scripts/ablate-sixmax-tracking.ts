import fs from 'node:fs';
import path from 'node:path';
import type { BenchmarkReport } from '../src/ai/benchmark';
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

interface AblationSpecInput {
  name: string;
  params: DeepPartialExpertParams;
  huActive?: boolean;
}

interface AblationConfig {
  name: string;
  params: ExpertParams;
  isBase: boolean;
  huActive: boolean;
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
    evBbByProvenance: Partial<Record<PolicyProvenance, number>>;
  }>;
}

interface SharpDeltaSummary {
  dEvBbPer100: number;
  perBlockDEv: number[];
  positiveBlocks: number;
  totalBlocks: number;
  streetProvDeltaBb: Record<string, number>;
}

interface ConfigResult {
  name: string;
  isBase: boolean;
  huActive: boolean;
  sixmaxSharp: PooledMatchupSummary;
  sixmaxSharpVsBase: SharpDeltaSummary;
  sixmaxH2h: PooledMatchupSummary | null;
  huH2h: PooledMatchupSummary | null;
}

const BUILTIN_SPECS: AblationSpecInput[] = [
  { name: 'BASE', params: { sixMaxRangeTracking: false }, huActive: false },
  { name: 'ALL5', params: { sixMaxRangeTracking: true }, huActive: true },
  {
    name: 'F1_exactPot',
    params: { sixMaxRangeTracking: false, rangeTrackingOverrides: { exactPotTracking: true } },
    huActive: true,
  },
  {
    name: 'F2_openerPreflop',
    params: { sixMaxRangeTracking: false, rangeTrackingOverrides: { openerAwarePreflopTracking: true } },
    huActive: false,
  },
  {
    name: 'F3_passiveCheck',
    params: { sixMaxRangeTracking: false, rangeTrackingOverrides: { passiveCheckRetention: true } },
    huActive: true,
  },
  {
    name: 'F4_multiwayTighten',
    params: { sixMaxRangeTracking: false, rangeTrackingOverrides: { multiwayPostflopTightening: true } },
    huActive: false,
  },
  {
    name: 'F5_callSizeRaise',
    params: { sixMaxRangeTracking: false, rangeTrackingOverrides: { callSizeRaiseTightening: true } },
    huActive: true,
  },
];

function parseArg(flag: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return fallback;
}

function parseIntArg(flag: string, fallback: number, min = 1): number {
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

function poolReports(reports: Array<{ block: number; seed: string; report: BenchmarkReport }>): PooledMatchupSummary {
  let totalHands = 0;
  let evWeightedSum = 0;
  let rawWeightedSum = 0;
  let illegalActionCount = 0;
  let chipConservationFailures = 0;
  let maxLatencyP95Ms = 0;
  let elapsedMs = 0;
  const evBbByProvenance: Partial<Record<PolicyProvenance, number>> = {};

  for (const { report } of reports) {
    totalHands += report.totalHands;
    evWeightedSum += report.evBbPer100 * report.totalHands;
    rawWeightedSum += report.bbPer100 * report.totalHands;
    illegalActionCount += report.illegalActionCount;
    chipConservationFailures += report.chipConservationFailures;
    if (report.latencyP95Ms > maxLatencyP95Ms) maxLatencyP95Ms = report.latencyP95Ms;
    elapsedMs += report.elapsedMs;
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
      evBbByProvenance: report.telemetry.evBbByProvenance,
    })),
  };
}

function summarizeSharpDelta(
  cand: PooledMatchupSummary,
  base: PooledMatchupSummary | undefined
): SharpDeltaSummary {
  if (!base || base.blocks.length === 0) {
    return {
      dEvBbPer100: 0,
      perBlockDEv: [],
      positiveBlocks: 0,
      totalBlocks: cand.blocks.length,
      streetProvDeltaBb: {},
    };
  }
  const perBlockDEv: number[] = [];
  let positiveBlocks = 0;
  for (let i = 0; i < cand.blocks.length; i++) {
    const b = base.blocks[i];
    if (!b) continue;
    const d = round4(cand.blocks[i].evBbPer100 - b.evBbPer100);
    perBlockDEv.push(d);
    if (d > 0) positiveBlocks++;
  }

  const allProvs = new Set([
    ...Object.keys(cand.evBbByProvenance),
    ...Object.keys(base.evBbByProvenance),
  ]);
  const streetProvDeltaBb: Record<string, number> = {};
  for (const p of allProvs) {
    const prov = p as PolicyProvenance;
    streetProvDeltaBb[p] = round4(
      (cand.evBbByProvenance[prov] ?? 0) - (base.evBbByProvenance[prov] ?? 0)
    );
  }

  return {
    dEvBbPer100: round4(cand.evBbPer100 - base.evBbPer100),
    perBlockDEv,
    positiveBlocks,
    totalBlocks: perBlockDEv.length,
    streetProvDeltaBb,
  };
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

function loadConfigs(): AblationConfig[] {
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
    const params = isBase
      ? validateAndClampExpertParams({ ...DEFAULT_EXPERT_PARAMS, sixMaxRangeTracking: false })
      : validateAndClampExpertParams({
          sixMaxRangeTracking: s.name === 'ALL5' ? true : false,
          ...s.params,
        });
    return {
      name: s.name,
      params,
      isBase,
      huActive: s.huActive ?? !isBase,
    };
  });
}

function formatSummaryTable(results: readonly ConfigResult[]): string {
  const lines: string[] = [];
  lines.push(
    '| Config | 6M vs Sharp (EV ± CI95) | dEV vs BASE | Blk+ | 6M H2H (EV ± CI95) | HU H2H (EV ± CI95) | dFlop/dTurn/dRiver BB | Ill/Chip | p95ms |'
  );
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of results) {
    const sharpStr = `${fmtSigned(r.sixmaxSharp.evBbPer100)} ± ${r.sixmaxSharp.ci95HalfWidthBbPer100.toFixed(2)}`;
    const dEvStr = r.isBase ? '0.00' : fmtSigned(r.sixmaxSharpVsBase.dEvBbPer100);
    const blkStr = r.isBase
      ? '—'
      : `${r.sixmaxSharpVsBase.positiveBlocks}/${r.sixmaxSharpVsBase.totalBlocks}`;
    const h2h6mStr = r.sixmaxH2h
      ? `${fmtSigned(r.sixmaxH2h.evBbPer100)} ± ${r.sixmaxH2h.ci95HalfWidthBbPer100.toFixed(2)}`
      : '—';
    const h2hHuStr = r.huH2h
      ? `${fmtSigned(r.huH2h.evBbPer100)} ± ${r.huH2h.ci95HalfWidthBbPer100.toFixed(2)}`
      : '—';
    const dFlop = sumMatchingProv(r.sixmaxSharpVsBase.streetProvDeltaBb, 'flop');
    const dTurn = sumMatchingProv(r.sixmaxSharpVsBase.streetProvDeltaBb, 'turn');
    const dRiver = sumMatchingProv(r.sixmaxSharpVsBase.streetProvDeltaBb, 'river');
    const provStr = r.isBase
      ? '—'
      : `${fmtSigned(dFlop, 1)} / ${fmtSigned(dTurn, 1)} / ${fmtSigned(dRiver, 1)}`;
    const ill =
      r.sixmaxSharp.illegalActionCount +
      (r.sixmaxH2h?.illegalActionCount ?? 0) +
      (r.huH2h?.illegalActionCount ?? 0);
    const chip =
      r.sixmaxSharp.chipConservationFailures +
      (r.sixmaxH2h?.chipConservationFailures ?? 0) +
      (r.huH2h?.chipConservationFailures ?? 0);
    const p95 = Math.max(
      r.sixmaxSharp.maxLatencyP95Ms,
      r.sixmaxH2h?.maxLatencyP95Ms ?? 0,
      r.huH2h?.maxLatencyP95Ms ?? 0
    );
    lines.push(
      `| ${r.name} | ${sharpStr} | ${dEvStr} | ${blkStr} | ${h2h6mStr} | ${h2hHuStr} | ${provStr} | ${ill}/${chip} | ${p95.toFixed(1)} |`
    );
  }
  return lines.join('\n');
}

async function main() {
  const stage = parseIntArg('--stage', 1);
  const workers = parseIntArg('--workers', 12);
  const speedRaw = parseArg('--speed', 'normal') ?? 'normal';
  const speed: PolicyContext['speed'] =
    speedRaw === 'instant' || speedRaw === 'fast' ? speedRaw : 'normal';
  const blocks = parseIntArg('--blocks', stage === 2 ? 5 : 3);
  const sixmaxSetsPerBlock = parseIntArg(
    '--sixmax-sets-per-block',
    stage === 2 ? 1000 : 334
  );
  const huSetsPerBlock = parseIntArg(
    '--hu-sets-per-block',
    stage === 2 ? 3000 : 1000
  );
  const seedPrefix = parseArg(
    '--seed-prefix',
    stage === 2 ? 'turnriver-6m-subablate-s2-v1' : 'turnriver-6m-subablate-s1-v1'
  )!;
  const outPath = path.resolve(
    process.cwd(),
    parseArg('--out', `ai-tuning/runs/sixmax-ablation/stage${stage}.json`)!
  );

  const configs = loadConfigs();
  const basePolicySpec: SerializablePolicySpec = {
    kind: 'expert',
    id: 'expert_v1_0_1_base',
    version: 'expert-v1.0.1',
    params: validateAndClampExpertParams({ ...DEFAULT_EXPERT_PARAMS, sixMaxRangeTracking: false }),
  };
  const sharpSpec: SerializablePolicySpec = { kind: 'sharp' };

  console.log(
    `[ablate-sixmax-tracking] stage=${stage} workers=${workers} speed=${speed} blocks=${blocks} 6mSets/blk=${sixmaxSetsPerBlock} huSets/blk=${huSetsPerBlock} configs=${configs.map((c) => c.name).join(',')}`
  );
  console.log(`[ablate-sixmax-tracking] seedPrefix=${seedPrefix} out=${outPath}`);

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const tStart = Date.now();
  const sharpByConfig = new Map<string, Array<{ block: number; seed: string; report: BenchmarkReport }>>();
  const h2h6mByConfig = new Map<string, Array<{ block: number; seed: string; report: BenchmarkReport }>>();
  const h2hHuByConfig = new Map<string, Array<{ block: number; seed: string; report: BenchmarkReport }>>();

  let timing6mSharpMs = 0;
  let timing6mSharpHands = 0;
  let timing6mH2hMs = 0;
  let timing6mH2hHands = 0;
  let timingHuH2hMs = 0;
  let timingHuH2hHands = 0;

  try {
    for (const cfg of configs) {
      const candSpec: SerializablePolicySpec = {
        kind: 'expert',
        id: `exp_${cfg.name}`,
        version: `${EXPERT_POLICY_VERSION}+${cfg.name}`,
        params: cfg.params,
      };
      const sharpReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];
      const h2h6mReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];
      const h2hHuReports: Array<{ block: number; seed: string; report: BenchmarkReport }> = [];

      for (let b = 0; b < blocks; b++) {
        const sSharp = `${seedPrefix}:b${b}:6m_sharp`;
        const rSharp = await runParallelBenchmark(
          {
            mode: 'sixmax_100bb',
            candidate: candSpec,
            opponent: sharpSpec,
            dealSets: sixmaxSetsPerBlock,
            seed: sSharp,
            speed,
          },
          workers,
          pool
        );
        sharpReports.push({ block: b, seed: sSharp, report: rSharp });
        timing6mSharpMs += rSharp.elapsedMs;
        timing6mSharpHands += rSharp.totalHands;
        console.log(
          `  [${cfg.name}] b${b} 6m_sharp: ${rSharp.totalHands}h EV=${fmtSigned(rSharp.evBbPer100)}±${rSharp.evCi95HalfWidthBbPer100.toFixed(1)} (${(rSharp.elapsedMs / 1000).toFixed(2)}s)`
        );

        if (!cfg.isBase) {
          const sH2h6m = `${seedPrefix}:b${b}:6m_h2h`;
          const rH2h6m = await runParallelBenchmark(
            {
              mode: 'sixmax_100bb',
              candidate: candSpec,
              opponent: basePolicySpec,
              dealSets: sixmaxSetsPerBlock,
              seed: sH2h6m,
              speed,
            },
            workers,
            pool
          );
          h2h6mReports.push({ block: b, seed: sH2h6m, report: rH2h6m });
          timing6mH2hMs += rH2h6m.elapsedMs;
          timing6mH2hHands += rH2h6m.totalHands;
          console.log(
            `  [${cfg.name}] b${b} 6m_h2h:   ${rH2h6m.totalHands}h EV=${fmtSigned(rH2h6m.evBbPer100)}±${rH2h6m.evCi95HalfWidthBbPer100.toFixed(1)} (${(rH2h6m.elapsedMs / 1000).toFixed(2)}s)`
          );
        }

        if (cfg.huActive) {
          const sH2hHu = `${seedPrefix}:b${b}:hu_h2h`;
          const rH2hHu = await runParallelBenchmark(
            {
              mode: 'hu_100bb',
              candidate: candSpec,
              opponent: basePolicySpec,
              dealSets: huSetsPerBlock,
              seed: sH2hHu,
              speed,
            },
            workers,
            pool
          );
          h2hHuReports.push({ block: b, seed: sH2hHu, report: rH2hHu });
          timingHuH2hMs += rH2hHu.elapsedMs;
          timingHuH2hHands += rH2hHu.totalHands;
          console.log(
            `  [${cfg.name}] b${b} hu_h2h:   ${rH2hHu.totalHands}h EV=${fmtSigned(rH2hHu.evBbPer100)}±${rH2hHu.evCi95HalfWidthBbPer100.toFixed(1)} (${(rH2hHu.elapsedMs / 1000).toFixed(2)}s)`
          );
        }
      }

      sharpByConfig.set(cfg.name, sharpReports);
      if (h2h6mReports.length > 0) h2h6mByConfig.set(cfg.name, h2h6mReports);
      if (h2hHuReports.length > 0) h2hHuByConfig.set(cfg.name, h2hHuReports);
    }
  } finally {
    if (pool) await pool.close();
  }

  const pooledSharpBase = sharpByConfig.has('BASE')
    ? poolReports(sharpByConfig.get('BASE')!)
    : undefined;

  const results: ConfigResult[] = configs.map((cfg) => {
    const sixmaxSharp = poolReports(sharpByConfig.get(cfg.name)!);
    const sixmaxH2h = h2h6mByConfig.has(cfg.name)
      ? poolReports(h2h6mByConfig.get(cfg.name)!)
      : null;
    const huH2h = h2hHuByConfig.has(cfg.name)
      ? poolReports(h2hHuByConfig.get(cfg.name)!)
      : null;
    return {
      name: cfg.name,
      isBase: cfg.isBase,
      huActive: cfg.huActive,
      sixmaxSharp,
      sixmaxSharpVsBase: summarizeSharpDelta(sixmaxSharp, pooledSharpBase),
      sixmaxH2h,
      huH2h,
    };
  });

  const totalElapsedMs = Date.now() - tStart;
  const throughput = {
    sixmaxSharpHandsPerSec:
      timing6mSharpMs > 0 ? round4(timing6mSharpHands / (timing6mSharpMs / 1000)) : 0,
    sixmaxH2hHandsPerSec:
      timing6mH2hMs > 0 ? round4(timing6mH2hHands / (timing6mH2hMs / 1000)) : 0,
    huH2hHandsPerSec:
      timingHuH2hMs > 0 ? round4(timingHuH2hHands / (timingHuH2hMs / 1000)) : 0,
  };

  const payload = {
    stage,
    timestamp: new Date().toISOString(),
    baseVersion: 'expert-v1.0.1',
    workers,
    speed,
    blocks,
    sixmaxSetsPerBlock,
    huSetsPerBlock,
    seedPrefix,
    totalElapsedMs,
    throughput,
    results,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  console.log(`\nDone in ${(totalElapsedMs / 1000).toFixed(2)}s`);
  console.log(
    `Throughput: 6m_sharp=${throughput.sixmaxSharpHandsPerSec.toFixed(1)} h/s | 6m_h2h=${throughput.sixmaxH2hHandsPerSec.toFixed(1)} h/s | hu_h2h=${throughput.huH2hHandsPerSec.toFixed(1)} h/s\n`
  );
  console.log(formatSummaryTable(results));
  console.log(`\nSaved JSON -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
