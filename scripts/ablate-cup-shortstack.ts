import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BenchmarkReport } from '../src/ai/benchmark';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type ExpertParams,
} from '../src/ai/expertParams';
import { EXPERT_POLICY_VERSION } from '../src/ai/expertPolicy';
import {
  BenchmarkWorkerPool,
  runParallelBenchmark,
  type SerializablePolicySpec,
} from './lib/parallelBench';

interface VariantSpec {
  readonly id: string;
  readonly overrides: Partial<ExpertParams>;
}

const VARIANTS: readonly VariantSpec[] = [
  {
    id: 'V1_0_3_BASE',
    overrides: {
      dynamicTableSize: false,
      shortStackPreflopEngine: false,
    },
  },
  {
    id: 'DYNAMIC_ONLY',
    overrides: {
      dynamicTableSize: true,
      shortStackPreflopEngine: false,
    },
  },
  {
    id: 'SHORT_ONLY',
    overrides: {
      dynamicTableSize: false,
      shortStackPreflopEngine: true,
    },
  },
  {
    id: 'BOTH',
    overrides: {
      dynamicTableSize: true,
      shortStackPreflopEngine: true,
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

function buildSpec(variant: VariantSpec): SerializablePolicySpec {
  return {
    kind: 'expert',
    id: `cup_ablate_${variant.id.toLowerCase()}`,
    version: `${EXPERT_POLICY_VERSION}-${variant.id}`,
    params: validateAndClampExpertParams({
      ...cloneExpertParams(DEFAULT_EXPERT_PARAMS),
      ...variant.overrides,
    }),
  };
}

function fmtCup(r: BenchmarkReport): string {
  const beat = r.statisticallyBeatsOpponent ? 'YES' : 'no';
  return `${r.cupWinRatePct?.toFixed(1)}%±${r.cupWinRateCi95Pct?.toFixed(1)}% (pl ${r.avgFinishPlace?.toFixed(2)}, beat=${beat}, p95=${r.latencyP95Ms.toFixed(1)}ms, ${r.illegalActionCount}/${r.chipConservationFailures})`;
}

async function main() {
  const isHoldout = process.argv.includes('--holdout');
  const workersRaw = Number(parseArg('--workers', String(Math.max(1, os.cpus().length - 1))));
  const workers = Number.isFinite(workersRaw) && workersRaw >= 1 ? Math.floor(workersRaw) : 1;
  const seed = parseArg(
    '--seed',
    isHoldout ? 'turnriver-cup-holdout-v2' : 'turnriver-cup-ablate-dev-v1'
  )!;
  const setsRaw = Number(parseArg('--sets', isHoldout ? '400' : '100'));
  const holdoutSets = Number.isFinite(setsRaw) && setsRaw >= 1 ? Math.floor(setsRaw) : 400;
  const outDir = path.resolve(process.cwd(), 'ai-tuning', 'runs', 'cup-ablation');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, isHoldout ? 'stage2-holdout.json' : 'stage1-dev.json');

  const v103Spec: SerializablePolicySpec = {
    kind: 'expert',
    id: 'expert_v1_0_3_ref',
    version: EXPERT_POLICY_VERSION,
    params: validateAndClampExpertParams({
      ...cloneExpertParams(DEFAULT_EXPERT_PARAMS),
      dynamicTableSize: false,
      shortStackPreflopEngine: false,
    }),
  };

  const selectedVariants = isHoldout
    ? VARIANTS.filter((v) => v.id === 'V1_0_3_BASE' || v.id === 'BOTH')
    : VARIANTS;
  const cupSharpSets = isHoldout ? holdoutSets : 100;
  const cupV103Sets = isHoldout ? holdoutSets : 100;
  const cupBaselineSets = isHoldout ? 0 : 50;

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const t0 = Date.now();
  const results: Record<string, Record<string, BenchmarkReport>> = {};

  try {
    console.log(
      `\nTurnRiver Cup Short-Stack Ablation [${isHoldout ? 'STAGE 2 HOLDOUT' : 'STAGE 1 DEV'} | seed=${seed} | workers=${workers}]`
    );

    for (const variant of selectedVariants) {
      const candSpec = buildSpec(variant);
      results[variant.id] = {};
      console.log(`\n=== ${variant.id} ===`);

      const vsSharp = await runParallelBenchmark(
        {
          mode: 'cup_3seat',
          candidate: candSpec,
          opponent: { kind: 'sharp' },
          dealSets: cupSharpSets,
          seed: `${seed}:sharp`,
          speed: 'normal',
        },
        workers,
        pool
      );
      results[variant.id].cupVsSharp = vsSharp;
      console.log(`  Cup vs Sharp (${vsSharp.totalTournaments}t): ${fmtCup(vsSharp)}`);

      const vsV103 = await runParallelBenchmark(
        {
          mode: 'cup_3seat',
          candidate: candSpec,
          opponent: v103Spec,
          dealSets: cupV103Sets,
          seed: `${seed}:v103`,
          speed: 'normal',
        },
        workers,
        pool
      );
      results[variant.id].cupVsV103 = vsV103;
      console.log(`  Cup vs v1.0.3 (${vsV103.totalTournaments}t): ${fmtCup(vsV103)}`);

      if (cupBaselineSets > 0) {
        const vsBase = await runParallelBenchmark(
          {
            mode: 'cup_3seat',
            candidate: candSpec,
            opponent: { kind: 'baseline', difficulty: 'balanced' },
            dealSets: cupBaselineSets,
            seed: `${seed}:baseline`,
            speed: 'normal',
          },
          workers,
          pool
        );
        results[variant.id].cupVsBaseline = vsBase;
        console.log(`  Cup vs Baseline (${vsBase.totalTournaments}t): ${fmtCup(vsBase)}`);
      }
    }

    if (!isHoldout) {
      console.log('\n=== 100BB Cash Parity Check (V1_0_3_BASE vs BOTH) ===');
      const baseSpec = buildSpec(VARIANTS[0]);
      const bothSpec = buildSpec(VARIANTS[3]);
      for (const mode of ['hu_100bb', 'sixmax_100bb'] as const) {
        const sets = mode === 'hu_100bb' ? 120 : 40;
        const rBase = await runParallelBenchmark(
          {
            mode,
            candidate: baseSpec,
            opponent: { kind: 'sharp' },
            dealSets: sets,
            seed: `${seed}:parity:${mode}`,
            speed: 'instant',
          },
          workers,
          pool
        );
        const rBoth = await runParallelBenchmark(
          {
            mode,
            candidate: bothSpec,
            opponent: { kind: 'sharp' },
            dealSets: sets,
            seed: `${seed}:parity:${mode}`,
            speed: 'instant',
          },
          workers,
          pool
        );
        const diff = Math.abs(rBoth.evBbPer100 - rBase.evBbPer100);
        console.log(
          `  ${mode}: BASE=${rBase.evBbPer100.toFixed(2)} BOTH=${rBoth.evBbPer100.toFixed(2)} |diff|=${diff.toFixed(2)} BB/100`
        );
        results.parity ??= {};
        results.parity[`${mode}_base`] = rBase;
        results.parity[`${mode}_both`] = rBoth;
      }
    }
  } finally {
    if (pool) await pool.close();
  }

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        stage: isHoldout ? 'holdout' : 'dev',
        seed,
        workers,
        elapsedSec: Number(elapsedSec),
        results,
      },
      null,
      2
    )
  );
  console.log(`\nSaved ${outFile} (${elapsedSec}s)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
