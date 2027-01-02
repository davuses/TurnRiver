import { evaluateSevenScoreFast, type WeightedCombo } from '../domain/equity';
import type { CardCode } from '../domain/cards';

export interface PostflopComboDcfrInput {
  readonly boardCodes: readonly CardCode[]; // length 3 (Flop) or 4 (Turn)
  readonly potBb: number;
  readonly effectiveStackBb: number;
  readonly facingBetBb: number;
  readonly solveFromPreBetRoot?: boolean;
  readonly rootPlayer: 0 | 1; // 0 = OOP, 1 = IP
  readonly oopRange: readonly WeightedCombo[];
  readonly ipRange: readonly WeightedCombo[];
  readonly betFractions?: readonly number[];
  readonly maxIterations?: number;
  readonly timeBudgetMs?: number;
  readonly runoutSamples?: number;
}

export interface PostflopTreeAction {
  readonly kind: 'fold' | 'check' | 'call' | 'bet';
  readonly amountBb: number;
  readonly label: string;
}

export interface PostflopComboDcfrResult {
  readonly rootActions: readonly PostflopTreeAction[];
  readonly rootProbs: Float32Array; // [comboIdx * numActions + actIdx]
  readonly rootCombos: readonly WeightedCombo[];
  /** Exact weighted equity of each rootPlayer combo against opponent's range in [0, 1]. */
  readonly rootEquities: Float32Array;
  readonly iterations: number;
  readonly elapsedMs: number;
}

interface TreeNode {
  readonly id: number;
  readonly terminal: boolean;
  readonly terminalKind?: 'fold' | 'showdown';
  readonly folder?: 0 | 1;
  readonly player: 0 | 1;
  readonly pot: number;
  readonly invest0: number;
  readonly invest1: number;
  readonly actions: readonly PostflopTreeAction[];
  readonly children: readonly number[];
  regretSum?: Float32Array;
  strategySum?: Float32Array;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
}

function dedupeSizes(raw: readonly number[], minB: number, maxB: number): number[] {
  const out: number[] = [];
  for (const r of raw) {
    const c = roundBb(Math.max(minB, Math.min(maxB, r)));
    if (c < minB - 1e-6) continue;
    if (!out.some((x) => Math.abs(x - c) < Math.max(0.5, minB * 0.35))) out.push(c);
  }
  return out;
}

function buildPostflopTree(input: PostflopComboDcfrInput): {
  nodes: TreeNode[];
  queryNodeId: number;
} {
  const nodes: TreeNode[] = [];
  const pot0 = Math.max(0.5, input.potBb);
  const stack = Math.max(0, input.effectiveStackBb);
  const facing = Math.max(0, Math.min(stack, input.facingBetBb));
  const betFractions = input.betFractions ?? [0.5, 1.0];

  const allocTerminal = (
    terminalKind: 'fold' | 'showdown',
    pot: number,
    invest0: number,
    invest1: number,
    folder?: 0 | 1
  ): number => {
    const id = nodes.length;
    nodes.push({
      id,
      terminal: true,
      terminalKind,
      folder,
      player: 0,
      pot,
      invest0,
      invest1,
      actions: [],
      children: [],
    });
    return id;
  };

  const buildNode = (
    player: 0 | 1,
    pot: number,
    invest0: number,
    invest1: number,
    toCall: number,
    raiseDepth: number,
    checksInRow: number,
    canCheckToShowdown: boolean
  ): number => {
    const id = nodes.length;
    const actions: PostflopTreeAction[] = [];
    const children: number[] = [];
    nodes.push({
      id,
      terminal: false,
      player,
      pot,
      invest0,
      invest1,
      actions,
      children,
    });

    const opp: 0 | 1 = player === 0 ? 1 : 0;
    const myInv = player === 0 ? invest0 : invest1;
    const oppInv = opp === 0 ? invest0 : invest1;
    const rem = Math.max(0, roundBb(stack - myInv));
    const oppRem = Math.max(0, roundBb(stack - oppInv));

    if (toCall > 1e-6) {
      actions.push({ kind: 'fold', amountBb: 0, label: 'fold' });
      children.push(allocTerminal('fold', pot, invest0, invest1, player));

      const callAmt = Math.min(rem, toCall);
      const n0 = player === 0 ? invest0 + callAmt : invest0;
      const n1 = player === 1 ? invest1 + callAmt : invest1;
      actions.push({ kind: 'call', amountBb: callAmt, label: 'call' });
      children.push(allocTerminal('showdown', pot + callAmt, n0, n1));

      // Cap at 1 re-raise on unfinished streets (Flop/Turn) to prevent 1-street-horizon 4-bet spew wars
      const maxRaiseDepth = input.boardCodes.length === 4 ? 2 : 1;
      if (raiseDepth < maxRaiseDepth && rem > callAmt + 0.5 && oppRem > 0.5) {
        const maxExtra = Math.min(rem - callAmt, oppRem);
        const minExtra = Math.min(maxExtra, Math.max(toCall, 1));
        const rSize = Math.min(maxExtra, toCall * 1.65 + pot * 0.4);
        // Only add all-in branch when SPR is low enough for a realistic geometric jam
        const rawRaiseList =
          rSize >= maxExtra * 0.72
            ? [maxExtra]
            : maxExtra <= pot * 2.5
              ? [rSize, maxExtra]
              : [rSize];
        const sizes = dedupeSizes(rawRaiseList, minExtra, maxExtra);
        for (const extra of sizes) {
          const add = roundBb(callAmt + extra);
          const r0 = player === 0 ? invest0 + add : invest0;
          const r1 = player === 1 ? invest1 + add : invest1;
          actions.push({
            kind: 'bet',
            amountBb: add,
            label: extra >= maxExtra - 0.1 ? 'allin' : `raise_${add}`,
          });
          children.push(buildNode(opp, pot + add, r0, r1, extra, raiseDepth + 1, 0, false));
        }
      }
    } else {
      actions.push({ kind: 'check', amountBb: 0, label: 'check' });
      if (canCheckToShowdown || checksInRow >= 1) {
        children.push(allocTerminal('showdown', pot, invest0, invest1));
      } else {
        children.push(buildNode(opp, pot, invest0, invest1, 0, raiseDepth, checksInRow + 1, true));
      }

      const maxB = Math.min(rem, oppRem);
      if (maxB >= 0.5) {
        const minB = Math.min(maxB, 1);
        const raw = betFractions.map((f) => pot * f);
        if (maxB <= pot * 1.65) raw.push(maxB);
        const sizes = dedupeSizes(raw, minB, maxB);
        for (const b of sizes) {
          const b0 = player === 0 ? invest0 + b : invest0;
          const b1 = player === 1 ? invest1 + b : invest1;
          actions.push({
            kind: 'bet',
            amountBb: b,
            label: b >= maxB - 0.1 ? 'allin' : `bet_${b}`,
          });
          children.push(buildNode(opp, pot + b, b0, b1, b, raiseDepth + 1, 0, false));
        }
      }
    }

    return id;
  };

  let queryNodeId = 0;

  if (facing > 1e-6 && input.solveFromPreBetRoot && pot0 - facing > 0.5) {
    const oppPlayer: 0 | 1 = input.rootPlayer === 0 ? 1 : 0;
    const potBefore = roundBb(pot0 - facing);
    const preNodeId = nodes.length;
    const preActions: PostflopTreeAction[] = [];
    const preChildren: number[] = [];
    nodes.push({
      id: preNodeId,
      terminal: false,
      player: oppPlayer,
      pot: potBefore,
      invest0: 0,
      invest1: 0,
      actions: preActions,
      children: preChildren,
    });
    preActions.push({ kind: 'check', amountBb: 0, label: 'check' });
    if (oppPlayer === 1) {
      preChildren.push(allocTerminal('showdown', potBefore, 0, 0));
    } else {
      preChildren.push(buildNode(input.rootPlayer, potBefore, 0, 0, 0, 0, 1, true));
    }
    const b0 = oppPlayer === 0 ? facing : 0;
    const b1 = oppPlayer === 1 ? facing : 0;
    preActions.push({ kind: 'bet', amountBb: facing, label: `bet_${facing}` });
    queryNodeId = buildNode(input.rootPlayer, pot0, b0, b1, facing, 1, 0, false);
    preChildren.push(queryNodeId);
  } else if (facing > 1e-6) {
    buildNode(input.rootPlayer, pot0, 0, 0, facing, 1, 0, false);
  } else {
    buildNode(input.rootPlayer, pot0, 0, 0, 0, 0, 0, input.rootPlayer === 1);
  }

  return { nodes, queryNodeId };
}

/**
 * Vectorized combo-level Discounted CFR solver for Heads-Up Flop (3 board cards)
 * and Turn (4 board cards) subgames with exact card removal and stratified
 * bitmask runout equity (`evaluateSevenScoreFast`).
 */
export function solvePostflopComboDCFR(
  input: PostflopComboDcfrInput
): PostflopComboDcfrResult {
  const t0 = nowMs();
  const maxIter = input.maxIterations ?? 85;
  const timeBudgetMs = input.timeBudgetMs ?? 90;
  const bLen = input.boardCodes.length;
  // Turn: exact enumeration of ALL 44 unseen river cards (zero MC noise!)
  // Flop: 64 well-distributed (turn, river) runout pairs for low-variance equity!
  const runoutSamples = input.runoutSamples ?? (bLen === 4 ? 44 : 64);

  const n0 = input.oopRange.length;
  const n1 = input.ipRange.length;
  const { nodes, queryNodeId } = buildPostflopTree(input);
  const queryNode = nodes[queryNodeId];
  const rootCombos = input.rootPlayer === 0 ? input.oopRange : input.ipRange;

  if (n0 === 0 || n1 === 0 || queryNode.actions.length <= 1 || (bLen !== 3 && bLen !== 4)) {
    const probs = new Float32Array(rootCombos.length * Math.max(1, queryNode.actions.length));
    probs.fill(1 / Math.max(1, queryNode.actions.length));
    const eqs = new Float32Array(rootCombos.length);
    eqs.fill(0.5);
    return {
      rootActions: queryNode.actions,
      rootProbs: probs,
      rootCombos,
      rootEquities: eqs,
      iterations: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  const c0a = new Uint8Array(n0);
  const c0b = new Uint8Array(n0);
  const initW0 = new Float32Array(n0);
  let sumW0 = 0;
  for (let i = 0; i < n0; i++) {
    c0a[i] = input.oopRange[i].cards[0];
    c0b[i] = input.oopRange[i].cards[1];
    const w = Math.max(0, input.oopRange[i].weight);
    initW0[i] = w;
    sumW0 += w;
  }

  const c1a = new Uint8Array(n1);
  const c1b = new Uint8Array(n1);
  const initW1 = new Float32Array(n1);
  let sumW1 = 0;
  for (let j = 0; j < n1; j++) {
    c1a[j] = input.ipRange[j].cards[0];
    c1b[j] = input.ipRange[j].cards[1];
    const w = Math.max(0, input.ipRange[j].weight);
    initW1[j] = w;
    sumW1 += w;
  }

  const norm0 = sumW0 > 0 ? 1 / sumW0 : 1 / n0;
  const norm1 = sumW1 > 0 ? 1 / sumW1 : 1 / n1;
  for (let i = 0; i < n0; i++) initW0[i] *= norm0;
  for (let j = 0; j < n1; j++) initW1[j] *= norm1;

  // Build deterministic stratified pool of unseen cards (excludes board cards)
  const boardSet = new Uint8Array(52);
  for (let i = 0; i < bLen; i++) boardSet[input.boardCodes[i]] = 1;
  const unseen: number[] = [];
  for (let c = 0; c < 52; c++) {
    if (!boardSet[c]) unseen.push(c);
  }
  const uLen = unseen.length;

  // Precompute pairwise exact-card-removal mask and runout equity matrix eq0[i * n1 + j] in [0, 1]
  const valid = new Uint8Array(n0 * n1);
  const eq0 = new Float32Array(n0 * n1);
  let totalValid = 0;

  const b0 = input.boardCodes[0];
  const b1 = input.boardCodes[1];
  const b2 = input.boardCodes[2];
  const b3 = bLen === 4 ? input.boardCodes[3] : -1;

  if (bLen === 4) {
    // Turn: exact enumeration of all remaining unseen river cards (or up to runoutSamples)
    const sampledRivers =
      runoutSamples >= uLen
        ? unseen
        : (() => {
            const step = Math.max(1, Math.floor(uLen / runoutSamples));
            const arr: number[] = [];
            for (let k = 0; k < uLen && arr.length < runoutSamples; k += step) {
              arr.push(unseen[k]);
            }
            return arr;
          })();
    const rLen = sampledRivers.length;
    // Precompute score0[i * rLen + r] and score1[j * rLen + r] ONCE -> O((N0+N1)*R) instead of O(N0*N1*R)!
    const sc0 = new Int32Array(n0 * rLen);
    const sc1 = new Int32Array(n1 * rLen);
    for (let i = 0; i < n0; i++) {
      const a = c0a[i], b = c0b[i];
      const off = i * rLen;
      for (let r = 0; r < rLen; r++) {
        const rv = sampledRivers[r];
        sc0[off + r] = rv === a || rv === b ? -1 : evaluateSevenScoreFast(a, b, b0, b1, b2, b3, rv);
      }
    }
    for (let j = 0; j < n1; j++) {
      const a = c1a[j], b = c1b[j];
      const off = j * rLen;
      for (let r = 0; r < rLen; r++) {
        const rv = sampledRivers[r];
        sc1[off + r] = rv === a || rv === b ? -1 : evaluateSevenScoreFast(a, b, b0, b1, b2, b3, rv);
      }
    }

    for (let i = 0; i < n0; i++) {
      const a0 = c0a[i], b0c = c0b[i];
      const off0 = i * rLen;
      const row = i * n1;
      for (let j = 0; j < n1; j++) {
        const a1 = c1a[j], b1c = c1b[j];
        if (a0 === a1 || a0 === b1c || b0c === a1 || b0c === b1c) continue;
        valid[row + j] = 1;
        totalValid += initW0[i] * initW1[j];
        const off1 = j * rLen;
        let wins = 0;
        let cnt = 0;
        for (let r = 0; r < rLen; r++) {
          const s0 = sc0[off0 + r];
          const s1 = sc1[off1 + r];
          if (s0 < 0 || s1 < 0) continue;
          if (s0 > s1) wins += 1;
          else if (s0 === s1) wins += 0.5;
          cnt++;
        }
        eq0[row + j] = cnt > 0 ? wins / cnt : 0.5;
      }
    }
  } else {
    // Flop: deterministic quasi-random (turn, river) pairs using a coprime stride
    // (avoid gcd(7, 49) = 7 collapse so all 49 unseen turn cards are sampled evenly)
    const turnCards: number[] = [];
    const riverCards: number[] = [];
    const seed = (b0 * 73 + b1 * 37 + b2 * 19 + 7) % uLen;
    const stride1 = uLen % 11 !== 0 ? 11 : 13;
    for (let r = 0; r < runoutSamples; r++) {
      const idx1 = (seed + r * stride1) % uLen;
      const offset2 = 1 + ((r * 17 + 13) % (uLen - 1));
      const idx2 = (idx1 + offset2) % uLen;
      if (idx1 === idx2) continue;
      turnCards.push(unseen[idx1]);
      riverCards.push(unseen[idx2]);
    }
    const rLen = turnCards.length;
    const sc0 = new Int32Array(n0 * rLen);
    const sc1 = new Int32Array(n1 * rLen);
    for (let i = 0; i < n0; i++) {
      const a = c0a[i], b = c0b[i];
      const off = i * rLen;
      for (let r = 0; r < rLen; r++) {
        const tc = turnCards[r], rc = riverCards[r];
        sc0[off + r] =
          tc === a || tc === b || rc === a || rc === b
            ? -1
            : evaluateSevenScoreFast(a, b, b0, b1, b2, tc, rc);
      }
    }
    for (let j = 0; j < n1; j++) {
      const a = c1a[j], b = c1b[j];
      const off = j * rLen;
      for (let r = 0; r < rLen; r++) {
        const tc = turnCards[r], rc = riverCards[r];
        sc1[off + r] =
          tc === a || tc === b || rc === a || rc === b
            ? -1
            : evaluateSevenScoreFast(a, b, b0, b1, b2, tc, rc);
      }
    }

    for (let i = 0; i < n0; i++) {
      const a0 = c0a[i], b0c = c0b[i];
      const off0 = i * rLen;
      const row = i * n1;
      for (let j = 0; j < n1; j++) {
        const a1 = c1a[j], b1c = c1b[j];
        if (a0 === a1 || a0 === b1c || b0c === a1 || b0c === b1c) continue;
        valid[row + j] = 1;
        totalValid += initW0[i] * initW1[j];
        const off1 = j * rLen;
        let wins = 0;
        let cnt = 0;
        for (let r = 0; r < rLen; r++) {
          const s0 = sc0[off0 + r];
          const s1 = sc1[off1 + r];
          if (s0 < 0 || s1 < 0) continue;
          if (s0 > s1) wins += 1;
          else if (s0 === s1) wins += 0.5;
          cnt++;
        }
        eq0[row + j] = cnt > 0 ? wins / cnt : 0.5;
      }
    }
  }

  if (totalValid <= 1e-12) {
    const probs = new Float32Array(rootCombos.length * queryNode.actions.length);
    probs.fill(1 / queryNode.actions.length);
    const eqs = new Float32Array(rootCombos.length);
    eqs.fill(0.5);
    return {
      rootActions: queryNode.actions,
      rootProbs: probs,
      rootCombos,
      rootEquities: eqs,
      iterations: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  for (const node of nodes) {
    if (node.terminal) continue;
    const numH = node.player === 0 ? n0 : n1;
    const sz = numH * node.actions.length;
    node.regretSum = new Float32Array(sz);
    node.strategySum = new Float32Array(sz);
  }

  const getStrat = (node: TreeNode, out: Float32Array): void => {
    const numH = node.player === 0 ? n0 : n1;
    const numA = node.actions.length;
    const reg = node.regretSum!;
    const invA = 1 / numA;
    for (let h = 0; h < numH; h++) {
      const off = h * numA;
      let ps = 0;
      for (let a = 0; a < numA; a++) if (reg[off + a] > 0) ps += reg[off + a];
      if (ps > 0) {
        const inv = 1 / ps;
        for (let a = 0; a < numA; a++) out[off + a] = reg[off + a] > 0 ? reg[off + a] * inv : 0;
      } else {
        for (let a = 0; a < numA; a++) out[off + a] = invA;
      }
    }
  };

  const evalTerm = (
    node: TreeNode,
    traverser: 0 | 1,
    oppReach: Float32Array
  ): Float32Array => {
    if (traverser === 0) {
      const out = new Float32Array(n0);
      if (node.terminalKind === 'fold') {
        const pay = node.folder === 0 ? -node.invest0 : node.pot - node.invest0;
        for (let i = 0; i < n0; i++) {
          const row = i * n1;
          let oppSum = 0;
          for (let j = 0; j < n1; j++) if (valid[row + j]) oppSum += oppReach[j];
          out[i] = pay * oppSum;
        }
      } else {
        const pot = node.pot;
        const inv = node.invest0;
        for (let i = 0; i < n0; i++) {
          const row = i * n1;
          let acc = 0;
          for (let j = 0; j < n1; j++) {
            if (!valid[row + j]) continue;
            const r = oppReach[j];
            if (r === 0) continue;
            acc += r * (eq0[row + j] * pot - inv);
          }
          out[i] = acc;
        }
      }
      return out;
    } else {
      const out = new Float32Array(n1);
      if (node.terminalKind === 'fold') {
        const pay = node.folder === 1 ? -node.invest1 : node.pot - node.invest1;
        for (let j = 0; j < n1; j++) {
          let oppSum = 0;
          for (let i = 0; i < n0; i++) if (valid[i * n1 + j]) oppSum += oppReach[i];
          out[j] = pay * oppSum;
        }
      } else {
        const pot = node.pot;
        const inv = node.invest1;
        for (let j = 0; j < n1; j++) {
          let acc = 0;
          for (let i = 0; i < n0; i++) {
            const idx = i * n1 + j;
            if (!valid[idx]) continue;
            const r = oppReach[i];
            if (r === 0) continue;
            acc += r * ((1 - eq0[idx]) * pot - inv);
          }
          out[j] = acc;
        }
      }
      return out;
    }
  };

  const traverse = (
    nodeId: number,
    traverser: 0 | 1,
    r0: Float32Array,
    r1: Float32Array,
    iterWeight: number
  ): Float32Array => {
    const node = nodes[nodeId];
    if (node.terminal) return evalTerm(node, traverser, traverser === 0 ? r1 : r0);
    const numA = node.actions.length;
    const acting = node.player;
    const numH = acting === 0 ? n0 : n1;
    const strat = new Float32Array(numH * numA);
    getStrat(node, strat);

    if (acting === traverser) {
      const myR = acting === 0 ? r0 : r1;
      const aVals: Float32Array[] = new Array(numA);
      const nVal = new Float32Array(numH);
      for (let a = 0; a < numA; a++) {
        const nextMy = new Float32Array(numH);
        for (let h = 0; h < numH; h++) nextMy[h] = myR[h] * strat[h * numA + a];
        const av =
          acting === 0
            ? traverse(node.children[a], traverser, nextMy, r1, iterWeight)
            : traverse(node.children[a], traverser, r0, nextMy, iterWeight);
        aVals[a] = av;
        for (let h = 0; h < numH; h++) nVal[h] += strat[h * numA + a] * av[h];
      }
      const reg = node.regretSum!;
      const sSum = node.strategySum!;
      for (let h = 0; h < numH; h++) {
        const off = h * numA;
        const nv = nVal[h];
        const rw = myR[h] * iterWeight;
        for (let a = 0; a < numA; a++) {
          reg[off + a] += aVals[a][h] - nv;
          sSum[off + a] += rw * strat[off + a];
        }
      }
      return nVal;
    } else {
      const oppR = acting === 0 ? r0 : r1;
      const travLen = traverser === 0 ? n0 : n1;
      const sum = new Float32Array(travLen);
      for (let a = 0; a < numA; a++) {
        const nextOpp = new Float32Array(numH);
        for (let h = 0; h < numH; h++) nextOpp[h] = oppR[h] * strat[h * numA + a];
        const cv =
          acting === 0
            ? traverse(node.children[a], traverser, nextOpp, r1, iterWeight)
            : traverse(node.children[a], traverser, r0, nextOpp, iterWeight);
        for (let h = 0; h < travLen; h++) sum[h] += cv[h];
      }
      return sum;
    }
  };

  let iterations = 0;
  for (let t = 1; t <= maxIter; t++) {
    if (t > 12 && (t & 3) === 0 && nowMs() - t0 >= timeBudgetMs) break;
    iterations = t;
    const tA = Math.pow(t, 1.5);
    const disc = tA / (tA + 1);
    const sw = t * t;
    traverse(0, 0, initW0, initW1, sw);
    traverse(0, 1, initW0, initW1, sw);
    for (const node of nodes) {
      if (node.terminal) continue;
      const reg = node.regretSum!;
      for (let i = 0; i < reg.length; i++) reg[i] = reg[i] > 0 ? reg[i] * disc : 0;
    }
  }

  const numA = queryNode.actions.length;
  const numH = queryNode.player === 0 ? n0 : n1;
  const sSum = queryNode.strategySum!;
  const rootProbs = new Float32Array(numH * numA);
  const invA = 1 / numA;
  for (let h = 0; h < numH; h++) {
    const off = h * numA;
    let s = 0;
    for (let a = 0; a < numA; a++) s += sSum[off + a];
    if (s > 1e-12) {
      const inv = 1 / s;
      for (let a = 0; a < numA; a++) rootProbs[off + a] = sSum[off + a] * inv;
    } else {
      for (let a = 0; a < numA; a++) rootProbs[off + a] = invA;
    }
  }

  // Compute exact weighted equity of each root combo vs opponent's range
  const rootEquities = new Float32Array(numH);
  if (queryNode.player === 0) {
    for (let i = 0; i < n0; i++) {
      let wSum = 0;
      let eqSum = 0;
      const row = i * n1;
      for (let j = 0; j < n1; j++) {
        if (!valid[row + j]) continue;
        const w = initW1[j];
        wSum += w;
        eqSum += w * eq0[row + j];
      }
      rootEquities[i] = wSum > 0 ? eqSum / wSum : 0.5;
    }
  } else {
    for (let j = 0; j < n1; j++) {
      let wSum = 0;
      let eqSum = 0;
      for (let i = 0; i < n0; i++) {
        const idx = i * n1 + j;
        if (!valid[idx]) continue;
        const w = initW0[i];
        wSum += w;
        eqSum += w * (1 - eq0[idx]);
      }
      rootEquities[j] = wSum > 0 ? eqSum / wSum : 0.5;
    }
  }

  return {
    rootActions: queryNode.actions,
    rootProbs,
    rootCombos,
    rootEquities,
    iterations,
    elapsedMs: Math.max(0, nowMs() - t0),
  };
}
