import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { BenchmarkReport } from '../src/ai/benchmark';
import {
  cloneExpertParams,
  DEFAULT_EXPERT_PARAMS,
  validateAndClampExpertParams,
  type DeepPartialExpertParams,
  type ExpertParams,
} from '../src/ai/expertParams';
import { EXPERT_POLICY_VERSION } from '../src/ai/expertPolicy';
import { ALL_COMBOS } from '../src/ai/rangeTracker';
import { solveRiverSubgameDCFR } from '../src/ai/riverDcfrSolver';
import type { PolicyContext, PolicyProvenance } from '../src/ai/types';
import { parseCardCodes } from '../src/domain/cards';
import {
  BenchmarkWorkerPool,
  runParallelBenchmark,
  type SerializablePolicySpec,
} from './lib/parallelBench';

interface VariantSpec {
  readonly id: string;
  readonly overrides: DeepPartialExpertParams;
  readonly runCupInStage1?: boolean;
}

const STAGE1_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: { nativeMultiwayPostflop: true },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_B20',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.2 },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_B25',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.25 },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_B35',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: { subsetBetEv: true, defenseBurden: 0.35 },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_OPP_B25',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.25,
        oppCalibratedDefense: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_OPP_B35',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.35,
        oppCalibratedDefense: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_CORE_NOBEHIND_B25',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.25,
        oppCalibratedDefense: true,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_CORE_NOBEHIND_B35',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.35,
        oppCalibratedDefense: true,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_DISC_B20',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW2_SUBSET_DISC_B25',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        subsetBetEv: true,
        defenseBurden: 0.25,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
];

const STAGE1_V4_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: { nativeMultiwayPostflop: true },
    runCupInStage1: true,
  },
  {
    id: 'RT_SIZE',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: { sizingAwareBetTracking: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'RT_CAP',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: { multiStreetCheckAndPreflopCap: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'RT_BOTH',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: {
        sizingAwareBetTracking: true,
        multiStreetCheckAndPreflopCap: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW_SYMM',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW_DCFR',
    overrides: {
      nativeMultiwayPostflop: true,
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
        turnMultiwayDcfr: true,
        riverMultiwayDcfr: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'FULL_V3',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: {
        sizingAwareBetTracking: true,
        multiStreetCheckAndPreflopCap: true,
      },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'FULL_V3_DCFR',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: {
        sizingAwareBetTracking: true,
        multiStreetCheckAndPreflopCap: true,
      },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
        turnMultiwayDcfr: true,
        riverMultiwayDcfr: true,
      },
    },
    runCupInStage1: true,
  },
];

const STAGE1_V5_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: { nativeMultiwayPostflop: true },
    runCupInStage1: true,
  },
  {
    id: 'RT_SIZE',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: { sizingAwareBetTracking: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'RT_SIZE_MW_SYMM',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: { sizingAwareBetTracking: true },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'RT_SIZE_FLOOR_MW_SYMM',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: {
        sizingAwareBetTracking: true,
        sizingAwareBigBetFloor: true,
      },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        symmetricStratifiedMw: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'RT_SIZE_MW2_B20',
    overrides: {
      nativeMultiwayPostflop: true,
      rangeTrackingOverrides: { sizingAwareBetTracking: true },
      multiwayOverrides: {
        useSharedRangeTracker: true,
        subsetBetEv: true,
        defenseBurden: 0.2,
        mwSizingAndDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
];

const STAGE1_V6_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: {},
    runCupInStage1: true,
  },
  {
    id: 'PF_OPENER',
    overrides: {
      sixMaxPreflopOverrides: { openerAwareDefense: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_SQUEEZE',
    overrides: {
      sixMaxPreflopOverrides: { squeezeAndMwDefend: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_LIMP',
    overrides: {
      sixMaxPreflopOverrides: { limpIsolation: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_3BET',
    overrides: {
      sixMaxPreflopOverrides: { coldAndPosition3BetDefense: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_ALL',
    overrides: {
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: true,
        limpIsolation: true,
        coldAndPosition3BetDefense: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'MW_BEHIND',
    overrides: {
      multiwayOverrides: { behindCallDecomp: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_ALL_MW_BEHIND',
    overrides: {
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: true,
        limpIsolation: true,
        coldAndPosition3BetDefense: true,
      },
      multiwayOverrides: { behindCallDecomp: true },
    },
    runCupInStage1: true,
  },
];

const STAGE1_V7_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: {},
    runCupInStage1: true,
  },
  {
    id: 'PF_COLD3B',
    overrides: {
      sixMaxPreflopOverrides: { coldVs3BetFix: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_SQZ_COLD3B',
    overrides: {
      sixMaxPreflopOverrides: {
        squeezeAndMwDefend: true,
        coldVs3BetFix: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_OP_SQZ_COLD3B',
    overrides: {
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: true,
        coldVs3BetFix: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_V2_FIXED',
    overrides: {
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: true,
        limpIsolation: true,
        coldAndPosition3BetDefense: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF_V2_FIXED_MWB',
    overrides: {
      sixMaxPreflopOverrides: {
        openerAwareDefense: true,
        squeezeAndMwDefend: true,
        limpIsolation: true,
        coldAndPosition3BetDefense: true,
      },
      multiwayOverrides: { behindCallDecomp: true },
    },
    runCupInStage1: true,
  },
];

const STAGE1_V9_VARIANTS: readonly VariantSpec[] = [
  {
    id: 'BASE',
    overrides: {},
    runCupInStage1: true,
  },
  {
    id: 'PF6_ALLIN_FIX',
    overrides: {
      sixMaxPostflopOverrides: { flopAllInAndDonkFix: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_FLOP_RAISE',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopRaiseDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_FLOP_CBET',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_FLOP_FULL',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopRaiseDiscipline: true,
        flopCbetDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_FLOP_DCFR',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopRaiseDiscipline: true,
        flopCbetDiscipline: true,
        flopComboDcfr: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_TURN',
    overrides: {
      sixMaxPostflopOverrides: { turnRaiseAndAllInDiscipline: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_TURN_PREBET',
    overrides: {
      sixMaxPostflopOverrides: {
        turnRaiseAndAllInDiscipline: true,
        turnSolveFromPreBetRootSixMax: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_MW',
    overrides: {
      sixMaxPostflopOverrides: { mwAntiDonkAndRaiseDiscipline: true },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_MW',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_MW_R2',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        flopRaiseSize28AndReraiseDisc: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_MW_R2_DEF',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        flopRaiseSize28AndReraiseDisc: true,
        flopOopSmallCbetDefend: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_MW_SPR',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        sprGuardCbetAndMw: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_V2_MW',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        sprGuardCbetAndMw: true,
        flopCbetKeepDryBluffs: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_V2_MW_R2',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        sprGuardCbetAndMw: true,
        flopCbetKeepDryBluffs: true,
        flopRaiseSize28AndReraiseDisc: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_CBET_V2_MW_R2_DEF',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopCbetDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
        sprGuardCbetAndMw: true,
        flopCbetKeepDryBluffs: true,
        flopRaiseSize28AndReraiseDisc: true,
        flopOopSmallCbetDefend: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_ALL_NODCFR',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopRaiseDiscipline: true,
        flopCbetDiscipline: true,
        turnRaiseAndAllInDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
  {
    id: 'PF6_ALL_DCFR',
    overrides: {
      sixMaxPostflopOverrides: {
        flopAllInAndDonkFix: true,
        flopRaiseDiscipline: true,
        flopCbetDiscipline: true,
        flopComboDcfr: true,
        turnRaiseAndAllInDiscipline: true,
        mwAntiDonkAndRaiseDiscipline: true,
      },
    },
    runCupInStage1: true,
  },
];

function getStage1Variants(): readonly VariantSpec[] {
  const suite = parseArg('--suite', 'v3');
  if (suite === 'v9') return STAGE1_V9_VARIANTS;
  if (suite === 'v7') return STAGE1_V7_VARIANTS;
  if (suite === 'v6') return STAGE1_V6_VARIANTS;
  if (suite === 'v5') return STAGE1_V5_VARIANTS;
  if (suite === 'v4') return STAGE1_V4_VARIANTS;
  return STAGE1_VARIANTS;
}

function resolveBaselineSpec(): {
  spec: Extract<SerializablePolicySpec, { kind: 'expert' }>;
  label: string;
  baseOverrides: DeepPartialExpertParams;
} {
  const explicit = parseArg('--baseline');
  const suite = parseArg('--suite', 'v3');
  const useV106 =
    explicit === 'v1.0.6' ||
    (!explicit && (suite === 'v6' || suite === 'v7' || suite === 'v8' || suite === 'v9'));
  if (useV106) {
    const baseOverrides: DeepPartialExpertParams = {
      nativeMultiwayPostflop: true,
      sizingAwareBetTracking: true,
      multiwayPostflopV2: true,
    };
    return {
      spec: makeExpertSpec('expert_v1_0_6_base', 'expert-v1.0.6', baseOverrides),
      label: 'expert-v1.0.6',
      baseOverrides,
    };
  }
  const baseOverrides: DeepPartialExpertParams = {
    nativeMultiwayPostflop: true,
    sizingAwareBetTracking: false,
    multiwayPostflopV2: false,
  };
  return {
    spec: makeExpertSpec('expert_v1_0_5_base', 'expert-v1.0.5', baseOverrides),
    label: 'expert-v1.0.5',
    baseOverrides,
  };
}

function poolCashReports(reports: readonly BenchmarkReport[]) {
  const base = poolBlockReports(reports);
  let flopCbetSum = 0;
  let foldToFlopCbetSum = 0;
  let wsdSum = 0;
  let wtsdSum = 0;
  for (const r of reports) {
    flopCbetSum += r.telemetry.flopCbetPct * r.totalHands;
    foldToFlopCbetSum += r.telemetry.foldToFlopCbetPct * r.totalHands;
    wsdSum += r.telemetry.wsdPct * r.totalHands;
    wtsdSum += r.telemetry.wtsdPct * r.totalHands;
  }
  const n = base.totalHands || 1;
  return {
    ...base,
    flopCbetPct: round2(flopCbetSum / n),
    foldToFlopCbetPct: round2(foldToFlopCbetSum / n),
    wsdPct: round2(wsdSum / n),
    wtsdPct: round2(wtsdSum / n),
    rawSeedEvs: reports.map((r) => round2(r.bbPer100)),
    positiveRawBlocks: reports.filter((r) => r.bbPer100 > 0).length,
  };
}

function poolCupReports(reports: readonly BenchmarkReport[]) {
  let totalTournaments = 0;
  let wins = 0;
  let finishPlaceSum = 0;
  let maxP95Ms = 0;
  let illegalActionCount = 0;
  let chipConservationFailures = 0;
  let mwFallbackCount = 0;
  let mwNativeCount = 0;

  for (const r of reports) {
    const t = r.totalTournaments ?? 0;
    totalTournaments += t;
    wins += Math.round(((r.cupWinRatePct ?? 0) / 100) * t);
    finishPlaceSum += (r.avgFinishPlace ?? 0) * t;
    if (r.latencyP95Ms > maxP95Ms) maxP95Ms = r.latencyP95Ms;
    illegalActionCount += r.illegalActionCount;
    chipConservationFailures += r.chipConservationFailures;
    mwFallbackCount += r.provenanceCounts.sharp_multiway_fallback ?? 0;
    mwNativeCount += r.provenanceCounts.multiway_native_ev ?? 0;
  }

  const p = totalTournaments > 0 ? wins / totalTournaments : 0;
  const cupWinRatePct = round2(p * 100);
  const cupWinRateCi95Pct =
    totalTournaments > 0 ? round2(1.96 * Math.sqrt((p * (1 - p)) / totalTournaments) * 100) : 0;
  const avgFinishPlace = totalTournaments > 0 ? round2(finishPlaceSum / totalTournaments) : 0;

  return {
    totalTournaments,
    wins,
    cupWinRatePct,
    cupWinRateCi95Pct,
    avgFinishPlace,
    seedWinRates: reports.map((r) => round2(r.cupWinRatePct ?? 0)),
    maxP95Ms: round2(maxP95Ms),
    illegalActionCount,
    chipConservationFailures,
    mwFallbackCount,
    mwNativeCount,
  };
}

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
  return Number.isFinite(n) ? Math.max(min, Math.floor(n)) : fallback;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function fmtSigned(v: number, digits = 2): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
}

function makeExpertSpec(
  id: string,
  version: string,
  overrides: DeepPartialExpertParams
): Extract<SerializablePolicySpec, { kind: 'expert' }> {
  const base = cloneExpertParams(DEFAULT_EXPERT_PARAMS);
  const params: ExpertParams = validateAndClampExpertParams({
    ...base,
    ...overrides,
    rangeTrackingOverrides: overrides.rangeTrackingOverrides,
    multiwayOverrides: overrides.multiwayOverrides,
    sixMaxPreflopOverrides: overrides.sixMaxPreflopOverrides,
    sixMaxPostflopOverrides: overrides.sixMaxPostflopOverrides,
  });
  return { kind: 'expert', id, version, params };
}

function buildRangeSlice(board: readonly number[], minStrength: number, maxCombos: number) {
  const bSet = new Set(board);
  return ALL_COMBOS.filter(
    (c) => !bSet.has(c.c0) && !bSet.has(c.c1) && c.preflopStrength >= minStrength
  )
    .slice(0, maxCombos)
    .map((c) => ({ cards: [c.c0, c.c1] as const, weight: 1 }));
}

function runRiverDcfrGate(): { maxExploitabilityPctPot: number; spots: Record<string, number> } {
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
  const out: Record<string, number> = {};
  let maxExpl = 0;
  for (const s of spots) {
    const solved = solveRiverSubgameDCFR({
      boardCodes: s.board,
      potBb: s.potBb,
      effectiveStackBb: s.stackBb,
      facingBetBb: s.facingBetBb,
      rootPlayer: s.rootPlayer,
      oopRange: buildRangeSlice(s.board, 0.58, 48),
      ipRange: buildRangeSlice(s.board, 0.52, 48),
      betFractions: [0.5, 1.0],
      maxIterations: 150,
      timeBudgetMs: 220,
    });
    out[s.name] = round2(solved.exploitabilityPctPot);
    if (solved.exploitabilityPctPot > maxExpl) maxExpl = solved.exploitabilityPctPot;
  }
  return { maxExploitabilityPctPot: round2(maxExpl), spots: out };
}

function poolBlockReports(reports: readonly BenchmarkReport[]) {
  let totalHands = 0;
  let evSum = 0;
  let rawSum = 0;
  let illegalActionCount = 0;
  let chipConservationFailures = 0;
  let maxP95Ms = 0;
  let mwFallbackCount = 0;
  let mwNativeCount = 0;
  const evBbByProvenance: Partial<Record<PolicyProvenance, number>> = {};

  for (const r of reports) {
    totalHands += r.totalHands;
    evSum += r.evBbPer100 * r.totalHands;
    rawSum += r.bbPer100 * r.totalHands;
    illegalActionCount += r.illegalActionCount;
    chipConservationFailures += r.chipConservationFailures;
    if (r.latencyP95Ms > maxP95Ms) maxP95Ms = r.latencyP95Ms;
    mwFallbackCount += r.provenanceCounts.sharp_multiway_fallback ?? 0;
    mwNativeCount += r.provenanceCounts.multiway_native_ev ?? 0;
    for (const [k, v] of Object.entries(r.telemetry.evBbByProvenance)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const p = k as PolicyProvenance;
        evBbByProvenance[p] = round2((evBbByProvenance[p] ?? 0) + v);
      }
    }
  }

  let evVar = 0;
  let rawVar = 0;
  if (totalHands > 0) {
    for (const r of reports) {
      const w = r.totalHands / totalHands;
      evVar += (w * r.evCi95HalfWidthBbPer100) ** 2;
      rawVar += (w * r.ci95HalfWidthBbPer100) ** 2;
    }
  }
  const evBbPer100 = totalHands > 0 ? round2(evSum / totalHands) : 0;
  const evCi95 = round2(Math.sqrt(evVar));
  const rawBbPer100 = totalHands > 0 ? round2(rawSum / totalHands) : 0;
  const rawCi95 = round2(Math.sqrt(rawVar));
  const positiveBlocks = reports.filter((r) => r.evBbPer100 > 0).length;

  return {
    totalHands,
    evBbPer100,
    evCi95,
    lcbBbPer100: round2(evBbPer100 - evCi95),
    rawBbPer100,
    rawCi95,
    positiveBlocks,
    totalBlocks: reports.length,
    blockEvs: reports.map((r) => round2(r.evBbPer100)),
    illegalActionCount,
    chipConservationFailures,
    maxP95Ms: round2(maxP95Ms),
    mwFallbackCount,
    mwNativeCount,
    evBbByProvenance,
  };
}

async function runStage1(workers: number, speed: PolicyContext['speed'], seed: string, outFile: string) {
  const sharpSets = parseIntArg('--sixmax-sharp-sets', 200);
  const h2hSets = parseIntArg('--sixmax-h2h-sets', 400);
  const cupSets = parseIntArg('--cup-sets', 100);
  const cupAll = process.argv.includes('--cup-all');

  const filterRaw = parseArg('--variants');
  const wanted = filterRaw ? new Set(filterRaw.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const allVariants = getStage1Variants();
  const variants = wanted ? allVariants.filter((v) => wanted.has(v.id)) : allVariants;

  const { spec: baseSpec, label: baseLabel, baseOverrides } = resolveBaselineSpec();
  const baseFlags = {
    sizingAwareBetTracking: Boolean(baseSpec.params?.sizingAwareBetTracking),
    multiwayPostflopV2: Boolean(baseSpec.params?.multiwayPostflopV2),
  };
  const sharpSpec: SerializablePolicySpec = { kind: 'sharp' };

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const t0 = Date.now();
  const results: Record<string, {
    sixmaxVsSharp: BenchmarkReport;
    sixmaxH2hVsBase: BenchmarkReport | null;
    cupVsSharp: BenchmarkReport | null;
    cupVsBase: BenchmarkReport | null;
  }> = {};

  try {
    console.log(
      `\n[ablate-multiway-postflop] STAGE 1 DEV | suite=${parseArg('--suite', 'v3')} | base=${baseLabel} (sizingAware=${baseFlags.sizingAwareBetTracking}, mwV2=${baseFlags.multiwayPostflopV2}) | workers=${workers} | speed=${speed} | seed=${seed} | 6mSharp=${sharpSets} | 6mH2H=${h2hSets} | cup=${cupSets}`
    );
    for (const v of variants) {
      const candSpec = makeExpertSpec(`mw_${v.id.toLowerCase()}`, `${EXPERT_POLICY_VERSION}+${v.id}`, {
        ...baseOverrides,
        ...v.overrides,
      });
      console.log(`\n=== ${v.id} ===`);

      const sixmaxVsSharp = await runParallelBenchmark(
        {
          mode: 'sixmax_100bb',
          candidate: candSpec,
          opponent: sharpSpec,
          dealSets: sharpSets,
          seed: `${seed}:6m_sharp`,
          speed,
        },
        workers,
        pool
      );
      const mwProv = sixmaxVsSharp.telemetry.evBbByProvenance;
      console.log(
        `  6M vs Sharp (${sixmaxVsSharp.totalHands}h): EV=${fmtSigned(sixmaxVsSharp.evBbPer100)}±${sixmaxVsSharp.evCi95HalfWidthBbPer100.toFixed(1)} | fb=${(sixmaxVsSharp.fallbackRate * 100).toFixed(1)}% | mwNat=${sixmaxVsSharp.provenanceCounts.multiway_native_ev ?? 0} mwFb=${sixmaxVsSharp.provenanceCounts.sharp_multiway_fallback ?? 0} | p95=${sixmaxVsSharp.latencyP95Ms.toFixed(1)}ms | ill/chip=${sixmaxVsSharp.illegalActionCount}/${sixmaxVsSharp.chipConservationFailures}`
      );
      console.log(`    EV by prov: ${JSON.stringify(mwProv)}`);

      let sixmaxH2hVsBase: BenchmarkReport | null = null;
      if (v.id !== 'BASE') {
        sixmaxH2hVsBase = await runParallelBenchmark(
          {
            mode: 'sixmax_100bb',
            candidate: candSpec,
            opponent: baseSpec,
            dealSets: h2hSets,
            seed: `${seed}:6m_h2h`,
            speed,
            freezeClock: true,
          },
          workers,
          pool
        );
        console.log(
          `  6M H2H vs ${baseLabel} (${sixmaxH2hVsBase.totalHands}h, clock frozen): EV=${fmtSigned(sixmaxH2hVsBase.evBbPer100)}±${sixmaxH2hVsBase.evCi95HalfWidthBbPer100.toFixed(1)} | raw=${fmtSigned(sixmaxH2hVsBase.bbPer100)}±${sixmaxH2hVsBase.ci95HalfWidthBbPer100.toFixed(1)} | p95=${sixmaxH2hVsBase.latencyP95Ms.toFixed(1)}ms | ill/chip=${sixmaxH2hVsBase.illegalActionCount}/${sixmaxH2hVsBase.chipConservationFailures}`
        );
      }

      let cupVsSharp: BenchmarkReport | null = null;
      let cupVsBase: BenchmarkReport | null = null;
      if (v.runCupInStage1 || cupAll) {
        cupVsSharp = await runParallelBenchmark(
          {
            mode: 'cup_3seat',
            candidate: candSpec,
            opponent: sharpSpec,
            dealSets: cupSets,
            seed: `${seed}:cup_sharp`,
            speed,
          },
          workers,
          pool
        );
        console.log(
          `  Cup vs Sharp (${cupVsSharp.totalTournaments}t): ${cupVsSharp.cupWinRatePct?.toFixed(1)}%±${cupVsSharp.cupWinRateCi95Pct?.toFixed(1)}% (pl ${cupVsSharp.avgFinishPlace?.toFixed(2)}) | p95=${cupVsSharp.latencyP95Ms.toFixed(1)}ms | ${cupVsSharp.illegalActionCount}/${cupVsSharp.chipConservationFailures}`
        );
        if (v.id !== 'BASE') {
          cupVsBase = await runParallelBenchmark(
            {
              mode: 'cup_3seat',
              candidate: candSpec,
              opponent: baseSpec,
              dealSets: cupSets,
              seed: `${seed}:cup_h2h`,
              speed,
            },
            workers,
            pool
          );
          console.log(
            `  Cup vs ${baseLabel} (${cupVsBase.totalTournaments}t): ${cupVsBase.cupWinRatePct?.toFixed(1)}%±${cupVsBase.cupWinRateCi95Pct?.toFixed(1)}% (pl ${cupVsBase.avgFinishPlace?.toFixed(2)}) | p95=${cupVsBase.latencyP95Ms.toFixed(1)}ms | ${cupVsBase.illegalActionCount}/${cupVsBase.chipConservationFailures}`
          );
        }
      }

      results[v.id] = { sixmaxVsSharp, sixmaxH2hVsBase, cupVsSharp, cupVsBase };
    }
  } finally {
    if (pool) await pool.close();
  }

  const baseSharpEv = results.BASE?.sixmaxVsSharp.evBbPer100 ?? 0;
  console.log(`\n| Variant | 6M vs Sharp (EV ± CI95) | dSharp | 6M H2H vs ${baseLabel} | fb% | p95ms | Ill/Chip |`);
  console.log('|---|---:|---:|---:|---:|---:|---:|');
  for (const v of variants) {
    const r = results[v.id];
    const s = r.sixmaxVsSharp;
    const h = r.sixmaxH2hVsBase;
    const dSharp = v.id === 'BASE' ? 0 : s.evBbPer100 - baseSharpEv;
    const hStr = h ? `${fmtSigned(h.evBbPer100)} ± ${h.evCi95HalfWidthBbPer100.toFixed(1)}` : '—';
    const ill = s.illegalActionCount + (h?.illegalActionCount ?? 0);
    const chip = s.chipConservationFailures + (h?.chipConservationFailures ?? 0);
    const p95 = Math.max(s.latencyP95Ms, h?.latencyP95Ms ?? 0);
    console.log(
      `| ${v.id} | ${fmtSigned(s.evBbPer100)} ± ${s.evCi95HalfWidthBbPer100.toFixed(1)} | ${fmtSigned(dSharp)} | ${hStr} | ${(s.fallbackRate * 100).toFixed(1)}% | ${p95.toFixed(1)} | ${ill}/${chip} |`
    );
  }

  const elapsedSec = round2((Date.now() - t0) / 1000);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    JSON.stringify({ stage: 1, seed, workers, speed, elapsedSec, results }, null, 2) + '\n',
    'utf8'
  );
  console.log(`\nSaved Stage 1 Dev -> ${outFile} (${elapsedSec}s)`);
}

async function runStage2(workers: number, speed: PolicyContext['speed'], seed: string, outFile: string) {
  const blocks = parseIntArg('--blocks', 5);
  const h2hSetsPerBlock = parseIntArg('--h2h-sets-per-block', 200);
  const sharpSets = parseIntArg('--sixmax-sharp-sets', 500);
  const cupSets = parseIntArg('--cup-sets', 250);
  const huParitySets = parseIntArg('--hu-parity-sets', 200);

  const gateModeRaw = parseArg('--gate-mode', 'foundation') ?? 'foundation';
  const gateMode: 'foundation' | 'upgrade' =
    gateModeRaw === 'upgrade' ? 'upgrade' : 'foundation';

  const variantId = parseArg('--variant');
  const overridesRaw = parseArg('--candidate-overrides');
  let candidateOverrides: DeepPartialExpertParams;
  if (variantId) {
    const match = [
      ...STAGE1_V9_VARIANTS,
      ...STAGE1_V7_VARIANTS,
      ...STAGE1_V6_VARIANTS,
      ...STAGE1_V5_VARIANTS,
      ...STAGE1_V4_VARIANTS,
      ...STAGE1_VARIANTS,
    ].find((v) => v.id === variantId);
    if (!match) {
      throw new Error(`Unknown --variant "${variantId}"`);
    }
    candidateOverrides = match.overrides;
  } else if (overridesRaw) {
    candidateOverrides = {
      nativeMultiwayPostflop: true,
      ...(JSON.parse(overridesRaw) as DeepPartialExpertParams),
    };
  } else {
    candidateOverrides = { nativeMultiwayPostflop: true };
  }

  const { spec: baseSpec, label: baseLabel, baseOverrides } = resolveBaselineSpec();
  const baseFlags = {
    sizingAwareBetTracking: Boolean(baseSpec.params?.sizingAwareBetTracking),
    multiwayPostflopV2: Boolean(baseSpec.params?.multiwayPostflopV2),
  };
  const candSpec = makeExpertSpec('expert_cand', `${EXPERT_POLICY_VERSION}-cand`, {
    ...baseOverrides,
    ...candidateOverrides,
  });
  const sharpSpec: SerializablePolicySpec = { kind: 'sharp' };

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const t0 = Date.now();
  const h2hBlocks: BenchmarkReport[] = [];
  let sharpBase: BenchmarkReport;
  let sharpCand: BenchmarkReport;
  let cupVsBase: BenchmarkReport;
  let cupSharpBase: BenchmarkReport;
  let cupSharpCand: BenchmarkReport;
  let huParity: BenchmarkReport;

  try {
    console.log(
      `\n[ablate-multiway-postflop] STAGE 2 HOLDOUT | base=${baseLabel} (sizingAware=${baseFlags.sizingAwareBetTracking}, mwV2=${baseFlags.multiwayPostflopV2}) | workers=${workers} | speed=${speed} | seed=${seed} | blocks=${blocks}x${h2hSetsPerBlock} | 6mSharp=${sharpSets} | cup=${cupSets} | huParity=${huParitySets}`
    );
    console.log(
      `cand (sizingAware=${candSpec.params?.sizingAwareBetTracking}, mwV2=${candSpec.params?.multiwayPostflopV2}, sixMaxPf=${JSON.stringify(candSpec.params?.sixMaxPreflopOverrides ?? null)}, sixMaxPf6=${JSON.stringify(candSpec.params?.sixMaxPostflopOverrides ?? null)})`
    );
    console.log(`Candidate overrides: ${JSON.stringify(candidateOverrides)}`);

    for (let b = 0; b < blocks; b++) {
      const r = await runParallelBenchmark(
        {
          mode: 'sixmax_100bb',
          candidate: candSpec,
          opponent: baseSpec,
          dealSets: h2hSetsPerBlock,
          seed: `${seed}:6m_h2h:b${b}`,
          speed,
          freezeClock: true,
        },
        workers,
        pool
      );
      h2hBlocks.push(r);
      console.log(
        `  6M H2H b${b} (${r.totalHands}h, clock frozen): EV=${fmtSigned(r.evBbPer100)}±${r.evCi95HalfWidthBbPer100.toFixed(1)} | raw=${fmtSigned(r.bbPer100)} | p95=${r.latencyP95Ms.toFixed(1)}ms | ill/chip=${r.illegalActionCount}/${r.chipConservationFailures}`
      );
    }

    sharpBase = await runParallelBenchmark(
      {
        mode: 'sixmax_100bb',
        candidate: baseSpec,
        opponent: sharpSpec,
        dealSets: sharpSets,
        seed: `${seed}:6m_sharp`,
        speed,
      },
      workers,
      pool
    );
    console.log(
      `  6M vs Sharp BASE (${sharpBase.totalHands}h): EV=${fmtSigned(sharpBase.evBbPer100)}±${sharpBase.evCi95HalfWidthBbPer100.toFixed(1)} | mwFb=${sharpBase.provenanceCounts.sharp_multiway_fallback ?? 0} | p95=${sharpBase.latencyP95Ms.toFixed(1)}ms`
    );

    sharpCand = await runParallelBenchmark(
      {
        mode: 'sixmax_100bb',
        candidate: candSpec,
        opponent: sharpSpec,
        dealSets: sharpSets,
        seed: `${seed}:6m_sharp`,
        speed,
      },
      workers,
      pool
    );
    console.log(
      `  6M vs Sharp CAND (${sharpCand.totalHands}h): EV=${fmtSigned(sharpCand.evBbPer100)}±${sharpCand.evCi95HalfWidthBbPer100.toFixed(1)} | mwNat=${sharpCand.provenanceCounts.multiway_native_ev ?? 0} mwFb=${sharpCand.provenanceCounts.sharp_multiway_fallback ?? 0} | p95=${sharpCand.latencyP95Ms.toFixed(1)}ms`
    );

    cupVsBase = await runParallelBenchmark(
      {
        mode: 'cup_3seat',
        candidate: candSpec,
        opponent: baseSpec,
        dealSets: cupSets,
        seed: `${seed}:cup_h2h`,
        speed,
      },
      workers,
      pool
    );
    console.log(
      `  Cup vs ${baseLabel} (${cupVsBase.totalTournaments}t): ${cupVsBase.cupWinRatePct?.toFixed(1)}%±${cupVsBase.cupWinRateCi95Pct?.toFixed(1)}% (pl ${cupVsBase.avgFinishPlace?.toFixed(2)}) | p95=${cupVsBase.latencyP95Ms.toFixed(1)}ms`
    );

    cupSharpBase = await runParallelBenchmark(
      {
        mode: 'cup_3seat',
        candidate: baseSpec,
        opponent: sharpSpec,
        dealSets: cupSets,
        seed: `${seed}:cup_sharp`,
        speed,
      },
      workers,
      pool
    );
    console.log(
      `  Cup vs Sharp BASE (${cupSharpBase.totalTournaments}t): ${cupSharpBase.cupWinRatePct?.toFixed(1)}%±${cupSharpBase.cupWinRateCi95Pct?.toFixed(1)}% (pl ${cupSharpBase.avgFinishPlace?.toFixed(2)})`
    );

    cupSharpCand = await runParallelBenchmark(
      {
        mode: 'cup_3seat',
        candidate: candSpec,
        opponent: sharpSpec,
        dealSets: cupSets,
        seed: `${seed}:cup_sharp`,
        speed,
      },
      workers,
      pool
    );
    console.log(
      `  Cup vs Sharp CAND (${cupSharpCand.totalTournaments}t): ${cupSharpCand.cupWinRatePct?.toFixed(1)}%±${cupSharpCand.cupWinRateCi95Pct?.toFixed(1)}% (pl ${cupSharpCand.avgFinishPlace?.toFixed(2)}) | mwNat=${cupSharpCand.provenanceCounts.multiway_native_ev ?? 0} mwFb=${cupSharpCand.provenanceCounts.sharp_multiway_fallback ?? 0}`
    );

    huParity = await runParallelBenchmark(
      {
        mode: 'hu_100bb',
        candidate: candSpec,
        opponent: baseSpec,
        dealSets: huParitySets,
        seed: `${seed}:hu_parity`,
        speed,
        freezeClock: true,
      },
      workers,
      pool
    );
    console.log(
      `  HU Parity (${huParity.totalHands}h, clock frozen): EV=${fmtSigned(huParity.evBbPer100)}±${huParity.evCi95HalfWidthBbPer100.toFixed(1)} | raw=${fmtSigned(huParity.bbPer100)}`
    );
  } finally {
    if (pool) await pool.close();
  }

  const pooledH2h = poolBlockReports(h2hBlocks);
  const riverDcfr = runRiverDcfrGate();
  const sharpCrnDelta = round2(sharpCand.evBbPer100 - sharpBase.evBbPer100);
  const cupCrnDelta = round2((cupSharpCand.cupWinRatePct ?? 0) - (cupSharpBase.cupWinRatePct ?? 0));
  const maxP95Ms = round2(
    Math.max(
      sharpCand.latencyP95Ms,
      cupVsBase.latencyP95Ms,
      cupSharpCand.latencyP95Ms
    )
  );
  const totalIll =
    pooledH2h.illegalActionCount +
    sharpCand.illegalActionCount +
    cupVsBase.illegalActionCount +
    cupSharpCand.illegalActionCount +
    huParity.illegalActionCount;
  const totalChip =
    pooledH2h.chipConservationFailures +
    sharpCand.chipConservationFailures +
    cupVsBase.chipConservationFailures +
    cupSharpCand.chipConservationFailures +
    huParity.chipConservationFailures;
  const totalMwFallback =
    pooledH2h.mwFallbackCount +
    (sharpCand.provenanceCounts.sharp_multiway_fallback ?? 0) +
    (cupVsBase.provenanceCounts.sharp_multiway_fallback ?? 0) +
    (cupSharpCand.provenanceCounts.sharp_multiway_fallback ?? 0);

  const commonGates = {
    cupNonRegression:
      (cupVsBase.cupWinRatePct ?? 0) >= 32.5 && cupCrnDelta >= -1.0,
    huExactParity:
      Math.abs(huParity.evBbPer100) < 1e-6 && Math.abs(huParity.bbPer100) < 1e-6,
    latencyOk: maxP95Ms <= 80,
    zeroIntegrityErrors: totalIll === 0 && totalChip === 0,
    zeroMwFallback: totalMwFallback === 0,
    riverDcfrOk: riverDcfr.maxExploitabilityPctPot < 1.0,
  };
  const gates =
    gateMode === 'foundation'
      ? {
          h2hNonRegression:
            pooledH2h.evBbPer100 + pooledH2h.evCi95 >= 0 && pooledH2h.evBbPer100 >= -2.0,
          sharpNonRegression: sharpCrnDelta >= -1.0,
          ...commonGates,
        }
      : {
          h2hPositiveAndConfirmed:
            pooledH2h.evBbPer100 > 0 &&
            (pooledH2h.lcbBbPer100 > 0 ||
              (pooledH2h.positiveBlocks >= 4 && pooledH2h.evBbPer100 >= 8)),
          sharpNonNegative: sharpCrnDelta >= 0,
          ...commonGates,
        };
  const allPassed = Object.values(gates).every(Boolean);

  console.log(`\n=== STAGE 2 HOLDOUT SUMMARY (gateMode=${gateMode}) ===`);
  console.log(
    `6M H2H pooled: ${fmtSigned(pooledH2h.evBbPer100)} ± ${pooledH2h.evCi95.toFixed(2)} (LCB=${fmtSigned(pooledH2h.lcbBbPer100)}, blocks+=${pooledH2h.positiveBlocks}/${pooledH2h.totalBlocks} [${pooledH2h.blockEvs.join(', ')}])`
  );
  console.log(`6M vs Sharp CRN Δ: ${fmtSigned(sharpCrnDelta)} BB/100 (CAND=${fmtSigned(sharpCand.evBbPer100)}±${sharpCand.evCi95HalfWidthBbPer100.toFixed(1)}, BASE=${fmtSigned(sharpBase.evBbPer100)}±${sharpBase.evCi95HalfWidthBbPer100.toFixed(1)})`);
  console.log(`Cup vs ${baseLabel}: ${cupVsBase.cupWinRatePct?.toFixed(1)}%±${cupVsBase.cupWinRateCi95Pct?.toFixed(1)}% | Cup vs Sharp CRN Δ: ${fmtSigned(cupCrnDelta)}%`);
  console.log(`HU Parity: EV=${fmtSigned(huParity.evBbPer100)} raw=${fmtSigned(huParity.bbPer100)} | maxP95=${maxP95Ms}ms | ill/chip=${totalIll}/${totalChip} | mwFb=${totalMwFallback} | riverDCFR max=${riverDcfr.maxExploitabilityPctPot}%`);
  console.log(`Gates: ${JSON.stringify(gates)}`);
  console.log(`ALL PASSED: ${allPassed ? 'YES — PROMOTE' : 'NO — HOLD'}`);

  const elapsedSec = round2((Date.now() - t0) / 1000);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        stage: 2,
        gateMode,
        baseLabel,
        baseFlags,
        seed,
        workers,
        speed,
        elapsedSec,
        candidateOverrides,
        pooledH2h,
        sharpCrnDelta,
        cupCrnDelta,
        maxP95Ms,
        totalIll,
        totalChip,
        totalMwFallback,
        riverDcfr,
        gates,
        allPassed,
        h2hBlocks,
        sharpBase,
        sharpCand,
        cupVsBase,
        cupSharpBase,
        cupSharpCand,
        huParity,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
  console.log(`\nSaved Stage 2 Holdout -> ${outFile} (${elapsedSec}s)`);
}

async function runStage1Pooled(
  workers: number,
  speed: PolicyContext['speed'],
  seeds: readonly string[],
  outFile: string
) {
  const sharpSets = parseIntArg('--sixmax-sharp-sets', 500);
  const h2hSets = parseIntArg('--sixmax-h2h-sets', 800);
  const cupSets = parseIntArg('--cup-sets', 100);
  const runCupH2h = process.argv.includes('--cup-h2h');

  const filterRaw = parseArg('--variants');
  const wanted = filterRaw ? new Set(filterRaw.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  const allVariants = getStage1Variants();
  const variants = wanted ? allVariants.filter((v) => wanted.has(v.id)) : allVariants;

  const { spec: baseSpec, label: baseLabel, baseOverrides } = resolveBaselineSpec();
  const baseFlags = {
    sizingAwareBetTracking: Boolean(baseSpec.params?.sizingAwareBetTracking),
    multiwayPostflopV2: Boolean(baseSpec.params?.multiwayPostflopV2),
  };
  const sharpSpec: SerializablePolicySpec = { kind: 'sharp' };

  const pool = workers > 1 ? new BenchmarkWorkerPool(workers) : undefined;
  const t0 = Date.now();

  const perVariant: Record<
    string,
    {
      sharpReports: BenchmarkReport[];
      h2hReports: BenchmarkReport[];
      cupSharpReports: BenchmarkReport[];
      cupH2hReports: BenchmarkReport[];
      pooledSharp: ReturnType<typeof poolCashReports>;
      pooledH2h: ReturnType<typeof poolCashReports> | null;
      pooledCupSharp: ReturnType<typeof poolCupReports>;
      pooledCupH2h: ReturnType<typeof poolCupReports> | null;
      dSharp: number;
      dCupSharp: number;
      cupSharpSeedDeltas: number[];
    }
  > = {};

  try {
    console.log(
      `\n[ablate-multiway-postflop] STAGE 1 POOLED DEV | suite=${parseArg('--suite', 'v3')} | base=${baseLabel} (sizingAware=${baseFlags.sizingAwareBetTracking}, mwV2=${baseFlags.multiwayPostflopV2}) | workers=${workers} | speed=${speed} | seeds=[${seeds.join(', ')}] | 6mSharp=${sharpSets}/seed | 6mH2H=${h2hSets}/seed | cup=${cupSets}/seed | cupH2H=${runCupH2h}`
    );

    for (const v of variants) {
      const candSpec = makeExpertSpec(
        `mw_${v.id.toLowerCase()}`,
        `${EXPERT_POLICY_VERSION}+${v.id}`,
        {
          ...baseOverrides,
          ...v.overrides,
        }
      );
      const sharpReports: BenchmarkReport[] = [];
      const h2hReports: BenchmarkReport[] = [];
      const cupSharpReports: BenchmarkReport[] = [];
      const cupH2hReports: BenchmarkReport[] = [];

      console.log(`\n=== ${v.id} ===`);
      for (const seed of seeds) {
        const sRep = await runParallelBenchmark(
          {
            mode: 'sixmax_100bb',
            candidate: candSpec,
            opponent: sharpSpec,
            dealSets: sharpSets,
            seed: `${seed}:6m_sharp`,
            speed,
          },
          workers,
          pool
        );
        sharpReports.push(sRep);

        let hStr = '—';
        if (v.id !== 'BASE') {
          const hRep = await runParallelBenchmark(
            {
              mode: 'sixmax_100bb',
              candidate: candSpec,
              opponent: baseSpec,
              dealSets: h2hSets,
              seed: `${seed}:6m_h2h`,
              speed,
              freezeClock: true,
            },
            workers,
            pool
          );
          h2hReports.push(hRep);
          hStr = `EV=${fmtSigned(hRep.evBbPer100)}±${hRep.evCi95HalfWidthBbPer100.toFixed(1)} raw=${fmtSigned(hRep.bbPer100)}`;
        }

        const cRep = await runParallelBenchmark(
          {
            mode: 'cup_3seat',
            candidate: candSpec,
            opponent: sharpSpec,
            dealSets: cupSets,
            seed: `${seed}:cup_sharp`,
            speed,
          },
          workers,
          pool
        );
        cupSharpReports.push(cRep);

        let cH2hStr = '';
        if (runCupH2h && v.id !== 'BASE') {
          const chRep = await runParallelBenchmark(
            {
              mode: 'cup_3seat',
              candidate: candSpec,
              opponent: baseSpec,
              dealSets: cupSets,
              seed: `${seed}:cup_h2h`,
              speed,
            },
            workers,
            pool
          );
          cupH2hReports.push(chRep);
          cH2hStr = ` | CupH2H=${chRep.cupWinRatePct?.toFixed(1)}%`;
        }

        console.log(
          `  [${seed}] 6M-Sharp=${fmtSigned(sRep.evBbPer100)}±${sRep.evCi95HalfWidthBbPer100.toFixed(1)} (mwNat=${sRep.provenanceCounts.multiway_native_ev ?? 0}, mwFb=${sRep.provenanceCounts.sharp_multiway_fallback ?? 0}, p95=${sRep.latencyP95Ms.toFixed(1)}ms) | H2H: ${hStr} | CupSharp=${cRep.cupWinRatePct?.toFixed(1)}%${cH2hStr}`
        );
      }

      const pooledSharp = poolCashReports(sharpReports);
      const pooledH2h = h2hReports.length > 0 ? poolCashReports(h2hReports) : null;
      const pooledCupSharp = poolCupReports(cupSharpReports);
      const pooledCupH2h = cupH2hReports.length > 0 ? poolCupReports(cupH2hReports) : null;

      perVariant[v.id] = {
        sharpReports,
        h2hReports,
        cupSharpReports,
        cupH2hReports,
        pooledSharp,
        pooledH2h,
        pooledCupSharp,
        pooledCupH2h,
        dSharp: 0,
        dCupSharp: 0,
        cupSharpSeedDeltas: [],
      };
    }
  } finally {
    if (pool) await pool.close();
  }

  const baseEntry = perVariant.BASE;
  const baseSharpEv = baseEntry?.pooledSharp.evBbPer100 ?? 0;
  const baseCupWr = baseEntry?.pooledCupSharp.cupWinRatePct ?? 0;

  for (const v of variants) {
    const e = perVariant[v.id];
    if (v.id !== 'BASE' && baseEntry) {
      e.dSharp = round2(e.pooledSharp.evBbPer100 - baseSharpEv);
      e.dCupSharp = round2(e.pooledCupSharp.cupWinRatePct - baseCupWr);
      e.cupSharpSeedDeltas = e.pooledCupSharp.seedWinRates.map((wr, idx) =>
        round2(wr - (baseEntry.pooledCupSharp.seedWinRates[idx] ?? 0))
      );
    }
  }

  const cupH2hHeader = runCupH2h ? ' Cup vs BASE |' : '';
  const cupH2hSep = runCupH2h ? '---:|' : '';
  console.log(`\n| Variant | 6M vs Sharp (EV ± CI95) | dSharp | 6M H2H (EV ± CI95 / raw) | H2H +seeds | Cup vs Sharp (dCup) |${cupH2hHeader} cbet% | wsd% | mwNat/mwFb | p95ms | Ill/Chip |`);
  console.log(`|---|---:|---:|---:|---:|---:|${cupH2hSep}---:|---:|---:|---:|---:|`);
  for (const v of variants) {
    const e = perVariant[v.id];
    const s = e.pooledSharp;
    const h = e.pooledH2h;
    const c = e.pooledCupSharp;
    const ch = e.pooledCupH2h;
    const hStr = h
      ? `${fmtSigned(h.evBbPer100)} ± ${h.evCi95.toFixed(1)} / ${fmtSigned(h.rawBbPer100)}`
      : '—';
    const hSeeds = h ? `${h.positiveBlocks}/${h.totalBlocks} (r:${h.positiveRawBlocks}/${h.totalBlocks})` : '—';
    const cStr =
      v.id === 'BASE'
        ? `${c.cupWinRatePct.toFixed(2)}% (—)`
        : `${c.cupWinRatePct.toFixed(2)}% (${fmtSigned(e.dCupSharp)}%)`;
    const chCol = runCupH2h
      ? ` ${ch ? `${ch.cupWinRatePct.toFixed(1)}% ± ${ch.cupWinRateCi95Pct.toFixed(1)}%` : '—'} |`
      : '';
    const mwStr = `${s.mwNativeCount}/${s.mwFallbackCount}`;
    const p95 = Math.max(s.maxP95Ms, h?.maxP95Ms ?? 0, c.maxP95Ms, ch?.maxP95Ms ?? 0);
    const ill =
      s.illegalActionCount +
      (h?.illegalActionCount ?? 0) +
      c.illegalActionCount +
      (ch?.illegalActionCount ?? 0);
    const chip =
      s.chipConservationFailures +
      (h?.chipConservationFailures ?? 0) +
      c.chipConservationFailures +
      (ch?.chipConservationFailures ?? 0);
    console.log(
      `| ${v.id} | ${fmtSigned(s.evBbPer100)} ± ${s.evCi95.toFixed(1)} | ${fmtSigned(e.dSharp)} | ${hStr} | ${hSeeds} | ${cStr} |${chCol} ${s.flopCbetPct.toFixed(1)} | ${s.wsdPct.toFixed(1)} | ${mwStr} | ${p95.toFixed(1)} | ${ill}/${chip} |`
    );
  }

  console.log('\nPer-seed H2H EV/raw & Cup deltas:');
  for (const v of variants) {
    if (v.id === 'BASE') continue;
    const e = perVariant[v.id];
    const hEvs = e.pooledH2h ? `[${e.pooledH2h.blockEvs.map((x) => fmtSigned(x)).join(', ')}]` : '—';
    const hRaws = e.pooledH2h ? `[${e.pooledH2h.rawSeedEvs.map((x) => fmtSigned(x)).join(', ')}]` : '—';
    const cDel = `[${e.cupSharpSeedDeltas.map((x) => fmtSigned(x)).join(', ')}]%`;
    console.log(`  ${v.id}: H2H EV=${hEvs} raw=${hRaws} | CupΔ=${cDel}`);
  }

  console.log('\n6M vs Sharp summed EV by provenance:');
  for (const v of variants) {
    console.log(`  ${v.id}: ${JSON.stringify(perVariant[v.id].pooledSharp.evBbByProvenance)}`);
  }

  const elapsedSec = round2((Date.now() - t0) / 1000);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        stage: 1,
        pooled: true,
        suite: parseArg('--suite', 'v3'),
        baseLabel,
        baseFlags,
        seeds,
        workers,
        speed,
        sharpSetsPerSeed: sharpSets,
        h2hSetsPerSeed: h2hSets,
        cupSetsPerSeed: cupSets,
        runCupH2h,
        elapsedSec,
        results: perVariant,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
  console.log(`\nSaved Stage 1 Pooled Dev -> ${outFile} (${elapsedSec}s)`);
}

async function main() {
  const stage = parseIntArg('--stage', 1);
  const workers = parseIntArg('--workers', stage === 2 ? 14 : Math.min(12, Math.max(1, os.cpus().length - 2)));
  const speedRaw = parseArg('--speed', 'normal') ?? 'normal';
  const speed: PolicyContext['speed'] =
    speedRaw === 'instant' || speedRaw === 'fast' ? speedRaw : 'normal';
  const seedsRaw = parseArg('--seeds');
  const seed = parseArg(
    '--seed',
    stage === 2 ? 'turnriver-mw-holdout-v1' : 'turnriver-mw-dev-v1'
  )!;
  const outFile = path.resolve(
    process.cwd(),
    parseArg(
      '--out',
      stage === 2
        ? 'ai-tuning/runs/multiway-ablation/stage2-holdout.json'
        : 'ai-tuning/runs/multiway-ablation/stage1-dev.json'
    )!
  );

  if (stage === 2) {
    await runStage2(workers, speed, seed, outFile);
  } else if (seedsRaw) {
    const seeds = seedsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    await runStage1Pooled(workers, speed, seeds, outFile);
  } else {
    await runStage1(workers, speed, seed, outFile);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
