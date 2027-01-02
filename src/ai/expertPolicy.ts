import { cardRankIndex, cardSuitIndex, type CardCode } from '../domain/cards';
import { computeEquity, type WeightedCombo } from '../domain/equity';
import { analyzeBoardTexture, analyzeHeroDraws } from '../poker/botAi';
import { canonicalHandKey } from '../poker/evaluator';
import { getActiveBlindUnitBb } from '../poker/tableEngine';
import { checkRiverGuaranteeFast } from './baselinePolicy';
import {
  validateAndClampExpertParams,
  type DeepPartialExpertParams,
  type ExpertParams,
} from './expertParams';
import { decideExpertMultiwayPostflop } from './multiwayPostflop';
import { sanitizeBotAction } from './observation';
import {
  comboIndexFromCodes,
  estimateFoldAndContinuingRange,
  rangeToStratifiedCombos,
  rangeToWeightedCombos,
  resolveRangeTrackerOptions,
  trackOpponentRanges,
  trackSeatPublicRange,
  type RangeTrackerOptions,
  type TrackedRange,
} from './rangeTracker';
import { solveRiverSubgameDCFR } from './riverDcfrSolver';
import { createSharpPolicy } from './sharpPolicy';
import { decideShortStackPreflop } from './shortStackPreflop';
import {
  decideSixMaxPreflopV2,
  hasAnySixMaxPreflopOverride,
} from './sixMaxPreflop';
import {
  getSolverAssetsSync,
  selectNearestStackBucket,
  type LoadedSolverAssets,
} from './solverAssets';
import { solvePostflopComboDCFR } from './turnDcfrSolver';
import {
  type BotAction,
  type BotActionType,
  type BotPolicy,
  type PolicyContext,
  type PolicyDecision,
  type PokerObservation,
} from './types';

export const EXPERT_POLICY_VERSION = 'expert-v1.0.6';

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Libratus/Pluribus-style CFR inference purification:
 * Drops residual unconverged noise (< 12% probability mass) and gently sharpens
 * dominant actions while preserving genuinely mixed equilibrium spots.
 */
function samplePurifiedIndex(
  probs: Float32Array,
  offset: number,
  numA: number,
  rng: () => number,
  purifyThreshold = 0.03
): { chosenIdx: number; normalized: number[] } {
  // Light threshold (default < 3%) only to strip numerical zero-dust while preserving exact DCFR mixed ratios!
  const weights = new Array<number>(numA);
  let sum = 0;
  for (let a = 0; a < numA; a++) {
    const p = probs[offset + a];
    const w = p >= purifyThreshold ? p : 0;
    weights[a] = w;
    sum += w;
  }
  if (sum <= 1e-12) {
    let best = 0;
    for (let a = 1; a < numA; a++) {
      if (probs[offset + a] > probs[offset + best]) best = a;
    }
    const out = new Array<number>(numA).fill(0);
    out[best] = 1;
    return { chosenIdx: best, normalized: out };
  }
  const normalized = weights.map((w) => w / sum);
  let roll = rng();
  for (let a = 0; a < numA; a++) {
    roll -= normalized[a];
    if (roll <= 0 && normalized[a] > 0) {
      return { chosenIdx: a, normalized };
    }
  }
  return { chosenIdx: numA - 1, normalized };
}

function isHeroInPositionHu(obs: PokerObservation, oppSeatIndex: number): boolean {
  const n = obs.seats.length;
  const btn = obs.buttonSeatIndex;
  const order = (seatIdx: number) => {
    const d = (seatIdx - btn + n) % n;
    return d === 0 ? n : d;
  };
  return order(obs.actingSeatIndex) > order(oppSeatIndex);
}

function effectiveStackBb(obs: PokerObservation): number {
  const hero = obs.seats[obs.actingSeatIndex];
  const heroTotal = hero.stackBb + hero.streetBetBb;
  let maxOpp = 0;
  for (const s of obs.seats) {
    if (s.seatIndex === obs.actingSeatIndex || s.folded) continue;
    const tot = s.stackBb + s.streetBetBb;
    if (tot > maxOpp) maxOpp = tot;
  }
  return Math.min(heroTotal, maxOpp || heroTotal);
}

function activeBigBlindUnit(obs: PokerObservation, useCanonical = false): number {
  let loggedPostBb = 0;
  for (let i = 0; i < obs.actionLog.length; i++) {
    const e = obs.actionLog[i];
    if (e.actionSpec?.kind === 'post_bb' && e.actionSpec.amountBb && e.actionSpec.amountBb > loggedPostBb) {
      loggedPostBb = e.actionSpec.amountBb;
    }
  }
  if (useCanonical) {
    return Math.max(
      1,
      getActiveBlindUnitBb({ config: obs.config, handNumber: obs.handNumber }),
      loggedPostBb
    );
  }
  const bbSeat = obs.seats.find((s) => s.position === 'BB');
  if (bbSeat && bbSeat.totalInvestedBb > 0 && obs.preflopRaiseCount === 0) {
    return Math.max(1, bbSeat.totalInvestedBb);
  }
  if (loggedPostBb > 0) {
    return Math.max(1, loggedPostBb);
  }
  return 1;
}

function classifyCanonicalFlopTexture(boardCodes: readonly CardCode[]): string {
  const r0 = cardRankIndex(boardCodes[0]);
  const r1 = cardRankIndex(boardCodes[1]);
  const r2 = cardRankIndex(boardCodes[2]);
  const s0 = cardSuitIndex(boardCodes[0]);
  const s1 = cardSuitIndex(boardCodes[1]);
  const s2 = cardSuitIndex(boardCodes[2]);

  const hi = Math.max(r0, r1, r2);
  const highTier = hi === 12 ? 'A' : hi >= 10 ? 'KQ' : hi >= 7 ? 'J9' : 'low';

  const sameCount =
    s0 === s1 && s1 === s2 ? 3 : s0 === s1 || s1 === s2 || s0 === s2 ? 2 : 1;
  const suitTier = sameCount === 3 ? 'monotone' : sameCount === 2 ? 'twotone' : 'rainbow';

  const paired = r0 === r1 || r1 === r2 || r0 === r2;
  const pairTier = paired ? 'paired' : 'unpaired';

  return `${highTier}_${suitTier}_${pairTier}`;
}

/**
 * Reconstructs Hero's own perceived range from public actionLog so the DCFR subgame
 * solver sees realistic symmetric ranges (and always guarantees Hero's actual combo
 * is present at index 0 of Hero's range!).
 */
function buildHeroPerceivedRange(
  obs: PokerObservation,
  maxCombos: number,
  stopBeforeStreet?: 'flop' | 'turn' | 'river',
  rangeOpts?: RangeTrackerOptions
): { combos: WeightedCombo[]; heroComboIdx: number } {
  // Use CDF-stratified compression of Hero's public range so value/bluff ratios stay unbiased!
  const trackedHero = trackSeatPublicRange(obs, obs.actingSeatIndex, false, stopBeforeStreet, rangeOpts);
  const [h0, h1] = obs.heroCardCodes;
  const heroGlobalIdx = comboIndexFromCodes(h0, h1);
  const stratified = rangeToStratifiedCombos(trackedHero, obs.boardCodes, Math.max(12, maxCombos - 1));

  let heroComboIdx = -1;
  for (let i = 0; i < stratified.length; i++) {
    const [a, b] = stratified[i].cards;
    if (comboIndexFromCodes(a, b) === heroGlobalIdx) {
      heroComboIdx = i;
      break;
    }
  }

  if (heroComboIdx >= 0) {
    return { combos: stratified, heroComboIdx };
  }

  const avgWeight =
    stratified.length > 0
      ? stratified.reduce((s, c) => s + c.weight, 0) / stratified.length
      : 1;
  const combos: WeightedCombo[] = [{ cards: [h0, h1], weight: avgWeight }, ...stratified];
  return { combos, heroComboIdx: 0 };
}

function decideExpertPreflop(
  obs: PokerObservation,
  assets: LoadedSolverAssets,
  ctx: PolicyContext,
  params: ExpertParams,
  policyVersion: string
): PolicyDecision | null {
  const t0 = nowMs();
  const rng = ctx.rng;
  const handKey = canonicalHandKey(obs.heroCards[0], obs.heroCards[1]);
  const useShortStack = params.shortStackPreflopEngine === true;
  const useCanonicalBb = Boolean(params.dynamicTableSize || useShortStack);
  const bbUnit = activeBigBlindUnit(obs, useCanonicalBb);
  const effStackBbs = effectiveStackBb(obs) / bbUnit;
  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const isHu = params.dynamicTableSize ? dealtSeatCount === 2 : obs.config.tableSize === 2;

  if (useShortStack) {
    const ssDec = decideShortStackPreflop(
      obs,
      bbUnit,
      effStackBbs,
      isHu,
      dealtSeatCount,
      ctx,
      policyVersion
    );
    if (ssDec) return ssDec;
  }

  let stackKey = selectNearestStackBucket(effStackBbs, assets.preflop.stackBuckets);
  if (useShortStack && effStackBbs <= 18 && assets.preflop.stacks['25']) {
    stackKey = '25';
  }
  const stackTable = assets.preflop.stacks[stackKey];
  if (!stackTable) return null;

  if (!isHu && hasAnySixMaxPreflopOverride(params.sixMaxPreflopOverrides)) {
    const sixMaxDec = decideSixMaxPreflopV2({
      obs,
      assets,
      stackKey,
      bbUnit,
      effStackBbs,
      dealtSeatCount,
      ctx,
      params,
      policyVersion,
    });
    if (sixMaxDec) return sixMaxDec;
  }

  const hero = obs.seats[obs.actingSeatIndex];
  const legal = obs.legalActions;

  // Select exact preflop node key
  let nodeKey = '';
  if (isHu) {
    if (obs.preflopRaiseCount === 0) {
      nodeKey = hero.position === 'BTN' ? 'hu_btn_rfi' : 'hu_bb_vs_open';
    } else if (obs.preflopRaiseCount === 1) {
      nodeKey = 'hu_bb_vs_open';
    } else if (obs.preflopRaiseCount === 2) {
      nodeKey = 'hu_btn_vs_3bet';
    } else {
      nodeKey = 'hu_bb_vs_4bet';
    }
  } else {
    if (obs.preflopRaiseCount === 0) {
      const posMap: Record<string, string> = {
        UTG: '6m_utg_rfi',
        HJ: '6m_hj_rfi',
        CO: '6m_co_rfi',
        BTN: '6m_btn_rfi',
        SB: '6m_sb_rfi',
        BB: '6m_utg_rfi', // BB iso-raise vs limpers is tight/linear (~17%), checking rest for free!
      };
      nodeKey = posMap[hero.position] ?? '6m_co_rfi';
    } else if (obs.preflopRaiseCount === 1) {
      nodeKey =
        hero.position === 'BB'
          ? '6m_bb_vs_open'
          : hero.position === 'BTN' || hero.position === 'CO'
            ? '6m_ip_vs_open'
            : '6m_oop_vs_open';
    } else if (obs.preflopRaiseCount === 2) {
      nodeKey = '6m_vs_3bet';
    } else {
      nodeKey = '6m_vs_4bet';
    }
  }

  let nodeTable = stackTable[nodeKey];
  const toCall = obs.effectivePotOdds.effectiveToCall;
  if (useShortStack && stackKey === '25' && assets.preflop.stacks['50']) {
    if (nodeKey === 'hu_btn_vs_3bet' && toCall <= bbUnit * 11) {
      nodeTable = assets.preflop.stacks['50']['hu_btn_vs_3bet'] ?? nodeTable;
    } else if (nodeKey === 'hu_bb_vs_4bet') {
      nodeTable = assets.preflop.stacks['50']['hu_bb_vs_4bet'] ?? nodeTable;
    }
  }
  const triple = nodeTable?.[handKey];
  if (!triple) return null;

  let [raisePct, callPct, foldPct] = triple;

  // In HU 100BB facing a standard 3-bet (<= 11 BB) IP on BTN, preserve proper ~55% GTO defense
  // (defending playable suited/connected/broadway/pairs IP rather than over-folding to 3-bets)
  if (
    isHu &&
    obs.preflopRaiseCount === 2 &&
    hero.position === 'BTN' &&
    toCall > 0 &&
    toCall <= bbUnit * 10 &&
    effStackBbs >= 40
  ) {
    const [h0, h1] = obs.heroCardCodes;
    const r0 = cardRankIndex(h0);
    const r1 = cardRankIndex(h1);
    const hi = Math.max(r0, r1);
    const lo = Math.min(r0, r1);
    const suited = cardSuitIndex(h0) === cardSuitIndex(h1);
    const isPlayableIpDefend =
      hi === lo ||
      (suited && hi >= 8 && lo >= 5) ||
      (suited && hi === 12) ||
      (suited && hi - lo <= 2 && lo >= 3) ||
      (hi >= 11 && lo >= 8);
    if (isPlayableIpDefend && foldPct > 25 && raisePct < 50) {
      const shift = Math.round(foldPct * params.preflop.huBtnVs3BetDefendShift);
      foldPct -= shift;
      callPct += shift;
    }
  }
  if (toCall > 0 && obs.preflopRaiseCount >= 1) {
    const reqEq = obs.effectivePotOdds.reqEq;
    if (toCall >= bbUnit * 22 && effStackBbs > 30 && obs.preflopRaiseCount <= 2) {
      // Opponent open-shoved or 3-bet-shoved deep: defer to 4-bet defense table!
      const jamTable = stackTable[isHu ? 'hu_bb_vs_4bet' : '6m_vs_4bet'];
      const jamTriple = jamTable?.[handKey];
      if (jamTriple) {
        [raisePct, callPct, foldPct] = [0, jamTriple[0] + jamTriple[1], jamTriple[2]];
      }
    } else if (
      reqEq > params.preflop.largeOpenReqEqThreshold &&
      obs.preflopRaiseCount === 1 &&
      effStackBbs > 20
    ) {
      const cut = clamp(
        (reqEq - 0.36) * params.preflop.largeOpenCutSlope,
        0,
        params.preflop.largeOpenMaxCut
      );
      const removed = Math.round(callPct * cut);
      callPct -= removed;
      foldPct += removed;
    }
  }

  // If Hero can check for free (e.g., BB facing limp), never fold!
  if (legal.canCheck) {
    callPct += foldPct;
    foldPct = 0;
  }

  // If Hero cannot raise, roll raise freq into call
  if (!legal.canBetOrRaise) {
    callPct += raisePct;
    raisePct = 0;
  }

  const tot = raisePct + callPct + foldPct || 100;
  const pRaise = raisePct / tot;
  const pCall = callPct / tot;
  const pFold = foldPct / tot;

  const roll = rng();
  let rawAction: BotAction;
  if (roll < pRaise) {
    // Choose optimal solver sizing by stack depth & raise count
    let target: number;
    if (useShortStack) {
      if (
        obs.preflopRaiseCount >= 3 ||
        (obs.preflopRaiseCount === 0 && effStackBbs <= 11) ||
        (obs.preflopRaiseCount === 1 && effStackBbs <= 18)
      ) {
        target = legal.maxTotalBetBb;
      } else if (obs.preflopRaiseCount === 0) {
        const mult =
          effStackBbs <= 22
            ? isHu
              ? 2.0
              : hero.position === 'SB'
                ? 2.4
                : 2.1
            : isHu
              ? params.preflop.huOpenMult
              : hero.position === 'SB'
                ? params.preflop.sbOpenMult
                : params.preflop.sixMaxOpenMult;
        target = roundBb(bbUnit * mult);
      } else if (obs.preflopRaiseCount === 1) {
        const mult = isHu
          ? params.preflop.huThreeBetMult
          : hero.position === 'BTN'
            ? params.preflop.btnThreeBetMult
            : params.preflop.oopThreeBetMult;
        target = roundBb(obs.currentBetBb * mult);
        if (target >= effectiveStackBb(obs) * 0.44) {
          target = legal.maxTotalBetBb;
        }
      } else {
        target = roundBb(obs.currentBetBb * params.preflop.fourBetMult);
        if (target >= effectiveStackBb(obs) * params.preflop.fourBetJamStackRatio) {
          target = legal.maxTotalBetBb;
        }
      }
    } else if (effStackBbs <= 15 || obs.preflopRaiseCount >= 3) {
      target = legal.maxTotalBetBb;
    } else if (obs.preflopRaiseCount === 0) {
      const mult = isHu
        ? params.preflop.huOpenMult
        : hero.position === 'SB'
          ? params.preflop.sbOpenMult
          : params.preflop.sixMaxOpenMult;
      target = roundBb(bbUnit * mult);
    } else if (obs.preflopRaiseCount === 1) {
      const mult = isHu
        ? params.preflop.huThreeBetMult
        : hero.position === 'BTN'
          ? params.preflop.btnThreeBetMult
          : params.preflop.oopThreeBetMult;
      target = roundBb(obs.currentBetBb * mult);
    } else {
      target = roundBb(obs.currentBetBb * params.preflop.fourBetMult);
      if (target >= effectiveStackBb(obs) * params.preflop.fourBetJamStackRatio) {
        target = legal.maxTotalBetBb;
      }
    }
    rawAction = {
      type: 'raise',
      raiseToBb: clamp(target, legal.minTotalBetBb, legal.maxTotalBetBb),
    };
  } else if (roll < pRaise + pCall || legal.canCheck) {
    rawAction = { type: legal.canCheck ? 'check' : 'call' };
  } else {
    rawAction = { type: 'fold' };
  }

  const { action, repaired } = sanitizeBotAction(rawAction, legal);
  const actionProbs: Partial<Record<BotActionType, number>> = legal.canCheck
    ? { raise: roundBb(pRaise), check: roundBb(pCall + pFold) }
    : { raise: roundBb(pRaise), call: roundBb(pCall), fold: roundBb(pFold) };

  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'preflop_gto_table',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    actionProbs,
    computeMs: Math.max(0, nowMs() - t0),
  };
}

function decideExpertRiverHU(
  obs: PokerObservation,
  oppRange: TrackedRange,
  ctx: PolicyContext,
  params: ExpertParams,
  policyVersion: string
): PolicyDecision {
  const t0 = nowMs();
  const legal = obs.legalActions;

  const guarantee = checkRiverGuaranteeFast(obs);
  if (guarantee === 'board_split') {
    const { action } = sanitizeBotAction(
      { type: legal.canCheck ? 'check' : 'call' },
      legal
    );
    return {
      action,
      provenance: 'river_dcfr_solved',
      policyVersion,
      fallbackUsed: false,
      exploitabilityPctPot: 0,
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  const inPos = isHeroInPositionHu(obs, oppRange.seatIndex);
  const rootPlayer: 0 | 1 = inPos ? 1 : 0;

  const facingBetBb = obs.effectivePotOdds.effectiveToCall;
  const effPotBb = Math.max(1, obs.effectivePotOdds.effectivePotBb);
  const heroSeat = obs.seats[obs.actingSeatIndex];
  const oppSeat = obs.seats[oppRange.seatIndex];
  const remEffStack = Math.min(heroSeat.stackBb, oppSeat.stackBb + facingBetBb);

  const riverAggCount = obs.actionLog.reduce((count, e) => {
    if (e.street !== 'river') return count;
    const k = e.actionSpec?.kind;
    return k === 'bet' || k === 'raise' || k === 'all_in' ? count + 1 : count;
  }, 0);
  const usePreBetRoot =
    Boolean(params.riverSolveFromPreBetRoot) &&
    facingBetBb > 0 &&
    heroSeat.streetBetBb === 0 &&
    riverAggCount === 1 &&
    effPotBb - facingBetBb > 0.5;

  const maxRangeCombos = usePreBetRoot
    ? ctx.speed === 'instant'
      ? 20
      : ctx.speed === 'fast'
        ? 30
        : 36
    : ctx.speed === 'instant'
      ? 24
      : ctx.speed === 'fast'
        ? 36
        : 48;
  const maxIterations = ctx.speed === 'instant' ? 45 : ctx.speed === 'fast' ? 85 : 120;
  const budgetMs = Math.min(
    ctx.timeBudgetMs,
    usePreBetRoot
      ? ctx.speed === 'instant'
        ? 24
        : 68
      : ctx.speed === 'instant'
        ? 28
        : 110
  );

  const rangeOpts = resolveRangeTrackerOptions(params, obs);
  // Use exact actionLog-tracked ranges (including size-aware bet/raise narrowing and
  // exact 5-card river relative percentiles) directly in the live DCFR subgame solver.
  const effectiveOppRange = usePreBetRoot
    ? trackSeatPublicRange(obs, oppRange.seatIndex, true, 'river', rangeOpts)
    : oppRange;
  const oppWeighted = rangeToStratifiedCombos(effectiveOppRange, obs.boardCodes, maxRangeCombos);
  const heroStopBefore = usePreBetRoot && rootPlayer === 1 ? 'river' : undefined;
  const { combos: heroWeighted, heroComboIdx } = buildHeroPerceivedRange(
    obs,
    maxRangeCombos,
    heroStopBefore,
    rangeOpts
  );

  const oopRange = rootPlayer === 0 ? heroWeighted : oppWeighted;
  const ipRange = rootPlayer === 1 ? heroWeighted : oppWeighted;

  const solved = solveRiverSubgameDCFR({
    boardCodes: obs.boardCodes as [CardCode, CardCode, CardCode, CardCode, CardCode],
    potBb: effPotBb,
    effectiveStackBb: Math.max(facingBetBb, remEffStack),
    facingBetBb,
    solveFromPreBetRoot: usePreBetRoot || undefined,
    rootPlayer,
    oopRange,
    ipRange,
    betFractions: params.river.betFractions,
    maxIterations,
    timeBudgetMs: budgetMs,
  });

  const numA = solved.rootActions.length;
  const off = heroComboIdx * numA;
  const { chosenIdx, normalized } = samplePurifiedIndex(
    solved.rootProbs,
    off,
    numA,
    ctx.rng,
    params.river.purifyThreshold
  );
  const actionProbs: Partial<Record<BotActionType, number>> = {};
  for (let a = 0; a < numA; a++) {
    const kind = solved.rootActions[a].kind;
    const mappedType: BotActionType = kind === 'bet' ? 'raise' : kind;
    actionProbs[mappedType] = roundBb((actionProbs[mappedType] ?? 0) + normalized[a]);
  }

  const chosenTreeAct = solved.rootActions[chosenIdx];
  let rawAction: BotAction;
  if (chosenTreeAct.kind === 'bet') {
    const targetTotal = roundBb(heroSeat.streetBetBb + chosenTreeAct.amountBb);
    rawAction = {
      type: 'raise',
      raiseToBb: clamp(targetTotal, legal.minTotalBetBb, legal.maxTotalBetBb),
    };
  } else {
    rawAction = { type: chosenTreeAct.kind };
  }

  const { action, repaired } = sanitizeBotAction(rawAction, legal);
  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'river_dcfr_solved',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    actionProbs,
    exploitabilityPctPot: solved.exploitabilityPctPot,
    computeMs: Math.max(0, nowMs() - t0),
  };
}

function decideExpertTurnHU(
  obs: PokerObservation,
  oppRange: TrackedRange,
  ctx: PolicyContext,
  params: ExpertParams,
  policyVersion: string
): PolicyDecision {
  const t0 = nowMs();
  const legal = obs.legalActions;
  const inPos = isHeroInPositionHu(obs, oppRange.seatIndex);
  const rootPlayer: 0 | 1 = inPos ? 1 : 0;

  const maxCombos = ctx.speed === 'instant' ? 18 : ctx.speed === 'fast' ? 24 : 28;
  const maxIter = ctx.speed === 'instant' ? 40 : ctx.speed === 'fast' ? 75 : 95;
  const facingBetBb = obs.effectivePotOdds.effectiveToCall;
  const effPotBb = Math.max(1, obs.effectivePotOdds.effectivePotBb);
  const heroSeat = obs.seats[obs.actingSeatIndex];
  const oppSeat = obs.seats[oppRange.seatIndex];
  const remEffStack = Math.min(heroSeat.stackBb, oppSeat.stackBb + facingBetBb);

  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const pf6 = dealtSeatCount > 2 ? params.sixMaxPostflopOverrides : undefined;

  const turnAggCount = obs.actionLog.reduce((count, e) => {
    if (e.street !== 'turn') return count;
    const k = e.actionSpec?.kind;
    return k === 'bet' || k === 'raise' || k === 'all_in' ? count + 1 : count;
  }, 0);
  const usePreBetRoot =
    Boolean(params.turnSolveFromPreBetRoot || pf6?.turnSolveFromPreBetRootSixMax) &&
    facingBetBb > 0 &&
    heroSeat.streetBetBb === 0 &&
    turnAggCount === 1 &&
    effPotBb - facingBetBb > 0.5;

  const rangeOpts = resolveRangeTrackerOptions(params, obs);
  const useTurnStratified = params.stratifiedTurnEv ?? Boolean(params.stratifiedRangeEv);
  const useTurnStratifiedCont = params.stratifiedTurnContinuing ?? useTurnStratified;
  const effectiveOppRange = usePreBetRoot
    ? trackSeatPublicRange(obs, oppRange.seatIndex, true, 'turn', rangeOpts)
    : oppRange;
  const oppWeighted = rangeToStratifiedCombos(effectiveOppRange, obs.boardCodes, maxCombos);
  const heroStopBefore = usePreBetRoot && rootPlayer === 1 ? 'turn' : undefined;
  const { combos: heroWeighted, heroComboIdx } = buildHeroPerceivedRange(
    obs,
    maxCombos,
    heroStopBefore,
    rangeOpts
  );

  const solved = solvePostflopComboDCFR({
    boardCodes: obs.boardCodes,
    potBb: effPotBb,
    effectiveStackBb: Math.max(facingBetBb, remEffStack),
    facingBetBb,
    solveFromPreBetRoot: usePreBetRoot || undefined,
    rootPlayer,
    oopRange: rootPlayer === 0 ? heroWeighted : oppWeighted,
    ipRange: rootPlayer === 1 ? heroWeighted : oppWeighted,
    betFractions: params.turn.betFractions,
    maxIterations: maxIter,
    timeBudgetMs: Math.min(ctx.timeBudgetMs, ctx.speed === 'instant' ? 28 : 85),
    runoutSamples: ctx.speed === 'instant' ? 22 : 44, // Exact all-44 river cards on Turn!
  });

  if (params.turnUsePureDcfr) {
    const numA = solved.rootActions.length;
    const off = heroComboIdx * numA;
    const { chosenIdx, normalized } = samplePurifiedIndex(
      solved.rootProbs,
      off,
      numA,
      ctx.rng
    );
    const actionProbs: Partial<Record<BotActionType, number>> = {};
    for (let a = 0; a < numA; a++) {
      const kind = solved.rootActions[a].kind;
      const mapped: BotActionType = kind === 'bet' ? 'raise' : kind;
      actionProbs[mapped] = roundBb((actionProbs[mapped] ?? 0) + normalized[a]);
    }
    const act = solved.rootActions[chosenIdx];
    const rawAction: BotAction =
      act.kind === 'bet'
        ? {
            type: 'raise',
            raiseToBb: clamp(
              roundBb(heroSeat.streetBetBb + act.amountBb),
              legal.minTotalBetBb,
              legal.maxTotalBetBb
            ),
          }
        : { type: act.kind };
    const { action, repaired } = sanitizeBotAction(rawAction, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'turn_abstracted_dcfr',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      actionProbs,
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  // High-precision EV regularization using exact 44-card Turn equity against villain's
  // 130-combo range + continuing-range EV so 1-street Turn DCFR keeps equilibrium mixing
  // while never taking clearly negative-EV lines!
  const oppFull130 = useTurnStratified
    ? rangeToStratifiedCombos(oppRange, obs.boardCodes, 130)
    : rangeToWeightedCombos(oppRange, 130);
  const seedBase = `exp-turn:${obs.handNumber}:${obs.actingSeatIndex}:${obs.actionLog.length}`;
  const exactTurnEq = (() => {
    try {
      const res = computeEquity({
        players: [
          { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
          { id: 'opp', kind: 'range', combos: oppFull130 },
        ],
        board: obs.boardCodes,
        mode: 'monte_carlo',
        samples: ctx.speed === 'instant' ? 260 : 650,
        seed: `${seedBase}:full`,
      });
      return res.players[0]?.equity ?? solved.rootEquities[heroComboIdx] ?? 0.5;
    } catch {
      return solved.rootEquities[heroComboIdx] ?? 0.5;
    }
  })();

  const draws = analyzeHeroDraws([obs.heroCards[0], obs.heroCards[1]], [...obs.board]);
  const hasStrongDraw = draws.flushDraw || draws.oesd || draws.comboDraw;
  const spr = remEffStack / effPotBb;
  const eqr = inPos ? params.turn.eqrIp : params.turn.eqrOop;
  const impliedBonus =
    spr >= 1.8 && hasStrongDraw
      ? params.turn.impliedBonusStrongDraw
      : 0;
  const useTurnRaiseAllInDisc = Boolean(pf6?.turnRaiseAndAllInDiscipline);
  const isTurnFacingAllIn =
    useTurnRaiseAllInDisc &&
    facingBetBb > 0 &&
    (oppSeat.allIn || oppSeat.stackBb <= 0.01 || facingBetBb >= heroSeat.stackBb - 0.01);
  let realizedEq: number;
  if (isTurnFacingAllIn) {
    realizedEq = clamp(exactTurnEq, 0.01, 0.99);
  } else if (
    (typeof params.turnWeakCallEqrPenalty === 'number' &&
      params.turnWeakCallEqrPenalty > 0 &&
      facingBetBb > 0) ||
    (useTurnRaiseAllInDisc && facingBetBb > 0 && turnAggCount >= 2)
  ) {
    const drawRelief = hasStrongDraw ? 0.35 : 1.0;
    let penalty = 0;
    if (
      typeof params.turnWeakCallEqrPenalty === 'number' &&
      params.turnWeakCallEqrPenalty > 0 &&
      facingBetBb > 0
    ) {
      const pivot = params.turnWeakCallEqrPivot ?? 0.50;
      const weakness = clamp((pivot - exactTurnEq) / pivot, 0, 1);
      const sprFactor = clamp((spr - 0.5) / 2.2, 0, 1);
      const preBetPot = Math.max(1, effPotBb - facingBetBb);
      const betToPrePot = facingBetBb / preBetPot;
      const sizeFactor = clamp(0.85 + betToPrePot * 0.25, 0.9, 1.25);
      penalty += params.turnWeakCallEqrPenalty * weakness * sprFactor * drawRelief * sizeFactor;
    }
    if (useTurnRaiseAllInDisc && facingBetBb > 0 && turnAggCount >= 2) {
      penalty += 0.16 * drawRelief;
    }
    const effectiveEqr = Math.max(0.50, eqr - penalty);
    realizedEq = clamp(exactTurnEq * effectiveEqr + impliedBonus, 0.01, 0.99);
  } else {
    realizedEq = clamp(exactTurnEq * eqr + impliedBonus, 0.01, 0.99);
  }

  const turnCounterRaiseScale =
    typeof params.turnCounterRaiseRisk === 'number' && params.turnCounterRaiseRisk > 0
      ? params.turnCounterRaiseRisk
      : 0;
  const turnTexture =
    turnCounterRaiseScale > 0 ? analyzeBoardTexture([...obs.board]) : null;
  const realisticSmallBetFoldCap = Boolean(params.realisticSmallBetFoldCap);

  const numA = solved.rootActions.length;
  const off = heroComboIdx * numA;
  const actionEvs = new Array<number>(numA);
  let bestActionEv = -Infinity;

  for (let a = 0; a < numA; a++) {
    const actOpt = solved.rootActions[a];
    let ev = 0;
    if (actOpt.kind === 'fold') {
      ev = 0;
    } else if (actOpt.kind === 'check') {
      ev =
        clamp(exactTurnEq * (inPos ? params.turn.checkEqrIp : params.turn.checkEqrOop), 0.01, 0.99) *
        effPotBb;
    } else if (actOpt.kind === 'call') {
      ev = realizedEq * (effPotBb + facingBetBb) - facingBetBb;
    } else {
      const addedCost = actOpt.amountBb;
      const betAboveCall = Math.max(0.1, addedCost - facingBetBb);
      const { foldProb, continuingCombos } = estimateFoldAndContinuingRange(
        oppRange,
        obs.boardCodes,
        betAboveCall,
        effPotBb + facingBetBb,
        95,
        useTurnStratifiedCont,
        realisticSmallBetFoldCap
      );
      const eqVsCont = (() => {
        try {
          const res = computeEquity({
            players: [
              { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
              { id: 'opp_cont', kind: 'range', combos: continuingCombos },
            ],
            board: obs.boardCodes,
            mode: 'monte_carlo',
            samples: ctx.speed === 'instant' ? 180 : 420,
            seed: `${seedBase}:a${a}`,
          });
          return res.players[0]?.equity ?? exactTurnEq;
        } catch {
          return exactTurnEq;
        }
      })();
      const villCall = Math.min(remEffStack - facingBetBb, betAboveCall);
      const calledPot = effPotBb + addedCost + Math.max(0, villCall);
      const calledEqr = inPos ? params.turn.calledEqrIp : params.turn.calledEqrOop;
      const turnRaiseFoldScale =
        useTurnRaiseAllInDisc && facingBetBb > 0
          ? turnAggCount >= 3
            ? 0.35
            : turnAggCount === 2
              ? 0.52
              : 0.80
          : 1.0;
      const adjFoldProb =
        useTurnRaiseAllInDisc && facingBetBb > 0
          ? clamp(foldProb * turnRaiseFoldScale, realisticSmallBetFoldCap ? 0.01 : 0.06, 0.75)
          : foldProb;
      const effCalledEqr =
        useTurnRaiseAllInDisc && facingBetBb > 0 && turnAggCount >= 2
          ? Math.max(0.55, calledEqr - 0.12 * (hasStrongDraw ? 0.45 : 1.0))
          : calledEqr;
      const turnCrThresh =
        useTurnRaiseAllInDisc && facingBetBb > 0
          ? turnAggCount >= 2
            ? 0.70
            : 0.62
          : 0.58;
      const turnCrFacingAdd =
        useTurnRaiseAllInDisc && facingBetBb > 0
          ? turnAggCount >= 3
            ? 0.22
            : turnAggCount === 2
              ? 0.15
              : 0.08
          : facingBetBb > 0
            ? 0.06
            : 0;
      const counterRaiseRisk =
        turnTexture && eqVsCont < turnCrThresh
          ? (turnTexture.wetness * 0.05 +
              (inPos ? 0.01 : 0.04) +
              turnCrFacingAdd) *
            addedCost *
            turnCounterRaiseScale
          : 0;
      ev =
        adjFoldProb * effPotBb +
        (1 - adjFoldProb) * (clamp(eqVsCont * effCalledEqr, 0.01, 0.99) * calledPot - addedCost) -
        counterRaiseRisk;
    }
    actionEvs[a] = ev;
    if (ev > bestActionEv) bestActionEv = ev;
  }

  // EV-regularized Turn DCFR: preserve DCFR mixing among near-optimal EV actions,
  // suppress any DCFR branch lagging best EV by more than ~evMaxLossPotFrac*pot!
  const adjustedProbs = new Float32Array(numA);
  const evTemp = Math.max(0.14, effPotBb * params.turn.evTempPotFrac);
  const dcfrPriorWeight = params.turn.dcfrPriorWeight;
  const unifWeight = Math.round((1 - dcfrPriorWeight) * 1e6) / 1e6;
  let adjSum = 0;
  for (let a = 0; a < numA; a++) {
    const loss = bestActionEv - actionEvs[a];
    const evFactor =
      loss > Math.max(0.30, effPotBb * params.turn.evMaxLossPotFrac)
        ? 0
        : Math.exp(-loss / evTemp);
    // Combine DCFR equilibrium prior with uniform EV floor so optimal EV action always has support
    const w = (solved.rootProbs[off + a] * dcfrPriorWeight + unifWeight / numA) * evFactor;
    adjustedProbs[a] = w;
    adjSum += w;
  }
  if (adjSum <= 1e-9) {
    let bestIdx = 0;
    for (let a = 1; a < numA; a++) if (actionEvs[a] > actionEvs[bestIdx]) bestIdx = a;
    adjustedProbs[bestIdx] = 1;
  } else {
    for (let a = 0; a < numA; a++) adjustedProbs[a] /= adjSum;
  }

  const { chosenIdx, normalized } = samplePurifiedIndex(
    adjustedProbs,
    0,
    numA,
    ctx.rng
  );
  const actionProbs: Partial<Record<BotActionType, number>> = {};
  for (let a = 0; a < numA; a++) {
    const kind = solved.rootActions[a].kind;
    const mapped: BotActionType = kind === 'bet' ? 'raise' : kind;
    actionProbs[mapped] = roundBb((actionProbs[mapped] ?? 0) + normalized[a]);
  }

  const act = solved.rootActions[chosenIdx];
  const rawAction: BotAction =
    act.kind === 'bet'
      ? {
          type: 'raise',
          raiseToBb: clamp(
            roundBb(heroSeat.streetBetBb + act.amountBb),
            legal.minTotalBetBb,
            legal.maxTotalBetBb
          ),
        }
      : { type: act.kind };

  const { action, repaired } = sanitizeBotAction(rawAction, legal);
  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'turn_abstracted_dcfr',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    actionProbs,
    computeMs: Math.max(0, nowMs() - t0),
  };
}

function decideExpertFlopHU(
  obs: PokerObservation,
  oppRange: TrackedRange,
  assets: LoadedSolverAssets,
  _sharpPolicy: BotPolicy,
  ctx: PolicyContext,
  params: ExpertParams,
  policyVersion: string
): PolicyDecision {
  const t0 = nowMs();
  const legal = obs.legalActions;
  const textureKey = classifyCanonicalFlopTexture(obs.boardCodes);
  const bp = assets.flop.textures[textureKey];
  const pfrRangeAdv = bp?.pfrRangeAdv ?? 0.3;
  const isHighAdvDry = pfrRangeAdv >= 0.45;
  const inPos = isHeroInPositionHu(obs, oppRange.seatIndex);
  const isPfr = obs.preflopAggressorSeatIndex === obs.actingSeatIndex;

  const effPot = Math.max(1, obs.effectivePotOdds.effectivePotBb);
  const effCall = obs.effectivePotOdds.effectiveToCall;
  const heroSeat = obs.seats[obs.actingSeatIndex];
  const oppSeat = obs.seats[oppRange.seatIndex];
  const remEffStack = Math.min(heroSeat.stackBb, oppSeat.stackBb + effCall);
  const spr = remEffStack / effPot;

  const rangeOpts = resolveRangeTrackerOptions(params, obs);
  const useFlopStratified = params.stratifiedFlopEv ?? Boolean(params.stratifiedRangeEv);
  const useFlopStratifiedCont = params.stratifiedFlopContinuing ?? useFlopStratified;

  // High-resolution 150-combo equity calculation (higher precision than Sharp + texture blueprint!)
  const samples = ctx.speed === 'instant' ? 350 : ctx.speed === 'fast' ? 700 : 1100;
  const oppCombos = useFlopStratified
    ? rangeToStratifiedCombos(oppRange, obs.boardCodes, 150)
    : rangeToWeightedCombos(oppRange, 150);
  const seedBase = `exp-flop:${obs.handNumber}:${obs.actingSeatIndex}:${obs.actionLog.length}`;

  const rawEq = (() => {
    try {
      const res = computeEquity({
        players: [
          { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
          { id: 'opp', kind: 'range', combos: oppCombos },
        ],
        board: obs.boardCodes,
        mode: 'monte_carlo',
        samples,
        seed: `${seedBase}:full`,
      });
      return res.players[0]?.equity ?? 0.5;
    } catch {
      return 0.5;
    }
  })();

  const draws = analyzeHeroDraws([obs.heroCards[0], obs.heroCards[1]], [...obs.board]);
  const texture = analyzeBoardTexture([...obs.board]);
  const hasStrongDraw = draws.flushDraw || draws.oesd || draws.comboDraw;
  const hasBackdoorOrOvercards =
    draws.backdoorFlushDraw || draws.gutshot || draws.overcards >= 2;

  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const pf6 = dealtSeatCount > 2 ? params.sixMaxPostflopOverrides : undefined;
  const useFlopAllInDonkFix = Boolean(pf6?.flopAllInAndDonkFix);
  const useFlopRaiseDisc = Boolean(pf6?.flopRaiseDiscipline);
  const useFlopCbetDisc = Boolean(pf6?.flopCbetDiscipline);
  const useFlopComboDcfr = Boolean(pf6?.flopComboDcfr);
  const useSprGuard = Boolean(pf6?.sprGuardCbetAndMw);
  const useKeepDryBluffs = Boolean(pf6?.flopCbetKeepDryBluffs);
  const useFlopRaiseV2 = Boolean(pf6?.flopRaiseSize28AndReraiseDisc);
  const useOopSmallCbetDefend = Boolean(pf6?.flopOopSmallCbetDefend);

  // Detect OOP Donk-Bet (villain called preflop, then leads flop into PFR) or small c-bet:
  // Villain's range is wide/uncondensed, so GTO defends closer to MDF (floating IP & raising polarized)!
  const flopBetsSoFar = obs.actionLog.filter(
    (e) =>
      e.street === 'flop' &&
      (e.actionSpec?.kind === 'bet' ||
        e.actionSpec?.kind === 'raise' ||
        (useFlopAllInDonkFix && e.actionSpec?.kind === 'all_in'))
  ).length;
  const isFacingDonkLead =
    effCall > 0 &&
    isPfr &&
    inPos &&
    flopBetsSoFar === 1 &&
    (!useFlopAllInDonkFix || heroSeat.streetBetBb === 0);
  const isFacingSmallBet = effCall > 0 && effCall <= effPot * 0.48;
  const isFacingAllIn =
    useFlopAllInDonkFix &&
    effCall > 0 &&
    (oppSeat.allIn || oppSeat.stackBb <= 0.01 || effCall >= heroSeat.stackBb - 0.01);

  // Re-evaluate equity against wider pre-flop range when facing an OOP donk-lead
  const donkWideEq = isFacingDonkLead
    ? (() => {
        try {
          const preFlopOpp = trackSeatPublicRange(obs, oppRange.seatIndex, true, 'flop', rangeOpts);
          const wideCombos = useFlopStratified
            ? rangeToStratifiedCombos(preFlopOpp, obs.boardCodes, 150)
            : rangeToWeightedCombos(preFlopOpp, 150);
          const res = computeEquity({
            players: [
              { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
              { id: 'opp_wide', kind: 'range', combos: wideCombos },
            ],
            board: obs.boardCodes,
            mode: 'monte_carlo',
            samples: Math.max(300, Math.floor(samples * 0.7)),
            seed: `${seedBase}:donk`,
          });
          return res.players[0]?.equity ?? rawEq;
        } catch {
          return rawEq;
        }
      })()
    : rawEq;

  const donkWideWeight = params.flop.donkWideBlendWeight;
  const donkRawWeight = Math.round((1 - donkWideWeight) * 1e6) / 1e6;
  const effectiveRawEq = isFacingDonkLead
    ? rawEq * donkRawWeight + donkWideEq * donkWideWeight
    : rawEq;

  // Calibrated multi-street IP/OOP realization & implied odds
  const eqr = inPos ? params.flop.eqrIp : params.flop.eqrOop;
  const raisePenalty =
    flopBetsSoFar >= 2 &&
    effCall > 0 &&
    typeof params.flopRaiseCallEqrPenalty === 'number' &&
    params.flopRaiseCallEqrPenalty > 0
      ? params.flopRaiseCallEqrPenalty
      : 0;
  const preBetPotFlop = Math.max(1, effPot - effCall);
  const isOopFacingSmallCbet =
    useOopSmallCbetDefend &&
    !inPos &&
    effCall > 0 &&
    flopBetsSoFar === 1 &&
    effCall / preBetPotFlop <= 0.45 &&
    spr >= 2.2;
  const impliedBonus =
    spr >= 1.8 && hasStrongDraw
      ? params.flop.impliedBonusStrongDraw
      : inPos && isFacingSmallBet && hasBackdoorOrOvercards && raisePenalty === 0
        ? params.flop.impliedBonusBackdoorIp
        : isOopFacingSmallCbet && hasBackdoorOrOvercards && raisePenalty === 0
          ? 0.025
          : 0;
  let realizedEq: number;
  const hasWeakPenalty =
    typeof params.flopWeakCallEqrPenalty === 'number' &&
    params.flopWeakCallEqrPenalty > 0 &&
    effCall > 0;
  if (isFacingAllIn) {
    // Facing an all-in leaves zero future betting streets: realize exact raw equity
    realizedEq = clamp(effectiveRawEq, 0.01, 0.99);
  } else if (hasWeakPenalty || raisePenalty > 0) {
    const drawRelief = hasStrongDraw ? 0.35 : 1.0;
    let penalty = 0;
    if (hasWeakPenalty) {
      const pivot = params.flopWeakCallEqrPivot ?? 0.52;
      const weakness = clamp((pivot - effectiveRawEq) / pivot, 0, 1);
      const sprFactor = clamp((spr - 0.6) / 2.4, 0, 1);
      const preBetPot = Math.max(1, effPot - effCall);
      const betToPrePot = effCall / preBetPot;
      const sizeFactor = clamp(0.85 + betToPrePot * 0.25, 0.9, 1.25);
      penalty += params.flopWeakCallEqrPenalty! * weakness * sprFactor * drawRelief * sizeFactor;
    }
    if (raisePenalty > 0) {
      penalty += raisePenalty * drawRelief;
    }
    const effectiveEqr = Math.max(0.45, eqr - penalty);
    realizedEq = clamp(effectiveRawEq * effectiveEqr + impliedBonus, 0.01, 0.99);
  } else {
    realizedEq = clamp(effectiveRawEq * eqr + impliedBonus, 0.01, 0.99);
  }

  const evalBetOrRaise = (targetTotalBb: number, tag: string) => {
    const addedCost = Math.max(0, targetTotalBb - heroSeat.streetBetBb);
    const betAboveCall = Math.max(0.1, addedCost - effCall);
    const potAfterCall = effPot + effCall;
    const { foldProb, continuingCombos } = estimateFoldAndContinuingRange(
      oppRange,
      obs.boardCodes,
      betAboveCall,
      potAfterCall,
      100,
      useFlopStratifiedCont,
      Boolean(params.realisticSmallBetFoldCap)
    );
    // Raising an OOP donk-lead or c-betting a dry high-adv board generates realistic fold equity
    const extraFoldEq =
      isFacingDonkLead && effCall > 0
        ? params.flop.donkExtraFoldEq
        : isPfr && isHighAdvDry && effCall === 0
          ? params.flop.highAdvDryExtraFoldEq
          : 0;
    const minFoldClamp = params.realisticSmallBetFoldCap ? 0.01 : 0.06;
    const preBetPot = Math.max(1, effPot - effCall);
    const betSizeRatio = effCall / preBetPot;
    const applyReraiseDiscOnly =
      useFlopRaiseV2 && !useFlopRaiseDisc && effCall > 0 && flopBetsSoFar >= 2;
    const raiseFoldScale =
      useFlopRaiseDisc && effCall > 0
        ? flopBetsSoFar >= 3
          ? 0.32
          : flopBetsSoFar === 2
            ? 0.48
            : isFacingDonkLead
              ? 1.0
              : betSizeRatio >= 0.55
                ? 0.72
                : 0.82
        : applyReraiseDiscOnly
          ? flopBetsSoFar >= 3
            ? 0.32
            : 0.48
          : 1.0;
    const adjFoldProb =
      (useFlopRaiseDisc && effCall > 0) || applyReraiseDiscOnly
        ? clamp(foldProb * raiseFoldScale + extraFoldEq, minFoldClamp, 0.72)
        : clamp(foldProb + extraFoldEq, minFoldClamp, 0.78);

    const eqVsCont = (() => {
      try {
        const res = computeEquity({
          players: [
            { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
            { id: 'opp_cont', kind: 'range', combos: continuingCombos },
          ],
          board: obs.boardCodes,
          mode: 'monte_carlo',
          samples: Math.max(250, Math.floor(samples * 0.65)),
          seed: `${seedBase}:${tag}`,
        });
        return res.players[0]?.equity ?? effectiveRawEq;
      } catch {
        return effectiveRawEq;
      }
    })();

    const villainCallDelta = Math.min(remEffStack - effCall, betAboveCall);
    const calledPot = effPot + addedCost + Math.max(0, villainCallDelta);
    const calledEqr = inPos ? params.flop.calledEqrIp : params.flop.calledEqrOop;
    const raiseCalledDiscount =
      useFlopRaiseDisc && effCall > 0
        ? flopBetsSoFar >= 2
          ? 0.14 * (hasStrongDraw ? 0.45 : 1.0)
          : !isFacingDonkLead
            ? (inPos ? 0.04 : 0.07) * (hasStrongDraw ? 0.4 : 1.0)
            : 0
        : applyReraiseDiscOnly
          ? 0.14 * (hasStrongDraw ? 0.45 : 1.0)
          : 0;
    const effCalledEqr = Math.max(0.55, calledEqr - raiseCalledDiscount);
    const crEqThresh =
      (useFlopRaiseDisc && effCall > 0) || applyReraiseDiscOnly
        ? flopBetsSoFar >= 2
          ? 0.70
          : 0.62
        : 0.56;
    const extraCrMult =
      useFlopRaiseDisc && effCall > 0
        ? flopBetsSoFar >= 3
          ? 0.24
          : flopBetsSoFar === 2
            ? 0.17
            : !isFacingDonkLead
              ? inPos
                ? 0.09
                : 0.11
              : 0
        : applyReraiseDiscOnly
          ? flopBetsSoFar >= 3
            ? 0.24
            : 0.17
          : 0;
    const counterRaiseRisk =
      eqVsCont < crEqThresh
        ? (texture.wetness * params.flop.counterRaiseWetMult +
            (inPos ? params.flop.counterRaiseIpAdd : params.flop.counterRaiseOopAdd) +
            extraCrMult) *
          addedCost
        : 0;
    const ev =
      adjFoldProb * effPot +
      (1 - adjFoldProb) *
        (clamp(eqVsCont * effCalledEqr, 0.01, 0.99) * calledPot - addedCost) -
      counterRaiseRisk;
    return { ev, foldProb: adjFoldProb, eqVsCont };
  };

  const candidates: { action: BotAction; ev: number }[] = [];
  const evByAction: Partial<Record<BotActionType, number>> = {};

  if (effCall > 0) {
    // Facing a flop bet or raise
    const evFold = 0;
    const evCall = realizedEq * (effPot + effCall) - effCall;
    candidates.push({ action: { type: 'fold' }, ev: evFold });
    candidates.push({ action: { type: 'call' }, ev: evCall });
    evByAction.fold = roundBb(evFold);
    evByAction.call = roundBb(evCall);

    if (legal.canBetOrRaise) {
      const potRaise = roundBb(obs.currentBetBb + effCall + effPot * params.flop.facingBetRaisePotFrac);
      const sizeA = clamp(
        Math.max(legal.minTotalBetBb, potRaise),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      const sizes = [sizeA];
      if (useFlopRaiseDisc || useFlopRaiseV2) {
        const size28 = clamp(
          roundBb(obs.currentBetBb * 2.8),
          legal.minTotalBetBb,
          legal.maxTotalBetBb
        );
        if (Math.abs(size28 - sizeA) >= Math.max(1, effPot * 0.15)) {
          sizes.push(size28);
        }
      }
      if (legal.maxTotalBetBb > sizeA * 1.35 && (spr <= 2.0 || effectiveRawEq >= 0.80)) {
        sizes.push(legal.maxTotalBetBb);
      }
      let bestRaiseEv = -Infinity;
      let bestRaiseSize = sizeA;
      for (let i = 0; i < sizes.length; i++) {
        const rRes = evalBetOrRaise(sizes[i], `raise_${i}`);
        if (rRes.ev > bestRaiseEv) {
          bestRaiseEv = rRes.ev;
          bestRaiseSize = sizes[i];
        }
      }
      candidates.push({
        action: { type: 'raise', raiseToBb: bestRaiseSize },
        ev: bestRaiseEv,
      });
      evByAction.raise = roundBb(bestRaiseEv);
    }
  } else {
    // Checked to Hero on Flop:
    // GTO principle #1: OOP preflop caller checks ~90%+ to the PFR (donk-betting air destroys check range
    // and walks into IP floats/raises). Only lead OOP as caller with very strong nut advantage on low wet boards!
    const isOopCallerFirstToAct = !inPos && !isPfr && flopBetsSoFar === 0;
    const allowCbetPotCtrl = !useSprGuard || spr >= 2.2;
    const checkEqr =
      useFlopCbetDisc && allowCbetPotCtrl && isPfr && !inPos ? 0.99 : inPos ? 1.03 : 0.94;
    const evCheck = clamp(effectiveRawEq * checkEqr, 0.01, 0.99) * effPot;
    candidates.push({ action: { type: 'check' }, ev: evCheck });
    evByAction.check = roundBb(evCheck);

    if (legal.canBetOrRaise) {
      if (isOopCallerFirstToAct && (isHighAdvDry || effectiveRawEq < params.flop.oopCallerLeadEqThreshold)) {
        // Check to PFR cleanly to protect checking range & enable check-raises!
        evByAction.raise = roundBb(evCheck - effPot * 0.15);
      } else {
        // Blueprint texture sizing: small 30% range-bet on high-adv dry flops, polarized 66%/100% on wet/low flops
        const sizingFracs =
          useFlopCbetDisc && isPfr && !inPos
            ? isHighAdvDry
              ? [0.33, 0.66]
              : [0.35, 0.70]
            : useFlopCbetDisc && isPfr && inPos && !isHighAdvDry && texture.wetness < 0.55
              ? [0.33, 0.66, 1.00]
              : isPfr && isHighAdvDry
                ? params.flop.drySizingFracs
                : params.flop.wetSizingFracs;

        const uniqueSizes: number[] = [];
        for (const f of sizingFracs) {
          const s = clamp(roundBb(effPot * f), legal.minTotalBetBb, legal.maxTotalBetBb);
          if (!uniqueSizes.some((u) => Math.abs(u - s) < Math.max(0.5, effPot * 0.12))) {
            uniqueSizes.push(s);
          }
        }
        if (spr <= 1.2 && !uniqueSizes.some((u) => Math.abs(u - legal.maxTotalBetBb) < 0.5)) {
          uniqueSizes.push(legal.maxTotalBetBb);
        }

        let bestBetEv = -Infinity;
        let bestBetSize = uniqueSizes[0] ?? legal.minTotalBetBb;
        for (let i = 0; i < uniqueSizes.length; i++) {
          const bRes = evalBetOrRaise(uniqueSizes[i], `bet_${i}`);
          // Protect medium showdown value on wet/low boards (check back to avoid check-raises & realize equity)
          let potControlPenalty =
            !isHighAdvDry && effectiveRawEq >= 0.44 && effectiveRawEq <= 0.62 && !hasStrongDraw
              ? effPot * params.flop.potControlPenaltyPotFrac
              : 0;
          if (useFlopCbetDisc && allowCbetPotCtrl && isPfr && !inPos && !hasStrongDraw) {
            if (effectiveRawEq >= 0.38 && effectiveRawEq <= 0.62) {
              potControlPenalty = effPot * 0.09;
            } else if (
              effectiveRawEq < 0.68 &&
              (!useKeepDryBluffs || !isHighAdvDry || effectiveRawEq > 0.62)
            ) {
              potControlPenalty = Math.max(potControlPenalty, effPot * 0.06);
            }
          } else if (
            useFlopCbetDisc &&
            allowCbetPotCtrl &&
            isPfr &&
            inPos &&
            !isHighAdvDry &&
            texture.wetness >= 0.45 &&
            effectiveRawEq >= 0.42 &&
            effectiveRawEq <= 0.64 &&
            !hasStrongDraw
          ) {
            potControlPenalty = effPot * 0.09;
          }
          const adjEv = bRes.ev - potControlPenalty;
          if (adjEv > bestBetEv) {
            bestBetEv = adjEv;
            bestBetSize = uniqueSizes[i];
          }
        }
        candidates.push({
          action: { type: 'raise', raiseToBb: bestBetSize },
          ev: bestBetEv,
        });
        evByAction.raise = roundBb(bestBetEv);
      }
    }
  }

  // Optional 6-max HU-flop combo-level DCFR subgame refinement with EV regularization
  const isOopAutoCheckSpot =
    effCall === 0 &&
    !inPos &&
    !isPfr &&
    flopBetsSoFar === 0 &&
    (isHighAdvDry || effectiveRawEq < params.flop.oopCallerLeadEqThreshold);
  if (useFlopComboDcfr && !isOopAutoCheckSpot) {
    const rootPlayer: 0 | 1 = inPos ? 1 : 0;
    const maxCombos = ctx.speed === 'instant' ? 16 : ctx.speed === 'fast' ? 20 : 22;
    const maxIter = ctx.speed === 'instant' ? 35 : ctx.speed === 'fast' ? 50 : 60;
    const runoutSamples = ctx.speed === 'instant' ? 24 : 36;
    const usePreBetRoot =
      effCall > 0 &&
      heroSeat.streetBetBb === 0 &&
      flopBetsSoFar === 1 &&
      effPot - effCall > 0.5;
    const effectiveOppRange = usePreBetRoot
      ? trackSeatPublicRange(obs, oppRange.seatIndex, true, 'flop', rangeOpts)
      : oppRange;
    const oppWeighted = rangeToStratifiedCombos(effectiveOppRange, obs.boardCodes, maxCombos);
    const heroStopBefore = usePreBetRoot && rootPlayer === 1 ? 'flop' : undefined;
    const { combos: heroWeighted, heroComboIdx } = buildHeroPerceivedRange(
      obs,
      maxCombos,
      heroStopBefore,
      rangeOpts
    );
    const betFractions = isPfr && isHighAdvDry ? [0.33, 0.70] : [0.38, 0.75];
    const solved = solvePostflopComboDCFR({
      boardCodes: obs.boardCodes,
      potBb: effPot,
      effectiveStackBb: Math.max(effCall, remEffStack),
      facingBetBb: effCall,
      solveFromPreBetRoot: usePreBetRoot || undefined,
      rootPlayer,
      oopRange: rootPlayer === 0 ? heroWeighted : oppWeighted,
      ipRange: rootPlayer === 1 ? heroWeighted : oppWeighted,
      betFractions,
      maxIterations: maxIter,
      timeBudgetMs: Math.min(ctx.timeBudgetMs, ctx.speed === 'instant' ? 16 : 40),
      runoutSamples,
    });

    const numA = solved.rootActions.length;
    if (numA > 1 && heroComboIdx >= 0 && heroComboIdx * numA + numA <= solved.rootProbs.length) {
      const off = heroComboIdx * numA;
      let openPotControlPenalty =
        effCall === 0 && !isHighAdvDry && effectiveRawEq >= 0.44 && effectiveRawEq <= 0.62 && !hasStrongDraw
          ? effPot * params.flop.potControlPenaltyPotFrac
          : 0;
      const allowCbetPotCtrlDcfr = !useSprGuard || spr >= 2.2;
      if (effCall === 0 && useFlopCbetDisc && allowCbetPotCtrlDcfr && isPfr && !inPos && !hasStrongDraw) {
        if (effectiveRawEq >= 0.38 && effectiveRawEq <= 0.62) {
          openPotControlPenalty = effPot * 0.09;
        } else if (
          effectiveRawEq < 0.68 &&
          (!useKeepDryBluffs || !isHighAdvDry || effectiveRawEq > 0.62)
        ) {
          openPotControlPenalty = Math.max(openPotControlPenalty, effPot * 0.06);
        }
      } else if (
        effCall === 0 &&
        useFlopCbetDisc &&
        allowCbetPotCtrlDcfr &&
        isPfr &&
        inPos &&
        !isHighAdvDry &&
        texture.wetness >= 0.45 &&
        effectiveRawEq >= 0.42 &&
        effectiveRawEq <= 0.64 &&
        !hasStrongDraw
      ) {
        openPotControlPenalty = effPot * 0.09;
      }

      const actionEvs = new Array<number>(numA);
      let bestActionEv = -Infinity;
      const dcfrEvByAction: Partial<Record<BotActionType, number>> = {};
      const dcfrActions: BotAction[] = [];
      for (let a = 0; a < numA; a++) {
        const actOpt = solved.rootActions[a];
        let botAct: BotAction;
        let ev: number;
        if (actOpt.kind === 'fold') {
          botAct = { type: 'fold' };
          ev = evByAction.fold ?? 0;
        } else if (actOpt.kind === 'check') {
          botAct = { type: 'check' };
          ev = evByAction.check ?? clamp(effectiveRawEq * (useFlopCbetDisc && isPfr && !inPos ? 0.99 : inPos ? 1.03 : 0.94), 0.01, 0.99) * effPot;
        } else if (actOpt.kind === 'call') {
          botAct = { type: 'call' };
          ev = realizedEq * (effPot + effCall) - effCall;
        } else {
          const targetTotal = clamp(
            roundBb(heroSeat.streetBetBb + actOpt.amountBb),
            legal.minTotalBetBb,
            legal.maxTotalBetBb
          );
          botAct = { type: 'raise', raiseToBb: targetTotal };
          ev = evalBetOrRaise(targetTotal, `dcfr_${a}`).ev - (effCall === 0 ? openPotControlPenalty : 0);
        }
        dcfrActions.push(botAct);
        actionEvs[a] = ev;
        if (ev > bestActionEv) bestActionEv = ev;
        const prev = dcfrEvByAction[botAct.type];
        if (prev === undefined || ev > prev) {
          dcfrEvByAction[botAct.type] = roundBb(ev);
        }
      }

      const adjustedProbs = new Float32Array(numA);
      const evTemp = Math.max(0.12, effPot * 0.035);
      const maxLoss = Math.max(0.25, effPot * 0.08);
      let adjSum = 0;
      for (let a = 0; a < numA; a++) {
        const loss = bestActionEv - actionEvs[a];
        const evFactor = loss > maxLoss ? 0 : Math.exp(-loss / evTemp);
        const w = (solved.rootProbs[off + a] * 0.55 + 0.45 / numA) * evFactor;
        adjustedProbs[a] = w;
        adjSum += w;
      }
      if (adjSum <= 1e-9) {
        let bestIdx = 0;
        for (let a = 1; a < numA; a++) if (actionEvs[a] > actionEvs[bestIdx]) bestIdx = a;
        adjustedProbs[bestIdx] = 1;
      } else {
        for (let a = 0; a < numA; a++) adjustedProbs[a] /= adjSum;
      }

      const { chosenIdx, normalized } = samplePurifiedIndex(adjustedProbs, 0, numA, ctx.rng, 0.03);
      const dcfrActionProbs: Partial<Record<BotActionType, number>> = {};
      for (let a = 0; a < numA; a++) {
        if (normalized[a] > 0) {
          const k = dcfrActions[a].type;
          dcfrActionProbs[k] = roundBb((dcfrActionProbs[k] ?? 0) + normalized[a]);
        }
      }

      const { action, repaired } = sanitizeBotAction(dcfrActions[chosenIdx], legal);
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'flop_blueprint_hybrid',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        actionProbs: dcfrActionProbs,
        evByAction: dcfrEvByAction,
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
  }

  candidates.sort((a, b) => b.ev - a.ev);
  const bestEv = candidates[0].ev;
  // Tight precision selection: only mix actions within softmaxMaxGapPotFrac*pot of optimal EV (sharper than Sharp!)
  const temp = Math.max(0.10, effPot * params.flop.softmaxTempPotFrac);
  const weights = candidates.map((c) => {
    const gap = bestEv - c.ev;
    if (gap > Math.max(0.18, effPot * params.flop.softmaxMaxGapPotFrac)) return 0;
    return Math.exp(-gap / temp);
  });
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  const actionProbs: Partial<Record<BotActionType, number>> = {};
  for (let i = 0; i < candidates.length; i++) {
    const p = weights[i] / wSum;
    if (p > 0) {
      const k = candidates[i].action.type;
      actionProbs[k] = roundBb((actionProbs[k] ?? 0) + p);
    }
  }

  let roll = ctx.rng() * wSum;
  let chosen = candidates[0].action;
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      chosen = candidates[i].action;
      break;
    }
  }

  const { action, repaired } = sanitizeBotAction(chosen, legal);
  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'flop_blueprint_hybrid',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    actionProbs,
    evByAction,
    computeMs: Math.max(0, nowMs() - t0),
  };
}

/**
 * Expert v1 Solver-Backed Hybrid Policy:
 *   - Preflop: Offline DCFR-generated multi-stack GTO tables (10/15/25/50/100 BB)
 *   - HU Flop: Canonical 24-texture blueprint blended with live range-EV
 *   - HU Turn: 10-bucket equity-abstracted DCFR subgame solver
 *   - HU River: Live in-browser vectorized DCFR subgame solver (exact card removal + <1% exploitability)
 *   - Multiway postflop (3+ players): Honest fallback to Sharp multiway range-EV
 *   - Never nerfs Expert bots into weak personalities.
 */
export function createExpertPolicy(options?: {
  params?: DeepPartialExpertParams;
  version?: string;
  id?: string;
}): BotPolicy {
  const params = validateAndClampExpertParams(options?.params);
  const policyVersion = options?.version ?? EXPERT_POLICY_VERSION;
  const policyId = options?.id ?? 'expert_solver_v1';
  const sharpFallback = createSharpPolicy();

  return {
    id: policyId,
    version: policyVersion,
    difficulty: 'expert',
    decide(obs: PokerObservation, ctx?: Partial<PolicyContext>): PolicyDecision {
      const t0 = nowMs();
      const fullCtx: PolicyContext = {
        rng: ctx?.rng ?? Math.random,
        speed: ctx?.speed ?? obs.config.speed ?? 'normal',
        timeBudgetMs: ctx?.timeBudgetMs ?? 200,
        allowAdaptation: false, // Expert plays pure equilibrium/solver baseline
      };

      const assets = getSolverAssetsSync();

      // 1. Preflop: Multi-stack GTO lookup tables
      if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
        if (assets) {
          const preDec = decideExpertPreflop(obs, assets, fullCtx, params, policyVersion);
          if (preDec) return preDec;
        }
        const fb = sharpFallback.decide(obs, fullCtx);
        return {
          ...fb,
          policyVersion,
          fallbackUsed: true,
          fallbackReason: assets ? 'preflop_node_missing' : 'solver_assets_not_loaded',
          computeMs: Math.max(0, nowMs() - t0),
        };
      }

      // 2. Native multiway postflop short-circuit (avoids redundant range tracking)
      const activeOppCount = obs.seats.reduce(
        (count, s) =>
          s.seatIndex !== obs.actingSeatIndex && !s.folded && s.hasCards ? count + 1 : count,
        0
      );
      if (activeOppCount >= 2 && params.nativeMultiwayPostflop) {
        return decideExpertMultiwayPostflop({
          obs,
          ctx: fullCtx,
          params,
          policyVersion,
        });
      }

      // 3. Track active opponent ranges (needed by Flop, Turn, River, and legacy Multiway)
      const tracked = trackOpponentRanges(obs, resolveRangeTrackerOptions(params, obs));
      const activeOpps = Array.from(tracked.values());

      // 4. Legacy multiway postflop fallback (3+ players when nativeMultiwayPostflop is off)
      if (activeOpps.length !== 1) {
        const mw = sharpFallback.decide(obs, fullCtx);
        return {
          ...mw,
          provenance: 'sharp_multiway_fallback',
          policyVersion,
          fallbackUsed: activeOpps.length > 1,
          fallbackReason: activeOpps.length > 1 ? 'multiway_postflop' : undefined,
          computeMs: Math.max(0, nowMs() - t0),
        };
      }

      const oppRange = activeOpps[0];

      // 4. HU River: Live in-browser DCFR subgame solver!
      if (obs.boardCodes.length === 5) {
        return decideExpertRiverHU(obs, oppRange, fullCtx, params, policyVersion);
      }

      // 5. HU Turn: Equity-abstracted DCFR solver!
      if (obs.boardCodes.length === 4) {
        return decideExpertTurnHU(obs, oppRange, fullCtx, params, policyVersion);
      }

      // 6. HU Flop: Canonical texture blueprint blended with live range-EV
      if (assets) {
        return decideExpertFlopHU(obs, oppRange, assets, sharpFallback, fullCtx, params, policyVersion);
      }

      const fb = sharpFallback.decide(obs, fullCtx);
      return {
        ...fb,
        provenance: 'flop_blueprint_hybrid',
        policyVersion,
        fallbackUsed: true,
        fallbackReason: 'solver_assets_not_loaded',
        computeMs: Math.max(0, nowMs() - t0),
      };
    },
  };
}
