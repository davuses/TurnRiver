import { type CardCode } from '../domain/cards';
import {
  computeEquity,
  evaluateSevenScoreFast,
  type EquityPlayerSpec,
  type WeightedCombo,
} from '../domain/equity';
import { createXoshiro256StarStar } from '../domain/prng';
import { analyzeBoardTexture, analyzeHeroDraws } from '../poker/botAi';
import { checkRiverGuaranteeFast } from './baselinePolicy';
import type { ExpertParams } from './expertParams';
import { sanitizeBotAction } from './observation';
import {
  ALL_COMBOS,
  comboIndexFromCodes,
  estimateFoldAndContinuingRange,
  evaluateComboBoardStrength,
  rangeToStratifiedCombos,
  rangeToWeightedCombos,
  resolveRangeTrackerOptions,
  trackOpponentRanges,
  trackSeatPublicRange,
  type RangeTrackerOptions,
  type TrackedRange,
} from './rangeTracker';
import { solveMultiwayRiverDCFR } from './multiwayRiverDcfrSolver';
import { solveMultiwayTurnDCFR } from './multiwayTurnDcfrSolver';
import type {
  BotAction,
  BotActionType,
  PolicyContext,
  PolicyDecision,
  PokerObservation,
} from './types';

export interface MultiwayPostflopOptions {
  readonly obs: PokerObservation;
  readonly ctx: PolicyContext;
  readonly params: ExpertParams;
  readonly policyVersion: string;
}

interface ScoredRiverCombo {
  readonly c0: CardCode;
  readonly c1: CardCode;
  readonly maskLo: number;
  readonly maskHi: number;
  readonly weight: number;
  readonly score: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

function cardMaskLo(c: CardCode): number {
  return c < 30 ? 1 << c : 0;
}

function cardMaskHi(c: CardCode): number {
  return c >= 30 ? 1 << (c - 30) : 0;
}

function buildCdf(combos: readonly ScoredRiverCombo[]): Float64Array {
  const cdf = new Float64Array(combos.length);
  let sum = 0;
  for (let i = 0; i < combos.length; i++) {
    sum += combos[i].weight;
    cdf[i] = sum;
  }
  return cdf;
}

function sampleFromCdf(cdf: Float64Array, u01: number): number {
  const target = u01 * cdf[cdf.length - 1];
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] <= target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Fast exact pre-scored multiway river equity calculator.
 * Pre-scores each combo once via `evaluateSevenScoreFast`, then performs:
 *   - 1 opp: exact O(M) loop
 *   - 2 opps: exact O(M1 * M2) disjoint double loop
 *   - 3+ opps: exact enumeration when prod(M_i) <= 8,000, else deterministic
 *     seeded full-tuple rejection sampling over the pre-scored arrays.
 */
export function computeExactRiverMultiwayEquity(
  heroCodes: readonly [CardCode, CardCode],
  oppComboLists: readonly (readonly WeightedCombo[])[],
  boardCodes: readonly [CardCode, CardCode, CardCode, CardCode, CardCode],
  seed = 'mw-river-exact'
): number {
  if (oppComboLists.length === 0) return 1.0;

  const [h0, h1] = heroCodes;
  const [b0, b1, b2, b3, b4] = boardCodes;
  const heroScore = evaluateSevenScoreFast(h0, h1, b0, b1, b2, b3, b4);

  const fixedLo =
    cardMaskLo(h0) |
    cardMaskLo(h1) |
    cardMaskLo(b0) |
    cardMaskLo(b1) |
    cardMaskLo(b2) |
    cardMaskLo(b3) |
    cardMaskLo(b4);
  const fixedHi =
    cardMaskHi(h0) |
    cardMaskHi(h1) |
    cardMaskHi(b0) |
    cardMaskHi(b1) |
    cardMaskHi(b2) |
    cardMaskHi(b3) |
    cardMaskHi(b4);

  const scoredLists: ScoredRiverCombo[][] = [];
  for (let p = 0; p < oppComboLists.length; p++) {
    const raw = oppComboLists[p];
    const filtered: ScoredRiverCombo[] = [];
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      if (!Number.isFinite(entry.weight) || entry.weight <= 0) continue;
      const [c0, c1] = entry.cards;
      if (c0 === c1) continue;
      const mLo = cardMaskLo(c0) | cardMaskLo(c1);
      const mHi = cardMaskHi(c0) | cardMaskHi(c1);
      if ((mLo & fixedLo) !== 0 || (mHi & fixedHi) !== 0) continue;
      filtered.push({
        c0,
        c1,
        maskLo: mLo,
        maskHi: mHi,
        weight: entry.weight,
        score: evaluateSevenScoreFast(c0, c1, b0, b1, b2, b3, b4),
      });
    }
    if (filtered.length > 0) {
      scoredLists.push(filtered);
    }
  }

  if (scoredLists.length === 0) return 1.0;

  const numOpps = scoredLists.length;
  const pairwiseFallback = (): number => {
    let prod = 1.0;
    for (let p = 0; p < numOpps; p++) {
      const list = scoredLists[p];
      let wTot = 0;
      let wShare = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        wTot += c.weight;
        if (heroScore > c.score) wShare += c.weight;
        else if (heroScore === c.score) wShare += c.weight * 0.5;
      }
      prod *= wTot > 0 ? wShare / wTot : 0.5;
    }
    return clamp(prod, 0.02, 0.98);
  };

  if (numOpps === 1) {
    const list = scoredLists[0];
    let wTot = 0;
    let wShare = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      wTot += c.weight;
      if (heroScore > c.score) wShare += c.weight;
      else if (heroScore === c.score) wShare += c.weight * 0.5;
    }
    return wTot > 0 ? wShare / wTot : 0.5;
  }

  if (numOpps === 2) {
    const l0 = scoredLists[0];
    const l1 = scoredLists[1];
    let wTot = 0;
    let wShare = 0;
    for (let i = 0; i < l0.length; i++) {
      const a = l0[i];
      const aLo = a.maskLo;
      const aHi = a.maskHi;
      const aW = a.weight;
      const aS = a.score;
      if (aS > heroScore) {
        for (let j = 0; j < l1.length; j++) {
          const b = l1[j];
          if ((aLo & b.maskLo) !== 0 || (aHi & b.maskHi) !== 0) continue;
          wTot += aW * b.weight;
        }
        continue;
      }
      for (let j = 0; j < l1.length; j++) {
        const b = l1[j];
        if ((aLo & b.maskLo) !== 0 || (aHi & b.maskHi) !== 0) continue;
        const w = aW * b.weight;
        wTot += w;
        const maxOpp = aS >= b.score ? aS : b.score;
        if (heroScore > maxOpp) {
          wShare += w;
        } else if (heroScore === maxOpp) {
          const ties = (aS === heroScore ? 1 : 0) + (b.score === heroScore ? 1 : 0) + 1;
          wShare += w / ties;
        }
      }
    }
    return wTot > 0 ? wShare / wTot : pairwiseFallback();
  }

  // 3+ opponents: check whether exact enumeration fits inside <= 8,000 tuples
  let prod = 1;
  for (let p = 0; p < numOpps; p++) {
    prod *= scoredLists[p].length;
    if (prod > 8000) break;
  }

  if (prod <= 8000) {
    let wTot = 0;
    let wShare = 0;
    const enumerate = (
      pIdx: number,
      usedLo: number,
      usedHi: number,
      tupleW: number,
      maxOppScore: number,
      oppTieCount: number
    ) => {
      if (pIdx === numOpps) {
        wTot += tupleW;
        if (heroScore > maxOppScore) {
          wShare += tupleW;
        } else if (heroScore === maxOppScore) {
          wShare += tupleW / (oppTieCount + 1);
        }
        return;
      }
      const list = scoredLists[pIdx];
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if ((usedLo & c.maskLo) !== 0 || (usedHi & c.maskHi) !== 0) continue;
        let nextMax = maxOppScore;
        let nextTies = oppTieCount;
        if (c.score > nextMax) {
          nextMax = c.score;
          nextTies = 1;
        } else if (c.score === nextMax) {
          nextTies++;
        }
        enumerate(
          pIdx + 1,
          usedLo | c.maskLo,
          usedHi | c.maskHi,
          tupleW * c.weight,
          nextMax,
          nextTies
        );
      }
    };
    enumerate(0, fixedLo, fixedHi, 1, -1, 0);
    return wTot > 0 ? wShare / wTot : pairwiseFallback();
  }

  // Deterministic full-tuple rejection sampling over pre-scored arrays
  const cdfs = scoredLists.map(buildCdf);
  const prng = createXoshiro256StarStar(seed);
  const targetSamples = 600;
  const maxAttempts = 12_000;
  let accepted = 0;
  let shareSum = 0;

  for (let attempt = 0; attempt < maxAttempts && accepted < targetSamples; attempt++) {
    let usedLo = fixedLo;
    let usedHi = fixedHi;
    let maxOppScore = -1;
    let oppTieCount = 0;
    let collision = false;

    for (let p = 0; p < numOpps; p++) {
      const list = scoredLists[p];
      const idx = list.length === 1 ? 0 : sampleFromCdf(cdfs[p], prng.nextFloat());
      const c = list[idx];
      if ((usedLo & c.maskLo) !== 0 || (usedHi & c.maskHi) !== 0) {
        collision = true;
        break;
      }
      usedLo |= c.maskLo;
      usedHi |= c.maskHi;
      if (c.score > maxOppScore) {
        maxOppScore = c.score;
        oppTieCount = 1;
      } else if (c.score === maxOppScore) {
        oppTieCount++;
      }
    }
    if (collision) continue;

    accepted++;
    if (heroScore > maxOppScore) {
      shareSum += 1;
    } else if (heroScore === maxOppScore) {
      shareSum += 1 / (oppTieCount + 1);
    }
  }

  return accepted > 0 ? shareSum / accepted : pairwiseFallback();
}

function postflopOrderKey(obs: PokerObservation, seatIdx: number): number {
  const n = obs.seats.length;
  const d = (seatIdx - obs.buttonSeatIndex + n) % n;
  return d === 0 ? n : d;
}

function isHeroInPositionSharp(obs: PokerObservation): boolean {
  const heroOrder = postflopOrderKey(obs, obs.actingSeatIndex);
  for (const s of obs.seats) {
    if (s.seatIndex === obs.actingSeatIndex || s.folded) continue;
    if (postflopOrderKey(obs, s.seatIndex) > heroOrder) return false;
  }
  return true;
}

function isHeroInPositionVsSeat(obs: PokerObservation, oppSeatIndex: number): boolean {
  return postflopOrderKey(obs, obs.actingSeatIndex) > postflopOrderKey(obs, oppSeatIndex);
}

function computeMultiwayPositionFrac(
  obs: PokerObservation,
  seatIndex: number,
  oppSeats: readonly TrackedRange[]
): number {
  if (oppSeats.length === 0) return 1;
  const heroOrder = postflopOrderKey(obs, seatIndex);
  let behindCount = 0;
  for (let i = 0; i < oppSeats.length; i++) {
    if (heroOrder > postflopOrderKey(obs, oppSeats[i].seatIndex)) behindCount++;
  }
  return behindCount / oppSeats.length;
}

function sigmoid(x: number): number {
  if (x > 12) return 0.99999;
  if (x < -12) return 0.00001;
  return 1 / (1 + Math.exp(-x));
}

function computeOppCalibration(
  obs: PokerObservation,
  oppSeatIndex: number,
  enabled: boolean
): { foldMult: number } {
  if (!enabled) return { foldMult: 1 };
  const seat = obs.seats[oppSeatIndex];
  if (!seat) return { foldMult: 1 };

  let foldMult = 1.0;

  // Within-hand public signals (zero-leak, active from Hand 1)
  let checkedThisStreet = false;
  let aggThisStreet = false;
  for (let i = 0; i < obs.actionLog.length; i++) {
    const e = obs.actionLog[i];
    if (e.street !== obs.street) continue;
    if (e.seatName !== seat.name || e.position !== seat.position) continue;
    const kind = e.actionSpec?.kind;
    if (kind === 'check') checkedThisStreet = true;
    else if (kind === 'bet' || kind === 'raise' || kind === 'all_in') aggThisStreet = true;
  }
  if (checkedThisStreet && !aggThisStreet) foldMult *= 1.07;

  if (
    seat.didVpipThisHand &&
    !seat.didPfrThisHand &&
    seat.position !== 'BB' &&
    obs.preflopRaiseCount <= 1
  ) {
    foldMult *= 1.04;
  }
  if (seat.didThreeBetThisHand) {
    foldMult *= 0.92;
  }

  // Bayesian-shrunk HUD signals (active only once sample size >= 10)
  const st = seat.stats;
  if (st.handsDealt >= 10) {
    const shrunkFcb = (st.foldToCbetHands + 8 * 0.55) / (st.foldToCbetOpps + 8);
    foldMult *= clamp(1 + (shrunkFcb - 0.55) * 0.45, 0.88, 1.15);

    const shrunkWtsd = (st.wtsdHands + 10 * 0.25) / (st.sawFlopHands + 10);
    foldMult *= clamp(1 - (shrunkWtsd - 0.25) * 0.55, 0.88, 1.14);
  }

  return { foldMult: clamp(foldMult, 0.82, 1.22) };
}

function estimateMultiwayFoldAndContinuing(
  range: TrackedRange,
  boardCodes: readonly CardCode[],
  betBb: number,
  potBb: number,
  numDefenders: number,
  defenseBurden: number,
  foldMult: number,
  maxCombos: number
): { foldProb: number; continuingCombos: WeightedCombo[] } {
  const betFrac = potBb > 0 ? betBb / potBb : 0.5;
  const mdf = 1 / (1 + betFrac);
  const huContFrac = betFrac < 0.25 ? Math.min(0.97, mdf * 0.97) : Math.min(0.86, mdf * 0.94);
  const huFold = clamp(1 - huContFrac, 0.03, 0.78);
  const effDenom = 1 + clamp(defenseBurden, 0, 1) * Math.max(0, numDefenders - 1);
  const mwFold = Math.pow(huFold, 1 / effDenom);
  const targetContinueFrac = clamp(1 - mwFold * foldMult, 0.14, betFrac < 0.25 ? 0.96 : 0.86);

  const scored: { idx: number; w: number; s: number }[] = [];
  let totalW = 0;
  for (let i = 0; i < ALL_COMBOS.length; i++) {
    const w = range.weights[i];
    if (w <= 0) continue;
    const c = ALL_COMBOS[i];
    const ev = evaluateComboBoardStrength(c.c0, c.c1, boardCodes);
    const continueScore = ev.strength + (ev.hasDraw ? 0.14 : 0);
    scored.push({ idx: i, w, s: continueScore });
    totalW += w;
  }

  if (scored.length === 0 || totalW <= 0) {
    return {
      foldProb: clamp(mwFold * foldMult, 0.03, 0.82),
      continuingCombos: rangeToStratifiedCombos(range, boardCodes, maxCombos),
    };
  }

  scored.sort((a, b) => b.s - a.s);

  const minCallStrength =
    betFrac < 0.25
      ? Math.max(0.10, 0.10 + betFrac * 0.74)
      : Math.min(0.62, 0.24 + betFrac * 0.18);
  let contW = 0;
  const contList: { idx: number; w: number }[] = [];
  const targetW = totalW * targetContinueFrac;

  for (let i = 0; i < scored.length; i++) {
    const item = scored[i];
    if (contW < targetW || item.s >= minCallStrength + 0.14) {
      const keepFactor =
        item.s >= minCallStrength ? 1.0 : Math.max(0.15, sigmoid((item.s - minCallStrength) * 10));
      const keptW = item.w * keepFactor;
      if (keptW > 0) {
        contW += keptW;
        contList.push({ idx: item.idx, w: keptW });
      }
    }
  }

  if (contList.length < 12) {
    contList.length = 0;
    contW = 0;
    const take = Math.min(12, scored.length);
    for (let i = 0; i < take; i++) {
      contList.push({ idx: scored[i].idx, w: scored[i].w });
      contW += scored[i].w;
    }
  }

  const minFoldFloor = Math.min(0.06, betFrac * 0.25);
  const foldProb = clamp(1 - contW / totalW, minFoldFloor, 0.82);

  if (contList.length > maxCombos) {
    // CDF-stratified compression preserves value/draw/medium distribution
    const sliceW = contW / maxCombos;
    const out: WeightedCombo[] = [];
    const usedIdx = new Set<number>();
    let cum = 0;
    let ptr = 0;
    for (let k = 0; k < maxCombos; k++) {
      const target = (k + 0.5) * sliceW;
      while (ptr < contList.length - 1 && cum + contList[ptr].w < target) {
        cum += contList[ptr].w;
        ptr++;
      }
      let pick = ptr;
      while (pick < contList.length - 1 && usedIdx.has(contList[pick].idx)) pick++;
      while (pick > 0 && usedIdx.has(contList[pick].idx)) pick--;
      const chosen = contList[pick];
      if (!usedIdx.has(chosen.idx)) {
        usedIdx.add(chosen.idx);
        const c = ALL_COMBOS[chosen.idx];
        out.push({ cards: [c.c0, c.c1] as const, weight: sliceW });
      } else if (out.length > 0) {
        const last = out[out.length - 1];
        out[out.length - 1] = { cards: last.cards, weight: last.weight + sliceW };
      }
    }
    return { foldProb, continuingCombos: out };
  }

  const continuingCombos: WeightedCombo[] = new Array(contList.length);
  for (let i = 0; i < contList.length; i++) {
    const c = ALL_COMBOS[contList[i].idx];
    continuingCombos[i] = { cards: [c.c0, c.c1], weight: contList[i].w };
  }
  return { foldProb, continuingCombos };
}

function buildSeatPerceivedRangeForMw(
  obs: PokerObservation,
  seatIndex: number,
  isHero: boolean,
  maxCombos: number,
  rangeOpts?: RangeTrackerOptions
): { combos: WeightedCombo[]; heroComboIdx: number } {
  const tracked = trackSeatPublicRange(obs, seatIndex, !isHero, undefined, rangeOpts);
  const stratified = rangeToStratifiedCombos(
    tracked,
    obs.boardCodes,
    isHero ? Math.max(8, maxCombos - 1) : maxCombos
  );
  if (!isHero) {
    return { combos: stratified, heroComboIdx: -1 };
  }

  const [h0, h1] = obs.heroCardCodes;
  const heroGlobalIdx = comboIndexFromCodes(h0, h1);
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
  return { combos: [{ cards: [h0, h1], weight: avgWeight }, ...stratified], heroComboIdx: 0 };
}

function samplePurifiedProbs(
  probs: readonly number[],
  rng: () => number,
  purifyThreshold = 0.04
): { chosenIdx: number; normalized: number[] } {
  const weights = new Array<number>(probs.length);
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    const w = probs[i] >= purifyThreshold ? probs[i] : 0;
    weights[i] = w;
    sum += w;
  }
  if (sum <= 1e-12) {
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    const out = new Array<number>(probs.length).fill(0);
    out[best] = 1;
    return { chosenIdx: best, normalized: out };
  }
  const normalized = weights.map((w) => w / sum);
  let roll = rng();
  for (let i = 0; i < normalized.length; i++) {
    roll -= normalized[i];
    if (roll <= 0 && normalized[i] > 0) {
      return { chosenIdx: i, normalized };
    }
  }
  return { chosenIdx: normalized.length - 1, normalized };
}

function effectiveStackBbSharp(obs: PokerObservation): number {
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

function computeHeroRangeEquitySharp(
  obs: PokerObservation,
  opponentRanges: readonly { id: string; combos: WeightedCombo[] }[],
  samples: number,
  seedSuffix: string,
  useExactRiver: boolean
): number {
  const isRiver = obs.boardCodes.length === 5;
  const seed = `sharp:${obs.handNumber}:${obs.street}:${obs.actingSeatIndex}:${obs.actionLog.length}:${seedSuffix}`;

  if (isRiver && useExactRiver) {
    return computeExactRiverMultiwayEquity(
      obs.heroCardCodes,
      opponentRanges.map((r) => r.combos),
      obs.boardCodes as [CardCode, CardCode, CardCode, CardCode, CardCode],
      seed
    );
  }

  const players: EquityPlayerSpec[] = [
    { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
    ...opponentRanges.map((r) => ({
      id: r.id,
      kind: 'range' as const,
      combos: r.combos,
    })),
  ];

  try {
    const res = computeEquity({
      players,
      board: obs.boardCodes,
      mode: isRiver && opponentRanges.length === 1 ? 'exact' : 'monte_carlo',
      exactWorkBudget: 600,
      samples,
      seed,
    });
    return res.players[0]?.equity ?? 0.5;
  } catch {
    let combinedWin = 1.0;
    for (let i = 0; i < opponentRanges.length; i++) {
      const opp = opponentRanges[i];
      if (opp.combos.length === 0) continue;
      try {
        const pairRes = computeEquity({
          players: [
            { id: 'hero', kind: 'hand', cards: obs.heroCardCodes },
            { id: opp.id, kind: 'range', combos: opp.combos },
          ],
          board: obs.boardCodes,
          mode: isRiver ? 'exact' : 'monte_carlo',
          exactWorkBudget: 400,
          samples: Math.max(180, Math.floor(samples / opponentRanges.length)),
          seed: `${seed}:pair:${i}`,
        });
        combinedWin *= pairRes.players[0]?.equity ?? 0.5;
      } catch {
        combinedWin *= 0.5;
      }
    }
    return clamp(combinedWin, 0.02, 0.98);
  }
}

/**
 * Native multiway postflop engine (`multiway_native_ev`).
 * Sharp-parity multiway range-EV core with exact pre-scored river multiway equity
 * and exact dry side-pot main/side pot splitting.
 * Setting both `exactRiver: false` and `drySidePotExact: false` reproduces legacy
 * `sharp_multiway_fallback` bit-for-bit.
 */
export function decideExpertMultiwayPostflop(
  options: MultiwayPostflopOptions
): PolicyDecision {
  const t0 = nowMs();
  const { obs, ctx, params, policyVersion } = options;
  const legal = obs.legalActions;

  const ov = params.multiwayOverrides;
  const useMwV2 = params.multiwayPostflopV2 === true;
  const useExactRiver = ov?.exactRiver ?? true;
  const useDrySidePot = ov?.drySidePotExact ?? true;
  const useSubsetBetEv = ov?.subsetBetEv ?? useMwV2;
  const useBehindCallDecomp = Boolean(ov?.behindCallDecomp);
  const defenseBurden =
    typeof ov?.defenseBurden === 'number' && Number.isFinite(ov.defenseBurden)
      ? clamp(ov.defenseBurden, 0, 1)
      : useMwV2
        ? 0.2
        : 0.3;
  const useOppCalib = Boolean(ov?.oppCalibratedDefense);
  const useRiverMwDcfr = Boolean(ov?.riverMultiwayDcfr);
  const useTurnMwDcfr = Boolean(ov?.turnMultiwayDcfr);
  const useMwSizingDisc = ov?.mwSizingAndDiscipline ?? useMwV2;
  const useSharedRangeTracker = ov?.useSharedRangeTracker ?? useMwV2;
  const useSymmetricStrat = Boolean(ov?.symmetricStratifiedMw);
  const dealtSeatCount = obs.seats.filter((s) => s.hasCards).length || obs.seats.length;
  const useMwAntiDonkRaise =
    dealtSeatCount > 2 && Boolean(params.sixMaxPostflopOverrides?.mwAntiDonkAndRaiseDiscipline);
  const useSprGuard =
    dealtSeatCount > 2 && Boolean(params.sixMaxPostflopOverrides?.sprGuardCbetAndMw);
  const mwWeakCallPenalty =
    typeof ov?.mwWeakCallEqrPenalty === 'number' && Number.isFinite(ov.mwWeakCallEqrPenalty)
      ? clamp(ov.mwWeakCallEqrPenalty, 0, 0.5)
      : 0.18;

  // River guarantee fast-path (exact match to sharpPolicy.ts)
  const guarantee = checkRiverGuaranteeFast(obs);
  if (guarantee === 'board_split') {
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: obs.potBb * 0.5 },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }
  if (guarantee === 'unbeatable') {
    if (legal.canBetOrRaise) {
      const target = clamp(
        roundBb(Math.max(legal.minTotalBetBb, obs.currentBetBb + obs.potBb * 0.85)),
        legal.minTotalBetBb,
        legal.maxTotalBetBb
      );
      const { action, repaired } = sanitizeBotAction({ type: 'raise', raiseToBb: target }, legal);
      return {
        action,
        provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
        policyVersion,
        fallbackUsed: repaired,
        fallbackReason: repaired ? 'legal_action_repair' : undefined,
        evByAction: { raise: obs.potBb * 1.4 },
        actionProbs: { raise: 1 },
        computeMs: Math.max(0, nowMs() - t0),
      };
    }
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: obs.potBb },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  const rangeOpts: RangeTrackerOptions | undefined = useSharedRangeTracker
    ? resolveRangeTrackerOptions(params, obs)
    : useOppCalib
      ? {
          exactPotTracking: true,
          dynamicTableSize: true,
          openerAwarePreflopTracking: true,
          callSizeRaiseTightening: true,
          passiveCheckRetention: false,
          multiwayPostflopTightening: false,
        }
      : undefined;
  const opps = Array.from(trackOpponentRanges(obs, rangeOpts).values());
  const isMultiway = opps.length >= 2;
  const isRiver = obs.boardCodes.length === 5;
  const isTurn = obs.boardCodes.length === 4;
  const inPos = isHeroInPositionSharp(obs);

  const effPot = obs.effectivePotOdds.effectivePotBb;
  const effCall = obs.effectivePotOdds.effectiveToCall;
  const heroSeat = obs.seats[obs.actingSeatIndex];

  // Optional all-in / live partitioning for dry side pot exact math
  const allInOpps: TrackedRange[] = [];
  const liveOpps: TrackedRange[] = [];
  if (useDrySidePot) {
    for (let i = 0; i < opps.length; i++) {
      const opp = opps[i];
      const seat = obs.seats[opp.seatIndex];
      if (seat.allIn || seat.stackBb <= 0.001) {
        allInOpps.push(opp);
      } else {
        liveOpps.push(opp);
      }
    }
  }
  const hasDrySideSplit = useDrySidePot && allInOpps.length > 0;
  if (hasDrySideSplit && liveOpps.length === 0) {
    const rawAct: BotAction = { type: legal.canCheck ? 'check' : 'call' };
    const { action, repaired } = sanitizeBotAction(rawAct, legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: { [rawAct.type]: effPot },
      actionProbs: { [rawAct.type]: 1 },
      computeMs: Math.max(0, nowMs() - t0),
    };
  }

  let allInCap = 0;
  let mainPot = effPot;
  let existingSidePot = 0;
  if (hasDrySideSplit) {
    for (let i = 0; i < allInOpps.length; i++) {
      const inv = obs.seats[allInOpps[i].seatIndex].totalInvestedBb;
      if (inv > allInCap) allInCap = inv;
    }
    let mainSum = 0;
    for (let i = 0; i < obs.seats.length; i++) {
      mainSum += Math.min(obs.seats[i].totalInvestedBb, allInCap);
    }
    mainPot = clamp(mainSum, 0, effPot);
    existingSidePot = Math.max(0, effPot - mainPot);
  }
  const aggroOpps = hasDrySideSplit ? liveOpps : opps;

  const mcSamples =
    ctx.speed === 'instant'
      ? 260
      : ctx.speed === 'fast'
        ? 450
        : isMultiway
          ? 550
          : 700;
  const maxCombos = isMultiway ? 64 : 110;
  const compressRange = (r: TrackedRange, limit: number): WeightedCombo[] =>
    useSymmetricStrat
      ? rangeToStratifiedCombos(r, obs.boardCodes, limit)
      : rangeToWeightedCombos(r, limit);

  const fullOppSpecs = opps.map((r) => ({
    id: `seat_${r.seatIndex}`,
    combos: compressRange(r, maxCombos),
  }));

  const rawEq =
    fullOppSpecs.length > 0
      ? computeHeroRangeEquitySharp(obs, fullOppSpecs, mcSamples, 'full', useExactRiver)
      : 1.0;

  const allInSpecs = hasDrySideSplit
    ? allInOpps.map((r) => ({
        id: `seat_${r.seatIndex}`,
        combos: compressRange(r, 48),
      }))
    : [];
  const liveSpecs = hasDrySideSplit
    ? liveOpps.map((r) => ({
        id: `seat_${r.seatIndex}`,
        combos: compressRange(r, maxCombos),
      }))
    : [];

  let cachedAllInOnlyEq: number | null = null;
  const getAllInOnlyEq = (): number => {
    if (cachedAllInOnlyEq === null) {
      cachedAllInOnlyEq =
        allInSpecs.length > 0
          ? computeHeroRangeEquitySharp(
              obs,
              allInSpecs,
              Math.max(220, Math.floor(mcSamples * 0.65)),
              'allin',
              useExactRiver
            )
          : 1.0;
    }
    return cachedAllInOnlyEq;
  };

  let cachedLiveOnlyEq: number | null = null;
  const getLiveOnlyEq = (): number => {
    if (cachedLiveOnlyEq === null) {
      cachedLiveOnlyEq =
        liveSpecs.length > 0
          ? computeHeroRangeEquitySharp(
              obs,
              liveSpecs,
              Math.max(220, Math.floor(mcSamples * 0.65)),
              'live_only',
              useExactRiver
            )
          : 1.0;
    }
    return cachedLiveOnlyEq;
  };

  const draws = analyzeHeroDraws(
    [obs.heroCards[0], obs.heroCards[1]],
    [...obs.board]
  );
  const texture = analyzeBoardTexture([...obs.board]);
  const hasStrongDraw = draws.flushDraw || draws.oesd;
  const spr = effPot > 0 ? effectiveStackBbSharp(obs) / effPot : 10;

  const posFrac = useMwSizingDisc
    ? computeMultiwayPositionFrac(obs, obs.actingSeatIndex, opps)
    : inPos
      ? 1
      : 0;
  const baseEqr = isRiver
    ? 1.0
    : useMwSizingDisc
      ? 0.90 + 0.14 * posFrac
      : inPos
        ? 1.04
        : 0.9;
  const drawImpliedBonus =
    !isRiver && spr >= 1.8 && hasStrongDraw
      ? isTurn
        ? 0.035
        : 0.055
      : 0;

  let streetAggCount = 0;
  if (useSubsetBetEv || useOppCalib || useMwAntiDonkRaise) {
    for (let i = 0; i < obs.actionLog.length; i++) {
      const e = obs.actionLog[i];
      if (e.street !== obs.street) continue;
      const k = e.actionSpec?.kind;
      if (k === 'bet' || k === 'raise' || k === 'all_in') streetAggCount++;
    }
  }
  const raisePenalty =
    (useOppCalib || useMwAntiDonkRaise) && !isRiver && streetAggCount >= 2
      ? 0.14 * (hasStrongDraw ? 0.35 : 1.0)
      : 0;
  const aggroRaiseEqrPenalty =
    (useSubsetBetEv || useOppCalib || useMwAntiDonkRaise) && !isRiver && streetAggCount >= 2
      ? 0.14 * (hasStrongDraw ? 0.55 : 1.0)
      : 0;

  const evaluateAggroEv = (
    targetTotalBb: number,
    tag: string
  ): { ev: number; foldEq: number; eqVsCont: number } => {
    const addedCost = Math.max(0, targetTotalBb - heroSeat.streetBetBb);
    const betAboveCall = Math.max(0.1, addedCost - effCall);
    const potAfterCall = effPot + effCall;
    const branchSamples = Math.max(220, Math.floor(mcSamples * 0.65));
    const calledEqr = isRiver ? 0.98 : inPos ? 0.97 : 0.89;

    // Component 1: Exact 3-way checked-pot subset call/fold decomposition
    if (useSubsetBetEv && effCall === 0 && aggroOpps.length === 2) {
      const oppInfos = aggroOpps.map((r) => {
        const seat = obs.seats[r.seatIndex];
        const callAmt = Math.min(seat.stackBb, Math.max(0, targetTotalBb - seat.streetBetBb));
        const cal = computeOppCalibration(obs, r.seatIndex, useOppCalib);
        const est = estimateMultiwayFoldAndContinuing(
          r,
          obs.boardCodes,
          Math.max(0.1, callAmt),
          Math.max(1, potAfterCall),
          2,
          defenseBurden,
          cal.foldMult,
          48
        );
        return { opp: r, callAmt, foldProb: est.foldProb, contCombos: est.continuingCombos };
      });

      const foldMainVal = hasDrySideSplit ? existingSidePot + getAllInOnlyEq() * mainPot : effPot;
      const [o0, o1] = oppInfos;
      const f0 = o0.foldProb;
      const f1 = o1.foldProb;
      const p00 = clamp(f0 * f1, 0.02, 0.78);
      const remProb = 1 - p00;
      const raw10 = (1 - f0) * f1;
      const raw01 = f0 * (1 - f1);
      const raw11 = (1 - f0) * (1 - f1);
      const rawSum = raw10 + raw01 + raw11 || 1;
      const p10 = remProb * (raw10 / rawSum);
      const p01 = remProb * (raw01 / rawSum);
      const p11 = remProb * (raw11 / rawSum);

      const eqr10 = isRiver ? 0.99 : isHeroInPositionVsSeat(obs, o0.opp.seatIndex) ? 0.95 : 0.88;
      const eqr01 = isRiver ? 0.99 : isHeroInPositionVsSeat(obs, o1.opp.seatIndex) ? 0.95 : 0.88;
      const eqr11 = isRiver ? 0.98 : inPos ? 0.93 : 0.85;

      const spec0 = { id: `seat_${o0.opp.seatIndex}`, combos: o0.contCombos };
      const spec1 = { id: `seat_${o1.opp.seatIndex}`, combos: o1.contCombos };

      const eq10 = computeHeroRangeEquitySharp(obs, [spec0], branchSamples, `${tag}:10`, useExactRiver);
      const eq01 = computeHeroRangeEquitySharp(obs, [spec1], branchSamples, `${tag}:01`, useExactRiver);
      const eq11 = computeHeroRangeEquitySharp(
        obs,
        [spec0, spec1],
        branchSamples,
        `${tag}:11`,
        useExactRiver
      );

      let ev10: number;
      let ev01: number;
      let ev11: number;
      if (hasDrySideSplit) {
        const heroToMain = Math.max(0, Math.min(addedCost, allInCap - heroSeat.totalInvestedBb));
        const heroToSide = addedCost - heroToMain;
        const mainTotal = mainPot + heroToMain;
        const c0Side = Math.max(0, o0.callAmt - Math.max(0, allInCap - obs.seats[o0.opp.seatIndex].totalInvestedBb));
        const c1Side = Math.max(0, o1.callAmt - Math.max(0, allInCap - obs.seats[o1.opp.seatIndex].totalInvestedBb));

        const eq10Main = computeHeroRangeEquitySharp(
          obs,
          [spec0, ...allInSpecs],
          branchSamples,
          `${tag}:10m`,
          useExactRiver
        );
        const eq01Main = computeHeroRangeEquitySharp(
          obs,
          [spec1, ...allInSpecs],
          branchSamples,
          `${tag}:01m`,
          useExactRiver
        );
        const eq11Main = computeHeroRangeEquitySharp(
          obs,
          [spec0, spec1, ...allInSpecs],
          branchSamples,
          `${tag}:11m`,
          useExactRiver
        );

        ev10 =
          clamp(eq10Main * eqr10, 0.01, 0.99) * mainTotal +
          clamp(eq10 * eqr10, 0.01, 0.99) * (existingSidePot + heroToSide + c0Side) -
          addedCost;
        ev01 =
          clamp(eq01Main * eqr01, 0.01, 0.99) * mainTotal +
          clamp(eq01 * eqr01, 0.01, 0.99) * (existingSidePot + heroToSide + c1Side) -
          addedCost;
        ev11 =
          clamp(eq11Main * eqr11, 0.01, 0.99) * mainTotal +
          clamp(eq11 * eqr11, 0.01, 0.99) * (existingSidePot + heroToSide + c0Side + c1Side) -
          addedCost;
      } else {
        ev10 =
          clamp(eq10 * eqr10, 0.01, 0.99) * (effPot + addedCost + o0.callAmt) - addedCost;
        ev01 =
          clamp(eq01 * eqr01, 0.01, 0.99) * (effPot + addedCost + o1.callAmt) - addedCost;
        ev11 =
          clamp(eq11 * eqr11, 0.01, 0.99) * (effPot + addedCost + o0.callAmt + o1.callAmt) -
          addedCost;
      }

      const eqExp = (p10 * eq10 + p01 * eq01 + p11 * eq11) / Math.max(1e-6, remProb);
      let behindPenalty = 0;
      if (useSymmetricStrat && !isRiver && eqExp < 0.62) {
        const heroOrder = postflopOrderKey(obs, obs.actingSeatIndex);
        let oppsBehindCount = 0;
        for (let i = 0; i < aggroOpps.length; i++) {
          if (postflopOrderKey(obs, aggroOpps[i].seatIndex) > heroOrder) oppsBehindCount++;
        }
        behindPenalty = oppsBehindCount * 0.035 * addedCost;
      }
      const counterRaiseRisk =
        (!isRiver && eqExp < 0.56
          ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04)) * addedCost
          : 0) + behindPenalty;
      const ev = p00 * foldMainVal + p10 * ev10 + p01 * ev01 + p11 * ev11 - counterRaiseRisk;
      return { ev, foldEq: p00, eqVsCont: eqExp };
    }

    // Component 1b: 4+-way checked-pot subset approximation when symmetricStratifiedMw is active
    if (
      useSymmetricStrat &&
      useSubsetBetEv &&
      effCall === 0 &&
      aggroOpps.length >= 3 &&
      !hasDrySideSplit
    ) {
      const oppInfos = aggroOpps.map((r) => {
        const seat = obs.seats[r.seatIndex];
        const callAmt = Math.min(seat.stackBb, Math.max(0, targetTotalBb - seat.streetBetBb));
        const cal = computeOppCalibration(obs, r.seatIndex, useOppCalib);
        const est = estimateMultiwayFoldAndContinuing(
          r,
          obs.boardCodes,
          Math.max(0.1, callAmt),
          Math.max(1, potAfterCall),
          aggroOpps.length,
          defenseBurden,
          cal.foldMult,
          36
        );
        return { opp: r, callAmt, foldProb: est.foldProb, contCombos: est.continuingCombos };
      });

      let prodAllFold = 1;
      for (let i = 0; i < oppInfos.length; i++) prodAllFold *= oppInfos[i].foldProb;
      const pAllFold = clamp(prodAllFold, 0.01, 0.70);
      const remProb = Math.max(0.05, 1 - pAllFold);

      let expCallSum = 0;
      let rawExactlyOneSum = 0;
      for (let i = 0; i < oppInfos.length; i++) {
        expCallSum += (1 - oppInfos[i].foldProb) * oppInfos[i].callAmt;
        let pOnlyI = 1 - oppInfos[i].foldProb;
        for (let j = 0; j < oppInfos.length; j++) {
          if (j !== i) pOnlyI *= oppInfos[j].foldProb;
        }
        rawExactlyOneSum += pOnlyI;
      }
      const expCallChips = expCallSum / remProb;
      const pExactlyOne = clamp(rawExactlyOneSum / remProb, 0, 1);

      const allContSpecs = oppInfos.map((o) => ({
        id: `seat_${o.opp.seatIndex}`,
        combos: o.contCombos.slice(0, 32),
      }));
      const firstContSpec = [{ id: `seat_${oppInfos[0].opp.seatIndex}`, combos: oppInfos[0].contCombos }];
      const eqVsAllCont = computeHeroRangeEquitySharp(
        obs,
        allContSpecs,
        branchSamples,
        `${tag}:4w_all`,
        useExactRiver
      );
      const eqVsSingle = computeHeroRangeEquitySharp(
        obs,
        firstContSpec,
        branchSamples,
        `${tag}:4w_one`,
        useExactRiver
      );
      const blendedEq = pExactlyOne * eqVsSingle + (1 - pExactlyOne) * eqVsAllCont;
      const mwEqr = isRiver ? 0.98 : inPos ? 0.92 : 0.84;
      const calledPot = effPot + addedCost + expCallChips;

      const heroOrder = postflopOrderKey(obs, obs.actingSeatIndex);
      let oppsBehindCount = 0;
      for (let i = 0; i < aggroOpps.length; i++) {
        if (postflopOrderKey(obs, aggroOpps[i].seatIndex) > heroOrder) oppsBehindCount++;
      }
      const counterRaiseRisk =
        (!isRiver && blendedEq < 0.56
          ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04)) * addedCost
          : 0) +
        (!isRiver && blendedEq < 0.62 ? oppsBehindCount * 0.035 * addedCost : 0);

      const ev =
        pAllFold * effPot +
        (1 - pAllFold) * (clamp(blendedEq * mwEqr, 0.01, 0.99) * calledPot - addedCost) -
        counterRaiseRisk;
      return { ev, foldEq: pAllFold, eqVsCont: blendedEq };
    }

    const primaryOpp = aggroOpps[0];
    const multiwayFoldPenalty =
      aggroOpps.length >= 2 ? Math.pow(0.62, aggroOpps.length - 1) : 1.0;

    let singleFoldProb = 0.35;
    let continuingCombos: WeightedCombo[] = [];
    if (primaryOpp) {
      if (useOppCalib) {
        const primarySeat = obs.seats[primaryOpp.seatIndex];
        const isPrimaryCommitted = effCall > 0 && primarySeat.streetBetBb >= obs.currentBetBb - 0.01;
        const primaryFoldMult =
          computeOppCalibration(obs, primaryOpp.seatIndex, true).foldMult *
          (isPrimaryCommitted && streetAggCount >= 2 ? 0.45 : 1.0);
        const est = estimateMultiwayFoldAndContinuing(
          primaryOpp,
          obs.boardCodes,
          betAboveCall,
          Math.max(1, potAfterCall),
          1,
          0,
          primaryFoldMult,
          isMultiway ? 48 : 80
        );
        singleFoldProb = est.foldProb;
        continuingCombos = est.continuingCombos;
      } else {
        const est = estimateFoldAndContinuingRange(
          primaryOpp,
          obs.boardCodes,
          betAboveCall,
          Math.max(1, potAfterCall),
          isMultiway ? 48 : 80
        );
        singleFoldProb = est.foldProb;
        continuingCombos = est.continuingCombos;
      }
    }

    const mwRaiseDisc = useMwAntiDonkRaise && effCall > 0 && !isRiver && streetAggCount >= 2;
    const foldEq = clamp(
      singleFoldProb * multiwayFoldPenalty * (mwRaiseDisc ? 0.50 : 1.0),
      0.04,
      0.72
    );
    const effCalledEqr =
      (useOppCalib || useMwAntiDonkRaise) && effCall > 0
        ? Math.max(0.55, calledEqr - aggroRaiseEqrPenalty)
        : calledEqr;
    const fallbackRaiseExtra =
      (useOppCalib || useMwAntiDonkRaise) && effCall > 0
        ? streetAggCount >= 2
          ? mwRaiseDisc
            ? 0.16
            : 0.14
          : useOppCalib
            ? 0.07
            : 0
        : 0;
    const fallbackCrThresh =
      (useOppCalib || useMwAntiDonkRaise) && effCall > 0
        ? streetAggCount >= 2
          ? 0.68
          : useOppCalib
            ? 0.60
            : 0.56
        : 0.56;
    const liveContSpecs = aggroOpps.map((r, idx) => ({
      id: `seat_${r.seatIndex}`,
      combos:
        idx === 0 && continuingCombos.length > 0
          ? continuingCombos
          : compressRange(r, 48),
    }));

    if (!hasDrySideSplit) {
      const eqVsCont =
        liveContSpecs.length > 0
          ? computeHeroRangeEquitySharp(obs, liveContSpecs, branchSamples, tag, useExactRiver)
          : 1.0;

      const villainCallDelta = Math.min(
        effectiveStackBbSharp(obs) - heroSeat.streetBetBb,
        betAboveCall
      );
      const calledPot = effPot + addedCost + Math.max(0, villainCallDelta);
      const counterRaiseRisk =
        !isRiver && eqVsCont < fallbackCrThresh
          ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04) + fallbackRaiseExtra) * addedCost
          : 0;
      const ev =
        foldEq * effPot +
        (1 - foldEq) * (clamp(eqVsCont * effCalledEqr, 0.01, 0.99) * calledPot - addedCost) -
        counterRaiseRisk;

      return { ev, foldEq, eqVsCont };
    }

    const maxLiveTotal = liveOpps.reduce((mx, opp) => {
      const s = obs.seats[opp.seatIndex];
      return Math.max(mx, s.stackBb + s.streetBetBb);
    }, heroSeat.streetBetBb);
    const remLiveStack = Math.max(
      0,
      Math.min(heroSeat.stackBb, maxLiveTotal - heroSeat.streetBetBb)
    );
    const villainCallDelta = Math.max(0, Math.min(remLiveStack, betAboveCall));
    const sidePotTotal = existingSidePot + addedCost + villainCallDelta;

    const eqVsLiveCont =
      liveContSpecs.length > 0
        ? computeHeroRangeEquitySharp(obs, liveContSpecs, branchSamples, `${tag}:s`, useExactRiver)
        : 1.0;
    const allContSpecs = [...liveContSpecs, ...allInSpecs];
    const eqVsAllCont =
      allContSpecs.length > 0
        ? computeHeroRangeEquitySharp(obs, allContSpecs, branchSamples, `${tag}:m`, useExactRiver)
        : 1.0;

    const calledGross =
      clamp(eqVsAllCont * effCalledEqr, 0.01, 0.99) * mainPot +
      clamp(eqVsLiveCont * effCalledEqr, 0.01, 0.99) * sidePotTotal;
    const counterRaiseRisk =
      !isRiver && eqVsLiveCont < fallbackCrThresh
        ? (texture.wetness * 0.05 + (inPos ? 0.01 : 0.04) + fallbackRaiseExtra) * addedCost
        : 0;
    const ev =
      foldEq * (existingSidePot + getAllInOnlyEq() * mainPot) +
      (1 - foldEq) * (calledGross - addedCost) -
      counterRaiseRisk;

    return { ev, foldEq, eqVsCont: eqVsLiveCont };
  };

  const candidates: { action: BotAction; ev: number }[] = [];
  const evByAction: Partial<Record<BotActionType, number>> = {};

  if (effCall > 0) {
    const weakCallDisc =
      useSymmetricStrat && !isRiver && rawEq < 0.44 && !hasStrongDraw && spr >= 1.4
        ? clamp((0.44 - rawEq) / 0.44, 0, 1) *
          clamp((spr - 0.8) / 2.0, 0, 1) *
          mwWeakCallPenalty
        : 0;
    const minCallEqr = useSymmetricStrat ? 0.52 : 0.55;
    const isMwFacingAllIn =
      useMwAntiDonkRaise &&
      (effCall >= heroSeat.stackBb - 0.01 || (hasDrySideSplit && liveOpps.length === 0));
    const realizedEq =
      isMwFacingAllIn && !hasDrySideSplit
        ? clamp(rawEq, 0.01, 0.99)
        : clamp(
            rawEq * Math.max(minCallEqr, baseEqr - raisePenalty - weakCallDisc) + drawImpliedBonus,
            0.01,
            0.99
          );

    const evFold = 0;
    let evCall: number;
    const committedOpps: TrackedRange[] = [];
    const behindOpps: TrackedRange[] = [];
    if (useBehindCallDecomp) {
      for (let i = 0; i < opps.length; i++) {
        const opp = opps[i];
        const seat = obs.seats[opp.seatIndex];
        if (seat.allIn || seat.stackBb <= 0.001 || seat.streetBetBb >= obs.currentBetBb - 0.01) {
          committedOpps.push(opp);
        } else {
          behindOpps.push(opp);
        }
      }
    }

    if (useBehindCallDecomp && behindOpps.length > 0 && committedOpps.length > 0) {
      const branchSamples = Math.max(220, Math.floor(mcSamples * 0.65));
      const committedSpecs = committedOpps.map((r) => ({
        id: `seat_${r.seatIndex}`,
        combos: compressRange(r, maxCombos),
      }));
      const behindEstimates = behindOpps.map((r) => {
        const bSeat = obs.seats[r.seatIndex];
        const bToCall = Math.min(bSeat.stackBb, Math.max(0, obs.currentBetBb - bSeat.streetBetBb));
        const cal = computeOppCalibration(obs, r.seatIndex, useOppCalib);
        const est = estimateMultiwayFoldAndContinuing(
          r,
          obs.boardCodes,
          Math.max(0.1, bToCall),
          Math.max(1, effPot + effCall),
          behindOpps.length + 1,
          defenseBurden,
          cal.foldMult,
          48
        );
        return { opp: r, bToCall, foldProb: est.foldProb, contCombos: est.continuingCombos };
      });

      let prodBehindFold = 1;
      for (let i = 0; i < behindEstimates.length; i++) {
        prodBehindFold *= behindEstimates[i].foldProb;
      }
      const pAllBehindFold = clamp(prodBehindFold, 0.04, 0.92);

      const eqCommitted = computeHeroRangeEquitySharp(
        obs,
        committedSpecs,
        branchSamples,
        'call_comm',
        useExactRiver
      );
      const commEqr = isRiver
        ? 1.0
        : committedOpps.length === 1
          ? isHeroInPositionVsSeat(obs, committedOpps[0].seatIndex)
            ? 1.04
            : 0.9
          : 0.9 + 0.14 * computeMultiwayPositionFrac(obs, obs.actingSeatIndex, committedOpps);
      const realizedCommEq = clamp(
        eqCommitted * Math.max(minCallEqr, commEqr - raisePenalty - weakCallDisc) + drawImpliedBonus,
        0.01,
        0.99
      );

      const behindContSpecs = behindEstimates.map((b) => ({
        id: `seat_${b.opp.seatIndex}`,
        combos: b.contCombos,
      }));
      const eqWithBehindCont = computeHeroRangeEquitySharp(
        obs,
        [...committedSpecs, ...behindContSpecs],
        branchSamples,
        'call_behind',
        useExactRiver
      );
      const realizedBehindEq = clamp(
        eqWithBehindCont * Math.max(minCallEqr, baseEqr - raisePenalty - weakCallDisc) +
          drawImpliedBonus,
        0.01,
        0.99
      );

      let extraBehindChips: number;
      if (behindEstimates.length === 1) {
        extraBehindChips = behindEstimates[0].bToCall;
      } else {
        let expSum = 0;
        for (let i = 0; i < behindEstimates.length; i++) {
          expSum += (1 - behindEstimates[i].foldProb) * behindEstimates[i].bToCall;
        }
        extraBehindChips = expSum / Math.max(0.05, 1 - pAllBehindFold);
      }

      let evFoldBehind: number;
      let evCallBehind: number;
      if (hasDrySideSplit) {
        const heroToMain = Math.max(0, Math.min(effCall, allInCap - heroSeat.totalInvestedBb));
        const heroToSide = effCall - heroToMain;
        if (existingSidePot + heroToSide > 0) {
          const liveCommittedSpecs = committedSpecs.filter((sp) =>
            liveOpps.some((lo) => `seat_${lo.seatIndex}` === sp.id)
          );
          const eqCommLive =
            liveCommittedSpecs.length > 0
              ? computeHeroRangeEquitySharp(
                  obs,
                  liveCommittedSpecs,
                  branchSamples,
                  'call_comm_live',
                  useExactRiver
                )
              : 1.0;
          const eqBehindLive = computeHeroRangeEquitySharp(
            obs,
            [...liveCommittedSpecs, ...behindContSpecs],
            branchSamples,
            'call_behind_live',
            useExactRiver
          );
          const rCommLive = clamp(
            eqCommLive * Math.max(minCallEqr, commEqr - raisePenalty - weakCallDisc) +
              drawImpliedBonus,
            0.01,
            0.99
          );
          const rBehindLive = clamp(
            eqBehindLive * Math.max(minCallEqr, baseEqr - raisePenalty - weakCallDisc) +
              drawImpliedBonus,
            0.01,
            0.99
          );
          let extraSide = 0;
          if (behindEstimates.length === 1) {
            const b = behindEstimates[0];
            extraSide = Math.max(
              0,
              b.bToCall - Math.max(0, allInCap - obs.seats[b.opp.seatIndex].totalInvestedBb)
            );
          } else {
            let expSide = 0;
            for (let i = 0; i < behindEstimates.length; i++) {
              const b = behindEstimates[i];
              const sideAdd = Math.max(
                0,
                b.bToCall - Math.max(0, allInCap - obs.seats[b.opp.seatIndex].totalInvestedBb)
              );
              expSide += (1 - b.foldProb) * sideAdd;
            }
            extraSide = expSide / Math.max(0.05, 1 - pAllBehindFold);
          }
          evFoldBehind =
            realizedCommEq * (mainPot + heroToMain) +
            rCommLive * (existingSidePot + heroToSide) -
            effCall;
          evCallBehind =
            realizedBehindEq * (mainPot + heroToMain) +
            rBehindLive * (existingSidePot + heroToSide + extraSide) -
            effCall;
        } else {
          evFoldBehind = realizedCommEq * (effPot + effCall) - effCall;
          evCallBehind = realizedBehindEq * (effPot + effCall + extraBehindChips) - effCall;
        }
      } else {
        evFoldBehind = realizedCommEq * (effPot + effCall) - effCall;
        evCallBehind = realizedBehindEq * (effPot + effCall + extraBehindChips) - effCall;
      }

      const squeezeRisk =
        !isRiver && eqCommitted < 0.65
          ? (1 - pAllBehindFold) * (0.04 + texture.wetness * 0.03) * effCall
          : 0;
      evCall = pAllBehindFold * evFoldBehind + (1 - pAllBehindFold) * evCallBehind - squeezeRisk;
    } else if (hasDrySideSplit) {
      const heroToMain = Math.max(0, Math.min(effCall, allInCap - heroSeat.totalInvestedBb));
      const heroToSide = effCall - heroToMain;
      if (existingSidePot + heroToSide > 0) {
        const realizedLiveEq = clamp(
          getLiveOnlyEq() * Math.max(minCallEqr, baseEqr - raisePenalty - weakCallDisc) +
            drawImpliedBonus,
          0.01,
          0.99
        );
        evCall =
          realizedEq * (mainPot + heroToMain) +
          realizedLiveEq * (existingSidePot + heroToSide) -
          effCall;
      } else {
        evCall = realizedEq * (effPot + effCall) - effCall;
      }
    } else {
      evCall = realizedEq * (effPot + effCall) - effCall;
    }
    candidates.push({ action: { type: 'fold' }, ev: evFold });
    candidates.push({ action: { type: 'call' }, ev: evCall });
    evByAction.fold = roundBb(evFold);
    evByAction.call = roundBb(evCall);

    if (legal.canBetOrRaise) {
      const potRaise = roundBb(obs.currentBetBb + effCall + effPot * 0.75);
      const minR = legal.minTotalBetBb;
      const maxR = legal.maxTotalBetBb;
      const sizeA = clamp(Math.max(minR, potRaise), minR, maxR);
      const sizes = [sizeA];
      if (maxR > sizeA * 1.35 && (spr <= 2.2 || rawEq >= 0.78)) {
        sizes.push(maxR);
      }

      let bestRaiseEv = -Infinity;
      let bestRaiseSize = sizeA;
      for (let i = 0; i < sizes.length; i++) {
        const res = evaluateAggroEv(sizes[i], `raise_${i}`);
        if (res.ev > bestRaiseEv) {
          bestRaiseEv = res.ev;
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
    const checkEqr = isRiver
      ? 1.0
      : useMwSizingDisc
        ? 0.91 + 0.11 * posFrac
        : inPos
          ? 1.02
          : 0.91;
    const evCheck =
      hasDrySideSplit && existingSidePot > 0
        ? clamp(rawEq * checkEqr, 0.01, 0.99) * mainPot +
          clamp(getLiveOnlyEq() * checkEqr, 0.01, 0.99) * existingSidePot
        : clamp(rawEq * checkEqr, 0.01, 0.99) * effPot;
    candidates.push({ action: { type: 'check' }, ev: evCheck });
    evByAction.check = roundBb(evCheck);

    if (legal.canBetOrRaise) {
      const pfrIdx = obs.preflopAggressorSeatIndex;
      const pfrActiveBehind =
        pfrIdx !== null &&
        pfrIdx !== obs.actingSeatIndex &&
        opps.some((o) => o.seatIndex === pfrIdx) &&
        !isHeroInPositionVsSeat(obs, pfrIdx);
      const blockMwDonk =
        useMwAntiDonkRaise &&
        (!useSprGuard || spr >= 2.2) &&
        !isRiver &&
        !isTurn &&
        isMultiway &&
        pfrActiveBehind &&
        streetAggCount === 0 &&
        !(rawEq >= 0.68 || (hasStrongDraw && texture.wetness >= 0.55 && rawEq >= 0.52));

      if (blockMwDonk) {
        evByAction.raise = roundBb(evCheck - effPot * 0.15);
      } else {
        const minB = legal.minTotalBetBb;
        const maxB = legal.maxTotalBetBb;
        const sizingFracs = useMwSizingDisc
          ? isRiver
            ? [0.35, 0.70, 1.15]
            : isTurn
              ? [0.35, 0.65, 1.00]
              : texture.wetness < 0.45
                ? [0.28, 0.55, 0.85]
                : [0.35, 0.65, 0.95]
          : [0.35, 0.68, 1.05];
        const rawSizes = sizingFracs.map((f) => roundBb(effPot * f));
        const uniqueSizes: number[] = [];
        for (const s of rawSizes) {
          const c = clamp(s, minB, maxB);
          if (!uniqueSizes.some((u) => Math.abs(u - c) < Math.max(0.5, effPot * 0.12))) {
            uniqueSizes.push(c);
          }
        }
        if (spr <= 1.2 && !uniqueSizes.some((u) => Math.abs(u - maxB) < 0.5)) {
          uniqueSizes.push(maxB);
        }

        const mwFlopPotControlPenalty =
          useSubsetBetEv &&
          aggroOpps.length === 2 &&
          !isRiver &&
          !isTurn &&
          isMultiway &&
          rawEq >= 0.42 &&
          rawEq <= 0.62 &&
          !hasStrongDraw
            ? effPot * 0.08
            : 0;
        let bestBetEv = -Infinity;
        let bestBetSize = uniqueSizes[0] ?? minB;
        for (let i = 0; i < uniqueSizes.length; i++) {
          const res = evaluateAggroEv(uniqueSizes[i], `bet_${i}`);
          const adjEv = res.ev - mwFlopPotControlPenalty;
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

  // Component 4: Optional 3-player Turn/River DCFR subgame refinement with EV regularization
  const runThreePlayerDcfr = (
    street: 'turn' | 'river'
  ): PolicyDecision | null => {
    const activeSeatIndices = [
      obs.actingSeatIndex,
      opps[0].seatIndex,
      opps[1].seatIndex,
    ].sort((a, b) => postflopOrderKey(obs, a) - postflopOrderKey(obs, b));
    const rootPlayer = activeSeatIndices.indexOf(obs.actingSeatIndex) as 0 | 1 | 2;
    const maxCombosDcfr =
      street === 'river'
        ? ctx.speed === 'instant'
          ? 12
          : ctx.speed === 'fast'
            ? 14
            : 16
        : ctx.speed === 'instant'
          ? 10
          : ctx.speed === 'fast'
            ? 11
            : 12;

    const built = activeSeatIndices.map((sIdx) =>
      buildSeatPerceivedRangeForMw(
        obs,
        sIdx,
        sIdx === obs.actingSeatIndex,
        maxCombosDcfr,
        rangeOpts
      )
    );
    const heroComboIdx = built[rootPlayer].heroComboIdx;

    const remStacks: [number, number, number] = [
      Math.max(0, obs.seats[activeSeatIndices[0]].stackBb),
      Math.max(0, obs.seats[activeSeatIndices[1]].stackBb),
      Math.max(0, obs.seats[activeSeatIndices[2]].stackBb),
    ];
    const streetBets: [number, number, number] = [
      Math.max(0, obs.seats[activeSeatIndices[0]].streetBetBb),
      Math.max(0, obs.seats[activeSeatIndices[1]].streetBetBb),
      Math.max(0, obs.seats[activeSeatIndices[2]].streetBetBb),
    ];

    // Track whether each seat has already acted since the last bet/raise on this street
    const actedBySeatKey = new Map<string, boolean>();
    for (let i = 0; i < obs.actionLog.length; i++) {
      const e = obs.actionLog[i];
      if (e.street !== street) continue;
      const k = e.actionSpec?.kind;
      const key = `${e.seatName}:${e.position}`;
      if (k === 'bet' || k === 'raise' || k === 'all_in') {
        actedBySeatKey.clear();
        actedBySeatKey.set(key, true);
      } else if (k === 'check' || k === 'call' || k === 'call_allin') {
        actedBySeatKey.set(key, true);
      }
    }
    const actedMask: [boolean, boolean, boolean] = [
      Boolean(
        actedBySeatKey.get(
          `${obs.seats[activeSeatIndices[0]].name}:${obs.seats[activeSeatIndices[0]].position}`
        )
      ),
      Boolean(
        actedBySeatKey.get(
          `${obs.seats[activeSeatIndices[1]].name}:${obs.seats[activeSeatIndices[1]].position}`
        )
      ),
      Boolean(
        actedBySeatKey.get(
          `${obs.seats[activeSeatIndices[2]].name}:${obs.seats[activeSeatIndices[2]].position}`
        )
      ),
    ];

    const solved =
      street === 'river'
        ? solveMultiwayRiverDCFR({
            boardCodes: obs.boardCodes as [CardCode, CardCode, CardCode, CardCode, CardCode],
            potBb: effPot,
            remStacks,
            streetBets,
            currentBetBb: obs.currentBetBb,
            actedMask,
            rootPlayer,
            ranges: [built[0].combos, built[1].combos, built[2].combos],
            betFractions: [0.4, 0.85],
            maxIterations: ctx.speed === 'instant' ? 30 : ctx.speed === 'fast' ? 45 : 60,
            timeBudgetMs: Math.min(ctx.timeBudgetMs, ctx.speed === 'instant' ? 20 : 55),
          })
        : solveMultiwayTurnDCFR({
            boardCodes: obs.boardCodes as [CardCode, CardCode, CardCode, CardCode],
            potBb: effPot,
            remStacks,
            streetBets,
            currentBetBb: obs.currentBetBb,
            actedMask,
            rootPlayer,
            ranges: [built[0].combos, built[1].combos, built[2].combos],
            betFractions: [0.38, 0.78],
            maxIterations: ctx.speed === 'instant' ? 28 : ctx.speed === 'fast' ? 36 : 42,
            timeBudgetMs: Math.min(ctx.timeBudgetMs, ctx.speed === 'instant' ? 18 : 35),
            runoutSamples: ctx.speed === 'instant' ? 14 : 18,
          });

    const numA = solved.rootActions.length;
    if (numA <= 1 || heroComboIdx < 0 || heroComboIdx * numA + numA > solved.rootProbs.length) {
      return null;
    }

    const off = heroComboIdx * numA;
    const mappedActions: BotAction[] = [];
    const mappedEvs: number[] = [];
    const dcfrEvByAction: Partial<Record<BotActionType, number>> = {};
    let bestDcfrEv = -Infinity;

    for (let a = 0; a < numA; a++) {
      const ra = solved.rootActions[a];
      let botAct: BotAction;
      let ev: number;
      if (ra.kind === 'fold') {
        botAct = { type: 'fold' };
        ev = evByAction.fold ?? 0;
      } else if (ra.kind === 'check') {
        botAct = { type: 'check' };
        ev = evByAction.check ?? rawEq * effPot;
      } else if (ra.kind === 'call') {
        botAct = { type: 'call' };
        ev = evByAction.call ?? rawEq * (effPot + effCall) - effCall;
      } else {
        const targetTotal = clamp(
          roundBb(heroSeat.streetBetBb + ra.amountBb),
          legal.minTotalBetBb,
          legal.maxTotalBetBb
        );
        botAct = { type: 'raise', raiseToBb: targetTotal };
        ev = evaluateAggroEv(targetTotal, `dcfr_${a}`).ev;
      }
      mappedActions.push(botAct);
      mappedEvs.push(ev);
      if (ev > bestDcfrEv) bestDcfrEv = ev;
      const prev = dcfrEvByAction[botAct.type];
      if (prev === undefined || ev > prev) {
        dcfrEvByAction[botAct.type] = roundBb(ev);
      }
    }

    const evTemp = Math.max(0.12, effPot * 0.04);
    const maxLoss = Math.max(0.35, effPot * 0.10);
    const blended = new Array<number>(numA);
    let bSum = 0;
    for (let a = 0; a < numA; a++) {
      const loss = bestDcfrEv - mappedEvs[a];
      const evFactor = loss > maxLoss ? 0 : Math.exp(-loss / evTemp);
      const w = (0.75 * solved.rootProbs[off + a] + 0.25 / numA) * evFactor;
      blended[a] = w;
      bSum += w;
    }
    if (bSum <= 1e-9) {
      let bestIdx = 0;
      for (let a = 1; a < numA; a++) {
        if (mappedEvs[a] > mappedEvs[bestIdx]) bestIdx = a;
      }
      blended.fill(0);
      blended[bestIdx] = 1;
    } else {
      for (let a = 0; a < numA; a++) blended[a] /= bSum;
    }

    const { chosenIdx, normalized } = samplePurifiedProbs(blended, ctx.rng, 0.04);
    const actionProbs: Partial<Record<BotActionType, number>> = {};
    for (let a = 0; a < numA; a++) {
      if (normalized[a] > 0) {
        const k = mappedActions[a].type;
        actionProbs[k] = roundBb((actionProbs[k] ?? 0) + normalized[a]);
      }
    }

    const { action, repaired } = sanitizeBotAction(mappedActions[chosenIdx], legal);
    return {
      action,
      provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
      policyVersion,
      fallbackUsed: repaired,
      fallbackReason: repaired ? 'legal_action_repair' : undefined,
      evByAction: dcfrEvByAction,
      actionProbs,
      computeMs: Math.max(0, nowMs() - t0),
    };
  };

  if (useRiverMwDcfr && isRiver && opps.length === 2 && !hasDrySideSplit) {
    const dcfrDec = runThreePlayerDcfr('river');
    if (dcfrDec) return dcfrDec;
  }
  if (useTurnMwDcfr && isTurn && opps.length === 2 && !hasDrySideSplit) {
    const dcfrDec = runThreePlayerDcfr('turn');
    if (dcfrDec) return dcfrDec;
  }

  // Softmax selection (Sharp-parity default; sharper when mwSizingAndDiscipline is enabled)
  candidates.sort((a, b) => b.ev - a.ev);
  const bestEv = candidates[0].ev;
  const temp = useMwSizingDisc
    ? Math.max(0.12, effPot * 0.03)
    : Math.max(0.18, effPot * 0.05);
  const maxGap = useMwSizingDisc
    ? Math.max(0.22, effPot * 0.07)
    : Math.max(0.4, effPot * 0.12);
  const weights = candidates.map((c) => {
    const gap = bestEv - c.ev;
    if (gap > maxGap) return 0;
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
    provenance: repaired ? 'baseline_safety_fallback' : 'multiway_native_ev',
    policyVersion,
    fallbackUsed: repaired,
    fallbackReason: repaired ? 'legal_action_repair' : undefined,
    evByAction,
    actionProbs,
    computeMs: Math.max(0, nowMs() - t0),
  };
}
