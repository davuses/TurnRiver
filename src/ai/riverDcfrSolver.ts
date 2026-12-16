import { evaluateSevenScoreFast, type WeightedCombo } from '../domain/equity';
import type { CardCode } from '../domain/cards';

export interface RiverSubgameInput {
  readonly boardCodes: readonly [CardCode, CardCode, CardCode, CardCode, CardCode];
  readonly potBb: number;
  readonly effectiveStackBb: number;
  /** If > 0, the root player is facing an existing river bet of `facingBetBb`. */
  readonly facingBetBb: number;
  /**
   * When true and `facingBetBb > 0`, constructs the DCFR tree starting at the opponent's
   * pre-bet decision (`check` vs `bet facingBetBb`) using start-of-river ranges, then
   * returns `rootPlayer`'s equilibrium strategy at the child node facing `facingBetBb`.
   */
  readonly solveFromPreBetRoot?: boolean;
  /** 0 = OOP acts first at root, 1 = IP acts first at root (e.g., OOP already checked or OOP bet and IP faces it). */
  readonly rootPlayer: 0 | 1;
  readonly oopRange: readonly WeightedCombo[];
  readonly ipRange: readonly WeightedCombo[];
  /** Bet fractions of pot for initial bet (default [0.5, 1.0]). */
  readonly betFractions?: readonly number[];
  /** Raise multiplier on facing bet (default 2.5). */
  readonly raiseMult?: number;
  /** Maximum DCFR iterations (default 140). */
  readonly maxIterations?: number;
  /** Hard compute budget in ms (default 120). */
  readonly timeBudgetMs?: number;
}

export type RiverNodeActionKind = 'fold' | 'check' | 'call' | 'bet';

export interface RiverTreeAction {
  readonly kind: RiverNodeActionKind;
  readonly amountBb: number; // incremental chips added by acting player on this action
  readonly label: string;
}

export interface RiverSolvedStrategy {
  readonly rootActions: readonly RiverTreeAction[];
  /** Average strategy probabilities for each combo in rootPlayer's range: [comboIdx * numActions + actIdx]. */
  readonly rootProbs: Float32Array;
  readonly rootCombos: readonly WeightedCombo[];
  readonly iterations: number;
  readonly exploitabilityBb: number;
  readonly exploitabilityPctPot: number;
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
  readonly actions: readonly RiverTreeAction[];
  readonly children: readonly number[];
  // DCFR storage (only for non-terminal nodes): [comboIdx * numActions + a]
  regretSum?: Float32Array;
  strategySum?: Float32Array;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function roundBb(v: number): number {
  return Math.round(v * 100) / 100;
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

function buildRiverGameTree(input: RiverSubgameInput): {
  nodes: TreeNode[];
  queryNodeId: number;
} {
  const nodes: TreeNode[] = [];
  const pot0 = Math.max(0.5, input.potBb);
  const stack = Math.max(0, input.effectiveStackBb);
  const facing = Math.max(0, Math.min(stack, input.facingBetBb));
  const betFractions = input.betFractions ?? [0.5, 1.0];
  const raiseMult = input.raiseMult ?? 2.5;
  const maxRaises = 2;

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
    const actions: RiverTreeAction[] = [];
    const children: number[] = [];
    const node: TreeNode = {
      id,
      terminal: false,
      player,
      pot,
      invest0,
      invest1,
      actions,
      children,
    };
    nodes.push(node);

    const opp: 0 | 1 = player === 0 ? 1 : 0;
    const myInvest = player === 0 ? invest0 : invest1;
    const remStack = Math.max(0, roundBb(stack - myInvest));

    if (toCall > 1e-6) {
      // Fold
      actions.push({ kind: 'fold', amountBb: 0, label: 'fold' });
      children.push(allocTerminal('fold', pot, invest0, invest1, player));

      // Call -> showdown
      const callAmt = Math.min(remStack, toCall);
      const nextI0 = player === 0 ? invest0 + callAmt : invest0;
      const nextI1 = player === 1 ? invest1 + callAmt : invest1;
      actions.push({ kind: 'call', amountBb: callAmt, label: 'call' });
      children.push(allocTerminal('showdown', pot + callAmt, nextI0, nextI1));

      // Raise (if chips remain and under raise cap)
      const oppInvest = opp === 0 ? invest0 : invest1;
      const oppRem = Math.max(0, roundBb(stack - oppInvest));
      if (raiseDepth < maxRaises && remStack > callAmt + 0.5 && oppRem > 0.5) {
        const maxExtra = Math.min(remStack - callAmt, oppRem);
        const minRaiseExtra = Math.min(maxExtra, Math.max(toCall, 1));
        const rawRaiseExtra = Math.min(maxExtra, toCall * (raiseMult - 1) + pot * 0.35);
        const rawRaiseList =
          rawRaiseExtra >= maxExtra * 0.72
            ? [maxExtra]
            : maxExtra <= pot * 3.0
              ? [rawRaiseExtra, maxExtra]
              : [rawRaiseExtra];
        const raiseSizes = dedupeBetSizes(rawRaiseList, minRaiseExtra, maxExtra);
        for (const extra of raiseSizes) {
          const totalAdd = roundBb(callAmt + extra);
          const rI0 = player === 0 ? invest0 + totalAdd : invest0;
          const rI1 = player === 1 ? invest1 + totalAdd : invest1;
          actions.push({
            kind: 'bet',
            amountBb: totalAdd,
            label: extra >= maxExtra - 0.1 ? 'allin' : `raise_${roundBb(totalAdd)}`,
          });
          children.push(
            buildNode(opp, pot + totalAdd, rI0, rI1, extra, raiseDepth + 1, 0, false)
          );
        }
      }
    } else {
      // Check
      actions.push({ kind: 'check', amountBb: 0, label: 'check' });
      if (canCheckToShowdown || checksInRow >= 1) {
        children.push(allocTerminal('showdown', pot, invest0, invest1));
      } else {
        children.push(buildNode(opp, pot, invest0, invest1, 0, raiseDepth, checksInRow + 1, true));
      }

      // Bet
      const oppInvest = opp === 0 ? invest0 : invest1;
      const oppRem = Math.max(0, roundBb(stack - oppInvest));
      const maxBet = Math.min(remStack, oppRem);
      if (maxBet >= 0.5) {
        const minBet = Math.min(maxBet, 1);
        const rawBets = betFractions.map((f) => pot * f);
        if (maxBet <= pot * 1.65) rawBets.push(maxBet);
        const sizes = dedupeBetSizes(rawBets, minBet, maxBet);
        for (const b of sizes) {
          const bI0 = player === 0 ? invest0 + b : invest0;
          const bI1 = player === 1 ? invest1 + b : invest1;
          actions.push({
            kind: 'bet',
            amountBb: b,
            label: b >= maxBet - 0.1 ? 'allin' : `bet_${roundBb(b)}`,
          });
          children.push(buildNode(opp, pot + b, bI0, bI1, b, raiseDepth + 1, 0, false));
        }
      }
    }

    return id;
  };

  let targetQueryNodeId = 0;

  if (facing > 1e-6 && input.solveFromPreBetRoot && pot0 - facing > 0.5) {
    // Safe subgame solving: start at opponent's decision BEFORE they bet `facing` into `potBefore`,
    // giving opponent Check vs Bet(facing), then extract Hero's equilibrium response at the Bet child!
    const oppPlayer: 0 | 1 = input.rootPlayer === 0 ? 1 : 0;
    const potBefore = roundBb(pot0 - facing);
    const preNodeId = nodes.length;
    const preActions: RiverTreeAction[] = [];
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

    // Branch 0: opponent checks (if oppPlayer === 1 IP, check goes straight to showdown; if OOP, Hero gets check/bet!)
    preActions.push({ kind: 'check', amountBb: 0, label: 'check' });
    if (oppPlayer === 1) {
      preChildren.push(allocTerminal('showdown', potBefore, 0, 0));
    } else {
      preChildren.push(buildNode(input.rootPlayer, potBefore, 0, 0, 0, 0, 1, true));
    }

    // If opponent overbet (> 85% pot), include an intermediate 50% pot value size so DCFR
    // naturally polarizes the overbet branch instead of stuffing medium pairs/extra air into it!
    const medBet = roundBb(potBefore * 0.5);
    if (facing > potBefore * 0.85 && medBet >= 1 && facing - medBet >= 2) {
      const mI0 = oppPlayer === 0 ? medBet : 0;
      const mI1 = oppPlayer === 1 ? medBet : 0;
      preActions.push({ kind: 'bet', amountBb: medBet, label: `bet_${medBet}` });
      preChildren.push(
        buildNode(input.rootPlayer, potBefore + medBet, mI0, mI1, medBet, 1, 0, false)
      );
    }

    // Target branch: opponent bets `facing` -> Hero faces `facing`!
    const bI0 = oppPlayer === 0 ? facing : 0;
    const bI1 = oppPlayer === 1 ? facing : 0;
    preActions.push({ kind: 'bet', amountBb: facing, label: `bet_${facing}` });
    targetQueryNodeId = buildNode(
      input.rootPlayer,
      pot0,
      bI0,
      bI1,
      facing,
      1,
      0,
      false
    );
    preChildren.push(targetQueryNodeId);
  } else if (facing > 1e-6) {
    // Root player faces an existing bet/raise of `facing` already in pot0 from opponent.
    buildNode(input.rootPlayer, pot0, 0, 0, facing, 1, 0, false);
  } else {
    // Root player acts first with no bet facing: if rootPlayer === 1 (IP after OOP checked),
    // checking immediately ends the hand at showdown.
    const canCheckToShowdown = input.rootPlayer === 1;
    buildNode(input.rootPlayer, pot0, 0, 0, 0, 0, 0, canCheckToShowdown);
  }

  return { nodes, queryNodeId: targetQueryNodeId };
}

/**
 * Solves a 2-player Heads-Up Texas Hold'em river subgame using vectorized
 * Discounted CFR (DCFR: alpha=1.5, beta=0, gamma=2) with exact card removal
 * and exact 7-card bitmask showdown evaluation.
 *
 * Also computes exact Best-Response Exploitability (% of pot) for the returned
 * average strategy.
 */
export function solveRiverSubgameDCFR(input: RiverSubgameInput): RiverSolvedStrategy {
  const t0 = nowMs();
  const maxIter = input.maxIterations ?? 140;
  const timeBudgetMs = input.timeBudgetMs ?? 120;
  const [b0, b1, b2, b3, b4] = input.boardCodes;

  const n0 = input.oopRange.length;
  const n1 = input.ipRange.length;

  const { nodes, queryNodeId } = buildRiverGameTree(input);
  const queryNode = nodes[queryNodeId];
  const rootCombos = input.rootPlayer === 0 ? input.oopRange : input.ipRange;

  if (n0 === 0 || n1 === 0 || queryNode.actions.length <= 1) {
    const probs = new Float32Array(rootCombos.length * Math.max(1, queryNode.actions.length));
    probs.fill(1 / Math.max(1, queryNode.actions.length));
    return {
      rootActions: queryNode.actions,
      rootProbs: probs,
      rootCombos,
      iterations: 0,
      exploitabilityBb: 0,
      exploitabilityPctPot: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  // Precompute 7-card hand ranks once
  const score0 = new Int32Array(n0);
  const c0a = new Uint8Array(n0);
  const c0b = new Uint8Array(n0);
  const initW0 = new Float32Array(n0);
  let sumW0 = 0;
  for (let i = 0; i < n0; i++) {
    const [a, b] = input.oopRange[i].cards;
    c0a[i] = a;
    c0b[i] = b;
    score0[i] = evaluateSevenScoreFast(a, b, b0, b1, b2, b3, b4);
    const w = Math.max(0, input.oopRange[i].weight);
    initW0[i] = w;
    sumW0 += w;
  }

  const score1 = new Int32Array(n1);
  const c1a = new Uint8Array(n1);
  const c1b = new Uint8Array(n1);
  const initW1 = new Float32Array(n1);
  let sumW1 = 0;
  for (let j = 0; j < n1; j++) {
    const [a, b] = input.ipRange[j].cards;
    c1a[j] = a;
    c1b[j] = b;
    score1[j] = evaluateSevenScoreFast(a, b, b0, b1, b2, b3, b4);
    const w = Math.max(0, input.ipRange[j].weight);
    initW1[j] = w;
    sumW1 += w;
  }

  // Normalize initial reaches
  const norm0 = sumW0 > 0 ? 1 / sumW0 : 1 / n0;
  const norm1 = sumW1 > 0 ? 1 / sumW1 : 1 / n1;
  for (let i = 0; i < n0; i++) initW0[i] *= norm0;
  for (let j = 0; j < n1; j++) initW1[j] *= norm1;

  // Precompute pairwise card-removal & showdown matrices:
  // valid[i * n1 + j] = 1 iff disjoint, else 0
  // sdSign[i * n1 + j] = +1 if P0 wins, -1 if P1 wins, 0 if tie or invalid
  const valid = new Uint8Array(n0 * n1);
  const sdSign = new Int8Array(n0 * n1);
  let totalValidWeight = 0;
  for (let i = 0; i < n0; i++) {
    const a0 = c0a[i];
    const b0c = c0b[i];
    const s0 = score0[i];
    const rowOff = i * n1;
    for (let j = 0; j < n1; j++) {
      const a1 = c1a[j];
      const b1c = c1b[j];
      if (a0 === a1 || a0 === b1c || b0c === a1 || b0c === b1c) {
        continue;
      }
      valid[rowOff + j] = 1;
      totalValidWeight += initW0[i] * initW1[j];
      const s1 = score1[j];
      sdSign[rowOff + j] = s0 > s1 ? 1 : s0 < s1 ? -1 : 0;
    }
  }

  if (totalValidWeight <= 1e-12) {
    const probs = new Float32Array(rootCombos.length * queryNode.actions.length);
    probs.fill(1 / queryNode.actions.length);
    return {
      rootActions: queryNode.actions,
      rootProbs: probs,
      rootCombos,
      iterations: 0,
      exploitabilityBb: 0,
      exploitabilityPctPot: 0,
      elapsedMs: Math.max(0, nowMs() - t0),
    };
  }

  // Allocate regret & strategy arrays for non-terminal nodes
  for (const node of nodes) {
    if (node.terminal) continue;
    const numH = node.player === 0 ? n0 : n1;
    const size = numH * node.actions.length;
    node.regretSum = new Float32Array(size);
    node.strategySum = new Float32Array(size);
  }

  // Compute current regret-matched strategy for a node into scratch buffer
  const getCurrentStrategy = (node: TreeNode, out: Float32Array): void => {
    const numH = node.player === 0 ? n0 : n1;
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
        for (let a = 0; a < numA; a++) {
          out[off + a] = invA;
        }
      }
    }
  };

  // Terminal counterfactual value vector for `traverser` (0 or 1), given opponent reach `oppReach`.
  // Zero-sum utility measured in BB net gain from start of subgame:
  //   - Fold by P0: P0 gets -invest0, P1 gets +(pot - invest1) = +(pot0 + invest0)
  //   - Showdown win by P0: P0 gets +(pot - invest0), P1 gets -invest1
  //   - Showdown tie: P0 gets (pot/2 - invest0), P1 gets (pot/2 - invest1)
  // Notice: u0 + u1 = pot0 (constant-sum = initial pot!), so best-response exploitability is exact:
  //   exploitability = (EV_BR0 + EV_BR1 - pot0) / 2!
  const evalTerminal = (
    node: TreeNode,
    traverser: 0 | 1,
    oppReach: Float32Array
  ): Float32Array => {
    if (traverser === 0) {
      const out = new Float32Array(n0);
      if (node.terminalKind === 'fold') {
        const payoff = node.folder === 0 ? -node.invest0 : node.pot - node.invest0;
        for (let i = 0; i < n0; i++) {
          const rowOff = i * n1;
          let oppSum = 0;
          for (let j = 0; j < n1; j++) {
            if (valid[rowOff + j]) oppSum += oppReach[j];
          }
          out[i] = payoff * oppSum;
        }
      } else {
        const winPay = node.pot - node.invest0;
        const losePay = -node.invest0;
        const tiePay = node.pot * 0.5 - node.invest0;
        for (let i = 0; i < n0; i++) {
          const rowOff = i * n1;
          let acc = 0;
          for (let j = 0; j < n1; j++) {
            if (!valid[rowOff + j]) continue;
            const r = oppReach[j];
            if (r === 0) continue;
            const s = sdSign[rowOff + j];
            acc += r * (s > 0 ? winPay : s < 0 ? losePay : tiePay);
          }
          out[i] = acc;
        }
      }
      return out;
    } else {
      const out = new Float32Array(n1);
      if (node.terminalKind === 'fold') {
        const payoff = node.folder === 1 ? -node.invest1 : node.pot - node.invest1;
        for (let j = 0; j < n1; j++) {
          let oppSum = 0;
          for (let i = 0; i < n0; i++) {
            if (valid[i * n1 + j]) oppSum += oppReach[i];
          }
          out[j] = payoff * oppSum;
        }
      } else {
        const winPay = node.pot - node.invest1;
        const losePay = -node.invest1;
        const tiePay = node.pot * 0.5 - node.invest1;
        for (let j = 0; j < n1; j++) {
          let acc = 0;
          for (let i = 0; i < n0; i++) {
            const idx = i * n1 + j;
            if (!valid[idx]) continue;
            const r = oppReach[i];
            if (r === 0) continue;
            const s = sdSign[idx];
            // P1 wins when sdSign < 0
            acc += r * (s < 0 ? winPay : s > 0 ? losePay : tiePay);
          }
          out[j] = acc;
        }
      }
      return out;
    }
  };

  // Recursive full-vectorized CFR traversal for one traverser at a time (alternating updates)
  const cfrTraverse = (
    nodeId: number,
    traverser: 0 | 1,
    reach0: Float32Array,
    reach1: Float32Array,
    iterWeight: number
  ): Float32Array => {
    const node = nodes[nodeId];
    if (node.terminal) {
      return evalTerminal(node, traverser, traverser === 0 ? reach1 : reach0);
    }

    const numA = node.actions.length;
    const acting = node.player;
    const numH = acting === 0 ? n0 : n1;
    const strat = new Float32Array(numH * numA);
    getCurrentStrategy(node, strat);

    if (acting === traverser) {
      const myReach = acting === 0 ? reach0 : reach1;
      const actionVals: Float32Array[] = new Array(numA);
      const nodeVal = new Float32Array(numH);

      for (let a = 0; a < numA; a++) {
        const nextMyReach = new Float32Array(numH);
        for (let h = 0; h < numH; h++) {
          nextMyReach[h] = myReach[h] * strat[h * numA + a];
        }
        const av =
          acting === 0
            ? cfrTraverse(node.children[a], traverser, nextMyReach, reach1, iterWeight)
            : cfrTraverse(node.children[a], traverser, reach0, nextMyReach, iterWeight);
        actionVals[a] = av;
        for (let h = 0; h < numH; h++) {
          nodeVal[h] += strat[h * numA + a] * av[h];
        }
      }

      // Update regrets & average strategy sum (DCFR linear/quadratic weighting)
      const reg = node.regretSum!;
      const sSum = node.strategySum!;
      for (let h = 0; h < numH; h++) {
        const off = h * numA;
        const nv = nodeVal[h];
        const rWeight = myReach[h] * iterWeight;
        for (let a = 0; a < numA; a++) {
          reg[off + a] += actionVals[a][h] - nv;
          sSum[off + a] += rWeight * strat[off + a];
        }
      }
      return nodeVal;
    } else {
      // Opponent node: propagate opponent reach weighted by opponent's current strategy
      const oppReach = acting === 0 ? reach0 : reach1;
      const travLen = traverser === 0 ? n0 : n1;
      const totalVal = new Float32Array(travLen);

      for (let a = 0; a < numA; a++) {
        const nextOppReach = new Float32Array(numH);
        for (let h = 0; h < numH; h++) {
          nextOppReach[h] = oppReach[h] * strat[h * numA + a];
        }
        const childVal =
          acting === 0
            ? cfrTraverse(node.children[a], traverser, nextOppReach, reach1, iterWeight)
            : cfrTraverse(node.children[a], traverser, reach0, nextOppReach, iterWeight);
        for (let h = 0; h < travLen; h++) {
          totalVal[h] += childVal[h];
        }
      }
      return totalVal;
    }
  };

  // Run DCFR iterations (alpha = 1.5, beta = 0, gamma = 2)
  let iterations = 0;
  for (let t = 1; t <= maxIter; t++) {
    if (t > 12 && (t & 3) === 0 && nowMs() - t0 >= timeBudgetMs) {
      break;
    }
    iterations = t;
    const tAlpha = Math.pow(t, 1.5);
    const posDiscount = tAlpha / (tAlpha + 1);
    const stratWeight = t * t; // gamma = 2

    cfrTraverse(0, 0, initW0, initW1, stratWeight);
    cfrTraverse(0, 1, initW0, initW1, stratWeight);

    // Discount regrets (DCFR: positive * posDiscount, negative * 0 => CFR+ floor at 0!)
    for (const node of nodes) {
      if (node.terminal) continue;
      const reg = node.regretSum!;
      for (let i = 0; i < reg.length; i++) {
        reg[i] = reg[i] > 0 ? reg[i] * posDiscount : 0;
      }
    }
  }

  // Extract normalized average strategy at every node
  const avgStrats: (Float32Array | null)[] = nodes.map((node) => {
    if (node.terminal) return null;
    const numH = node.player === 0 ? n0 : n1;
    const numA = node.actions.length;
    const sSum = node.strategySum!;
    const out = new Float32Array(numH * numA);
    const invA = 1 / numA;
    for (let h = 0; h < numH; h++) {
      const off = h * numA;
      let s = 0;
      for (let a = 0; a < numA; a++) s += sSum[off + a];
      if (s > 1e-12) {
        const inv = 1 / s;
        for (let a = 0; a < numA; a++) out[off + a] = sSum[off + a] * inv;
      } else {
        for (let a = 0; a < numA; a++) out[off + a] = invA;
      }
    }
    return out;
  });

  // Compute exact Best-Response value for each player against the other's average strategy
  const bestResponse = (
    nodeId: number,
    brPlayer: 0 | 1,
    oppReach: Float32Array
  ): Float32Array => {
    const node = nodes[nodeId];
    if (node.terminal) {
      return evalTerminal(node, brPlayer, oppReach);
    }
    const numA = node.actions.length;
    const acting = node.player;
    const numH = acting === 0 ? n0 : n1;

    if (acting === brPlayer) {
      let best: Float32Array | null = null;
      for (let a = 0; a < numA; a++) {
        const cv = bestResponse(node.children[a], brPlayer, oppReach);
        if (!best) {
          best = cv;
        } else {
          for (let h = 0; h < numH; h++) {
            if (cv[h] > best[h]) best[h] = cv[h];
          }
        }
      }
      return best ?? new Float32Array(numH);
    } else {
      const avg = avgStrats[nodeId]!;
      const brLen = brPlayer === 0 ? n0 : n1;
      const sum = new Float32Array(brLen);
      for (let a = 0; a < numA; a++) {
        const nextOpp = new Float32Array(numH);
        for (let h = 0; h < numH; h++) {
          nextOpp[h] = oppReach[h] * avg[h * numA + a];
        }
        const cv = bestResponse(node.children[a], brPlayer, nextOpp);
        for (let h = 0; h < brLen; h++) sum[h] += cv[h];
      }
      return sum;
    }
  };

  const brVec0 = bestResponse(0, 0, initW1);
  const brVec1 = bestResponse(0, 1, initW0);
  let brEv0 = 0;
  for (let i = 0; i < n0; i++) brEv0 += initW0[i] * brVec0[i];
  let brEv1 = 0;
  for (let j = 0; j < n1; j++) brEv1 += initW1[j] * brVec1[j];
  brEv0 /= totalValidWeight;
  brEv1 /= totalValidWeight;

  // Constant-sum game where u0 + u1 = rootPot => Nash exploitability = (brEv0 + brEv1 - rootPot) / 2
  const rootPot = Math.max(0.5, nodes[0].pot);
  const exploitabilityBb = Math.max(0, (brEv0 + brEv1 - rootPot) * 0.5);
  const exploitabilityPctPot = (exploitabilityBb / rootPot) * 100;

  return {
    rootActions: queryNode.actions,
    rootProbs: avgStrats[queryNodeId]!,
    rootCombos,
    iterations,
    exploitabilityBb: Math.round(exploitabilityBb * 10000) / 10000,
    exploitabilityPctPot: Math.round(exploitabilityPctPot * 1000) / 1000,
    elapsedMs: Math.max(0, nowMs() - t0),
  };
}
