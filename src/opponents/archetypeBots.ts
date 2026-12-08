/**
 * Milestone 4 Optional 5-Archetype Training Bot Contrast Suite (SPEC_V2 REQ-BOT-01, TST-18).
 *
 * Archetypes:
 *   1. Nit             — ultra-tight preflop, high fold-to-aggression, value-heavy postflop.
 *   2. Calling Station — wide passive preflop caller, rarely raises, calls down liberally.
 *   3. TAG             — position-aware tight-aggressive baseline.
 *   4. LAG             — wide-aggressive opener/3-bettor with frequent postflop barrels.
 *   5. Maniac          — hyper-loose, high-frequency preflop/postflop aggressor.
 *
 * Strict Isolation Contract (TST-10):
 *   Every policy consumes ONLY `PlayerObservation` + its own `botPrng` stream.
 *   Every policy carries the explicit simplified-training-opponent disclaimer.
 */

import {
  type Chips,
  type DeterministicPrng,
  OracleHandCategory,
  type PlayerCommand,
  type PlayerObservation,
  type PublicDomainEvent,
  cardRankIndex,
  cardSuitIndex,
  evaluateBestFromOracle,
  getObservation,
} from '../domain';
import { type ScriptedOpponentPolicy, simulateScriptedHand } from './scriptedOpponents';
import {
  type BotTelemetryCounters,
  type BotTelemetrySummary,
  TRAINING_LOOSE_PASSIVE,
  TRAINING_OPPONENT_DISCLAIMER_EN,
  TRAINING_OPPONENT_DISCLAIMER_ZH,
  TRAINING_TIGHT_AGGRESSIVE,
  computeBotTelemetry,
} from './trainingBots';

function clampWager(target: Chips, minTo: Chips, maxTo: Chips): Chips {
  return Math.max(minTo, Math.min(maxTo, Math.round(target)));
}

function estimatePot(obs: PlayerObservation): Chips {
  const fromPots = obs.pots.reduce((sum, p) => sum + p.amount, 0);
  const fromStreet = obs.seats.reduce((sum, s) => sum + s.streetCommitted, 0);
  return Math.max(100, fromPots, fromStreet);
}

function preflopScore(obs: PlayerObservation): number {
  const cards = obs.viewerHoleCards;
  if (!cards) return 30;
  const r1 = cardRankIndex(cards[0]);
  const r2 = cardRankIndex(cards[1]);
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  const suited = cardSuitIndex(cards[0]) === cardSuitIndex(cards[1]);
  const gap = hi - lo;

  if (hi === lo) {
    return Math.min(100, 56 + hi * 3.7);
  }
  let score = hi * 4.2 + lo * 2.1;
  if (suited) score += 8;
  if (gap === 1) score += 5;
  else if (gap === 2) score += 2;
  else if (gap >= 4) score -= 5;
  return Math.max(0, Math.min(95, Math.round(score)));
}

function postflopCategory(obs: PlayerObservation): OracleHandCategory {
  if (!obs.viewerHoleCards || obs.board.length < 3) {
    return OracleHandCategory.HighCard;
  }
  return evaluateBestFromOracle([...obs.viewerHoleCards, ...obs.board]).category;
}

/** Archetype 1: Nit (Ultra-tight, low VPIP/PFR, folds marginal hands to pressure). */
export const ARCHETYPE_NIT: ScriptedOpponentPolicy = {
  id: 'm4-arch-nit',
  labelEn: 'Nit (Ultra-Tight)',
  labelZh: '岩石型 (Nit · 极紧)',
  descriptionEn:
    'Plays only top ~12% preflop hands, rarely bluffs postflop, and folds single pairs to large aggression.',
  descriptionZh:
    '翻前仅玩约前 12% 强牌，翻后极少诈唬，面对大额施压容易弃掉单对。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) throw new Error('ARCHETYPE_NIT called with no legal actions');
    const pot = estimatePot(obs);

    if (obs.street === 'PREFLOP') {
      const score = preflopScore(obs);
      const facingRaise = obs.betting.currentWagerW > 100;
      if (!facingRaise) {
        if (score >= 76 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
          return {
            seatIndex: legal.seatIndex,
            kind: 'RAISE',
            targetStreetCommitment: clampWager(300, legal.minWagerTo, legal.maxWagerTo),
          };
        }
        if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
        return { seatIndex: legal.seatIndex, kind: 'FOLD' };
      }
      if (score >= 89 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: clampWager(
            Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 3)),
            legal.minWagerTo,
            legal.maxWagerTo
          ),
        };
      }
      if (score >= 79 && (legal.callAmount ?? 0) <= pot * 0.7) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    const cat = postflopCategory(obs);
    if (legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      if (cat >= OracleHandCategory.TwoPair) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'BET',
          targetStreetCommitment: clampWager(Math.round(pot * 0.65), legal.minWagerTo, legal.maxWagerTo),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }
    if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    if (cat >= OracleHandCategory.TwoPair) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/** Archetype 2: Calling Station (Re-exported M3 loose-passive profile with archetype ID). */
export const ARCHETYPE_CALLING_STATION: ScriptedOpponentPolicy = {
  ...TRAINING_LOOSE_PASSIVE,
  id: 'm4-arch-calling-station',
  labelEn: 'Calling Station (Loose-Passive)',
  labelZh: '跟注站 (Calling Station · 松弱)',
};

/** Archetype 3: TAG (Re-exported M3 position-aware TAG profile with archetype ID). */
export const ARCHETYPE_TAG: ScriptedOpponentPolicy = {
  ...TRAINING_TIGHT_AGGRESSIVE,
  id: 'm4-arch-tag',
  labelEn: 'TAG (Tight-Aggressive)',
  labelZh: '紧凶型 (TAG)',
};

/** Archetype 4: LAG (Loose-Aggressive opener/3-bettor with high postflop aggression). */
export const ARCHETYPE_LAG: ScriptedOpponentPolicy = {
  id: 'm4-arch-lag',
  labelEn: 'LAG (Loose-Aggressive)',
  labelZh: '松凶型 (LAG)',
  descriptionEn:
    'Opens wide ranges, 3-bets frequently, and fires frequent postflop continuation bets and semi-bluffs.',
  descriptionZh:
    '翻前开池与 3-Bet 范围较宽，翻后高频持续下注与半诈唬施压。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation, botPrng: DeterministicPrng): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) throw new Error('ARCHETYPE_LAG called with no legal actions');
    const pot = estimatePot(obs);
    const roll = botPrng.nextFloat();

    if (obs.street === 'PREFLOP') {
      const score = preflopScore(obs);
      const facingRaise = obs.betting.currentWagerW > 100;
      if (!facingRaise) {
        if (score >= 46 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
          return {
            seatIndex: legal.seatIndex,
            kind: 'RAISE',
            targetStreetCommitment: clampWager(250, legal.minWagerTo, legal.maxWagerTo),
          };
        }
        if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
        return { seatIndex: legal.seatIndex, kind: 'FOLD' };
      }

      if ((score >= 72 || (score >= 56 && roll < 0.25)) && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'RAISE',
          targetStreetCommitment: clampWager(
            Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 2.8)),
            legal.minWagerTo,
            legal.maxWagerTo
          ),
        };
      }
      if (score >= 52 && (legal.callAmount ?? 0) <= pot * 1.1) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    const cat = postflopCategory(obs);
    if (legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      if (cat >= OracleHandCategory.OnePair || roll < 0.55) {
        const frac = cat >= OracleHandCategory.TwoPair ? 0.75 : 0.55;
        return {
          seatIndex: legal.seatIndex,
          kind: 'BET',
          targetStreetCommitment: clampWager(Math.round(pot * frac), legal.minWagerTo, legal.maxWagerTo),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }
    if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };

    const callAmt = legal.callAmount ?? 0;
    if (cat >= OracleHandCategory.TwoPair && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null && roll < 0.7) {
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
    if (cat >= OracleHandCategory.OnePair && callAmt <= pot * 0.85) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/** Archetype 5: Maniac (Hyper-loose, hyper-aggressive — enters most pots with raises/bets). */
export const ARCHETYPE_MANIAC: ScriptedOpponentPolicy = {
  id: 'm4-arch-maniac',
  labelEn: 'Maniac (Hyper-Aggressive)',
  labelZh: '狂野型 (Maniac · 超松超凶)',
  descriptionEn:
    'Enters the majority of pots aggressively preflop and fires high-frequency bets and raises postflop regardless of board texture.',
  descriptionZh:
    '翻前与翻后均以极高频率加注和持续施压，不顾牌面结构高频诈唬。',
  disclaimerEn: TRAINING_OPPONENT_DISCLAIMER_EN,
  disclaimerZh: TRAINING_OPPONENT_DISCLAIMER_ZH,
  decide(obs: PlayerObservation, botPrng: DeterministicPrng): PlayerCommand {
    const legal = obs.viewerLegalActions;
    if (!legal) throw new Error('ARCHETYPE_MANIAC called with no legal actions');
    const pot = estimatePot(obs);
    const roll = botPrng.nextFloat();

    if (obs.street === 'PREFLOP') {
      const score = preflopScore(obs);
      if (legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null && (score >= 30 || roll < 0.65)) {
        const target =
          obs.betting.currentWagerW <= 100
            ? 350
            : Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 2.5));
        // Avoid infinite 5-bet wars with trash
        if (obs.betting.currentWagerW <= 1200 || score >= 65) {
          return {
            seatIndex: legal.seatIndex,
            kind: 'RAISE',
            targetStreetCommitment: clampWager(target, legal.minWagerTo, legal.maxWagerTo),
          };
        }
      }
      if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };
      if (score >= 28 && (legal.callAmount ?? 0) <= pot * 1.4) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
      return { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    const cat = postflopCategory(obs);
    if (legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      if (cat >= OracleHandCategory.OnePair || roll < 0.8) {
        return {
          seatIndex: legal.seatIndex,
          kind: 'BET',
          targetStreetCommitment: clampWager(Math.round(pot * 0.85), legal.minWagerTo, legal.maxWagerTo),
        };
      }
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }
    if (legal.canCheck) return { seatIndex: legal.seatIndex, kind: 'CHECK' };

    if (
      legal.canRaise &&
      legal.minWagerTo !== null &&
      legal.maxWagerTo !== null &&
      obs.betting.currentWagerW <= pot * 1.5 &&
      (cat >= OracleHandCategory.OnePair || roll < 0.45)
    ) {
      return {
        seatIndex: legal.seatIndex,
        kind: 'RAISE',
        targetStreetCommitment: clampWager(
          Math.max(legal.minWagerTo, Math.round(obs.betting.currentWagerW * 2.4)),
          legal.minWagerTo,
          legal.maxWagerTo
        ),
      };
    }
    if (cat >= OracleHandCategory.OnePair || roll < 0.4) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

export const FIVE_ARCHETYPE_LIST: readonly ScriptedOpponentPolicy[] = [
  ARCHETYPE_NIT,
  ARCHETYPE_CALLING_STATION,
  ARCHETYPE_TAG,
  ARCHETYPE_LAG,
  ARCHETYPE_MANIAC,
] as const;

export const FIVE_ARCHETYPES_BY_ID: Readonly<Record<string, ScriptedOpponentPolicy>> =
  Object.fromEntries(FIVE_ARCHETYPE_LIST.map((p) => [p.id, p]));

export interface ArchetypeTelemetryReport {
  readonly policy: ScriptedOpponentPolicy;
  readonly counters: BotTelemetryCounters;
  readonly summary: BotTelemetrySummary;
}

/**
 * Runs a deterministic multi-hand 5-archetype self-play session and computes exact public-state
 * VPIP / PFR / AF telemetry strictly from `PublicDomainEvent`s (TST-18).
 */
export function runArchetypeTelemetrySession(options: {
  numHands: number;
  seedPrefix?: string;
  startingStack?: Chips;
  policies?: readonly ScriptedOpponentPolicy[];
}): ArchetypeTelemetryReport[] {
  const policies = options.policies ?? FIVE_ARCHETYPE_LIST;
  const stack = options.startingStack ?? 10000;
  const seedPrefix = options.seedPrefix ?? 'm4-arch-session';

  const countersBySeat: BotTelemetryCounters[] = policies.map(() => ({
    eligibleDealtHands: 0,
    voluntaryPreflopPuts: 0,
    preflopRaises: 0,
    postflopBets: 0,
    postflopRaises: 0,
    postflopCalls: 0,
  }));

  for (let h = 0; h < options.numHands; h++) {
    const { finalState } = simulateScriptedHand({
      handId: `${seedPrefix}-h${h}`,
      deckSeed: `${seedPrefix}-deck-${h}`,
      botRootSeed: `${seedPrefix}-bot-${h}`,
      buttonSeat: h % policies.length,
      seats: policies.map((policy, seatIndex) => ({
        seatIndex,
        playerId: policy.id,
        stack,
        policy,
      })),
    });

    const vpipSeen = new Set<number>();
    const pfrSeen = new Set<number>();

    for (let s = 0; s < policies.length; s++) {
      countersBySeat[s].eligibleDealtHands += 1;
    }

    const publicObs = getObservation(finalState, null);
    for (const ev of publicObs.publicEvents as readonly PublicDomainEvent[]) {
      if (ev.type !== 'PLAYER_ACTED') continue;
      const c = countersBySeat[ev.seatIndex];
      if (!c) continue;

      if (ev.street === 'PREFLOP') {
        if (ev.kind === 'CALL' || ev.kind === 'BET' || ev.kind === 'RAISE') {
          if (!vpipSeen.has(ev.seatIndex)) {
            vpipSeen.add(ev.seatIndex);
            c.voluntaryPreflopPuts += 1;
          }
        }
        if (ev.kind === 'RAISE' || ev.kind === 'BET') {
          if (!pfrSeen.has(ev.seatIndex)) {
            pfrSeen.add(ev.seatIndex);
            c.preflopRaises += 1;
          }
        }
      } else if (ev.street === 'FLOP' || ev.street === 'TURN' || ev.street === 'RIVER') {
        if (ev.kind === 'BET') c.postflopBets += 1;
        else if (ev.kind === 'RAISE') c.postflopRaises += 1;
        else if (ev.kind === 'CALL') c.postflopCalls += 1;
      }
    }
  }

  return policies.map((policy, idx) => ({
    policy,
    counters: countersBySeat[idx],
    summary: computeBotTelemetry(countersBySeat[idx]),
  }));
}
