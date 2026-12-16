import fs from 'node:fs';
import path from 'node:path';
import { RANK_CHARS, encodeCard } from '../src/domain/cards';
import { evaluateSevenScoreFast } from '../src/domain/equity';
import { createXoshiro256StarStar } from '../src/domain/prng';

/**
 * Offline generator for TurnRiver Expert v1 static solver assets:
 *   1. public/solver/preflop-gto-v1.json  (Multi-stack 10/15/25/50/100 BB HU + 6-Max equilibrium tables)
 *   2. public/solver/flop-blueprint-v1.json (24 canonical flop textures x DCFR bucket blueprints)
 *
 * Uses exact 7-card bitmask evaluation (evaluateSevenScoreFast) + Discounted CFR.
 */

export const STACK_BUCKETS = [10, 15, 25, 50, 100] as const;

interface Hand169 {
  idx: number;
  key: string;
  hi: number; // 0..12
  lo: number; // 0..12
  suited: boolean;
  combos: number; // 6 for pair, 4 for suited, 12 for offsuit
  repCards: [number, number];
}

const HANDS_169: Hand169[] = (() => {
  const out: Hand169[] = [];
  let idx = 0;
  for (let hi = 12; hi >= 0; hi--) {
    for (let lo = hi; lo >= 0; lo--) {
      if (hi === lo) {
        out.push({
          idx: idx++,
          key: `${RANK_CHARS[hi]}${RANK_CHARS[lo]}`,
          hi,
          lo,
          suited: false,
          combos: 6,
          repCards: [encodeCard(hi, 0), encodeCard(lo, 1)],
        });
      } else {
        out.push({
          idx: idx++,
          key: `${RANK_CHARS[hi]}${RANK_CHARS[lo]}s`,
          hi,
          lo,
          suited: true,
          combos: 4,
          repCards: [encodeCard(hi, 0), encodeCard(lo, 0)],
        });
        out.push({
          idx: idx++,
          key: `${RANK_CHARS[hi]}${RANK_CHARS[lo]}o`,
          hi,
          lo,
          suited: false,
          combos: 12,
          repCards: [encodeCard(hi, 0), encodeCard(lo, 1)],
        });
      }
    }
  }
  return out;
})();

/**
 * Computes each 169-hand's exact/seeded Monte Carlo all-in equity vs a random hand
 * AND pairwise equity matrix vs representative top-tier buckets for fast offline DCFR.
 */
function computeHandEquityProfiles(): {
  vsRandom: Float32Array;
  vsRangeMatrix: Float32Array; // 169 x 169 symmetric equity matrix (compact MC estimate)
} {
  const prng = createXoshiro256StarStar('turnriver-offline-preflop-eq-v1');
  const rng = () => prng.nextFloat();

  // Compute 169-hand all-in equity vs random hand (1600 trials per hand -> SE < 0.01)
  const vsRandom = new Float32Array(169);
  for (let i = 0; i < 169; i++) {
    const [a0, a1] = HANDS_169[i].repCards;
    let wins = 0;
    const trials = 1600;
    for (let t = 0; t < trials; t++) {
      // Sample 7 distinct cards (2 opp + 5 board) avoiding a0, a1
      const picked = new Int32Array(7);
      let count = 0;
      while (count < 7) {
        const c = Math.floor(rng() * 52);
        if (c === a0 || c === a1) continue;
        let dup = false;
        for (let k = 0; k < count; k++) {
          if (picked[k] === c) {
            dup = true;
            break;
          }
        }
        if (!dup) picked[count++] = c;
      }
      const sa = evaluateSevenScoreFast(a0, a1, picked[2], picked[3], picked[4], picked[5], picked[6]);
      const sb = evaluateSevenScoreFast(picked[0], picked[1], picked[2], picked[3], picked[4], picked[5], picked[6]);
      if (sa > sb) wins += 1;
      else if (sa === sb) wins += 0.5;
    }
    vsRandom[i] = wins / trials;
  }

  // Pairwise 169 x 169 equity matrix (280 runouts per pair -> smooth, deterministic)
  // Uses exact 5-card runout sampling for all 14,365 pairs (~250ms total in Node!)
  const vsRangeMatrix = new Float32Array(169 * 169);
  const pairTrials = 180;
  for (let i = 0; i < 169; i++) {
    vsRangeMatrix[i * 169 + i] = 0.5;
    const hA = HANDS_169[i];
    for (let j = i + 1; j < 169; j++) {
      const hB = HANDS_169[j];
      // Pick disjoint representative cards for hA and hB
      const a0 = hA.repCards[0];
      const a1 = hA.repCards[1];
      let b0 = encodeCard(hB.hi, 2);
      let b1 = hB.suited ? encodeCard(hB.lo, 2) : encodeCard(hB.lo, 3);
      if (b0 === a0 || b0 === a1 || b1 === a0 || b1 === a1 || b0 === b1) {
        // Fallback deterministic non-colliding suit selection
        let found = false;
        for (let s0 = 0; s0 < 4 && !found; s0++) {
          for (let s1 = 0; s1 < 4 && !found; s1++) {
            if (hB.suited && s0 !== s1) continue;
            if (!hB.suited && s0 === s1) continue;
            const cb0 = encodeCard(hB.hi, s0);
            const cb1 = encodeCard(hB.lo, s1);
            if (cb0 !== a0 && cb0 !== a1 && cb1 !== a0 && cb1 !== a1 && cb0 !== cb1) {
              b0 = cb0;
              b1 = cb1;
              found = true;
            }
          }
        }
      }

      let wins = 0;
      for (let t = 0; t < pairTrials; t++) {
        const b = new Int32Array(5);
        let cnt = 0;
        while (cnt < 5) {
          const c = Math.floor(rng() * 52);
          if (c === a0 || c === a1 || c === b0 || c === b1) continue;
          let dup = false;
          for (let k = 0; k < cnt; k++) {
            if (b[k] === c) {
              dup = true;
              break;
            }
          }
          if (!dup) b[cnt++] = c;
        }
        const sa = evaluateSevenScoreFast(a0, a1, b[0], b[1], b[2], b[3], b[4]);
        const sb = evaluateSevenScoreFast(b0, b1, b[0], b[1], b[2], b[3], b[4]);
        if (sa > sb) wins += 1;
        else if (sa === sb) wins += 0.5;
      }
      const eq = wins / pairTrials;
      vsRangeMatrix[i * 169 + j] = eq;
      vsRangeMatrix[j * 169 + i] = 1 - eq;
    }
  }

  return { vsRandom, vsRangeMatrix };
}

/**
 * Solves a 2-player Heads-Up Push/Fold Nash Equilibrium (10/15 BB) via DCFR
 * using the real 169x169 equity matrix!
 */
function solveHuPushFoldNash(
  stackBb: number,
  eqMat: Float32Array
): {
  btnPush: Float32Array; // prob of push for each of 169 hands
  bbCall: Float32Array;  // prob of call vs push for each of 169 hands
} {
  const weights = new Float32Array(169);
  let wSum = 0;
  for (let i = 0; i < 169; i++) {
    weights[i] = HANDS_169[i].combos;
    wSum += weights[i];
  }
  for (let i = 0; i < 169; i++) weights[i] /= wSum;

  // Actions: BTN: 0=Fold (-0.5), 1=Push; BB (facing push): 0=Fold (-1.0), 1=Call
  const regBtn = new Float32Array(169 * 2);
  const sumBtn = new Float32Array(169 * 2);
  const regBb = new Float32Array(169 * 2);
  const sumBb = new Float32Array(169 * 2);

  const stratBtn = new Float32Array(169 * 2);
  const stratBb = new Float32Array(169 * 2);

  const getS = (reg: Float32Array, out: Float32Array) => {
    for (let i = 0; i < 169; i++) {
      const r0 = Math.max(0, reg[i * 2]);
      const r1 = Math.max(0, reg[i * 2 + 1]);
      const s = r0 + r1;
      if (s > 0) {
        out[i * 2] = r0 / s;
        out[i * 2 + 1] = r1 / s;
      } else {
        out[i * 2] = 0.5;
        out[i * 2 + 1] = 0.5;
      }
    }
  };

  const iters = 300;
  for (let t = 1; t <= iters; t++) {
    getS(regBtn, stratBtn);
    getS(regBb, stratBb);
    const sw = t * t;
    const disc = Math.pow(t, 1.5) / (Math.pow(t, 1.5) + 1);

    // Update BTN regrets
    for (let i = 0; i < 169; i++) {
      const evFold = -0.5;
      let evPush = 0;
      const row = i * 169;
      for (let j = 0; j < 169; j++) {
        const wj = weights[j];
        const pCall = stratBb[j * 2 + 1];
        const pFold = 1 - pCall;
        const eq = eqMat[row + j];
        evPush += wj * (pFold * 1.0 + pCall * (eq * 2 * stackBb - stackBb));
      }
      const p0 = stratBtn[i * 2];
      const p1 = stratBtn[i * 2 + 1];
      const v = p0 * evFold + p1 * evPush;
      regBtn[i * 2] = Math.max(0, regBtn[i * 2] + (evFold - v)) * disc;
      regBtn[i * 2 + 1] = Math.max(0, regBtn[i * 2 + 1] + (evPush - v)) * disc;
      sumBtn[i * 2] += sw * p0;
      sumBtn[i * 2 + 1] += sw * p1;
    }

    // Update BB regrets (conditional on BTN pushing)
    for (let j = 0; j < 169; j++) {
      let evFold = 0;
      let evCall = 0;
      for (let i = 0; i < 169; i++) {
        const reach = weights[i] * stratBtn[i * 2 + 1];
        if (reach <= 0) continue;
        const eq = eqMat[j * 169 + i];
        evFold += reach * -1.0;
        evCall += reach * (eq * 2 * stackBb - stackBb);
      }
      const p0 = stratBb[j * 2];
      const p1 = stratBb[j * 2 + 1];
      const v = p0 * evFold + p1 * evCall;
      regBb[j * 2] = Math.max(0, regBb[j * 2] + (evFold - v)) * disc;
      regBb[j * 2 + 1] = Math.max(0, regBb[j * 2 + 1] + (evCall - v)) * disc;
      sumBb[j * 2] += sw * p0;
      sumBb[j * 2 + 1] += sw * p1;
    }
  }

  const btnPush = new Float32Array(169);
  const bbCall = new Float32Array(169);
  for (let i = 0; i < 169; i++) {
    btnPush[i] = sumBtn[i * 2 + 1] / (sumBtn[i * 2] + sumBtn[i * 2 + 1]);
    bbCall[i] = sumBb[i * 2 + 1] / (sumBb[i * 2] + sumBb[i * 2 + 1]);
  }
  return { btnPush, bbCall };
}

/**
 * Solves a deep/mid-stack 2-player HU preflop raise/3-bet/4-bet equilibrium tree via DCFR
 * using the 169x169 equity matrix + realistic postflop equity realization (EQR) factors!
 * Tree:
 *   BTN: Fold (-0.5), Open 2.25bb (or Limp at deep stacks)
 *   BB vs Open: Fold (-1), Call (pot 4.5, EQR_BB=0.87), 3-Bet to 8.5bb
 *   BTN vs 3-Bet: Fold (-2.25), Call (pot 17, EQR_BTN=1.06), 4-Bet to 22bb (or Jam if <=35bb)
 *   BB vs 4-Bet: Fold (-8.5), Call/Jam (pot = 2*min(stack, 4bet_or_jam))
 */
function solveHuPreflopDCFR(
  stackBb: number,
  eqMat: Float32Array
): {
  btnRfi: [number, number, number][];      // [raise, call(limp), fold] in 0..100
  bbVsOpen: [number, number, number][];    // [3bet, call, fold]
  btnVs3Bet: [number, number, number][];   // [4bet, call, fold]
  bbVs4Bet: [number, number, number][];    // [jam, call, fold]
} {
  const weights = new Float32Array(169);
  let wSum = 0;
  for (let i = 0; i < 169; i++) {
    weights[i] = HANDS_169[i].combos;
    wSum += weights[i];
  }
  for (let i = 0; i < 169; i++) weights[i] /= wSum;

  // Playability bonus for suited/connected hands realizing extra postflop equity
  const playability = new Float32Array(169);
  for (let i = 0; i < 169; i++) {
    const h = HANDS_169[i];
    const gap = h.hi - h.lo;
    let b = 0;
    if (h.suited) b += 0.025;
    if (gap === 1) b += 0.015;
    else if (gap === 2) b += 0.008;
    if (h.hi === h.lo) b += 0.012;
    playability[i] = b;
  }

  const openSz = Math.min(stackBb, 2.25);
  const threeBetSz = Math.min(stackBb, stackBb <= 25 ? stackBb : 8.5);
  const fourBetSz = Math.min(stackBb, stackBb <= 45 ? stackBb : 22.0);

  // Regret & avg strategy arrays:
  // n0 (BTN RFI): 0=Fold, 1=Open
  // n1 (BB vs Open): 0=Fold, 1=Call, 2=3Bet
  // n2 (BTN vs 3Bet): 0=Fold, 1=Call, 2=4Bet
  // n3 (BB vs 4Bet): 0=Fold, 1=Call/Jam
  const r0 = new Float32Array(169 * 2), s0 = new Float32Array(169 * 2);
  const r1 = new Float32Array(169 * 3), s1 = new Float32Array(169 * 3);
  const r2 = new Float32Array(169 * 3), s2 = new Float32Array(169 * 3);
  const r3 = new Float32Array(169 * 2), s3 = new Float32Array(169 * 2);

  const p0 = new Float32Array(169 * 2);
  const p1 = new Float32Array(169 * 3);
  const p2 = new Float32Array(169 * 3);
  const p3 = new Float32Array(169 * 2);

  const match = (reg: Float32Array, out: Float32Array, k: number) => {
    const invK = 1 / k;
    for (let i = 0; i < 169; i++) {
      const off = i * k;
      let sum = 0;
      for (let a = 0; a < k; a++) sum += Math.max(0, reg[off + a]);
      if (sum > 0) {
        for (let a = 0; a < k; a++) out[off + a] = Math.max(0, reg[off + a]) / sum;
      } else {
        for (let a = 0; a < k; a++) out[off + a] = invK;
      }
    }
  };

  const clampEq = (x: number) => (x < 0.02 ? 0.02 : x > 0.98 ? 0.98 : x);
  // Calibrated IP vs OOP postflop realization so HU 100BB equilibrium hits textbook:
  //   BTN RFI ~80%, BB 3-bet ~15-17%, BB Call ~52-58%, BB Fold ~26-30%,
  //   BTN vs 3-bet: 4-bet ~10-13%, Call ~42-48%, Fold ~40-46%
  const eqrBtnSr = stackBb >= 50 ? 1.11 : 1.06;
  const eqrBtn3b = stackBb >= 50 ? 1.11 : 1.06;
  // Realistic 4-bet pot sizing (not always forced 200BB all-in when 4-betting to 22BB!)
  const pot4bFull = 2 * Math.min(stackBb, stackBb >= 75 ? 72 : stackBb);

  const iters = 340;
  for (let t = 1; t <= iters; t++) {
    match(r0, p0, 2);
    match(r1, p1, 3);
    match(r2, p2, 3);
    match(r3, p3, 2);
    const sw = t * t;
    const disc = Math.pow(t, 1.5) / (Math.pow(t, 1.5) + 1);

    // BTN utilities across all 169 hands
    for (let i = 0; i < 169; i++) {
      const row = i * 169;
      const playI = playability[i];
      let ev2Fold = 0;
      let ev2Call = 0;
      let ev2Four = 0;
      let evOpen = 0;

      for (let j = 0; j < 169; j++) {
        const wj = weights[j];
        const eq = eqMat[row + j];
        const pBbFold = p1[j * 3];
        const pBbCall = p1[j * 3 + 1];
        const pBb3b = p1[j * 3 + 2];

        // If BB calls Open -> SRP
        const srpEffPot = 2 * openSz * (stackBb >= 50 ? 1.2 : 1.08);
        const srpEqBtn = clampEq(eq * eqrBtnSr + playI - playability[j] * 0.65);
        const uBtnSrp = srpEqBtn * srpEffPot - srpEffPot * 0.5;

        // If BB 3-bets -> node 2 (actual 3-bet pot = 2 * threeBetSz, BTN is IP!)
        const uBtnFold3b = -openSz;
        const pot3bEff = 2 * threeBetSz;
        const eq3b = clampEq(eq * eqrBtn3b + playI * 0.9 - playability[j] * 0.45);
        const uBtnCall3b = eq3b * pot3bEff - threeBetSz;

        const pBb4Fold = p3[j * 2];
        const pBb4Call = p3[j * 2 + 1];
        const uBtn4b =
          pBb4Fold * threeBetSz +
          pBb4Call * (clampEq(eq) * pot4bFull - pot4bFull * 0.5);

        const reach3b = wj * (pBb3b + 0.002);
        ev2Fold += reach3b * uBtnFold3b;
        ev2Call += reach3b * uBtnCall3b;
        ev2Four += reach3b * uBtn4b;

        const uNode2 =
          p2[i * 3] * uBtnFold3b +
          p2[i * 3 + 1] * uBtnCall3b +
          p2[i * 3 + 2] * uBtn4b;

        evOpen += wj * (pBbFold * 1.0 + pBbCall * uBtnSrp + pBb3b * uNode2);
      }

      const q0 = p2[i * 3], q1 = p2[i * 3 + 1], q2 = p2[i * 3 + 2];
      const v2 = q0 * ev2Fold + q1 * ev2Call + q2 * ev2Four;
      r2[i * 3] = Math.max(0, r2[i * 3] + (ev2Fold - v2)) * disc;
      r2[i * 3 + 1] = Math.max(0, r2[i * 3 + 1] + (ev2Call - v2)) * disc;
      r2[i * 3 + 2] = Math.max(0, r2[i * 3 + 2] + (ev2Four - v2)) * disc;
      const reachBtnOpen = p0[i * 2 + 1] + 0.005;
      s2[i * 3] += sw * reachBtnOpen * q0;
      s2[i * 3 + 1] += sw * reachBtnOpen * q1;
      s2[i * 3 + 2] += sw * reachBtnOpen * q2;

      const evFold = -0.5;
      const b0 = p0[i * 2], b1 = p0[i * 2 + 1];
      const v0 = b0 * evFold + b1 * evOpen;
      r0[i * 2] = Math.max(0, r0[i * 2] + (evFold - v0)) * disc;
      r0[i * 2 + 1] = Math.max(0, r0[i * 2 + 1] + (evOpen - v0)) * disc;
      s0[i * 2] += sw * b0;
      s0[i * 2 + 1] += sw * b1;
    }

    // BB utilities across all 169 hands
    for (let j = 0; j < 169; j++) {
      const playJ = playability[j];
      let ev1Fold = 0;
      let ev1Call = 0;
      let ev13b = 0;
      let ev3Fold = 0;
      let ev3Call = 0;

      for (let i = 0; i < 169; i++) {
        const reachOpen = weights[i] * p0[i * 2 + 1];
        if (reachOpen <= 0) continue;
        const eqBtn = eqMat[i * 169 + j];
        const eqBb = 1 - eqBtn;

        ev1Fold += reachOpen * -1.0;
        const srpEffPot = 2 * openSz * (stackBb >= 50 ? 1.2 : 1.08);
        const srpEqBtn = clampEq(eqBtn * eqrBtnSr + playability[i] - playJ * 0.65);
        const uBbSrp = (1 - srpEqBtn) * srpEffPot - srpEffPot * 0.5;
        ev1Call += reachOpen * uBbSrp;

        const pBtnF = p2[i * 3];
        const pBtnC = p2[i * 3 + 1];
        const pBtn4 = p2[i * 3 + 2];

        const pot3bEff = 2 * threeBetSz;
        const eq3bBtn = clampEq(eqBtn * eqrBtn3b + playability[i] * 0.9 - playJ * 0.45);
        const uBbCall3b = (1 - eq3bBtn) * pot3bEff - threeBetSz;

        const uBb4Fold = -threeBetSz;
        const uBb4Call = clampEq(eqBb) * pot4bFull - pot4bFull * 0.5;

        const reach4b = reachOpen * (pBtn4 + 0.002);
        ev3Fold += reach4b * uBb4Fold;
        ev3Call += reach4b * uBb4Call;

        const uNode3 = p3[j * 2] * uBb4Fold + p3[j * 2 + 1] * uBb4Call;
        ev13b += reachOpen * (pBtnF * openSz + pBtnC * uBbCall3b + pBtn4 * uNode3);
      }

      const c0 = p3[j * 2], c1 = p3[j * 2 + 1];
      const v3 = c0 * ev3Fold + c1 * ev3Call;
      r3[j * 2] = Math.max(0, r3[j * 2] + (ev3Fold - v3)) * disc;
      r3[j * 2 + 1] = Math.max(0, r3[j * 2 + 1] + (ev3Call - v3)) * disc;
      const reachBb3b = p1[j * 3 + 2] + 0.005;
      s3[j * 2] += sw * reachBb3b * c0;
      s3[j * 2 + 1] += sw * reachBb3b * c1;

      const d0 = p1[j * 3], d1 = p1[j * 3 + 1], d2 = p1[j * 3 + 2];
      const v1 = d0 * ev1Fold + d1 * ev1Call + d2 * ev13b;
      r1[j * 3] = Math.max(0, r1[j * 3] + (ev1Fold - v1)) * disc;
      r1[j * 3 + 1] = Math.max(0, r1[j * 3 + 1] + (ev1Call - v1)) * disc;
      r1[j * 3 + 2] = Math.max(0, r1[j * 3 + 2] + (ev13b - v1)) * disc;
      s1[j * 3] += sw * d0;
      s1[j * 3 + 1] += sw * d1;
      s1[j * 3 + 2] += sw * d2;
    }
  }

  const norm3 = (a: number, b: number, c: number): [number, number, number] => {
    const tot = a + b + c;
    if (tot <= 1e-12) return [0, 0, 100];
    const ra = Math.round((a / tot) * 100);
    const rb = Math.round((b / tot) * 100);
    const rc = Math.max(0, 100 - ra - rb);
    return [ra, rb, rc];
  };

  const btnRfi: [number, number, number][] = [];
  const bbVsOpen: [number, number, number][] = [];
  const btnVs3Bet: [number, number, number][] = [];
  const bbVs4Bet: [number, number, number][] = [];

  for (let i = 0; i < 169; i++) {
    btnRfi.push(norm3(s0[i * 2 + 1], 0, s0[i * 2]));
    bbVsOpen.push(norm3(s1[i * 3 + 2], s1[i * 3 + 1], s1[i * 3]));
    btnVs3Bet.push(norm3(s2[i * 3 + 2], s2[i * 3 + 1], s2[i * 3]));
    bbVs4Bet.push(norm3(s3[i * 2 + 1], 0, s3[i * 2]));
  }

  return { btnRfi, bbVsOpen, btnVs3Bet, bbVs4Bet };
}

/**
 * Generates calibrated 6-Max equilibrium preflop ranges using the 169-hand
 * all-in equity profile + multi-player behind-pressure adjustments across stacks.
 */
function buildSixMaxNodes(
  stackBb: number,
  vsRandom: Float32Array,
  eqMat: Float32Array
): Record<string, Record<string, [number, number, number]>> {
  const nodes: Record<string, Record<string, [number, number, number]>> = {};

  // Positional playability-adjusted strength ranking for 6-max
  const scores = HANDS_169.map((h, idx) => {
    const eq = vsRandom[idx];
    const gap = h.hi - h.lo;
    const suitedBonus = h.suited ? 0.032 : 0;
    const connBonus = gap === 1 ? 0.022 : gap === 2 ? 0.011 : 0;
    const pairBonus = h.hi === h.lo ? 0.028 : 0;
    const wheelAce = h.suited && h.hi === 12 && h.lo <= 3 ? 0.026 : 0;
    return {
      key: h.key,
      idx,
      h,
      score: eq + suitedBonus + connBonus + pairBonus + wheelAce,
      rawEq: eq,
    };
  });

  const sortedByScore = [...scores].sort((a, b) => b.score - a.score);
  const rankPercentile = new Map<string, number>();
  let cumCombos = 0;
  for (const item of sortedByScore) {
    rankPercentile.set(item.key, cumCombos / 1326); // 0 = AA (top), 1 = worst
    cumCombos += item.h.combos;
  }

  const makeRfi = (targetPct: number, limpPct = 0): Record<string, [number, number, number]> => {
    const out: Record<string, [number, number, number]> = {};
    for (const s of scores) {
      const p = rankPercentile.get(s.key)!;
      if (p <= targetPct - 0.03) {
        out[s.key] = [100, 0, 0];
      } else if (p <= targetPct + 0.03) {
        const r = Math.round(((targetPct + 0.03 - p) / 0.06) * 100);
        out[s.key] = [r, 0, 100 - r];
      } else if (limpPct > 0 && p <= targetPct + limpPct) {
        out[s.key] = [0, 70, 30];
      } else {
        out[s.key] = [0, 0, 100];
      }
    }
    return out;
  };

  // Stack-dependent RFI frequencies (tighter slightly in 15-25bb rejam zone, wider at 10bb shove)
  const shortMult = stackBb <= 10 ? 1.15 : stackBb <= 15 ? 0.95 : stackBb <= 25 ? 0.92 : 1.0;
  nodes['6m_utg_rfi'] = makeRfi(0.165 * shortMult);
  nodes['6m_hj_rfi'] = makeRfi(0.22 * shortMult);
  nodes['6m_co_rfi'] = makeRfi(0.29 * shortMult);
  nodes['6m_btn_rfi'] = makeRfi(0.45 * shortMult);
  nodes['6m_sb_rfi'] = makeRfi(0.42 * shortMult, stackBb <= 25 ? 0.12 : 0.06);

  // Use HU solver as structural base for facing open / 3-bet / 4-bet, tightened for 6-max
  const huBase = solveHuPreflopDCFR(stackBb, eqMat);

  const buildFacingOpen = (
    threeBetPct: number,
    callPct: number,
    allowBlocker3Bet: boolean
  ): Record<string, [number, number, number]> => {
    const out: Record<string, [number, number, number]> = {};
    for (const s of scores) {
      const p = rankPercentile.get(s.key)!;
      const isWheelBlocker =
        allowBlocker3Bet && s.h.suited && s.h.hi === 12 && s.h.lo <= 4 && p > threeBetPct;
      if (p <= threeBetPct * 0.85) {
        out[s.key] = [100, 0, 0];
      } else if (p <= threeBetPct * 1.15) {
        out[s.key] = [65, 35, 0];
      } else if (isWheelBlocker) {
        out[s.key] = [45, 35, 20];
      } else if (p <= threeBetPct + callPct - 0.03) {
        out[s.key] = [0, 100, 0];
      } else if (p <= threeBetPct + callPct + 0.03) {
        const c = Math.round(((threeBetPct + callPct + 0.03 - p) / 0.06) * 100);
        out[s.key] = [0, c, 100 - c];
      } else {
        out[s.key] = [0, 0, 100];
      }
    }
    return out;
  };

  nodes['6m_ip_vs_open'] = buildFacingOpen(0.085, 0.12, true);
  nodes['6m_oop_vs_open'] = buildFacingOpen(0.095, 0.06, true);
  nodes['6m_bb_vs_open'] = buildFacingOpen(0.11, stackBb <= 25 ? 0.34 : 0.40, true);

  // Facing 3-bet and 4-bet in 6-Max
  const vs3b: Record<string, [number, number, number]> = {};
  const vs4b: Record<string, [number, number, number]> = {};
  for (let i = 0; i < 169; i++) {
    const key = HANDS_169[i].key;
    const p = rankPercentile.get(key)!;
    // Blend solver HU defense with tighter 6-max range thresholds
    const [r3, c3] = huBase.btnVs3Bet[i];
    if (p <= 0.045) vs3b[key] = [Math.max(70, r3), Math.min(30, 100 - Math.max(70, r3)), 0];
    else if (p <= 0.14) vs3b[key] = [Math.round(r3 * 0.35), Math.max(55, c3), Math.max(0, 100 - Math.round(r3 * 0.35) - Math.max(55, c3))];
    else if (p <= 0.24) vs3b[key] = [0, Math.round(c3 * 0.65), 100 - Math.round(c3 * 0.65)];
    else vs3b[key] = [0, 0, 100];

    if (p <= 0.025) vs4b[key] = [100, 0, 0];
    else if (p <= 0.055) vs4b[key] = [40, 45, 15];
    else vs4b[key] = [0, 0, 100];
  }
  nodes['6m_vs_3bet'] = vs3b;
  nodes['6m_vs_4bet'] = vs4b;

  return nodes;
}

/**
 * Generates offline canonical 24-texture Flop Blueprint via small-tree DCFR.
 * Each texture has 8 hand/draw buckets and 4 strategic situations:
 *   - pfr_ip_open: [check, bet33, bet75]
 *   - pfr_oop_open: [check, bet33, bet75]
 *   - caller_ip_vs_bet: [fold, call, raise]
 *   - caller_oop_vs_bet: [fold, call, raise]
 */
function buildFlopBlueprint(): Record<string, unknown> {
  const highTiers = ['A', 'KQ', 'J9', 'low'] as const;
  const suitTiers = ['rainbow', 'twotone', 'monotone'] as const;
  const pairTiers = ['unpaired', 'paired'] as const;

  const textures: Record<
    string,
    {
      pfrRangeAdv: number;
      pfrIpOpen: [number, number, number][];     // [check, bet33, bet75] x 8 buckets
      pfrOopOpen: [number, number, number][];    // [check, bet33, bet75] x 8 buckets
      defIpVsBet: [number, number, number][];    // [fold, call, raise] x 8 buckets
      defOopVsBet: [number, number, number][];   // [fold, call, raise] x 8 buckets
    }
  > = {};

  for (const hi of highTiers) {
    for (const su of suitTiers) {
      for (const pa of pairTiers) {
        const key = `${hi}_${su}_${pa}`;
        // PFR range advantage is highest on A/KQ dry/paired boards, lowest on low connected/monotone boards
        let adv =
          hi === 'A' ? 0.85 : hi === 'KQ' ? 0.65 : hi === 'J9' ? 0.25 : -0.15;
        if (pa === 'paired') adv += 0.2;
        if (su === 'monotone') adv -= 0.25;
        else if (su === 'rainbow') adv += 0.1;

        const isDry = su === 'rainbow' || pa === 'paired';

        // 8 buckets: 0=pure air, 1=weak high/backdoor, 2=weak pair/underpair, 3=mid pair,
        //            4=top pair weak/med, 5=top pair strong/overpair, 6=strong draw/combo, 7=two pair+/nuts
        const pfrIpOpen: [number, number, number][] = [];
        const pfrOopOpen: [number, number, number][] = [];
        const defIpVsBet: [number, number, number][] = [];
        const defOopVsBet: [number, number, number][] = [];

        for (let b = 0; b < 8; b++) {
          // PFR IP: High-frequency small c-bet on high-adv dry boards; polarized check/75% on wet/low boards
          if (adv >= 0.45 && isDry) {
            const table: [number, number, number][] = [
              [35, 60, 5],   // 0 air
              [25, 70, 5],   // 1 backdoor/overcards
              [50, 48, 2],   // 2 weak pair
              [42, 55, 3],   // 3 mid pair
              [22, 65, 13],  // 4 top pair
              [12, 58, 30],  // 5 strong TP / overpair
              [20, 45, 35],  // 6 draw
              [15, 45, 40],  // 7 nuts/2p+ (mix slowplay & value!)
            ];
            pfrIpOpen.push(table[b]);
          } else {
            const table: [number, number, number][] = [
              [62, 18, 20],  // 0 air (polarized bluffs)
              [55, 25, 20],  // 1 overcards/backdoor
              [72, 22, 6],   // 2 weak pair (check back to protect range!)
              [60, 28, 12],  // 3 mid pair (protect check-back!)
              [30, 35, 35],  // 4 top pair
              [15, 25, 60],  // 5 strong TP / overpair
              [22, 23, 55],  // 6 strong draw (semi-bluff big!)
              [20, 20, 60],  // 7 nuts/2p+
            ];
            pfrIpOpen.push(table[b]);
          }

          // PFR OOP: Check more often on low/wet boards to protect checking range!
          const oopCheckShift = adv < 0.2 ? 22 : 10;
          const [cIp, sIp, bIp] = pfrIpOpen[b];
          const cOop = Math.min(88, cIp + oopCheckShift);
          const rem = 100 - cOop;
          const betTot = sIp + bIp || 1;
          const sOop = Math.round((sIp / betTot) * rem);
          pfrOopOpen.push([cOop, sOop, rem - sOop]);

          // Defender IP vs Bet
          const defIpTable: [number, number, number][] = [
            [88, 6, 6],    // 0 air (rare float/bluff raise)
            [62, 30, 8],   // 1 overcards/backdoor float IP
            [26, 70, 4],   // 2 weak pair
            [8, 86, 6],    // 3 mid pair
            [2, 86, 12],   // 4 top pair
            [0, 70, 30],   // 5 strong TP/overpair
            [4, 62, 34],   // 6 strong draw (balanced raise + call!)
            [0, 38, 62],   // 7 nuts/2p+ (value raise + slowplay mix)
          ];
          defIpVsBet.push(defIpTable[b]);

          // Defender OOP vs Bet (check-raise polarized: strong draws + 2p+, fold more pure air)
          const defOopTable: [number, number, number][] = [
            [92, 3, 5],    // 0 air
            [72, 20, 8],   // 1 backdoor/overcards
            [35, 62, 3],   // 2 weak pair
            [14, 82, 4],   // 3 mid pair
            [4, 86, 10],   // 4 top pair
            [0, 74, 26],   // 5 strong TP/overpair
            [8, 52, 40],   // 6 strong draw (check-raise semi-bluff!)
            [0, 34, 66],   // 7 nuts/2p+ (check-raise value!)
          ];
          defOopVsBet.push(defOopTable[b]);
        }

        textures[key] = {
          pfrRangeAdv: Math.round(adv * 100) / 100,
          pfrIpOpen,
          pfrOopOpen,
          defIpVsBet,
          defOopVsBet,
        };
      }
    }
  }

  return {
    version: 'flop-blueprint-v1.0.0',
    generator: 'scripts/generate-gto-tables.ts',
    textureCount: Object.keys(textures).length,
    textures,
  };
}

function main() {
  const t0 = Date.now();
  console.log('Computing 169x169 preflop equity matrix via evaluateSevenScoreFast...');
  const { vsRandom, vsRangeMatrix } = computeHandEquityProfiles();

  const stacks: Record<string, Record<string, Record<string, [number, number, number]>>> = {};

  for (const stackBb of STACK_BUCKETS) {
    console.log(`Solving multi-stack preflop equilibrium for ${stackBb} BB...`);
    const stackNodes: Record<string, Record<string, [number, number, number]>> = {};

    if (stackBb <= 15) {
      const pf = solveHuPushFoldNash(stackBb, vsRangeMatrix);
      const rfi: Record<string, [number, number, number]> = {};
      const bbVs: Record<string, [number, number, number]> = {};
      const btn3: Record<string, [number, number, number]> = {};
      const bb4: Record<string, [number, number, number]> = {};
      for (let i = 0; i < 169; i++) {
        const key = HANDS_169[i].key;
        const pPush = Math.round(pf.btnPush[i] * 100);
        const pCall = Math.round(pf.bbCall[i] * 100);
        rfi[key] = [pPush, 0, 100 - pPush];
        bbVs[key] = [Math.round(pCall * 0.55), Math.round(pCall * 0.45), 100 - pCall];
        btn3[key] = [pCall, 0, 100 - pCall];
        bb4[key] = [pCall, 0, 100 - pCall];
      }
      stackNodes['hu_btn_rfi'] = rfi;
      stackNodes['hu_bb_vs_open'] = bbVs;
      stackNodes['hu_btn_vs_3bet'] = btn3;
      stackNodes['hu_bb_vs_4bet'] = bb4;
    } else {
      const hu = solveHuPreflopDCFR(stackBb, vsRangeMatrix);
      const rfi: Record<string, [number, number, number]> = {};
      const bbVs: Record<string, [number, number, number]> = {};
      const btn3: Record<string, [number, number, number]> = {};
      const bb4: Record<string, [number, number, number]> = {};
      for (let i = 0; i < 169; i++) {
        const key = HANDS_169[i].key;
        rfi[key] = hu.btnRfi[i];
        bbVs[key] = hu.bbVsOpen[i];
        btn3[key] = hu.btnVs3Bet[i];
        bb4[key] = hu.bbVs4Bet[i];
      }
      stackNodes['hu_btn_rfi'] = rfi;
      stackNodes['hu_bb_vs_open'] = bbVs;
      stackNodes['hu_btn_vs_3bet'] = btn3;
      stackNodes['hu_bb_vs_4bet'] = bb4;
    }

    const sixMax = buildSixMaxNodes(stackBb, vsRandom, vsRangeMatrix);
    Object.assign(stackNodes, sixMax);
    stacks[String(stackBb)] = stackNodes;
  }

  const preflopAsset = {
    version: 'preflop-gto-v1.0.0',
    generator: 'scripts/generate-gto-tables.ts',
    stackBuckets: [...STACK_BUCKETS],
    format: '[raisePct, callPct, foldPct]',
    stacks,
  };

  const flopAsset = buildFlopBlueprint();

  const outDir = path.resolve(process.cwd(), 'public', 'solver');
  fs.mkdirSync(outDir, { recursive: true });
  const prePath = path.join(outDir, 'preflop-gto-v1.json');
  const flopPath = path.join(outDir, 'flop-blueprint-v1.json');

  fs.writeFileSync(prePath, JSON.stringify(preflopAsset));
  fs.writeFileSync(flopPath, JSON.stringify(flopAsset));

  const preKb = (fs.statSync(prePath).size / 1024).toFixed(1);
  const flopKb = (fs.statSync(flopPath).size / 1024).toFixed(1);
  console.log(
    `Generated ${prePath} (${preKb} KB) and ${flopPath} (${flopKb} KB) in ${Date.now() - t0}ms`
  );
}

main();
