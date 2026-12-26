import type { CardCode } from '../domain/cards';
import { evaluateSevenScoreFast, type WeightedCombo } from '../domain/equity';

export interface MultiwayRiverDcfrInput {
  readonly boardCodes: readonly [CardCode, CardCode, CardCode, CardCode, CardCode];
  /** Current total pot including `streetBets`. */
  readonly potBb: number;
  /** Remaining stacks for P0, P1, P2 in postflop acting order. */
  readonly remStacks: readonly [number, number, number];
  /** Amount already committed on the river by P0, P1, P2. */
  readonly streetBets: readonly [number, number, number];
  readonly currentBetBb: number;
  /** Whether each player has already acted at the current bet level. */
  readonly actedMask: readonly [boolean, boolean, boolean];
  readonly rootPlayer: 0 | 1 | 2;
  readonly ranges: readonly [
    readonly WeightedCombo[],
    readonly WeightedCombo[],
    readonly WeightedCombo[],
  ];
  readonly betFractions?: readonly number[];
  readonly maxIterations?: number;
  readonly timeBudgetMs?: number;
}

export interface MultiwayRiverAction {
  readonly kind: 'fold' | 'check' | 'call' | 'bet';
  /** Incremental chips added by the acting player on this action. */
  readonly amountBb: number;
  readonly label: string;
}

export interface MultiwayRiverDcfrResult {
  readonly rootActions: readonly MultiwayRiverAction[];
  /** Average strategy probabilities for rootPlayer's range: [comboIdx * numActions + actIdx]. */
  readonly rootProbs: Float32Array;
  readonly iterations: number;
  readonly elapsedMs: number;
}

interface TreeNode {
  readonly id: number;
  readonly terminal: boolean;
  readonly terminalKind?: 'fold' | 'showdown';
  /** 3-bit mask of non-folded players. */
  readonly activeMask: number;
  readonly winner?: 0 | 1 | 2;
  readonly player: 0 | 1 | 2;
  readonly pot: number;
  /** Incremental chips added from root by P0, P1, P2. */
  readonly invest: readonly [number, number, number];
  readonly actions: readonly MultiwayRiverAction[];
  readonly children: readonly number[];
  regretSum?: Float32Array;
  strategySum?: Float32Array;
}

interface ScoredCombo {
  readonly maskLo: number;
  readonly maskHi: number;
  readonly weight: number;
  readonly score: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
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

function popcount3(mask: number): number {
  return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
}

function firstBit3(mask: number): 0 | 1 | 2 {
  if (mask & 1) return 0;
  if (mask & 2) return 1;
  return 2;
}

function nextPlayerNeedingAction(from: 0 | 1 | 2, needActMask: number): 0 | 1 | 2 {
  for (let step = 1; step <= 3; step++) {
    const p = ((from + step) % 3) as 0 | 1 | 2;
    if ((needActMask & (1 << p)) !== 0) return p;
  }
  return from;
}

function dedupeBetSizes(raw: readonly number[], minBet: number, maxBet: number): number[] {
  const out: number[] = [];
  for (const r of raw) {
    const c = roundBb(Math.max(minBet, Math.min(maxBet, r)));
    if (c < minBet - 1e-6) continue;
    if (!out.some((x) => Math.abs(x - c) < Math.max(0.5, minBet * 0.35))) {
      out.push(c);
    }
  }
  return out;
}

function buildThreePlayerRiverTree(input: MultiwayRiverDcfrInput): TreeNode[] {
  const nodes: TreeNode[] = [];
  const betFractions = input.betFractions ?? [0.4, 0.85];
  const maxRaises = 1;
  const maxNodes = 176;

  const allocTerminal = (
    terminalKind: 'fold' | 'showdown',
    activeMask: number,
    pot: number,
    invest: readonly [number, number, number],
    winner?: 0 | 1 | 2
  ): number => {
    const id = nodes.length;
    nodes.push({
      id,
      terminal: true,
      terminalKind,
      activeMask,
      winner,
      player: 0,
      pot,
      invest,
      actions: [],
      children: [],
    });
    return id;
  };

  const buildNode = (
    player: 0 | 1 | 2,
    activeMask: number,
    needActMask: number,
    pot: number,
    invest: readonly [number, number, number],
    streetBets: readonly [number, number, number],
    currentBet: number,
    raiseDepth: number
  ): number => {
    if (popcount3(activeMask) <= 1) {
      return allocTerminal('fold', activeMask, pot, invest, firstBit3(activeMask));
    }
    if (needActMask === 0 || nodes.length >= maxNodes) {
      return allocTerminal('showdown', activeMask, pot, invest);
    }

    const pBit = 1 << player;
    const remStack = Math.max(0, roundBb(input.remStacks[player] - invest[player]));
    const rawToCall = Math.max(0, roundBb(currentBet - streetBets[player]));
    const toCall = Math.min(remStack, rawToCall);

    const id = nodes.length;
    const actions: MultiwayRiverAction[] = [];
    const children: number[] = [];
    nodes.push({
      id,
      terminal: false,
      activeMask,
      player,
      pot,
      invest,
      actions,
      children,
    });

    const otherNeed = needActMask & ~pBit;

    if (toCall > 1e-6) {
      // Fold
      const nextActiveFold = activeMask & ~pBit;
      actions.push({ kind: 'fold', amountBb: 0, label: 'fold' });
      if (popcount3(nextActiveFold) === 1) {
        children.push(
          allocTerminal('fold', nextActiveFold, pot, invest, firstBit3(nextActiveFold))
        );
      } else if (otherNeed === 0) {
        children.push(allocTerminal('showdown', nextActiveFold, pot, invest));
      } else {
        const nextP = nextPlayerNeedingAction(player, otherNeed);
        children.push(
          buildNode(
            nextP,
            nextActiveFold,
            otherNeed,
            pot,
            invest,
            streetBets,
            currentBet,
            raiseDepth
          )
        );
      }

      // Call
      const callInv: [number, number, number] = [invest[0], invest[1], invest[2]];
      callInv[player] = roundBb(invest[player] + toCall);
      const callSb: [number, number, number] = [streetBets[0], streetBets[1], streetBets[2]];
      callSb[player] = roundBb(streetBets[player] + toCall);
      actions.push({ kind: 'call', amountBb: toCall, label: 'call' });
      if (otherNeed === 0) {
        children.push(allocTerminal('showdown', activeMask, pot + toCall, callInv));
      } else {
        const nextP = nextPlayerNeedingAction(player, otherNeed);
        children.push(
          buildNode(
            nextP,
            activeMask,
            otherNeed,
            pot + toCall,
            callInv,
            callSb,
            currentBet,
            raiseDepth
          )
        );
      }

      // Optional single raise (only if raiseDepth < maxRaises and opponents have chips behind)
      let maxOppRem = 0;
      for (let q = 0; q < 3; q++) {
        if (q === player || (activeMask & (1 << q)) === 0) continue;
        const qRem = Math.max(0, roundBb(input.remStacks[q] - invest[q]));
        const qAfterCall = Math.max(0, roundBb(qRem - Math.max(0, currentBet - streetBets[q])));
        if (qAfterCall > maxOppRem) maxOppRem = qAfterCall;
      }

      if (
        raiseDepth < maxRaises &&
        remStack > toCall + 0.5 &&
        maxOppRem > 0.5 &&
        nodes.length < maxNodes - 24
      ) {
        const maxExtra = Math.min(roundBb(remStack - toCall), maxOppRem);
        const minExtra = Math.min(maxExtra, Math.max(rawToCall, 1));
        const rawRaiseExtra = Math.min(maxExtra, rawToCall * 1.5 + pot * 0.45);
        const chosenExtra =
          rawRaiseExtra >= maxExtra * 0.72 ? maxExtra : Math.max(minExtra, rawRaiseExtra);
        const extra = roundBb(chosenExtra);
        if (extra >= 0.5) {
          const totalAdd = roundBb(toCall + extra);
          const nextBet = roundBb(streetBets[player] + totalAdd);
          const rInv: [number, number, number] = [invest[0], invest[1], invest[2]];
          rInv[player] = roundBb(invest[player] + totalAdd);
          const rSb: [number, number, number] = [streetBets[0], streetBets[1], streetBets[2]];
          rSb[player] = nextBet;
          let rNeed = 0;
          for (let q = 0; q < 3; q++) {
            if (q === player || (activeMask & (1 << q)) === 0) continue;
            const qRem = input.remStacks[q] - rInv[q];
            if (qRem > 0.01 && rSb[q] < nextBet - 1e-6) {
              rNeed |= 1 << q;
            }
          }
          actions.push({
            kind: 'bet',
            amountBb: totalAdd,
            label: extra >= maxExtra - 0.1 ? 'allin' : `raise_${totalAdd}`,
          });
          if (rNeed === 0) {
            children.push(allocTerminal('showdown', activeMask, pot + totalAdd, rInv));
          } else {
            const nextP = nextPlayerNeedingAction(player, rNeed);
            children.push(
              buildNode(
                nextP,
                activeMask,
                rNeed,
                pot + totalAdd,
                rInv,
                rSb,
                nextBet,
                raiseDepth + 1
              )
            );
          }
        }
      }
    } else {
      // Check
      actions.push({ kind: 'check', amountBb: 0, label: 'check' });
      if (otherNeed === 0) {
        children.push(allocTerminal('showdown', activeMask, pot, invest));
      } else {
        const nextP = nextPlayerNeedingAction(player, otherNeed);
        children.push(
          buildNode(
            nextP,
            activeMask,
            otherNeed,
            pot,
            invest,
            streetBets,
            currentBet,
            raiseDepth
          )
        );
      }

      // Bet sizes
      let maxOppRem = 0;
      for (let q = 0; q < 3; q++) {
        if (q === player || (activeMask & (1 << q)) === 0) continue;
        const qRem = Math.max(0, roundBb(input.remStacks[q] - invest[q]));
        if (qRem > maxOppRem) maxOppRem = qRem;
      }
      const maxBet = Math.min(remStack, maxOppRem);
      if (maxBet >= 0.5 && nodes.length < maxNodes - 20) {
        const minBet = Math.min(maxBet, 1);
        const rawBets = betFractions.map((f) => pot * f);
        if (maxBet <= pot * 1.5) {
          rawBets.push(maxBet);
        }
        const sizes = dedupeBetSizes(rawBets, minBet, maxBet);
        for (const b of sizes) {
          const nextBet = roundBb(streetBets[player] + b);
          const bInv: [number, number, number] = [invest[0], invest[1], invest[2]];
          bInv[player] = roundBb(invest[player] + b);
          const bSb: [number, number, number] = [streetBets[0], streetBets[1], streetBets[2]];
          bSb[player] = nextBet;
          let bNeed = 0;
          for (let q = 0; q < 3; q++) {
            if (q === player || (activeMask & (1 << q)) === 0) continue;
            const qRem = input.remStacks[q] - bInv[q];
            if (qRem > 0.01) {
              bNeed |= 1 << q;
            }
          }
          actions.push({
            kind: 'bet',
            amountBb: b,
            label: b >= maxBet - 0.1 ? 'allin' : `bet_${b}`,
          });
          if (bNeed === 0) {
            children.push(allocTerminal('showdown', activeMask, pot + b, bInv));
          } else {
            const nextP = nextPlayerNeedingAction(player, bNeed);
            children.push(
              buildNode(
                nextP,
                activeMask,
                bNeed,
                pot + b,
                bInv,
                bSb,
                nextBet,
                raiseDepth + 1
              )
            );
          }
        }
      }
    }

    return id;
  };

  let initNeedMask = 1 << input.rootPlayer;
  for (let p = 0; p < 3; p++) {
    if (p === input.rootPlayer) continue;
    if (input.remStacks[p] <= 0.01) continue;
    const needsCall = input.streetBets[p] < input.currentBetBb - 1e-6;
    if (needsCall || !input.actedMask[p]) {
      initNeedMask |= 1 << p;
    }
  }

  buildNode(
    input.rootPlayer,
    0b111,
    initNeedMask,
    Math.max(0.5, input.potBb),
    [0, 0, 0],
    [input.streetBets[0], input.streetBets[1], input.streetBets[2]],
    Math.max(0, input.currentBetBb),
    input.currentBetBb > 1e-6 ? 1 : 0
  );

  return nodes;
}

/**
 * Compact, exact-card-removal 3-player River DCFR solver.
 * Precomputes the flat valid 3-way disjoint triple table once, then runs
 * alternating 3-player Discounted CFR (alpha=1.5, beta=0, gamma=2) across
 * a compact street-closing river tree (maxRaises=1).
 */
export function solveMultiwayRiverDCFR(
  input: MultiwayRiverDcfrInput
): MultiwayRiverDcfrResult {
  const t0 = nowMs();
  const maxIter = input.maxIterations ?? 50;
  const timeBudgetMs = input.timeBudgetMs ?? 65;
  const [b0, b1, b2, b3, b4] = input.boardCodes;

  const nodes = buildThreePlayerRiverTree(input);
  const rootNode = nodes[0];
  const rootLen = input.ranges[input.rootPlayer].length;
  const rootNumA = Math.max(1, rootNode.actions.length);

  if (rootLen === 0 || rootNode.terminal || rootNode.actions.length <= 1) {
    const probs = new Float32Array(rootLen * rootNumA);
    probs.fill(1 / rootNumA);
    return {
      rootActions: rootNode.actions,
      rootProbs: probs,
      iterations: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  const boardLo =
    cardMaskLo(b0) | cardMaskLo(b1) | cardMaskLo(b2) | cardMaskLo(b3) | cardMaskLo(b4);
  const boardHi =
    cardMaskHi(b0) | cardMaskHi(b1) | cardMaskHi(b2) | cardMaskHi(b3) | cardMaskHi(b4);

  // Score combos and keep original index mapping for rootPlayer probability alignment
  const scoredByPlayer: [ScoredCombo[], ScoredCombo[], ScoredCombo[]] = [[], [], []];
  const origIdxByPlayer: [number[], number[], number[]] = [[], [], []];

  for (let p = 0; p < 3; p++) {
    const raw = input.ranges[p];
    const scored = scoredByPlayer[p];
    const origIdx = origIdxByPlayer[p];
    for (let i = 0; i < raw.length; i++) {
      const entry = raw[i];
      const w = Number.isFinite(entry.weight) && entry.weight > 0 ? entry.weight : 0;
      const [c0, c1] = entry.cards;
      if (w <= 0 || c0 === c1) continue;
      const mLo = cardMaskLo(c0) | cardMaskLo(c1);
      const mHi = cardMaskHi(c0) | cardMaskHi(c1);
      if ((mLo & boardLo) !== 0 || (mHi & boardHi) !== 0) continue;
      scored.push({
        maskLo: mLo,
        maskHi: mHi,
        weight: w,
        score: evaluateSevenScoreFast(c0, c1, b0, b1, b2, b3, b4),
      });
      origIdx.push(i);
    }
  }

  const n0 = scoredByPlayer[0].length;
  const n1 = scoredByPlayer[1].length;
  const n2 = scoredByPlayer[2].length;
  const lens: readonly [number, number, number] = [n0, n1, n2];

  if (n0 === 0 || n1 === 0 || n2 === 0) {
    const probs = new Float32Array(rootLen * rootNumA);
    probs.fill(1 / rootNumA);
    return {
      rootActions: rootNode.actions,
      rootProbs: probs,
      iterations: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  // Normalized initial reach vectors
  const initW: [Float32Array, Float32Array, Float32Array] = [
    new Float32Array(n0),
    new Float32Array(n1),
    new Float32Array(n2),
  ];
  for (let p = 0; p < 3; p++) {
    const list = scoredByPlayer[p];
    let sum = 0;
    for (let i = 0; i < list.length; i++) sum += list[i].weight;
    const inv = sum > 0 ? 1 / sum : 1 / list.length;
    const dst = initW[p];
    for (let i = 0; i < list.length; i++) dst[i] = list[i].weight * inv;
  }

  // Precompute flat packed valid 3-way disjoint triples with exact shares for every showdown subset:
  // activeMask in {0b011 (0&1), 0b101 (0&2), 0b110 (1&2), 0b111 (all 3)}
  const l0 = scoredByPlayer[0];
  const l1 = scoredByPlayer[1];
  const l2 = scoredByPlayer[2];

  const tI0Arr: number[] = [];
  const tI1Arr: number[] = [];
  const tI2Arr: number[] = [];
  // Shares for 3-way showdown (0,1,2)
  const s3_0Arr: number[] = [];
  const s3_1Arr: number[] = [];
  const s3_2Arr: number[] = [];
  // Shares for 2-way showdowns: (0,1), (0,2), (1,2)
  const s01_0Arr: number[] = [];
  const s02_0Arr: number[] = [];
  const s12_1Arr: number[] = [];

  for (let i0 = 0; i0 < n0; i0++) {
    const a = l0[i0];
    const aLo = a.maskLo;
    const aHi = a.maskHi;
    const aS = a.score;
    for (let i1 = 0; i1 < n1; i1++) {
      const b = l1[i1];
      if ((aLo & b.maskLo) !== 0 || (aHi & b.maskHi) !== 0) continue;
      const abLo = aLo | b.maskLo;
      const abHi = aHi | b.maskHi;
      const bS = b.score;
      const s01 = aS > bS ? 1 : aS < bS ? 0 : 0.5;
      for (let i2 = 0; i2 < n2; i2++) {
        const c = l2[i2];
        if ((abLo & c.maskLo) !== 0 || (abHi & c.maskHi) !== 0) continue;
        const cS = c.score;
        tI0Arr.push(i0);
        tI1Arr.push(i1);
        tI2Arr.push(i2);

        const maxS = aS >= bS ? (aS >= cS ? aS : cS) : bS >= cS ? bS : cS;
        const w0 = aS === maxS ? 1 : 0;
        const w1 = bS === maxS ? 1 : 0;
        const w2 = cS === maxS ? 1 : 0;
        const invTies = 1 / (w0 + w1 + w2);
        s3_0Arr.push(w0 * invTies);
        s3_1Arr.push(w1 * invTies);
        s3_2Arr.push(w2 * invTies);

        s01_0Arr.push(s01);
        s02_0Arr.push(aS > cS ? 1 : aS < cS ? 0 : 0.5);
        s12_1Arr.push(bS > cS ? 1 : bS < cS ? 0 : 0.5);
      }
    }
  }

  const numTriples = tI0Arr.length;
  if (numTriples === 0) {
    const probs = new Float32Array(rootLen * rootNumA);
    probs.fill(1 / rootNumA);
    return {
      rootActions: rootNode.actions,
      rootProbs: probs,
      iterations: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  const tI0 = new Uint16Array(tI0Arr);
  const tI1 = new Uint16Array(tI1Arr);
  const tI2 = new Uint16Array(tI2Arr);
  const s3_0 = new Float32Array(s3_0Arr);
  const s3_1 = new Float32Array(s3_1Arr);
  const s3_2 = new Float32Array(s3_2Arr);
  const s01_0 = new Float32Array(s01_0Arr);
  const s02_0 = new Float32Array(s02_0Arr);
  const s12_1 = new Float32Array(s12_1Arr);

  // Allocate regret & average-strategy buffers for non-terminal nodes
  for (let id = 0; id < nodes.length; id++) {
    const node = nodes[id];
    if (node.terminal) continue;
    const sz = lens[node.player] * node.actions.length;
    node.regretSum = new Float32Array(sz);
    node.strategySum = new Float32Array(sz);
  }

  const getCurrentStrategy = (node: TreeNode, out: Float32Array): void => {
    const numH = lens[node.player];
    const numA = node.actions.length;
    const reg = node.regretSum!;
    const invA = 1 / numA;
    for (let h = 0; h < numH; h++) {
      const off = h * numA;
      let posSum = 0;
      for (let a = 0; a < numA; a++) {
        const r = reg[off + a];
        if (r > 0) posSum += r;
      }
      if (posSum > 0) {
        const inv = 1 / posSum;
        for (let a = 0; a < numA; a++) {
          const r = reg[off + a];
          out[off + a] = r > 0 ? r * inv : 0;
        }
      } else {
        for (let a = 0; a < numA; a++) out[off + a] = invA;
      }
    }
  };

  // Exact 3-way card-removal terminal counterfactual values for `traverser`
  const evalTerminal = (
    node: TreeNode,
    traverser: 0 | 1 | 2,
    r0: Float32Array,
    r1: Float32Array,
    r2: Float32Array
  ): Float32Array => {
    const out = new Float32Array(lens[traverser]);
    const pot = node.pot;
    const invT = node.invest[traverser];

    if (node.terminalKind === 'fold') {
      const pay = node.winner === traverser ? pot - invT : -invT;
      if (traverser === 0) {
        for (let k = 0; k < numTriples; k++) {
          const w = r1[tI1[k]] * r2[tI2[k]];
          if (w !== 0) out[tI0[k]] += w * pay;
        }
      } else if (traverser === 1) {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r2[tI2[k]];
          if (w !== 0) out[tI1[k]] += w * pay;
        }
      } else {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r1[tI1[k]];
          if (w !== 0) out[tI2[k]] += w * pay;
        }
      }
      return out;
    }

    // Showdown among activeMask players (exact 3-way card removal across all triples)
    const am = node.activeMask;
    if ((am & (1 << traverser)) === 0) {
      // Traverser already folded earlier -> constant -invT across valid opponent tuples
      const pay = -invT;
      if (traverser === 0) {
        for (let k = 0; k < numTriples; k++) {
          const w = r1[tI1[k]] * r2[tI2[k]];
          if (w !== 0) out[tI0[k]] += w * pay;
        }
      } else if (traverser === 1) {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r2[tI2[k]];
          if (w !== 0) out[tI1[k]] += w * pay;
        }
      } else {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r1[tI1[k]];
          if (w !== 0) out[tI2[k]] += w * pay;
        }
      }
      return out;
    }

    if (am === 0b111) {
      if (traverser === 0) {
        for (let k = 0; k < numTriples; k++) {
          const w = r1[tI1[k]] * r2[tI2[k]];
          if (w !== 0) out[tI0[k]] += w * (s3_0[k] * pot - invT);
        }
      } else if (traverser === 1) {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r2[tI2[k]];
          if (w !== 0) out[tI1[k]] += w * (s3_1[k] * pot - invT);
        }
      } else {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r1[tI1[k]];
          if (w !== 0) out[tI2[k]] += w * (s3_2[k] * pot - invT);
        }
      }
      return out;
    }

    if (am === 0b011) {
      if (traverser === 0) {
        for (let k = 0; k < numTriples; k++) {
          const w = r1[tI1[k]] * r2[tI2[k]];
          if (w !== 0) out[tI0[k]] += w * (s01_0[k] * pot - invT);
        }
      } else {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r2[tI2[k]];
          if (w !== 0) out[tI1[k]] += w * ((1 - s01_0[k]) * pot - invT);
        }
      }
      return out;
    }

    if (am === 0b101) {
      if (traverser === 0) {
        for (let k = 0; k < numTriples; k++) {
          const w = r1[tI1[k]] * r2[tI2[k]];
          if (w !== 0) out[tI0[k]] += w * (s02_0[k] * pot - invT);
        }
      } else {
        for (let k = 0; k < numTriples; k++) {
          const w = r0[tI0[k]] * r1[tI1[k]];
          if (w !== 0) out[tI2[k]] += w * ((1 - s02_0[k]) * pot - invT);
        }
      }
      return out;
    }

    // am === 0b110 (P1 vs P2)
    if (traverser === 1) {
      for (let k = 0; k < numTriples; k++) {
        const w = r0[tI0[k]] * r2[tI2[k]];
        if (w !== 0) out[tI1[k]] += w * (s12_1[k] * pot - invT);
      }
    } else {
      for (let k = 0; k < numTriples; k++) {
        const w = r0[tI0[k]] * r1[tI1[k]];
        if (w !== 0) out[tI2[k]] += w * ((1 - s12_1[k]) * pot - invT);
      }
    }
    return out;
  };

  const cfrTraverse = (
    nodeId: number,
    traverser: 0 | 1 | 2,
    r0: Float32Array,
    r1: Float32Array,
    r2: Float32Array,
    iterWeight: number
  ): Float32Array => {
    const node = nodes[nodeId];
    if (node.terminal) {
      return evalTerminal(node, traverser, r0, r1, r2);
    }

    const numA = node.actions.length;
    const acting = node.player;
    const numH = lens[acting];
    const strat = new Float32Array(numH * numA);
    getCurrentStrategy(node, strat);

    const curReach = acting === 0 ? r0 : acting === 1 ? r1 : r2;

    if (acting === traverser) {
      const actionVals: Float32Array[] = new Array(numA);
      const nodeVal = new Float32Array(numH);

      for (let a = 0; a < numA; a++) {
        const nextR = new Float32Array(numH);
        for (let h = 0; h < numH; h++) {
          nextR[h] = curReach[h] * strat[h * numA + a];
        }
        const av =
          acting === 0
            ? cfrTraverse(node.children[a], traverser, nextR, r1, r2, iterWeight)
            : acting === 1
              ? cfrTraverse(node.children[a], traverser, r0, nextR, r2, iterWeight)
              : cfrTraverse(node.children[a], traverser, r0, r1, nextR, iterWeight);
        actionVals[a] = av;
        for (let h = 0; h < numH; h++) {
          nodeVal[h] += strat[h * numA + a] * av[h];
        }
      }

      const reg = node.regretSum!;
      const sSum = node.strategySum!;
      for (let h = 0; h < numH; h++) {
        const off = h * numA;
        const nv = nodeVal[h];
        const rw = curReach[h] * iterWeight;
        for (let a = 0; a < numA; a++) {
          reg[off + a] += actionVals[a][h] - nv;
          sSum[off + a] += rw * strat[off + a];
        }
      }
      return nodeVal;
    }

    const travLen = lens[traverser];
    const totalVal = new Float32Array(travLen);
    for (let a = 0; a < numA; a++) {
      const nextOpp = new Float32Array(numH);
      for (let h = 0; h < numH; h++) {
        nextOpp[h] = curReach[h] * strat[h * numA + a];
      }
      const cv =
        acting === 0
          ? cfrTraverse(node.children[a], traverser, nextOpp, r1, r2, iterWeight)
          : acting === 1
            ? cfrTraverse(node.children[a], traverser, r0, nextOpp, r2, iterWeight)
            : cfrTraverse(node.children[a], traverser, r0, r1, nextOpp, iterWeight);
      for (let h = 0; h < travLen; h++) {
        totalVal[h] += cv[h];
      }
    }
    return totalVal;
  };

  let iterations = 0;
  for (let t = 1; t <= maxIter; t++) {
    if (t > 12 && (t & 3) === 0 && nowMs() - t0 >= timeBudgetMs) {
      break;
    }
    iterations = t;
    const tAlpha = Math.pow(t, 1.5);
    const posDiscount = tAlpha / (tAlpha + 1);
    const stratWeight = t * t;

    cfrTraverse(0, 0, initW[0], initW[1], initW[2], stratWeight);
    cfrTraverse(0, 1, initW[0], initW[1], initW[2], stratWeight);
    cfrTraverse(0, 2, initW[0], initW[1], initW[2], stratWeight);

    for (let id = 0; id < nodes.length; id++) {
      const node = nodes[id];
      if (node.terminal) continue;
      const reg = node.regretSum!;
      for (let i = 0; i < reg.length; i++) {
        reg[i] = reg[i] > 0 ? reg[i] * posDiscount : 0;
      }
    }
  }

  // Extract average strategy mapped back to input.ranges[rootPlayer] indices
  const rootProbs = new Float32Array(rootLen * rootNumA);
  const invA = 1 / rootNumA;
  rootProbs.fill(invA);

  const rootSum = rootNode.strategySum!;
  const rootOrig = origIdxByPlayer[input.rootPlayer];
  for (let h = 0; h < rootOrig.length; h++) {
    const srcOff = h * rootNumA;
    const dstOff = rootOrig[h] * rootNumA;
    let s = 0;
    for (let a = 0; a < rootNumA; a++) s += rootSum[srcOff + a];
    if (s > 1e-12) {
      const inv = 1 / s;
      for (let a = 0; a < rootNumA; a++) {
        rootProbs[dstOff + a] = rootSum[srcOff + a] * inv;
      }
    }
  }

  return {
    rootActions: rootNode.actions,
    rootProbs,
    iterations,
    elapsedMs: Math.max(0, nowMs() - t0),
  };
}
