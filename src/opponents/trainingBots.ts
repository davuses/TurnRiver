import {
  type Chips,
  type DeterministicPrng,
  type PlayerCommand,
  type PlayerObservation,
  OracleHandCategory,
  cardRankIndex,
  cardSuitIndex,
  evaluateBestFromOracle,
} from '../domain';
import type { ScriptedOpponentPolicy } from './scriptedOpponents';

export const TRAINING_OPPONENT_DISCLAIMER_EN =
  'Simplified Training Opponent — not human-equivalent or GTO.';
export const TRAINING_OPPONENT_DISCLAIMER_ZH =
  '简化训练对手 —— 不代表人类水平或 GTO 均衡。';

function clampWager(target: Chips, minTo: Chips, maxTo: Chips): Chips {
  return Math.max(minTo, Math.min(maxTo, Math.round(target)));
}

function estimatePot(obs: PlayerObservation): Chips {
  const fromPots = obs.pots.reduce((sum, p) => sum + p.amount, 0);
  const fromStreet = obs.seats.reduce((sum, s) => sum + s.streetCommitted, 0);
  return Math.max(100, fromPots, fromStreet);
}

/**
 * Classifies seat position from public observation only:
 * 'late' (BTN/CO), 'blinds' (SB/BB), or 'early' (UTG/HJ).
 */
function getPublicPositionBucket(obs: PlayerObservation, seatIndex: number): 'early' | 'late' | 'blinds' {
  const activeSeats = obs.seats.filter((s) => s.status !== 'SITTING_OUT').map((s) => s.seatIndex);
  const n = activeSeats.length;
  if (n <= 2) {
    return seatIndex === obs.buttonSeat ? 'late' : 'blinds';
  }
  const btnPos = activeSeats.indexOf(obs.buttonSeat);
  const myPos = activeSeats.indexOf(seatIndex);
  if (btnPos < 0 || myPos < 0) return 'early';
  const distFromBtn = (myPos - btnPos + n) % n;
  if (distFromBtn === 0 || distFromBtn === n - 1) return 'late'; // BTN or CO
  if (distFromBtn === 1 || distFromBtn === 2) return 'blinds'; // SB or BB
  return 'early';
}

/**
 * Simple deterministic preflop hand score (0..100) using ONLY viewerHoleCards.
 * Higher = stronger (AA=100, KK=96, AKs=90, 72o=10).
 */
function preflopStrengthScore(obs: PlayerObservation): number {
  const cards = obs.viewerHoleCards;
  if (!cards) return 30;
  const r1 = cardRankIndex(cards[0]); // 0='2'..12='A'
  const r2 = cardRankIndex(cards[1]);
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  const suited = cardSuitIndex(cards[0]) === cardSuitIndex(cards[1]);
  const gap = hi - lo;

  if (hi === lo) {
    return Math.min(100, 56 + hi * 3.7); // 22=56, 77=74.5, JJ=89.3, AA=100
  }
  let score = hi * 4.2 + lo * 2.1;
  if (suited) score += 8;
  if (gap === 1) score += 5;
  else if (gap === 2) score += 2;
  else if (gap >= 4) score -= 5;
  return Math.max(0, Math.min(95, Math.round(score)));
}

function effectiveStackBb(obs: PlayerObservation, seatIndex: number): number {
  const me = obs.seats[seatIndex];
  const otherMax = Math.max(
    0,
    ...obs.seats
      .filter((s) => s.seatIndex !== seatIndex && (s.status === 'ACTIVE' || s.status === 'ALL_IN'))
      .map((s) => s.stack + s.streetCommitted)
  );
  const effChips = Math.min(me.stack + me.streetCommitted, otherMax || me.stack);
  return effChips / 100;
}

/**
 * M3 Profile 1: Position- & Stack-Aware Tight-Aggressive Training Bot.
 * Tighter from early position, wider on BTN/CO, adjusts to short stacks (<18 BB) and pot odds.
 */
export const TRAINING_TIGHT_AGGRESSIVE: ScriptedOpponentPolicy = {
  id: 'm3-training-tag',
  labelEn: 'Position-Aware TAG (Training Bot)',
  labelZh: '位置感知紧凶训练对手 (TAG)',
  descriptionEn:
    'Opens tighter from early seats, widens on CO/BTN, c-bets ~55% pot with strong hands or late-position initiative, and folds weak hands to large bets.',
  descriptionZh:
    '前位较紧、关煞/按钮位放宽开池；有牌力或后位主动权时持续下注约 55% 底池，面对大额下注弃掉弱牌。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation, botPrng: DeterministicPrng): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('TRAINING_TIGHT_AGGRESSIVE called with no legal actions');
    }

    const pos = getPublicPositionBucket(obs, legal.seatIndex);
    const effBb = effectiveStackBb(obs, legal.seatIndex);
    const pot = estimatePot(obs);
    const roll = botPrng.nextFloat();

    if (obs.street === 'PREFLOP') {
      const score = preflopStrengthScore(obs);
      const openThreshold = pos === 'late' ? 54 : pos === 'blinds' ? 60 : 68;
      const facingRaise = obs.betting.currentWagerW > 100;

      if (!facingRaise) {
        if (score >= openThreshold && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
          const desired = effBb <= 15 && score >= 74 ? legal.maxWagerTo : pos === 'late' ? 250 : 300;
          return {
            seatIndex: legal.seatIndex,
            kind: 'RAISE',
            targetStreetCommitment: clampWager(desired, legal.minWagerTo, legal.maxWagerTo),
          };
        }
        if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
        return { seatIndex: legal.seatIndex, kind: 'FOLD' };
      }

      // Facing a preflop raise
      const callAmt = legal.callAmount ?? 0;
      if (score >= 82 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
        const threeBet = Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 3));
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: clampWager(threeBet, legal.minWagerTo, legal.maxWagerTo),
        };
      }
      if (score >= (pos === 'late' || pos === 'blinds' ? 64 : 72) && callAmt <= pot * 0.9) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    // Postflop
    const evalRes =
      obs.viewerHoleCards && obs.board.length >= 3
        ? evaluateBestFromOracle([...obs.viewerHoleCards, ...obs.board])
        : null;
    const cat = evalRes?.category ?? OracleHandCategory.HighCard;
    const hasInitiative = obs.betting.lastAggressorSeat === legal.seatIndex;

    if (legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      const valueBet = cat >= OracleHandCategory.OnePair;
      const lightCbet = pos === 'late' && hasInitiative && roll < 0.35;
      if (valueBet || lightCbet) {
        const frac = cat >= OracleHandCategory.TwoPair ? 0.67 : 0.5;
        return {
          seatIndex: legal.seatIndex,
          kind: 'BET',
          targetStreetCommitment: clampWager(
            Math.max(legal.minWagerTo, Math.round(pot * frac)),
            legal.minWagerTo,
            legal.maxWagerTo
          ),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }

    if (legal.canCheck) {
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }

    const callAmt = legal.callAmount ?? 0;
    const reqEq = callAmt / (pot + callAmt);
    if (cat >= OracleHandCategory.TwoPair) {
      if (legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null && roll < 0.6) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: clampWager(
            Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 2.5)),
            legal.minWagerTo,
            legal.maxWagerTo
          ),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    if (cat === OracleHandCategory.OnePair && reqEq <= 0.34) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/**
 * M3 Profile 2: Loose-Passive Caller (Training Bot).
 * Enters many pots by calling, rarely raises, calls down widely with any pair or cheap price.
 */
export const TRAINING_LOOSE_PASSIVE: ScriptedOpponentPolicy = {
  id: 'm3-training-loose-passive',
  labelEn: 'Loose-Passive Caller (Training Bot)',
  labelZh: '松弱跟注型训练对手',
  descriptionEn:
    'Enters wide preflop ranges primarily by calling and calls down liberally with pairs; rarely raises without very strong hands.',
  descriptionZh:
    '翻前以平跟进入大量底池，翻后拿到任何对子或便宜价格都会跟注；极少主动加注。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('TRAINING_LOOSE_PASSIVE called with no legal actions');
    }
    const pot = estimatePot(obs);

    if (obs.street === 'PREFLOP') {
      const score = preflopStrengthScore(obs);
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      const callAmt = legal.callAmount ?? 0;
      if (score >= 88 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: clampWager(300, legal.minWagerTo, legal.maxWagerTo),
        };
      }
      if (score >= 34 && callAmt <= 400) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    const evalRes =
      obs.viewerHoleCards && obs.board.length >= 3
        ? evaluateBestFromOracle([...obs.viewerHoleCards, ...obs.board])
        : null;
    const cat = evalRes?.category ?? OracleHandCategory.HighCard;

    if (legal.canCheck) {
      if (cat >= OracleHandCategory.ThreeOfAKind && legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'BET',
          targetStreetCommitment: clampWager(Math.round(pot * 0.5), legal.minWagerTo, legal.maxWagerTo),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }

    const callAmt = legal.callAmount ?? 0;
    if (cat >= OracleHandCategory.OnePair || callAmt <= pot * 0.35) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/**
 * M3 Profile 3: Short-Stack Push/Fold Aware Trainer.
 * Demonstrates stack-depth sensitivity: uses shove-or-fold thresholds below 14 BB, standard raises deeper.
 */
export const TRAINING_SHORT_STACK_SHOVER: ScriptedOpponentPolicy = {
  id: 'm3-training-short-stack',
  labelEn: 'Stack-Aware Short-Stack Trainer',
  labelZh: '短码感知推挤训练对手',
  descriptionEn:
    'Switches to simplified push-or-fold preflop thresholds when effective stack <= 14 BB, and plays standard TAG deeper.',
  descriptionZh:
    '当有效后手 <= 14 BB 时切换为简化的翻前推挤/弃牌策略，深筹码时回归常规紧凶打法。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation, botPrng: DeterministicPrng): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('TRAINING_SHORT_STACK_SHOVER called with no legal actions');
    }

    const effBb = effectiveStackBb(obs, legal.seatIndex);
    if (obs.street === 'PREFLOP' && effBb <= 14) {
      const pos = getPublicPositionBucket(obs, legal.seatIndex);
      const score = preflopStrengthScore(obs);
      const shoveThreshold = pos === 'late' ? 58 : pos === 'blinds' ? 62 : 70;
      if (score >= shoveThreshold && legal.canRaise && legal.maxWagerTo !== null) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: legal.maxWagerTo,
        };
      }
      if (score >= 66 && legal.callAmount !== null) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    return TRAINING_TIGHT_AGGRESSIVE.decide(obs, botPrng);
  },
};

export const M3_TRAINING_OPPONENTS: Readonly<Record<string, ScriptedOpponentPolicy>> = {
  [TRAINING_TIGHT_AGGRESSIVE.id]: TRAINING_TIGHT_AGGRESSIVE,
  [TRAINING_LOOSE_PASSIVE.id]: TRAINING_LOOSE_PASSIVE,
  [TRAINING_SHORT_STACK_SHOVER.id]: TRAINING_SHORT_STACK_SHOVER,
};

/**
 * Exact Public-State Opponent Telemetry (SPEC_V2 §6.4 & TST-18).
 * Explicitly handles postflopCalls === 0 (AF = Infinity if aggression > 0, else null / 'N/A')
 * and always pairs ratios with a sample-size reliability band.
 */
export interface BotTelemetryCounters {
  eligibleDealtHands: number;
  voluntaryPreflopPuts: number;
  preflopRaises: number;
  postflopBets: number;
  postflopRaises: number;
  postflopCalls: number;
}

export interface BotTelemetrySummary {
  hands: number;
  vpip: number | null;
  pfr: number | null;
  af: number | null; // Infinity when aggression > 0 and calls === 0; null when both 0
  afDisplay: string;
  sampleReliability: 'tiny' | 'low' | 'moderate' | 'high';
}

export function computeBotTelemetry(c: BotTelemetryCounters): BotTelemetrySummary {
  const hands = Math.max(0, c.eligibleDealtHands);
  const vpip = hands > 0 ? c.voluntaryPreflopPuts / hands : null;
  const pfr = hands > 0 ? c.preflopRaises / hands : null;

  const agg = c.postflopBets + c.postflopRaises;
  let af: number | null;
  let afDisplay: string;
  if (c.postflopCalls === 0) {
    if (agg > 0) {
      af = Infinity;
      afDisplay = '∞';
    } else {
      af = null;
      afDisplay = 'N/A';
    }
  } else {
    af = agg / c.postflopCalls;
    afDisplay = af.toFixed(2);
  }

  let sampleReliability: BotTelemetrySummary['sampleReliability'] = 'tiny';
  if (hands >= 500) sampleReliability = 'high';
  else if (hands >= 150) sampleReliability = 'moderate';
  else if (hands >= 40) sampleReliability = 'low';

  return {
    hands,
    vpip,
    pfr,
    af,
    afDisplay,
    sampleReliability,
  };
}
