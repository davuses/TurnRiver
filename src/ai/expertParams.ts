export type ExpertParamGroup = 'preflop' | 'flop' | 'turn' | 'river';

export interface ExpertPreflopParams {
  huOpenMult: number;
  sixMaxOpenMult: number;
  sbOpenMult: number;
  huThreeBetMult: number;
  btnThreeBetMult: number;
  oopThreeBetMult: number;
  fourBetMult: number;
  fourBetJamStackRatio: number;
  huBtnVs3BetDefendShift: number;
  largeOpenReqEqThreshold: number;
  largeOpenCutSlope: number;
  largeOpenMaxCut: number;
}

export interface ExpertFlopParams {
  eqrIp: number;
  eqrOop: number;
  impliedBonusStrongDraw: number;
  impliedBonusBackdoorIp: number;
  donkWideBlendWeight: number;
  donkExtraFoldEq: number;
  highAdvDryExtraFoldEq: number;
  calledEqrIp: number;
  calledEqrOop: number;
  counterRaiseWetMult: number;
  counterRaiseIpAdd: number;
  counterRaiseOopAdd: number;
  oopCallerLeadEqThreshold: number;
  potControlPenaltyPotFrac: number;
  drySizingFracs: [number, number, number];
  wetSizingFracs: [number, number, number];
  facingBetRaisePotFrac: number;
  softmaxTempPotFrac: number;
  softmaxMaxGapPotFrac: number;
}

export interface ExpertTurnParams {
  betFractions: [number, number];
  eqrIp: number;
  eqrOop: number;
  checkEqrIp: number;
  checkEqrOop: number;
  impliedBonusStrongDraw: number;
  calledEqrIp: number;
  calledEqrOop: number;
  dcfrPriorWeight: number;
  evTempPotFrac: number;
  evMaxLossPotFrac: number;
}

export interface ExpertRiverParams {
  betFractions: [number, number, number];
  purifyThreshold: number;
}

export interface RangeTrackingOverrides {
  exactPotTracking?: boolean;
  openerAwarePreflopTracking?: boolean;
  passiveCheckRetention?: boolean;
  multiwayPostflopTightening?: boolean;
  callSizeRaiseTightening?: boolean;
  sizingAwareBetTracking?: boolean;
  sizingAwareBigBetFloor?: boolean;
  multiStreetCheckAndPreflopCap?: boolean;
}

export interface MultiwayPostflopOverrides {
  exactRiver?: boolean;
  drySidePotExact?: boolean;
  subsetBetEv?: boolean;
  behindCallDecomp?: boolean;
  defenseBurden?: number; // [0, 1], default 0.3 when subsetBetEv or behindCallDecomp is true
  oppCalibratedDefense?: boolean;
  riverMultiwayDcfr?: boolean;
  mwSizingAndDiscipline?: boolean;
  useSharedRangeTracker?: boolean;
  symmetricStratifiedMw?: boolean;
  mwWeakCallEqrPenalty?: number; // [0, 0.5], default 0.18 when symmetricStratifiedMw is true
  turnMultiwayDcfr?: boolean;
}

export interface SixMaxPreflopOverrides {
  openerAwareDefense?: boolean;
  squeezeAndMwDefend?: boolean;
  limpIsolation?: boolean;
  coldVs3BetFix?: boolean;
  coldAndPosition3BetDefense?: boolean;
}

export interface SixMaxPostflopOverrides {
  flopAllInAndDonkFix?: boolean;
  flopRaiseDiscipline?: boolean;
  flopCbetDiscipline?: boolean;
  flopComboDcfr?: boolean;
  turnRaiseAndAllInDiscipline?: boolean;
  turnSolveFromPreBetRootSixMax?: boolean;
  mwAntiDonkAndRaiseDiscipline?: boolean;
  sprGuardCbetAndMw?: boolean;
  flopCbetKeepDryBluffs?: boolean;
  flopRaiseSize28AndReraiseDisc?: boolean;
  flopOopSmallCbetDefend?: boolean;
}

export interface ExpertParams {
  preflop: ExpertPreflopParams;
  flop: ExpertFlopParams;
  turn: ExpertTurnParams;
  river: ExpertRiverParams;
  stratifiedRangeEv?: boolean;
  stratifiedFlopEv?: boolean;
  stratifiedTurnEv?: boolean;
  stratifiedFlopContinuing?: boolean;
  stratifiedTurnContinuing?: boolean;
  scalePostflopBluffFloor?: boolean;
  flopRaiseCallEqrPenalty?: number;
  postflopBluffScale?: number;
  flopWeakCallEqrPenalty?: number;
  flopWeakCallEqrPivot?: number;
  massCalibratedBluffs?: boolean;
  realisticSmallBetFoldCap?: boolean;
  turnCounterRaiseRisk?: number;
  turnWeakCallEqrPenalty?: number;
  turnWeakCallEqrPivot?: number;
  riverBluffScale?: number;
  massCalibratedBluffsMinStreet?: 'flop' | 'turn' | 'river';
  riverSolveFromPreBetRoot?: boolean;
  turnSolveFromPreBetRoot?: boolean;
  turnUsePureDcfr?: boolean;
  passiveLineBluffScale?: number;
  sixMaxRangeTracking?: boolean;
  dynamicTableSize?: boolean;
  shortStackPreflopEngine?: boolean;
  sizingAwareBetTracking?: boolean;
  rangeTrackingOverrides?: RangeTrackingOverrides;
  nativeMultiwayPostflop?: boolean;
  multiwayPostflopV2?: boolean;
  multiwayOverrides?: MultiwayPostflopOverrides;
  sixMaxPreflopOverrides?: SixMaxPreflopOverrides;
  sixMaxPostflopOverrides?: SixMaxPostflopOverrides;
}

export interface DeepPartialExpertParams {
  preflop?: Partial<ExpertPreflopParams>;
  flop?: Partial<ExpertFlopParams>;
  turn?: Partial<ExpertTurnParams>;
  river?: Partial<ExpertRiverParams>;
  stratifiedRangeEv?: boolean;
  stratifiedFlopEv?: boolean;
  stratifiedTurnEv?: boolean;
  stratifiedFlopContinuing?: boolean;
  stratifiedTurnContinuing?: boolean;
  scalePostflopBluffFloor?: boolean;
  flopRaiseCallEqrPenalty?: number;
  postflopBluffScale?: number;
  flopWeakCallEqrPenalty?: number;
  flopWeakCallEqrPivot?: number;
  massCalibratedBluffs?: boolean;
  realisticSmallBetFoldCap?: boolean;
  turnCounterRaiseRisk?: number;
  turnWeakCallEqrPenalty?: number;
  turnWeakCallEqrPivot?: number;
  riverBluffScale?: number;
  massCalibratedBluffsMinStreet?: 'flop' | 'turn' | 'river';
  riverSolveFromPreBetRoot?: boolean;
  turnSolveFromPreBetRoot?: boolean;
  turnUsePureDcfr?: boolean;
  passiveLineBluffScale?: number;
  sixMaxRangeTracking?: boolean;
  dynamicTableSize?: boolean;
  shortStackPreflopEngine?: boolean;
  sizingAwareBetTracking?: boolean;
  rangeTrackingOverrides?: RangeTrackingOverrides;
  nativeMultiwayPostflop?: boolean;
  multiwayPostflopV2?: boolean;
  multiwayOverrides?: MultiwayPostflopOverrides;
  sixMaxPreflopOverrides?: SixMaxPreflopOverrides;
  sixMaxPostflopOverrides?: SixMaxPostflopOverrides;
}

export interface ExpertParamBound {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly group: ExpertParamGroup;
  readonly minGap?: number;
  readonly length?: number;
}

/**
 * Exact strategy & blending constants for `expert-v1.0.6`
 * (promoted from `expert-v1.0.5` + `sizingAwareBetTracking: true`,
 * `multiwayPostflopV2: true`).
 * Compute budgets (maxIterations, maxRangeCombos, maxCombos, Monte Carlo samples,
 * timeBudgetMs) are intentionally excluded so tuning improves strategy, not latency.
 */
export const DEFAULT_EXPERT_PARAMS: ExpertParams = {
  preflop: {
    huOpenMult: 2.25,
    sixMaxOpenMult: 2.3,
    sbOpenMult: 3.0,
    huThreeBetMult: 3.6,
    btnThreeBetMult: 3.0,
    oopThreeBetMult: 3.5,
    fourBetMult: 2.45,
    fourBetJamStackRatio: 0.42,
    huBtnVs3BetDefendShift: 0.75,
    largeOpenReqEqThreshold: 0.42,
    largeOpenCutSlope: 2.2,
    largeOpenMaxCut: 0.75,
  },
  flop: {
    eqrIp: 1.07,
    eqrOop: 0.92,
    impliedBonusStrongDraw: 0.065,
    impliedBonusBackdoorIp: 0.045,
    donkWideBlendWeight: 0.55,
    donkExtraFoldEq: 0.14,
    highAdvDryExtraFoldEq: 0.05,
    calledEqrIp: 0.99,
    calledEqrOop: 0.9,
    counterRaiseWetMult: 0.05,
    counterRaiseIpAdd: 0.01,
    counterRaiseOopAdd: 0.05,
    oopCallerLeadEqThreshold: 0.72,
    potControlPenaltyPotFrac: 0.06,
    drySizingFracs: [0.3, 0.66, 1.02],
    wetSizingFracs: [0.42, 0.72, 1.05],
    facingBetRaisePotFrac: 0.68,
    softmaxTempPotFrac: 0.025,
    softmaxMaxGapPotFrac: 0.05,
  },
  turn: {
    betFractions: [0.48, 0.95],
    eqrIp: 1.04,
    eqrOop: 0.91,
    checkEqrIp: 1.02,
    checkEqrOop: 0.92,
    impliedBonusStrongDraw: 0.035,
    calledEqrIp: 0.98,
    calledEqrOop: 0.9,
    dcfrPriorWeight: 0.65,
    evTempPotFrac: 0.045,
    evMaxLossPotFrac: 0.1,
  },
  river: {
    betFractions: [0.38, 0.75, 1.25],
    purifyThreshold: 0.03,
  },
  stratifiedRangeEv: false,
  stratifiedFlopContinuing: true,
  stratifiedTurnContinuing: true,
  flopRaiseCallEqrPenalty: 0.18,
  massCalibratedBluffs: true,
  realisticSmallBetFoldCap: true,
  turnCounterRaiseRisk: 0.6,
  postflopBluffScale: 0.55,
  riverBluffScale: 0.45,
  passiveLineBluffScale: 0.3,
  riverSolveFromPreBetRoot: true,
  sixMaxRangeTracking: true,
  dynamicTableSize: true,
  shortStackPreflopEngine: true,
  sizingAwareBetTracking: true,
  nativeMultiwayPostflop: true,
  multiwayPostflopV2: true,
};

export const EXPERT_PARAM_BOUNDS: Readonly<Record<string, ExpertParamBound>> = {
  // Preflop
  'preflop.huOpenMult': { min: 2.0, max: 3.0, step: 0.1, group: 'preflop' },
  'preflop.sixMaxOpenMult': { min: 2.0, max: 3.0, step: 0.1, group: 'preflop' },
  'preflop.sbOpenMult': { min: 2.2, max: 4.0, step: 0.15, group: 'preflop' },
  'preflop.huThreeBetMult': { min: 2.8, max: 4.8, step: 0.15, group: 'preflop' },
  'preflop.btnThreeBetMult': { min: 2.4, max: 4.2, step: 0.15, group: 'preflop' },
  'preflop.oopThreeBetMult': { min: 2.8, max: 4.8, step: 0.15, group: 'preflop' },
  'preflop.fourBetMult': { min: 2.0, max: 3.2, step: 0.1, group: 'preflop' },
  'preflop.fourBetJamStackRatio': { min: 0.25, max: 0.65, step: 0.04, group: 'preflop' },
  'preflop.huBtnVs3BetDefendShift': { min: 0.0, max: 0.95, step: 0.08, group: 'preflop' },
  'preflop.largeOpenReqEqThreshold': { min: 0.34, max: 0.52, step: 0.02, group: 'preflop' },
  'preflop.largeOpenCutSlope': { min: 0.5, max: 4.0, step: 0.3, group: 'preflop' },
  'preflop.largeOpenMaxCut': { min: 0.25, max: 0.95, step: 0.06, group: 'preflop' },

  // HU Flop
  'flop.eqrIp': { min: 0.75, max: 1.2, step: 0.02, group: 'flop' },
  'flop.eqrOop': { min: 0.62, max: 1.04, step: 0.02, group: 'flop' },
  'flop.impliedBonusStrongDraw': { min: 0.0, max: 0.14, step: 0.015, group: 'flop' },
  'flop.impliedBonusBackdoorIp': { min: 0.0, max: 0.1, step: 0.01, group: 'flop' },
  'flop.donkWideBlendWeight': { min: 0.0, max: 0.9, step: 0.08, group: 'flop' },
  'flop.donkExtraFoldEq': { min: 0.0, max: 0.28, step: 0.025, group: 'flop' },
  'flop.highAdvDryExtraFoldEq': { min: 0.0, max: 0.16, step: 0.015, group: 'flop' },
  'flop.calledEqrIp': { min: 0.8, max: 1.12, step: 0.02, group: 'flop' },
  'flop.calledEqrOop': { min: 0.7, max: 1.04, step: 0.02, group: 'flop' },
  'flop.counterRaiseWetMult': { min: 0.0, max: 0.16, step: 0.015, group: 'flop' },
  'flop.counterRaiseIpAdd': { min: 0.0, max: 0.1, step: 0.01, group: 'flop' },
  'flop.counterRaiseOopAdd': { min: 0.0, max: 0.14, step: 0.015, group: 'flop' },
  'flop.oopCallerLeadEqThreshold': { min: 0.55, max: 0.92, step: 0.04, group: 'flop' },
  'flop.potControlPenaltyPotFrac': { min: 0.0, max: 0.18, step: 0.015, group: 'flop' },
  'flop.drySizingFracs': {
    min: 0.2,
    max: 1.5,
    step: 0.06,
    group: 'flop',
    minGap: 0.12,
    length: 3,
  },
  'flop.wetSizingFracs': {
    min: 0.25,
    max: 1.5,
    step: 0.06,
    group: 'flop',
    minGap: 0.12,
    length: 3,
  },
  'flop.facingBetRaisePotFrac': { min: 0.35, max: 1.25, step: 0.08, group: 'flop' },
  'flop.softmaxTempPotFrac': { min: 0.008, max: 0.1, step: 0.008, group: 'flop' },
  'flop.softmaxMaxGapPotFrac': { min: 0.015, max: 0.18, step: 0.012, group: 'flop' },

  // HU Turn
  'turn.betFractions': {
    min: 0.25,
    max: 1.5,
    step: 0.08,
    group: 'turn',
    minGap: 0.15,
    length: 2,
  },
  'turn.eqrIp': { min: 0.78, max: 1.16, step: 0.02, group: 'turn' },
  'turn.eqrOop': { min: 0.66, max: 1.04, step: 0.02, group: 'turn' },
  'turn.checkEqrIp': { min: 0.92, max: 1.14, step: 0.02, group: 'turn' },
  'turn.checkEqrOop': { min: 0.8, max: 1.04, step: 0.02, group: 'turn' },
  'turn.impliedBonusStrongDraw': { min: 0.0, max: 0.1, step: 0.01, group: 'turn' },
  'turn.calledEqrIp': { min: 0.8, max: 1.1, step: 0.02, group: 'turn' },
  'turn.calledEqrOop': { min: 0.7, max: 1.04, step: 0.02, group: 'turn' },
  'turn.dcfrPriorWeight': { min: 0.2, max: 0.95, step: 0.06, group: 'turn' },
  'turn.evTempPotFrac': { min: 0.01, max: 0.14, step: 0.01, group: 'turn' },
  'turn.evMaxLossPotFrac': { min: 0.02, max: 0.25, step: 0.02, group: 'turn' },

  // HU River
  'river.betFractions': {
    min: 0.2,
    max: 1.75,
    step: 0.08,
    group: 'river',
    minGap: 0.15,
    length: 3,
  },
  'river.purifyThreshold': { min: 0.005, max: 0.12, step: 0.01, group: 'river' },
};

function round6(v: number): number {
  return Math.round(v * 1_000_000) / 1_000_000;
}

function clampScalar(raw: unknown, fallback: number, bound: ExpertParamBound): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  return round6(Math.max(bound.min, Math.min(bound.max, num)));
}

function clampMonotonicSizing<T extends readonly number[]>(
  raw: unknown,
  fallback: T,
  bound: ExpertParamBound
): number[] {
  const len = bound.length ?? fallback.length;
  const minGap = bound.minGap ?? 0.12;
  const src = Array.isArray(raw) && raw.length === len ? raw : fallback;

  const out = new Array<number>(len);
  for (let i = 0; i < len; i++) {
    const val = typeof src[i] === 'number' && Number.isFinite(src[i]) ? src[i] : fallback[i];
    out[i] = Math.max(bound.min, Math.min(bound.max, val));
  }

  // Forward pass: enforce monotonic increasing with minimum gap
  for (let i = 1; i < len; i++) {
    if (out[i] < out[i - 1] + minGap) {
      out[i] = out[i - 1] + minGap;
    }
  }

  // Clamp top and back-adjust lower elements if top exceeded bound.max
  if (out[len - 1] > bound.max) {
    out[len - 1] = bound.max;
    for (let i = len - 2; i >= 0; i--) {
      if (out[i] > out[i + 1] - minGap) {
        out[i] = out[i + 1] - minGap;
      }
    }
  }

  // Final safety clamp to [bound.min, bound.max] (in case max - min < (len - 1) * minGap)
  for (let i = 0; i < len; i++) {
    out[i] = round6(Math.max(bound.min, Math.min(bound.max, out[i])));
  }
  return out;
}

function sanitizeRangeTrackingOverrides(
  raw?: RangeTrackingOverrides
): RangeTrackingOverrides | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: RangeTrackingOverrides = {};
  if (typeof raw.exactPotTracking === 'boolean') {
    out.exactPotTracking = raw.exactPotTracking;
  }
  if (typeof raw.openerAwarePreflopTracking === 'boolean') {
    out.openerAwarePreflopTracking = raw.openerAwarePreflopTracking;
  }
  if (typeof raw.passiveCheckRetention === 'boolean') {
    out.passiveCheckRetention = raw.passiveCheckRetention;
  }
  if (typeof raw.multiwayPostflopTightening === 'boolean') {
    out.multiwayPostflopTightening = raw.multiwayPostflopTightening;
  }
  if (typeof raw.callSizeRaiseTightening === 'boolean') {
    out.callSizeRaiseTightening = raw.callSizeRaiseTightening;
  }
  if (typeof raw.sizingAwareBetTracking === 'boolean') {
    out.sizingAwareBetTracking = raw.sizingAwareBetTracking;
  }
  if (typeof raw.sizingAwareBigBetFloor === 'boolean') {
    out.sizingAwareBigBetFloor = raw.sizingAwareBigBetFloor;
  }
  if (typeof raw.multiStreetCheckAndPreflopCap === 'boolean') {
    out.multiStreetCheckAndPreflopCap = raw.multiStreetCheckAndPreflopCap;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeMultiwayOverrides(
  raw?: MultiwayPostflopOverrides
): MultiwayPostflopOverrides | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: MultiwayPostflopOverrides = {};
  if (typeof raw.exactRiver === 'boolean') {
    out.exactRiver = raw.exactRiver;
  }
  if (typeof raw.drySidePotExact === 'boolean') {
    out.drySidePotExact = raw.drySidePotExact;
  }
  if (typeof raw.subsetBetEv === 'boolean') {
    out.subsetBetEv = raw.subsetBetEv;
  }
  if (typeof raw.behindCallDecomp === 'boolean') {
    out.behindCallDecomp = raw.behindCallDecomp;
  }
  if (typeof raw.defenseBurden === 'number' && Number.isFinite(raw.defenseBurden)) {
    out.defenseBurden = round6(Math.max(0, Math.min(1, raw.defenseBurden)));
  }
  if (typeof raw.oppCalibratedDefense === 'boolean') {
    out.oppCalibratedDefense = raw.oppCalibratedDefense;
  }
  if (typeof raw.riverMultiwayDcfr === 'boolean') {
    out.riverMultiwayDcfr = raw.riverMultiwayDcfr;
  }
  if (typeof raw.mwSizingAndDiscipline === 'boolean') {
    out.mwSizingAndDiscipline = raw.mwSizingAndDiscipline;
  }
  if (typeof raw.useSharedRangeTracker === 'boolean') {
    out.useSharedRangeTracker = raw.useSharedRangeTracker;
  }
  if (typeof raw.symmetricStratifiedMw === 'boolean') {
    out.symmetricStratifiedMw = raw.symmetricStratifiedMw;
  }
  if (
    typeof raw.mwWeakCallEqrPenalty === 'number' &&
    Number.isFinite(raw.mwWeakCallEqrPenalty)
  ) {
    out.mwWeakCallEqrPenalty = round6(Math.max(0, Math.min(0.5, raw.mwWeakCallEqrPenalty)));
  }
  if (typeof raw.turnMultiwayDcfr === 'boolean') {
    out.turnMultiwayDcfr = raw.turnMultiwayDcfr;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeSixMaxPreflopOverrides(
  raw?: SixMaxPreflopOverrides
): SixMaxPreflopOverrides | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: SixMaxPreflopOverrides = {};
  if (typeof raw.openerAwareDefense === 'boolean') {
    out.openerAwareDefense = raw.openerAwareDefense;
  }
  if (typeof raw.squeezeAndMwDefend === 'boolean') {
    out.squeezeAndMwDefend = raw.squeezeAndMwDefend;
  }
  if (typeof raw.limpIsolation === 'boolean') {
    out.limpIsolation = raw.limpIsolation;
  }
  if (typeof raw.coldVs3BetFix === 'boolean') {
    out.coldVs3BetFix = raw.coldVs3BetFix;
  }
  if (typeof raw.coldAndPosition3BetDefense === 'boolean') {
    out.coldAndPosition3BetDefense = raw.coldAndPosition3BetDefense;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeSixMaxPostflopOverrides(
  raw?: SixMaxPostflopOverrides
): SixMaxPostflopOverrides | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: SixMaxPostflopOverrides = {};
  if (typeof raw.flopAllInAndDonkFix === 'boolean') {
    out.flopAllInAndDonkFix = raw.flopAllInAndDonkFix;
  }
  if (typeof raw.flopRaiseDiscipline === 'boolean') {
    out.flopRaiseDiscipline = raw.flopRaiseDiscipline;
  }
  if (typeof raw.flopCbetDiscipline === 'boolean') {
    out.flopCbetDiscipline = raw.flopCbetDiscipline;
  }
  if (typeof raw.flopComboDcfr === 'boolean') {
    out.flopComboDcfr = raw.flopComboDcfr;
  }
  if (typeof raw.turnRaiseAndAllInDiscipline === 'boolean') {
    out.turnRaiseAndAllInDiscipline = raw.turnRaiseAndAllInDiscipline;
  }
  if (typeof raw.turnSolveFromPreBetRootSixMax === 'boolean') {
    out.turnSolveFromPreBetRootSixMax = raw.turnSolveFromPreBetRootSixMax;
  }
  if (typeof raw.mwAntiDonkAndRaiseDiscipline === 'boolean') {
    out.mwAntiDonkAndRaiseDiscipline = raw.mwAntiDonkAndRaiseDiscipline;
  }
  if (typeof raw.sprGuardCbetAndMw === 'boolean') {
    out.sprGuardCbetAndMw = raw.sprGuardCbetAndMw;
  }
  if (typeof raw.flopCbetKeepDryBluffs === 'boolean') {
    out.flopCbetKeepDryBluffs = raw.flopCbetKeepDryBluffs;
  }
  if (typeof raw.flopRaiseSize28AndReraiseDisc === 'boolean') {
    out.flopRaiseSize28AndReraiseDisc = raw.flopRaiseSize28AndReraiseDisc;
  }
  if (typeof raw.flopOopSmallCbetDefend === 'boolean') {
    out.flopOopSmallCbetDefend = raw.flopOopSmallCbetDefend;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function cloneExpertParams(params: ExpertParams): ExpertParams {
  const cloned: ExpertParams = {
    preflop: { ...params.preflop },
    flop: {
      ...params.flop,
      drySizingFracs: [...params.flop.drySizingFracs] as [number, number, number],
      wetSizingFracs: [...params.flop.wetSizingFracs] as [number, number, number],
    },
    turn: {
      ...params.turn,
      betFractions: [...params.turn.betFractions] as [number, number],
    },
    river: {
      ...params.river,
      betFractions: [...params.river.betFractions] as [number, number, number],
    },
    stratifiedRangeEv: Boolean(params.stratifiedRangeEv),
  };
  if (typeof params.stratifiedFlopEv === 'boolean') {
    cloned.stratifiedFlopEv = params.stratifiedFlopEv;
  }
  if (typeof params.stratifiedTurnEv === 'boolean') {
    cloned.stratifiedTurnEv = params.stratifiedTurnEv;
  }
  if (typeof params.stratifiedFlopContinuing === 'boolean') {
    cloned.stratifiedFlopContinuing = params.stratifiedFlopContinuing;
  }
  if (typeof params.stratifiedTurnContinuing === 'boolean') {
    cloned.stratifiedTurnContinuing = params.stratifiedTurnContinuing;
  }
  if (typeof params.scalePostflopBluffFloor === 'boolean') {
    cloned.scalePostflopBluffFloor = params.scalePostflopBluffFloor;
  }
  if (
    typeof params.flopRaiseCallEqrPenalty === 'number' &&
    Number.isFinite(params.flopRaiseCallEqrPenalty)
  ) {
    cloned.flopRaiseCallEqrPenalty = round6(Math.max(0, Math.min(0.5, params.flopRaiseCallEqrPenalty)));
  }
  if (typeof params.postflopBluffScale === 'number' && Number.isFinite(params.postflopBluffScale)) {
    cloned.postflopBluffScale = round6(Math.max(0.25, Math.min(1.5, params.postflopBluffScale)));
  }
  if (
    typeof params.flopWeakCallEqrPenalty === 'number' &&
    Number.isFinite(params.flopWeakCallEqrPenalty)
  ) {
    cloned.flopWeakCallEqrPenalty = round6(Math.max(0, Math.min(0.65, params.flopWeakCallEqrPenalty)));
  }
  if (
    typeof params.flopWeakCallEqrPivot === 'number' &&
    Number.isFinite(params.flopWeakCallEqrPivot)
  ) {
    cloned.flopWeakCallEqrPivot = round6(Math.max(0.35, Math.min(0.65, params.flopWeakCallEqrPivot)));
  }
  if (typeof params.massCalibratedBluffs === 'boolean') {
    cloned.massCalibratedBluffs = params.massCalibratedBluffs;
  }
  if (typeof params.realisticSmallBetFoldCap === 'boolean') {
    cloned.realisticSmallBetFoldCap = params.realisticSmallBetFoldCap;
  }
  if (
    typeof params.turnCounterRaiseRisk === 'number' &&
    Number.isFinite(params.turnCounterRaiseRisk)
  ) {
    cloned.turnCounterRaiseRisk = round6(Math.max(0, Math.min(2.0, params.turnCounterRaiseRisk)));
  }
  if (
    typeof params.turnWeakCallEqrPenalty === 'number' &&
    Number.isFinite(params.turnWeakCallEqrPenalty)
  ) {
    cloned.turnWeakCallEqrPenalty = round6(Math.max(0, Math.min(0.65, params.turnWeakCallEqrPenalty)));
  }
  if (
    typeof params.turnWeakCallEqrPivot === 'number' &&
    Number.isFinite(params.turnWeakCallEqrPivot)
  ) {
    cloned.turnWeakCallEqrPivot = round6(Math.max(0.35, Math.min(0.65, params.turnWeakCallEqrPivot)));
  }
  if (typeof params.riverBluffScale === 'number' && Number.isFinite(params.riverBluffScale)) {
    cloned.riverBluffScale = round6(Math.max(0.15, Math.min(1.5, params.riverBluffScale)));
  }
  if (
    params.massCalibratedBluffsMinStreet === 'flop' ||
    params.massCalibratedBluffsMinStreet === 'turn' ||
    params.massCalibratedBluffsMinStreet === 'river'
  ) {
    cloned.massCalibratedBluffsMinStreet = params.massCalibratedBluffsMinStreet;
  }
  if (typeof params.riverSolveFromPreBetRoot === 'boolean') {
    cloned.riverSolveFromPreBetRoot = params.riverSolveFromPreBetRoot;
  }
  if (typeof params.turnSolveFromPreBetRoot === 'boolean') {
    cloned.turnSolveFromPreBetRoot = params.turnSolveFromPreBetRoot;
  }
  if (typeof params.turnUsePureDcfr === 'boolean') {
    cloned.turnUsePureDcfr = params.turnUsePureDcfr;
  }
  if (
    typeof params.passiveLineBluffScale === 'number' &&
    Number.isFinite(params.passiveLineBluffScale)
  ) {
    cloned.passiveLineBluffScale = round6(Math.max(0.2, Math.min(1.0, params.passiveLineBluffScale)));
  }
  if (typeof params.sixMaxRangeTracking === 'boolean') {
    cloned.sixMaxRangeTracking = params.sixMaxRangeTracking;
  }
  if (typeof params.dynamicTableSize === 'boolean') {
    cloned.dynamicTableSize = params.dynamicTableSize;
  }
  if (typeof params.shortStackPreflopEngine === 'boolean') {
    cloned.shortStackPreflopEngine = params.shortStackPreflopEngine;
  }
  if (typeof params.sizingAwareBetTracking === 'boolean') {
    cloned.sizingAwareBetTracking = params.sizingAwareBetTracking;
  }
  const clonedRangeOverrides = sanitizeRangeTrackingOverrides(params.rangeTrackingOverrides);
  if (clonedRangeOverrides) {
    cloned.rangeTrackingOverrides = clonedRangeOverrides;
  }
  if (typeof params.nativeMultiwayPostflop === 'boolean') {
    cloned.nativeMultiwayPostflop = params.nativeMultiwayPostflop;
  }
  if (typeof params.multiwayPostflopV2 === 'boolean') {
    cloned.multiwayPostflopV2 = params.multiwayPostflopV2;
  }
  const clonedMwOverrides = sanitizeMultiwayOverrides(params.multiwayOverrides);
  if (clonedMwOverrides) {
    cloned.multiwayOverrides = clonedMwOverrides;
  }
  const clonedSixMaxPreflopOverrides = sanitizeSixMaxPreflopOverrides(
    params.sixMaxPreflopOverrides
  );
  if (clonedSixMaxPreflopOverrides) {
    cloned.sixMaxPreflopOverrides = clonedSixMaxPreflopOverrides;
  }
  const clonedSixMaxPostflopOverrides = sanitizeSixMaxPostflopOverrides(
    params.sixMaxPostflopOverrides
  );
  if (clonedSixMaxPostflopOverrides) {
    cloned.sixMaxPostflopOverrides = clonedSixMaxPostflopOverrides;
  }
  return cloned;
}

/**
 * Deep-merges partial params onto DEFAULT_EXPERT_PARAMS, replaces non-finite
 * values with defaults, clamps every scalar to EXPERT_PARAM_BOUNDS, and enforces
 * strictly monotonic increasing sizing arrays with minimum gaps.
 */
export function validateAndClampExpertParams(
  partial?: DeepPartialExpertParams | Partial<ExpertParams>
): ExpertParams {
  const d = DEFAULT_EXPERT_PARAMS;
  const p = partial?.preflop;
  const f = partial?.flop;
  const t = partial?.turn;
  const r = partial?.river;

  const result: ExpertParams = {
    preflop: {
      huOpenMult: clampScalar(p?.huOpenMult, d.preflop.huOpenMult, EXPERT_PARAM_BOUNDS['preflop.huOpenMult']),
      sixMaxOpenMult: clampScalar(p?.sixMaxOpenMult, d.preflop.sixMaxOpenMult, EXPERT_PARAM_BOUNDS['preflop.sixMaxOpenMult']),
      sbOpenMult: clampScalar(p?.sbOpenMult, d.preflop.sbOpenMult, EXPERT_PARAM_BOUNDS['preflop.sbOpenMult']),
      huThreeBetMult: clampScalar(p?.huThreeBetMult, d.preflop.huThreeBetMult, EXPERT_PARAM_BOUNDS['preflop.huThreeBetMult']),
      btnThreeBetMult: clampScalar(p?.btnThreeBetMult, d.preflop.btnThreeBetMult, EXPERT_PARAM_BOUNDS['preflop.btnThreeBetMult']),
      oopThreeBetMult: clampScalar(p?.oopThreeBetMult, d.preflop.oopThreeBetMult, EXPERT_PARAM_BOUNDS['preflop.oopThreeBetMult']),
      fourBetMult: clampScalar(p?.fourBetMult, d.preflop.fourBetMult, EXPERT_PARAM_BOUNDS['preflop.fourBetMult']),
      fourBetJamStackRatio: clampScalar(p?.fourBetJamStackRatio, d.preflop.fourBetJamStackRatio, EXPERT_PARAM_BOUNDS['preflop.fourBetJamStackRatio']),
      huBtnVs3BetDefendShift: clampScalar(p?.huBtnVs3BetDefendShift, d.preflop.huBtnVs3BetDefendShift, EXPERT_PARAM_BOUNDS['preflop.huBtnVs3BetDefendShift']),
      largeOpenReqEqThreshold: clampScalar(p?.largeOpenReqEqThreshold, d.preflop.largeOpenReqEqThreshold, EXPERT_PARAM_BOUNDS['preflop.largeOpenReqEqThreshold']),
      largeOpenCutSlope: clampScalar(p?.largeOpenCutSlope, d.preflop.largeOpenCutSlope, EXPERT_PARAM_BOUNDS['preflop.largeOpenCutSlope']),
      largeOpenMaxCut: clampScalar(p?.largeOpenMaxCut, d.preflop.largeOpenMaxCut, EXPERT_PARAM_BOUNDS['preflop.largeOpenMaxCut']),
    },
    flop: {
      eqrIp: clampScalar(f?.eqrIp, d.flop.eqrIp, EXPERT_PARAM_BOUNDS['flop.eqrIp']),
      eqrOop: clampScalar(f?.eqrOop, d.flop.eqrOop, EXPERT_PARAM_BOUNDS['flop.eqrOop']),
      impliedBonusStrongDraw: clampScalar(f?.impliedBonusStrongDraw, d.flop.impliedBonusStrongDraw, EXPERT_PARAM_BOUNDS['flop.impliedBonusStrongDraw']),
      impliedBonusBackdoorIp: clampScalar(f?.impliedBonusBackdoorIp, d.flop.impliedBonusBackdoorIp, EXPERT_PARAM_BOUNDS['flop.impliedBonusBackdoorIp']),
      donkWideBlendWeight: clampScalar(f?.donkWideBlendWeight, d.flop.donkWideBlendWeight, EXPERT_PARAM_BOUNDS['flop.donkWideBlendWeight']),
      donkExtraFoldEq: clampScalar(f?.donkExtraFoldEq, d.flop.donkExtraFoldEq, EXPERT_PARAM_BOUNDS['flop.donkExtraFoldEq']),
      highAdvDryExtraFoldEq: clampScalar(f?.highAdvDryExtraFoldEq, d.flop.highAdvDryExtraFoldEq, EXPERT_PARAM_BOUNDS['flop.highAdvDryExtraFoldEq']),
      calledEqrIp: clampScalar(f?.calledEqrIp, d.flop.calledEqrIp, EXPERT_PARAM_BOUNDS['flop.calledEqrIp']),
      calledEqrOop: clampScalar(f?.calledEqrOop, d.flop.calledEqrOop, EXPERT_PARAM_BOUNDS['flop.calledEqrOop']),
      counterRaiseWetMult: clampScalar(f?.counterRaiseWetMult, d.flop.counterRaiseWetMult, EXPERT_PARAM_BOUNDS['flop.counterRaiseWetMult']),
      counterRaiseIpAdd: clampScalar(f?.counterRaiseIpAdd, d.flop.counterRaiseIpAdd, EXPERT_PARAM_BOUNDS['flop.counterRaiseIpAdd']),
      counterRaiseOopAdd: clampScalar(f?.counterRaiseOopAdd, d.flop.counterRaiseOopAdd, EXPERT_PARAM_BOUNDS['flop.counterRaiseOopAdd']),
      oopCallerLeadEqThreshold: clampScalar(f?.oopCallerLeadEqThreshold, d.flop.oopCallerLeadEqThreshold, EXPERT_PARAM_BOUNDS['flop.oopCallerLeadEqThreshold']),
      potControlPenaltyPotFrac: clampScalar(f?.potControlPenaltyPotFrac, d.flop.potControlPenaltyPotFrac, EXPERT_PARAM_BOUNDS['flop.potControlPenaltyPotFrac']),
      drySizingFracs: clampMonotonicSizing(f?.drySizingFracs, d.flop.drySizingFracs, EXPERT_PARAM_BOUNDS['flop.drySizingFracs']) as [number, number, number],
      wetSizingFracs: clampMonotonicSizing(f?.wetSizingFracs, d.flop.wetSizingFracs, EXPERT_PARAM_BOUNDS['flop.wetSizingFracs']) as [number, number, number],
      facingBetRaisePotFrac: clampScalar(f?.facingBetRaisePotFrac, d.flop.facingBetRaisePotFrac, EXPERT_PARAM_BOUNDS['flop.facingBetRaisePotFrac']),
      softmaxTempPotFrac: clampScalar(f?.softmaxTempPotFrac, d.flop.softmaxTempPotFrac, EXPERT_PARAM_BOUNDS['flop.softmaxTempPotFrac']),
      softmaxMaxGapPotFrac: clampScalar(f?.softmaxMaxGapPotFrac, d.flop.softmaxMaxGapPotFrac, EXPERT_PARAM_BOUNDS['flop.softmaxMaxGapPotFrac']),
    },
    turn: {
      betFractions: clampMonotonicSizing(t?.betFractions, d.turn.betFractions, EXPERT_PARAM_BOUNDS['turn.betFractions']) as [number, number],
      eqrIp: clampScalar(t?.eqrIp, d.turn.eqrIp, EXPERT_PARAM_BOUNDS['turn.eqrIp']),
      eqrOop: clampScalar(t?.eqrOop, d.turn.eqrOop, EXPERT_PARAM_BOUNDS['turn.eqrOop']),
      checkEqrIp: clampScalar(t?.checkEqrIp, d.turn.checkEqrIp, EXPERT_PARAM_BOUNDS['turn.checkEqrIp']),
      checkEqrOop: clampScalar(t?.checkEqrOop, d.turn.checkEqrOop, EXPERT_PARAM_BOUNDS['turn.checkEqrOop']),
      impliedBonusStrongDraw: clampScalar(t?.impliedBonusStrongDraw, d.turn.impliedBonusStrongDraw, EXPERT_PARAM_BOUNDS['turn.impliedBonusStrongDraw']),
      calledEqrIp: clampScalar(t?.calledEqrIp, d.turn.calledEqrIp, EXPERT_PARAM_BOUNDS['turn.calledEqrIp']),
      calledEqrOop: clampScalar(t?.calledEqrOop, d.turn.calledEqrOop, EXPERT_PARAM_BOUNDS['turn.calledEqrOop']),
      dcfrPriorWeight: clampScalar(t?.dcfrPriorWeight, d.turn.dcfrPriorWeight, EXPERT_PARAM_BOUNDS['turn.dcfrPriorWeight']),
      evTempPotFrac: clampScalar(t?.evTempPotFrac, d.turn.evTempPotFrac, EXPERT_PARAM_BOUNDS['turn.evTempPotFrac']),
      evMaxLossPotFrac: clampScalar(t?.evMaxLossPotFrac, d.turn.evMaxLossPotFrac, EXPERT_PARAM_BOUNDS['turn.evMaxLossPotFrac']),
    },
    river: {
      betFractions: clampMonotonicSizing(r?.betFractions, d.river.betFractions, EXPERT_PARAM_BOUNDS['river.betFractions']) as [number, number, number],
      purifyThreshold: clampScalar(r?.purifyThreshold, d.river.purifyThreshold, EXPERT_PARAM_BOUNDS['river.purifyThreshold']),
    },
    stratifiedRangeEv:
      typeof partial?.stratifiedRangeEv === 'boolean'
        ? partial.stratifiedRangeEv
        : Boolean(d.stratifiedRangeEv),
  };
  if (typeof partial?.stratifiedFlopEv === 'boolean') {
    result.stratifiedFlopEv = partial.stratifiedFlopEv;
  }
  if (typeof partial?.stratifiedTurnEv === 'boolean') {
    result.stratifiedTurnEv = partial.stratifiedTurnEv;
  }
  result.stratifiedFlopContinuing =
    typeof partial?.stratifiedFlopContinuing === 'boolean'
      ? partial.stratifiedFlopContinuing
      : Boolean(d.stratifiedFlopContinuing);
  result.stratifiedTurnContinuing =
    typeof partial?.stratifiedTurnContinuing === 'boolean'
      ? partial.stratifiedTurnContinuing
      : Boolean(d.stratifiedTurnContinuing);
  if (typeof partial?.scalePostflopBluffFloor === 'boolean') {
    result.scalePostflopBluffFloor = partial.scalePostflopBluffFloor;
  }
  result.flopRaiseCallEqrPenalty =
    typeof partial?.flopRaiseCallEqrPenalty === 'number' &&
    Number.isFinite(partial.flopRaiseCallEqrPenalty)
      ? round6(Math.max(0, Math.min(0.5, partial.flopRaiseCallEqrPenalty)))
      : d.flopRaiseCallEqrPenalty;
  result.postflopBluffScale =
    typeof partial?.postflopBluffScale === 'number' && Number.isFinite(partial.postflopBluffScale)
      ? round6(Math.max(0.25, Math.min(1.5, partial.postflopBluffScale)))
      : d.postflopBluffScale;
  if (
    typeof partial?.flopWeakCallEqrPenalty === 'number' &&
    Number.isFinite(partial.flopWeakCallEqrPenalty)
  ) {
    result.flopWeakCallEqrPenalty = round6(Math.max(0, Math.min(0.65, partial.flopWeakCallEqrPenalty)));
  }
  if (
    typeof partial?.flopWeakCallEqrPivot === 'number' &&
    Number.isFinite(partial.flopWeakCallEqrPivot)
  ) {
    result.flopWeakCallEqrPivot = round6(Math.max(0.35, Math.min(0.65, partial.flopWeakCallEqrPivot)));
  }
  result.massCalibratedBluffs =
    typeof partial?.massCalibratedBluffs === 'boolean'
      ? partial.massCalibratedBluffs
      : Boolean(d.massCalibratedBluffs);
  result.realisticSmallBetFoldCap =
    typeof partial?.realisticSmallBetFoldCap === 'boolean'
      ? partial.realisticSmallBetFoldCap
      : Boolean(d.realisticSmallBetFoldCap);
  result.turnCounterRaiseRisk =
    typeof partial?.turnCounterRaiseRisk === 'number' &&
    Number.isFinite(partial.turnCounterRaiseRisk)
      ? round6(Math.max(0, Math.min(2.0, partial.turnCounterRaiseRisk)))
      : d.turnCounterRaiseRisk;
  if (
    typeof partial?.turnWeakCallEqrPenalty === 'number' &&
    Number.isFinite(partial.turnWeakCallEqrPenalty)
  ) {
    result.turnWeakCallEqrPenalty = round6(Math.max(0, Math.min(0.65, partial.turnWeakCallEqrPenalty)));
  }
  if (
    typeof partial?.turnWeakCallEqrPivot === 'number' &&
    Number.isFinite(partial.turnWeakCallEqrPivot)
  ) {
    result.turnWeakCallEqrPivot = round6(Math.max(0.35, Math.min(0.65, partial.turnWeakCallEqrPivot)));
  }
  result.riverBluffScale =
    typeof partial?.riverBluffScale === 'number' && Number.isFinite(partial.riverBluffScale)
      ? round6(Math.max(0.15, Math.min(1.5, partial.riverBluffScale)))
      : d.riverBluffScale;
  if (
    partial?.massCalibratedBluffsMinStreet === 'flop' ||
    partial?.massCalibratedBluffsMinStreet === 'turn' ||
    partial?.massCalibratedBluffsMinStreet === 'river'
  ) {
    result.massCalibratedBluffsMinStreet = partial.massCalibratedBluffsMinStreet;
  }
  result.riverSolveFromPreBetRoot =
    typeof partial?.riverSolveFromPreBetRoot === 'boolean'
      ? partial.riverSolveFromPreBetRoot
      : Boolean(d.riverSolveFromPreBetRoot);
  if (typeof partial?.turnSolveFromPreBetRoot === 'boolean') {
    result.turnSolveFromPreBetRoot = partial.turnSolveFromPreBetRoot;
  }
  if (typeof partial?.turnUsePureDcfr === 'boolean') {
    result.turnUsePureDcfr = partial.turnUsePureDcfr;
  }
  result.passiveLineBluffScale =
    typeof partial?.passiveLineBluffScale === 'number' &&
    Number.isFinite(partial.passiveLineBluffScale)
      ? round6(Math.max(0.2, Math.min(1.0, partial.passiveLineBluffScale)))
      : d.passiveLineBluffScale;
  result.sixMaxRangeTracking =
    typeof partial?.sixMaxRangeTracking === 'boolean'
      ? partial.sixMaxRangeTracking
      : Boolean(d.sixMaxRangeTracking);
  result.dynamicTableSize =
    typeof partial?.dynamicTableSize === 'boolean'
      ? partial.dynamicTableSize
      : Boolean(d.dynamicTableSize);
  result.shortStackPreflopEngine =
    typeof partial?.shortStackPreflopEngine === 'boolean'
      ? partial.shortStackPreflopEngine
      : Boolean(d.shortStackPreflopEngine);
  result.sizingAwareBetTracking =
    typeof partial?.sizingAwareBetTracking === 'boolean'
      ? partial.sizingAwareBetTracking
      : Boolean(d.sizingAwareBetTracking);
  const rangeOverrides = sanitizeRangeTrackingOverrides(partial?.rangeTrackingOverrides);
  if (rangeOverrides) {
    result.rangeTrackingOverrides = rangeOverrides;
  }
  result.nativeMultiwayPostflop =
    typeof partial?.nativeMultiwayPostflop === 'boolean'
      ? partial.nativeMultiwayPostflop
      : Boolean(d.nativeMultiwayPostflop);
  result.multiwayPostflopV2 =
    typeof partial?.multiwayPostflopV2 === 'boolean'
      ? partial.multiwayPostflopV2
      : Boolean(d.multiwayPostflopV2);
  const mwOverrides = sanitizeMultiwayOverrides(partial?.multiwayOverrides);
  if (mwOverrides) {
    result.multiwayOverrides = mwOverrides;
  }
  const sixMaxPreflopOverrides = sanitizeSixMaxPreflopOverrides(
    partial?.sixMaxPreflopOverrides
  );
  if (sixMaxPreflopOverrides) {
    result.sixMaxPreflopOverrides = sixMaxPreflopOverrides;
  }
  const sixMaxPostflopOverrides = sanitizeSixMaxPostflopOverrides(
    partial?.sixMaxPostflopOverrides
  );
  if (sixMaxPostflopOverrides) {
    result.sixMaxPostflopOverrides = sixMaxPostflopOverrides;
  }
  return result;
}
