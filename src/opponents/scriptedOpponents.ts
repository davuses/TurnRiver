import {
  type Chips,
  type DeterministicPrng,
  type EngineHandState,
  type InternalHandLog,
  type PlayerCommand,
  type PlayerObservation,
  type ReviewHandSnapshot,
  type Seed256,
  DIGITAL_NLHE_CASH_V1,
  applyAction,
  createHand,
  createXoshiro256StarStar,
  deriveChildSeed,
  evaluateBestFromOracle,
  exportInternalHandLog,
  getObservation,
  getReviewSnapshot,
  OracleHandCategory,
} from '../domain';

export interface ScriptedOpponentPolicy {
  readonly id: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly descriptionEn: string;
  readonly descriptionZh: string;
  readonly disclaimerEn: string;
  readonly disclaimerZh: string;
  /**
   * Pure public-state decision function (SPEC_V2 REQ-BOT-01 / R06).
   * Receives ONLY PlayerObservation and its own isolated bot RNG stream.
   */
  decide(observation: PlayerObservation, botPrng: DeterministicPrng): PlayerCommand;
}

const STANDARD_DISCLAIMER_EN =
  'Simplified Scripted Training Opponent — deterministic public-state policy, not human-equivalent or GTO.';
const STANDARD_DISCLAIMER_ZH =
  '简化脚本训练对手 —— 基于公开牌局状态的确定性策略，不代表人类水平或 GTO 均衡。';

function totalPotSize(obs: PlayerObservation): Chips {
  const fromPots = obs.pots.reduce((s, p) => s + p.amount, 0);
  const fromStreet = obs.seats.reduce((s, seat) => s + seat.streetCommitted, 0);
  return Math.max(fromPots, fromStreet);
}

function clampWager(target: Chips, minTo: Chips, maxTo: Chips): Chips {
  return Math.max(minTo, Math.min(maxTo, Math.round(target)));
}

/**
 * 1. Check-Call Station (Scripted): Checks when free, calls facing any bet.
 * Useful for teaching hand-strength valuation and draw pot-odds baselines.
 */
export const SCRIPTED_CHECK_CALL: ScriptedOpponentPolicy = {
  id: 'scripted-check-call',
  labelEn: 'Check-Call Practice Bot',
  labelZh: '过牌跟注练习对手',
  descriptionEn: 'Always checks when free and calls facing bets; never raises or bluffs.',
  descriptionZh: '免费看牌时总是过牌，面对下注时跟注；不会加注或诈唬。',
  disclaimerEn: STANDARD_DISCLAIMER_EN,
  disclaimerZh: STANDARD_DISCLAIMER_ZH,
  decide(obs) {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('SCRIPTED_CHECK_CALL called when viewer has no legal actions');
    }
    if (legal.canCheck) {
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }
    if (legal.callAmount !== null) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }
    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/**
 * 2. Steady Half-Pot Bettor (Scripted):
 * Opens preflop to 2.5 BB when facing blinds; bets 50% pot postflop when checked to;
 * calls moderate bets (<= 100% pot) and folds to massive overbets unless holding >= Two Pair.
 */
export const SCRIPTED_HALF_POT_BETTOR: ScriptedOpponentPolicy = {
  id: 'scripted-half-pot-bettor',
  labelEn: 'Half-Pot Bettor (Scripted)',
  labelZh: '半池持续下注对手（脚本）',
  descriptionEn: 'Opens to 2.5 BB preflop and bets ~50% pot postflop when checked to; calls moderate bets.',
  descriptionZh: '翻前开池 2.5 BB，翻后无人下注时持续下注约半池，面对常规尺度跟注。',
  disclaimerEn: STANDARD_DISCLAIMER_EN,
  disclaimerZh: STANDARD_DISCLAIMER_ZH,
  decide(obs) {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('SCRIPTED_HALF_POT_BETTOR called when viewer has no legal actions');
    }
    const me = obs.seats[legal.seatIndex];
    const pot = Math.max(100, totalPotSize(obs));

    // Preflop unopened raise to 2.5 BB (250 chips at 50/100)
    if (obs.street === 'PREFLOP' && obs.betting.currentWagerW <= 100 && legal.canRaise && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      const target = clampWager(250, legal.minWagerTo, legal.maxWagerTo);
      return { seatIndex: legal.seatIndex, kind: 'RAISE', targetStreetCommitment: target };
    }

    // Postflop opening bet ~50% pot
    if (obs.street !== 'PREFLOP' && legal.canBet && legal.minWagerTo !== null && legal.maxWagerTo !== null) {
      const desired = Math.max(legal.minWagerTo, Math.round(pot * 0.5));
      return {
        seatIndex: legal.seatIndex,
        kind: 'BET',
        targetStreetCommitment: clampWager(desired, legal.minWagerTo, legal.maxWagerTo),
      };
    }

    if (legal.canCheck) {
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }

    // Facing a bet: check own hand strength (strictly from viewerHoleCards + public board)
    const callAmt = legal.callAmount ?? 0;
    if (callAmt <= pot) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }

    if (obs.viewerHoleCards && obs.board.length >= 3) {
      const evalRes = evaluateBestFromOracle([...obs.viewerHoleCards, ...obs.board]);
      if (evalRes.category >= OracleHandCategory.TwoPair || callAmt <= me.stack * 0.25) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
    }

    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

/**
 * 3. Tight Passive Folder (Scripted):
 * Checks when free; folds to bets >= 50% pot unless holding One Pair or better on postflop
 * (or calling <= 2.5 BB preflop). Uses only own cards + public observation.
 */
export const SCRIPTED_TIGHT_FOLDER: ScriptedOpponentPolicy = {
  id: 'scripted-tight-folder',
  labelEn: 'Tight-Passive Folder (Scripted)',
  labelZh: '紧弱弃牌型对手（脚本）',
  descriptionEn: 'Checks when free and folds to bets >= 50% pot without at least a made pair.',
  descriptionZh: '免费看牌时过牌；无成对时面对半池及以上下注直接弃牌。',
  disclaimerEn: STANDARD_DISCLAIMER_EN,
  disclaimerZh: STANDARD_DISCLAIMER_ZH,
  decide(obs) {
    const legal = obs.viewerLegalActions;
    if (!legal) {
      throw new Error('SCRIPTED_TIGHT_FOLDER called when viewer has no legal actions');
    }
    if (legal.canCheck) {
      return { seatIndex: legal.seatIndex, kind: 'CHECK' };
    }
    const callAmt = legal.callAmount ?? 0;
    const pot = Math.max(100, totalPotSize(obs));

    if (obs.street === 'PREFLOP') {
      return callAmt <= 250
        ? { seatIndex: legal.seatIndex, kind: 'CALL' }
        : { seatIndex: legal.seatIndex, kind: 'FOLD' };
    }

    if (callAmt < pot * 0.5) {
      return { seatIndex: legal.seatIndex, kind: 'CALL' };
    }

    if (obs.viewerHoleCards && obs.board.length >= 3) {
      const evalRes = evaluateBestFromOracle([...obs.viewerHoleCards, ...obs.board]);
      if (evalRes.category >= OracleHandCategory.OnePair) {
        return { seatIndex: legal.seatIndex, kind: 'CALL' };
      }
    }

    return { seatIndex: legal.seatIndex, kind: 'FOLD' };
  },
};

export const M2_SCRIPTED_OPPONENTS: Readonly<Record<string, ScriptedOpponentPolicy>> = {
  [SCRIPTED_CHECK_CALL.id]: SCRIPTED_CHECK_CALL,
  [SCRIPTED_HALF_POT_BETTOR.id]: SCRIPTED_HALF_POT_BETTOR,
  [SCRIPTED_TIGHT_FOLDER.id]: SCRIPTED_TIGHT_FOLDER,
};

/**
 * Runs a complete deterministic hand using scripted opponent policies (with isolated bot RNG streams)
 * and returns the terminal state + verifiable InternalHandLog.
 */
export function simulateScriptedHand(options: {
  handId: string;
  deckSeed: Seed256;
  botRootSeed?: Seed256;
  buttonSeat: number;
  seats: ReadonlyArray<{ seatIndex: number; playerId: string; stack: Chips; policy: ScriptedOpponentPolicy }>;
  maxSteps?: number;
}): { finalState: EngineHandState; handLog: InternalHandLog } {
  const botRoot = options.botRootSeed ?? deriveChildSeed(options.deckSeed, 'bot-policy-root');
  const prngBySeat = new Map<number, DeterministicPrng>();
  const policyBySeat = new Map<number, ScriptedOpponentPolicy>();

  for (const s of options.seats) {
    prngBySeat.set(s.seatIndex, createXoshiro256StarStar(deriveChildSeed(botRoot, `seat-${s.seatIndex}`)));
    policyBySeat.set(s.seatIndex, s.policy);
  }

  let state = createHand({
    handId: options.handId,
    ruleset: DIGITAL_NLHE_CASH_V1,
    buttonSeat: options.buttonSeat,
    deckSeed: options.deckSeed,
    seatConfigs: options.seats.map((s) => ({
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      stack: s.stack,
    })),
  });

  const maxSteps = options.maxSteps ?? 120;
  let steps = 0;
  while (!state.terminal && state.actorSeatIndex !== null && steps < maxSteps) {
    const actor = state.actorSeatIndex;
    const obs = getObservation(state, actor);
    const policy = policyBySeat.get(actor);
    const prng = prngBySeat.get(actor);
    if (!policy || !prng) {
      throw new Error(`No policy registered for seat ${actor}`);
    }
    const cmd = policy.decide(obs, prng);
    const res = applyAction(state, cmd);
    if (!res.ok) {
      throw new Error(`Scripted opponent ${policy.id} emitted illegal command: ${res.error.message}`);
    }
    state = res.value.nextState;
    steps++;
  }

  return {
    finalState: state,
    handLog: exportInternalHandLog(state),
  };
}

export interface ReplayerStepFrame {
  readonly stepIndex: number;
  readonly commandApplied: PlayerCommand | null;
  readonly observation: PlayerObservation;
  /** Full X-ray snapshot (contains all hole cards) — only rendered in UI when user explicitly toggles post-hand X-ray. */
  readonly reviewSnapshot: ReviewHandSnapshot;
}

/**
 * Replays a canonical InternalHandLog into immutable step-by-step frames for Widget 8
 * (Deterministic Hand Replayer) without mutating history.
 */
export function buildReplayerFrames(
  log: InternalHandLog,
  viewerSeatIndex: number
): ReplayerStepFrame[] {
  const frames: ReplayerStepFrame[] = [];
  let state = createHand(log.initialSetup);

  frames.push({
    stepIndex: 0,
    commandApplied: null,
    observation: getObservation(state, viewerSeatIndex),
    reviewSnapshot: getReviewSnapshot(state, { allowUnfinishedSandbox: true }),
  });

  for (let i = 0; i < log.commands.length; i++) {
    const cmd = log.commands[i];
    const res = applyAction(state, cmd);
    if (!res.ok) {
      throw new Error(`Replayer failed at step ${i + 1}: ${res.error.message}`);
    }
    state = res.value.nextState;
    frames.push({
      stepIndex: i + 1,
      commandApplied: cmd,
      observation: getObservation(state, viewerSeatIndex),
      reviewSnapshot: getReviewSnapshot(state, { allowUnfinishedSandbox: true }),
    });
  }

  return frames;
}

export interface CuratedReplayHand {
  readonly id: string;
  readonly titleEn: string;
  readonly titleZh: string;
  readonly summaryEn: string;
  readonly summaryZh: string;
  readonly viewerSeatIndex: number;
  readonly handLog: InternalHandLog;
}

/**
 * Builds 3 deterministic curated InternalHandLog replays for M2 (F07, M05, S01).
 */
export function getCuratedM2ReplayHands(): CuratedReplayHand[] {
  const sidePotHand = simulateScriptedHand({
    handId: 'm2-replay-sidepot-01',
    deckSeed: 'm2-replay-sidepot-seed-01',
    buttonSeat: 0,
    seats: [
      { seatIndex: 0, playerId: 'Hero (BTN)', stack: 1200, policy: SCRIPTED_HALF_POT_BETTOR },
      { seatIndex: 1, playerId: 'Shorty (SB)', stack: 350, policy: SCRIPTED_CHECK_CALL },
      { seatIndex: 2, playerId: 'BigStack (BB)', stack: 1500, policy: SCRIPTED_CHECK_CALL },
    ],
  });

  const potOddsHand = simulateScriptedHand({
    handId: 'm2-replay-potodds-02',
    deckSeed: 'm2-replay-potodds-seed-02',
    buttonSeat: 0,
    seats: [
      { seatIndex: 0, playerId: 'Hero (BTN)', stack: 2000, policy: SCRIPTED_CHECK_CALL },
      { seatIndex: 1, playerId: 'Villain (BB)', stack: 2000, policy: SCRIPTED_HALF_POT_BETTOR },
    ],
  });

  const positionHand = simulateScriptedHand({
    handId: 'm2-replay-position-03',
    deckSeed: 'm2-replay-position-seed-03',
    buttonSeat: 2,
    seats: [
      { seatIndex: 0, playerId: 'UTG (Tight)', stack: 2000, policy: SCRIPTED_TIGHT_FOLDER },
      { seatIndex: 1, playerId: 'CO (Caller)', stack: 2000, policy: SCRIPTED_CHECK_CALL },
      { seatIndex: 2, playerId: 'Hero (BTN)', stack: 2000, policy: SCRIPTED_HALF_POT_BETTOR },
      { seatIndex: 3, playerId: 'SB (Tight)', stack: 2000, policy: SCRIPTED_TIGHT_FOLDER },
      { seatIndex: 4, playerId: 'BB (Caller)', stack: 2000, policy: SCRIPTED_CHECK_CALL },
    ],
  });

  return [
    {
      id: 'm2-replay-sidepot-01',
      titleEn: '3-Way Short-Stack All-In & Side Pot',
      titleZh: '三人短码全下与主边池分层',
      summaryEn: 'Watch how the 3.5 BB short stack caps the Main Pot while deeper stacks build a Side Pot.',
      summaryZh: '观察 3.5 BB 短码如何封顶主池，以及更深筹码如何形成边池。',
      viewerSeatIndex: 0,
      handLog: sidePotHand.handLog,
    },
    {
      id: 'm2-replay-potodds-02',
      titleEn: 'Heads-Up Half-Pot Betting & Call Price',
      titleZh: '单挑半池持续下注与跟注赔率',
      summaryEn: 'Inspect P_elig and incremental call C at every street without peeking at Villain cards.',
      summaryZh: '在不偷看对手底牌的前提下，逐街检验可赢底池与跟注赔率。',
      viewerSeatIndex: 0,
      handLog: potOddsHand.handLog,
    },
    {
      id: 'm2-replay-position-03',
      titleEn: '5-Handed Position & Button Initiative',
      titleZh: '五人桌位置优势与按钮位主动权',
      summaryEn: 'Observe how acting last on the Button grants full information across every postflop street.',
      summaryZh: '观察按钮位在翻后每条街最后行动所带来的完整信息优势。',
      viewerSeatIndex: 2,
      handLog: positionHand.handLog,
    },
  ];
}
