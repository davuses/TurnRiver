import { cardRankIndex, cardSuitIndex } from '../../src/domain/cards';
import { sanitizeBotAction } from '../../src/ai/observation';
import type {
  BotAction,
  BotPolicy,
  PolicyContext,
  PolicyDecision,
  PokerObservation,
} from '../../src/ai/types';
import { analyzeHeroDraws } from '../../src/poker/botAi';
import { evaluateHand, HandCategory } from '../../src/poker/evaluator';

export const PROBE_BOT_IDS = [
  'probe_station',
  'probe_3bet_bully',
  'probe_xr_maniac',
  'probe_nit_folder',
] as const;

export type ProbeBotId = (typeof PROBE_BOT_IDS)[number];

export const PROBE_BOT_VERSION = 'probe-v1.0.0';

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
 * Fast [0, 1] preflop hand strength proxy (no Monte Carlo, deterministic).
 */
function preflopScore(obs: PokerObservation): number {
  const [c0, c1] = obs.heroCardCodes;
  const r0 = cardRankIndex(c0); // 0=2 .. 12=A
  const r1 = cardRankIndex(c1);
  const hi = Math.max(r0, r1);
  const lo = Math.min(r0, r1);
  const suited = cardSuitIndex(c0) === cardSuitIndex(c1);
  const gap = hi - lo;

  if (hi === lo) {
    return clamp(0.55 + (hi / 12) * 0.45, 0.55, 1.0);
  }
  let s = (hi * 1.4 + lo * 0.9) / 27.6; // ~0.12 .. 0.95
  if (suited) s += 0.085;
  if (gap === 1) s += 0.05;
  else if (gap === 2) s += 0.025;
  else if (gap >= 5) s -= 0.05;
  if (hi === 12) s += 0.06;
  return clamp(s, 0.05, 0.96);
}

interface PostflopStrength {
  category: HandCategory;
  isTopPairOrBetter: boolean;
  isTopPairGoodKicker: boolean;
  isOverpair: boolean;
  isPairOrBetter: boolean;
  isAceHigh: boolean;
  isKingHigh: boolean;
  hasStrongDraw: boolean;
  hasAnyDraw: boolean;
  hasBackdoor: boolean;
}

function analyzePostflop(obs: PokerObservation): PostflopStrength {
  const evaluated = evaluateHand([...obs.heroCards, ...obs.board]);
  const draws = analyzeHeroDraws([obs.heroCards[0], obs.heroCards[1]], [...obs.board]);
  const [h0, h1] = obs.heroCardCodes;
  const r0 = cardRankIndex(h0);
  const r1 = cardRankIndex(h1);
  const hiHole = Math.max(r0, r1);
  const loHole = Math.min(r0, r1);
  const maxBoard = Math.max(...obs.boardCodes.map((c) => cardRankIndex(c)));
  const isPocketPair = r0 === r1;
  const isOverpair = isPocketPair && r0 > maxBoard;
  const hitTopRank = r0 === maxBoard || r1 === maxBoard;
  const kicker = r0 === maxBoard ? r1 : r0;

  const isTwoPairPlus = evaluated.category >= HandCategory.TwoPair;
  const isTopPair = evaluated.category === HandCategory.OnePair && hitTopRank;
  const isTopPairOrBetter = isTwoPairPlus || isOverpair || isTopPair;
  const isTopPairGoodKicker =
    isTwoPairPlus || isOverpair || (isTopPair && kicker >= 9); // J+ kicker
  const isPairOrBetter = evaluated.category >= HandCategory.OnePair;

  const hasStrongDraw = draws.flushDraw || draws.oesd || draws.comboDraw;
  const hasAnyDraw = hasStrongDraw || draws.gutshot;
  const hasBackdoor = draws.backdoorFlushDraw || draws.overcards >= 2;

  return {
    category: evaluated.category,
    isTopPairOrBetter,
    isTopPairGoodKicker,
    isOverpair,
    isPairOrBetter,
    isAceHigh: hiHole === 12,
    isKingHigh: hiHole === 11 || loHole === 11,
    hasStrongDraw,
    hasAnyDraw,
    hasBackdoor,
  };
}

function makeDecision(
  id: ProbeBotId,
  obs: PokerObservation,
  raw: BotAction,
  t0: number
): PolicyDecision {
  const { action, repaired } = sanitizeBotAction(raw, obs.legalActions);
  return {
    action,
    provenance: repaired ? 'baseline_safety_fallback' : 'baseline_heuristic',
    policyVersion: PROBE_BOT_VERSION,
    fallbackUsed: repaired,
    fallbackReason: repaired ? `probe_${id}_repair` : undefined,
    computeMs: Math.max(0, nowMs() - t0),
  };
}

function isHeroOopCallerFlop(obs: PokerObservation): boolean {
  if (obs.phase !== 'FLOP') return false;
  if (obs.preflopAggressorSeatIndex === obs.actingSeatIndex) return false;
  const n = obs.seats.length;
  const btn = obs.buttonSeatIndex;
  const order = (seatIdx: number) => {
    const d = (seatIdx - btn + n) % n;
    return d === 0 ? n : d;
  };
  const opp = obs.seats.find((s) => s.seatIndex !== obs.actingSeatIndex && !s.folded);
  if (!opp) return false;
  return order(obs.actingSeatIndex) < order(opp.seatIndex);
}

/**
 * 1. probe_station: Calls wide with any pair/draw/ace-high; rarely bluffs;
 *    tests whether Expert over-bluffs or misses thin value.
 */
function decideStation(obs: PokerObservation, rng: () => number): BotAction {
  const legal = obs.legalActions;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const pot = Math.max(1, obs.effectivePotOdds.effectivePotBb);
  const potFrac = toCall / pot;

  if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
    const s = preflopScore(obs);
    if (toCall === 0) {
      if (legal.canBetOrRaise && s >= 0.78 && rng() < 0.75) {
        return { type: 'raise', raiseToBb: clamp(roundBb(Math.max(legal.minTotalBetBb, 2.5)), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'check' };
    }
    if (legal.canBetOrRaise && s >= 0.88 && obs.preflopRaiseCount <= 1 && rng() < 0.6) {
      return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb * 3.0), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    // Calls very wide preflop (nearly any pair, suited, ace, king, connected)
    const [c0, c1] = obs.heroCardCodes;
    const hi = Math.max(cardRankIndex(c0), cardRankIndex(c1));
    const lo = Math.min(cardRankIndex(c0), cardRankIndex(c1));
    const suited = cardSuitIndex(c0) === cardSuitIndex(c1);
    const widePlayable = hi === lo || suited || hi >= 11 || hi - lo <= 2 || s >= 0.34;
    if (widePlayable && potFrac <= 1.6) return { type: 'call' };
    if (s >= 0.56) return { type: 'call' };
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  const st = analyzePostflop(obs);
  const isStrongValue = st.category >= HandCategory.TwoPair || st.isOverpair;

  if (toCall > 0) {
    if (legal.canBetOrRaise && st.category >= HandCategory.ThreeOfAKind && rng() < 0.7) {
      return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb + toCall + pot * 0.6), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (st.isPairOrBetter || st.hasAnyDraw || st.isAceHigh) {
      // Only fold ace-high vs huge overbets on river
      if (obs.phase === 'RIVER' && !st.isPairOrBetter && potFrac > 1.0 && rng() < 0.5) {
        return { type: 'fold' };
      }
      return { type: 'call' };
    }
    if (st.isKingHigh && potFrac <= 0.5 && rng() < 0.85) return { type: 'call' };
    return { type: 'fold' };
  }

  // Checked to station: value-bet strong hands, rarely bluff (< 8%)
  if (legal.canBetOrRaise) {
    if (isStrongValue) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.65), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (st.isTopPairOrBetter && rng() < 0.55) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.5), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (rng() < 0.06) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.45), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
  }
  return { type: 'check' };
}

/**
 * 2. probe_3bet_bully: Aggressively 3-bets/4-bets preflop and fires large flop c-bets;
 *    tests Expert's preflop defense and flop float/raise logic.
 */
function decideThreeBetBully(obs: PokerObservation, rng: () => number): BotAction {
  const legal = obs.legalActions;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const pot = Math.max(1, obs.effectivePotOdds.effectivePotBb);

  if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
    const s = preflopScore(obs);
    const [c0, c1] = obs.heroCardCodes;
    const hi = Math.max(cardRankIndex(c0), cardRankIndex(c1));
    const suited = cardSuitIndex(c0) === cardSuitIndex(c1);
    const hasBlocker = hi >= 11 || (suited && hi >= 8);

    if (obs.preflopRaiseCount === 0) {
      if (legal.canBetOrRaise && (s >= 0.34 || hasBlocker || rng() < 0.35)) {
        return { type: 'raise', raiseToBb: clamp(roundBb(Math.max(legal.minTotalBetBb, 2.5)), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return legal.canCheck ? { type: 'check' } : { type: 'fold' };
    }

    if (obs.preflopRaiseCount === 1) {
      // Aggressive ~40%+ polarized 3-bet with premiums, broadways, suited connectors, blockers
      if (legal.canBetOrRaise && (s >= 0.68 || (hasBlocker && rng() < 0.48) || rng() < 0.2)) {
        return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb * 3.5), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      if (s >= 0.42 || (suited && rng() < 0.5)) return { type: 'call' };
      return legal.canCheck ? { type: 'check' } : { type: 'fold' };
    }

    // Frequent 4-bets / 5-bets
    if (legal.canBetOrRaise && (s >= 0.76 || (hi === 12 && suited && rng() < 0.45) || rng() < 0.18)) {
      const target = roundBb(obs.currentBetBb * 2.5);
      const size = target >= obs.seats[obs.actingSeatIndex].stackBb * 0.45 ? legal.maxTotalBetBb : target;
      return { type: 'raise', raiseToBb: clamp(size, legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (s >= 0.58) return { type: 'call' };
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  const st = analyzePostflop(obs);
  const isPfr = obs.preflopAggressorSeatIndex === obs.actingSeatIndex;

  if (toCall === 0 && legal.canBetOrRaise) {
    if (obs.phase === 'FLOP' && (isPfr || rng() < 0.55)) {
      const frac = 0.75 + rng() * 0.25; // Large 75%-100% pot flop c-bet
      if (st.isPairOrBetter || st.hasAnyDraw || st.hasBackdoor || rng() < 0.72) {
        return { type: 'raise', raiseToBb: clamp(roundBb(pot * frac), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
    }
    if (obs.phase === 'TURN' && (st.isTopPairOrBetter || st.hasStrongDraw || (isPfr && rng() < 0.48))) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.75), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (obs.phase === 'RIVER' && (st.isTopPairGoodKicker || (!st.isPairOrBetter && rng() < 0.3))) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.8), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    return { type: 'check' };
  }

  if (toCall > 0) {
    if (st.isTopPairOrBetter || st.hasStrongDraw) {
      if (legal.canBetOrRaise && rng() < 0.32) {
        return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb + toCall + pot * 0.7), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'call' };
    }
    if (st.isPairOrBetter || st.hasAnyDraw) {
      return toCall <= pot * 0.85 ? { type: 'call' } : { type: 'fold' };
    }
    if (st.hasBackdoor && obs.phase === 'FLOP' && toCall <= pot * 0.5 && rng() < 0.45) {
      return { type: 'call' };
    }
    return { type: 'fold' };
  }

  return { type: 'check' };
}

/**
 * 3. probe_xr_maniac: Calls reasonably wide OOP preflop, checks flop to PFR,
 *    check-raises small/medium flop c-bets aggressively (~45%), and barrels turns.
 */
function decideXrManiac(obs: PokerObservation, rng: () => number): BotAction {
  const legal = obs.legalActions;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const pot = Math.max(1, obs.effectivePotOdds.effectivePotBb);

  if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
    const s = preflopScore(obs);
    if (toCall === 0) {
      if (legal.canBetOrRaise && s >= 0.45) {
        return { type: 'raise', raiseToBb: clamp(roundBb(Math.max(legal.minTotalBetBb, 2.25)), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'check' };
    }
    if (legal.canBetOrRaise && s >= 0.82 && obs.preflopRaiseCount <= 1 && rng() < 0.65) {
      return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb * 3.2), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    // Calls reasonably wide to reach flops and check-raise
    if (s >= 0.34 && toCall <= pot * 1.1) return { type: 'call' };
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  const st = analyzePostflop(obs);
  const flopBets = obs.actionLog.filter(
    (e) =>
      e.street === 'flop' &&
      (e.actionSpec?.kind === 'bet' || e.actionSpec?.kind === 'raise')
  ).length;
  const oopCallerFlop = isHeroOopCallerFlop(obs);

  if (obs.phase === 'FLOP') {
    if (toCall === 0) {
      // Check flop to PFR so we can check-raise!
      if (oopCallerFlop) return { type: 'check' };
      if (legal.canBetOrRaise && (st.isTopPairOrBetter || st.hasStrongDraw || rng() < 0.4)) {
        return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.45), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'check' };
    }

    // Facing a small/medium flop c-bet: aggressive check-raise ~45%
    const isSmallOrMed = toCall <= pot * 0.72;
    const xrCandidate = st.isPairOrBetter || st.hasAnyDraw || st.hasBackdoor;
    if (
      legal.canBetOrRaise &&
      flopBets === 1 &&
      isSmallOrMed &&
      (st.category >= HandCategory.TwoPair ||
        (st.hasStrongDraw && rng() < 0.7) ||
        (xrCandidate && rng() < 0.45) ||
        rng() < 0.16)
    ) {
      const target = roundBb(obs.currentBetBb + toCall + pot * 0.8);
      return { type: 'raise', raiseToBb: clamp(target, legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (st.isPairOrBetter || st.hasAnyDraw) return { type: 'call' };
    return { type: 'fold' };
  }

  if (obs.phase === 'TURN') {
    if (toCall === 0 && legal.canBetOrRaise) {
      const raisedFlop = obs.actionLog.some(
        (e) =>
          e.street === 'flop' &&
          e.actionSpec?.kind === 'raise' &&
          e.position === obs.seats[obs.actingSeatIndex].position
      );
      if (raisedFlop || st.isTopPairOrBetter || st.hasStrongDraw || rng() < 0.55) {
        const frac = 0.65 + rng() * 0.2;
        return { type: 'raise', raiseToBb: clamp(roundBb(pot * frac), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'check' };
    }
    if (toCall > 0) {
      if (st.isTopPairOrBetter || st.hasStrongDraw) return { type: 'call' };
      if (st.isPairOrBetter && toCall <= pot * 0.75) return { type: 'call' };
      return { type: 'fold' };
    }
    return { type: 'check' };
  }

  // River: continue aggressive value + occasional bluffs
  if (toCall === 0 && legal.canBetOrRaise) {
    if (st.isTopPairOrBetter || rng() < 0.36) {
      return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.8), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    return { type: 'check' };
  }
  if (toCall > 0) {
    if (st.isTopPairOrBetter || (st.isPairOrBetter && toCall <= pot * 0.55)) return { type: 'call' };
    return { type: 'fold' };
  }
  return { type: 'check' };
}

/**
 * 4. probe_nit_folder: Tight preflop, over-folds to turn/river bets without top pair+;
 *    tests whether Expert bluffs enough against capped ranges.
 */
function decideNitFolder(obs: PokerObservation, rng: () => number): BotAction {
  const legal = obs.legalActions;
  const toCall = obs.effectivePotOdds.effectiveToCall;
  const pot = Math.max(1, obs.effectivePotOdds.effectivePotBb);
  const isHu = obs.config.tableSize === 2;

  if (obs.phase === 'PREFLOP' || obs.boardCodes.length < 3) {
    const s = preflopScore(obs);
    const openThresh = isHu ? 0.64 : 0.74;
    const callThresh = isHu ? 0.62 : 0.72;
    if (toCall === 0) {
      if (legal.canBetOrRaise && s >= openThresh) {
        return { type: 'raise', raiseToBb: clamp(roundBb(Math.max(legal.minTotalBetBb, 2.5)), legal.minTotalBetBb, legal.maxTotalBetBb) };
      }
      return { type: 'check' };
    }
    if (legal.canBetOrRaise && s >= 0.86 && obs.preflopRaiseCount <= 1) {
      return { type: 'raise', raiseToBb: clamp(roundBb(obs.currentBetBb * 3.0), legal.minTotalBetBb, legal.maxTotalBetBb) };
    }
    if (s >= callThresh && obs.preflopRaiseCount <= 1) return { type: 'call' };
    if (s >= 0.84) return { type: 'call' };
    return legal.canCheck ? { type: 'check' } : { type: 'fold' };
  }

  const st = analyzePostflop(obs);

  if (toCall > 0) {
    if (obs.phase === 'TURN' || obs.phase === 'RIVER') {
      // Relentlessly over-folds turn/river without top pair good kicker / two pair+
      if (st.category >= HandCategory.TwoPair || st.isOverpair) return { type: 'call' };
      if (st.isTopPairGoodKicker && toCall <= pot * 0.8) return { type: 'call' };
      if (st.isTopPairOrBetter && rng() < 0.22) return { type: 'call' };
      return { type: 'fold' };
    }
    // Flop: only continues with top pair+, overpair, or strong draw
    if (st.isTopPairOrBetter || st.hasStrongDraw) return { type: 'call' };
    return { type: 'fold' };
  }

  // Checked to nit: rarely bluffs, bets strong made hands
  if (legal.canBetOrRaise && (st.category >= HandCategory.TwoPair || st.isOverpair || (st.isTopPairGoodKicker && rng() < 0.5))) {
    return { type: 'raise', raiseToBb: clamp(roundBb(pot * 0.55), legal.minTotalBetBb, legal.maxTotalBetBb) };
  }
  return { type: 'check' };
}

export function createProbePolicy(id: ProbeBotId): BotPolicy {
  return {
    id,
    version: PROBE_BOT_VERSION,
    difficulty: 'balanced',
    decide(obs: PokerObservation, ctx?: Partial<PolicyContext>): PolicyDecision {
      const t0 = nowMs();
      const rng = ctx?.rng ?? Math.random;
      let raw: BotAction;
      if (id === 'probe_station') raw = decideStation(obs, rng);
      else if (id === 'probe_3bet_bully') raw = decideThreeBetBully(obs, rng);
      else if (id === 'probe_xr_maniac') raw = decideXrManiac(obs, rng);
      else raw = decideNitFolder(obs, rng);
      return makeDecision(id, obs, raw, t0);
    },
  };
}
