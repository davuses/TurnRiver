import type { CanonicalModuleId, PlacementQuestion } from './types';
import { REGISTRY_BY_ID } from './curriculumRegistry';

/**
 * Repaired skill-mapped Placement Diagnostic (SPEC_V2 REQ-PED-02).
 * - Each bypassable M1 module (F01..F06) has 2 explicit items.
 * - Passing ALL items for a module marks it 'suggested_skip' (still inspectable).
 * - Failing ANY item for a module routes directly to that module.
 * - R01-intro and S02..S12 are NEVER auto-bypassed.
 */
export const PLACEMENT_QUESTIONS: readonly PlacementQuestion[] = [
  // F01
  {
    id: 'pl-f01-1',
    targetModuleId: 'F01',
    prompt: {
      en: 'In No-Limit Texas Hold’em, how are the two ways a player can win a pot?',
      'zh-CN': '在无限注德州扑克中，赢得底池的两种方式是什么？',
    },
    options: [
      { id: 'a', label: { en: 'Having the best 5-card hand at showdown, or being the last remaining player after everyone else folds', 'zh-CN': '摊牌时拥有最强 5 张牌，或让其他所有对手弃牌成为唯一留存玩家' } },
      { id: 'b', label: { en: 'Only by reaching the river and showing a pair or better', 'zh-CN': '只能打到河牌并亮出至少一对' } },
      { id: 'c', label: { en: 'By holding the highest-ranking suit (Spades beat Hearts)', 'zh-CN': '拿到最大花色（黑桃大于红桃）' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'You win either by forcing all opponents to fold (no cards shown) or by making the best 5-card hand at showdown. Suits are strictly equal.',
      'zh-CN': '赢池只有两种途径：迫使所有对手弃牌，或在摊牌时凑出最强 5 张牌。四种花色完全平等。',
    },
  },
  {
    id: 'pl-f01-2',
    targetModuleId: 'F01',
    prompt: {
      en: 'Which cards are visible to every player at the table by the River?',
      'zh-CN': '到河牌圈时，哪些牌是对牌桌所有玩家公开可见的？',
    },
    options: [
      { id: 'a', label: { en: 'The 5 community cards on the board', 'zh-CN': '牌桌中央的 5 张公共牌' } },
      { id: 'b', label: { en: 'All players’ hole cards before betting finishes', 'zh-CN': '下注结束前所有玩家的底牌' } },
      { id: 'c', label: { en: 'The top 3 cards remaining in the undealt deck', 'zh-CN': '牌堆里尚未发出的前 3 张牌' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Community cards (Flop 3 + Turn 1 + River 1) are public; hole cards remain private until showdown.',
      'zh-CN': '公共牌（翻牌 3 + 转牌 1 + 河牌 1）是公开信息；底牌在摊牌前均保密。',
    },
  },
  // F02
  {
    id: 'pl-f02-1',
    targetModuleId: 'F02',
    prompt: {
      en: 'Which 5-card hand ranks higher in standard Texas Hold’em?',
      'zh-CN': '在标准德州扑克中，以下哪手 5 张牌型更大？',
    },
    options: [
      { id: 'a', label: { en: 'Flush (five cards of the same suit)', 'zh-CN': '同花（5 张同花色）' } },
      { id: 'b', label: { en: 'Straight (five consecutive ranks of mixed suits)', 'zh-CN': '顺子（5 张不同花色连续点数）' } },
      { id: 'c', label: { en: 'Three of a Kind', 'zh-CN': '三条' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'A Flush (5,108 five-card combos) is rarer and strictly beats a Straight (10,200 combos) and Three of a Kind.',
      'zh-CN': '同花（5,108 种 5 张组合）比顺子（10,200 种）和三条更稀有，因此牌力更高。',
    },
  },
  {
    id: 'pl-f02-2',
    targetModuleId: 'F02',
    prompt: {
      en: 'Is Q-K-A-2-3 a legal Straight in Texas Hold’em?',
      'zh-CN': 'Q-K-A-2-3 在德州扑克中是否构成合法顺子？',
    },
    options: [
      { id: 'a', label: { en: 'No — straights cannot wrap around; Ace plays high (T-J-Q-K-A) or low (A-2-3-4-5) only', 'zh-CN': '否——顺子不能首尾相连，A 只能作最大（T-J-Q-K-A）或最小（A-2-3-4-5）' } },
      { id: 'b', label: { en: 'Yes — Ace connects King and Two continuously', 'zh-CN': '是——A 可以同时连接 K 和 2' } },
      { id: 'c', label: { en: 'Only if all five cards are the same suit', 'zh-CN': '仅在五张牌同花色时成立' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'No wraparound straights exist in Hold’em. The lowest straight is A-2-3-4-5 (5-high wheel) and the highest is T-J-Q-K-A.',
      'zh-CN': '德州扑克不存在首尾相连的顺子。最小顺子是 A-2-3-4-5（5 高顺），最大顺子是 T-J-Q-K-A。',
    },
  },
  // F03
  {
    id: 'pl-f03-1',
    targetModuleId: 'F03',
    prompt: {
      en: 'Board is A♠ K♠ Q♠ J♠ T♠. Player A holds A♥ A♦ and Player B holds 2♣ 3♦. Who wins?',
      'zh-CN': '公共牌为 A♠ K♠ Q♠ J♠ T♠。玩家 A 拿 A♥ A♦，玩家 B 拿 2♣ 3♦。谁获胜？',
    },
    cards: {
      hero: ['Ah', 'Ad'],
      villain: ['2c', '3d'],
      board: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
    },
    options: [
      { id: 'a', label: { en: 'Split pot — both players play the 5-card Royal Flush on the board', 'zh-CN': '平分底池——双方都使用公牌上的 5 张皇家同花顺' } },
      { id: 'b', label: { en: 'Player A wins because pocket Aces beat 2-3', 'zh-CN': '玩家 A 胜，因为口袋 AA 大于 2-3' } },
      { id: 'c', label: { en: 'Player A wins with Three Aces plus a Royal Flush', 'zh-CN': '玩家 A 以三条 A 加皇家同花顺获胜' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'You may use 0, 1, or 2 hole cards. Here the board itself is the strongest possible 5-card hand, so both players tie.',
      'zh-CN': '你可以用 0、1 或 2 张底牌。此时 5 张公共牌本身就是最大牌型，双方完全平局分池。',
    },
  },
  {
    id: 'pl-f03-2',
    targetModuleId: 'F03',
    prompt: {
      en: 'Board is A♣ 9♠ 9♦ 4♥ 2♣. Hero holds A♠ K♥; Villain holds A♦ Q♣. Who wins?',
      'zh-CN': '公共牌为 A♣ 9♠ 9♦ 4♥ 2♣。Hero 拿 A♠ K♥，对手拿 A♦ Q♣。谁获胜？',
    },
    cards: {
      hero: ['As', 'Kh'],
      villain: ['Ad', 'Qc'],
      board: ['Ac', '9s', '9d', '4h', '2c'],
    },
    options: [
      { id: 'a', label: { en: 'Hero wins — both have Aces and Nines, and Hero’s King kicker beats Queen', 'zh-CN': 'Hero 胜——双方都是 A 和 9 两对，Hero 的 K 踢脚大于 Q' } },
      { id: 'b', label: { en: 'Split pot — both players made Two Pair (Aces and Nines)', 'zh-CN': '平分底池——双方都是 A 和 9 两对' } },
      { id: 'c', label: { en: 'Villain wins because Diamonds outrank Spades', 'zh-CN': '对手胜，因为方块大于黑桃' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Both make A-A-9-9, so the 5th card (kicker) decides: Hero’s K beats Villain’s Q.',
      'zh-CN': '双方两对完全相同（A-A-9-9），由第 5 张牌（踢脚）决胜：K 大于 Q。',
    },
  },
  // F04
  {
    id: 'pl-f04-1',
    targetModuleId: 'F04',
    prompt: {
      en: 'In a 6-handed game, who acts FIRST preflop and who acts FIRST postflop (assuming everyone stayed in)?',
      'zh-CN': '在 6 人桌中（假设无人弃牌），翻前谁第一个行动？翻后谁第一个行动？',
    },
    options: [
      { id: 'a', label: { en: 'UTG (left of BB) acts first preflop; SB (first live seat left of BTN) acts first postflop', 'zh-CN': '翻前 UTG（大盲左侧）先动；翻后 SB（按钮左侧首位未弃牌者）先动' } },
      { id: 'b', label: { en: 'BTN acts first on every street', 'zh-CN': '按钮位在每条街都第一个行动' } },
      { id: 'c', label: { en: 'SB acts first preflop; UTG acts first postflop', 'zh-CN': '翻前 SB 先动；翻后 UTG 先动' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Preflop begins left of the Big Blind (UTG). Postflop begins with the first remaining player clockwise left of the Button (SB if still in).',
      'zh-CN': '翻前从大盲左侧（UTG）开始行动；翻后从按钮位顺时针左侧第一位留存玩家（若 SB 在池中则为 SB）开始。',
    },
  },
  {
    id: 'pl-f04-2',
    targetModuleId: 'F04',
    prompt: {
      en: 'In Heads-Up (2-player) Hold’em, which blind does the Button post and when does the Button act?',
      'zh-CN': '在单挑（2 人）德州扑克中，按钮位下哪一个盲注？何时行动？',
    },
    options: [
      { id: 'a', label: { en: 'Button posts the Small Blind, acts FIRST preflop, and acts LAST postflop', 'zh-CN': '按钮位下小盲，翻前先行动，翻后最后行动' } },
      { id: 'b', label: { en: 'Button posts the Big Blind and acts first on every street', 'zh-CN': '按钮位下大盲，且每条街都先行动' } },
      { id: 'c', label: { en: 'Button posts no blind and acts last on every street', 'zh-CN': '按钮位不放盲注，每条街都最后行动' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Heads-Up uses the BTN=SB rule so the Button keeps last-to-act position on all three postflop streets.',
      'zh-CN': '单挑局适用“按钮=小盲”例外，确保按钮位在翻牌、转牌、河牌三条街都享有最后行动优势。',
    },
  },
  // F05
  {
    id: 'pl-f05-1',
    targetModuleId: 'F05',
    prompt: {
      en: 'What is the exact order of community card deals in a full hand that reaches Showdown?',
      'zh-CN': '一手打到摊牌的完整手牌中，公共牌的准确发牌顺序是什么？',
    },
    options: [
      { id: 'a', label: { en: 'Flop (3 cards) → Turn (1 card) → River (1 card)', 'zh-CN': '翻牌（3 张）→ 转牌（1 张）→ 河牌（1 张）' } },
      { id: 'b', label: { en: 'Turn (3 cards) → Flop (1 card) → River (1 card)', 'zh-CN': '转牌（3 张）→ 翻牌（1 张）→ 河牌（1 张）' } },
      { id: 'c', label: { en: 'Flop (2 cards) → Turn (2 cards) → River (1 card)', 'zh-CN': '翻牌（2 张）→ 转牌（2 张）→ 河牌（1 张）' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Preflop has 0 board cards, then Flop deals 3, Turn deals 1, and River deals 1 (total 5).',
      'zh-CN': '翻前 0 张公共牌，随后翻牌发 3 张、转牌发 1 张、河牌发 1 张，共 5 张。',
    },
  },
  {
    id: 'pl-f05-2',
    targetModuleId: 'F05',
    prompt: {
      en: 'On the Flop, Seat A bets 2 BB and Seat B calls 2 BB (heads-up). What happens next?',
      'zh-CN': '单挑翻牌圈，A 下注 2 BB，B 跟注 2 BB。接下来会发生什么？',
    },
    options: [
      { id: 'a', label: { en: 'The Flop betting round closes and the Turn card is dealt', 'zh-CN': '翻牌圈下注轮结束，发出转牌' } },
      { id: 'b', label: { en: 'Seat A gets another turn to raise on the Flop', 'zh-CN': 'A 在翻牌圈获得再次加注的机会' } },
      { id: 'c', label: { en: 'Both players immediately flip their hole cards for Showdown', 'zh-CN': '双方立刻亮牌摊牌' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Once every active player has acted voluntarily and matched the current wager, the street closes and the next street is dealt.',
      'zh-CN': '当所有存活玩家都已自主行动并补齐当前最高下注额时，本街结束，进入下一街。',
    },
  },
  // F06
  {
    id: 'pl-f06-1',
    targetModuleId: 'F06',
    prompt: {
      en: 'Blinds are 0.5 / 1 BB. UTG raises to 3 BB, and CO wants to make a minimum legal re-raise (3-bet). What is the minimum raise-TO amount?',
      'zh-CN': '盲注为 0.5 / 1 BB。UTG 加注至 3 BB，CO 想做最小合法再加注，最小“加注至”是多少？',
    },
    options: [
      { id: 'a', label: { en: '5 BB (previous raise increment was +2 BB, so 3 + 2 = 5 BB)', 'zh-CN': '5 BB（前一次加注增量为 +2 BB，因此 3 + 2 = 5 BB）' } },
      { id: 'b', label: { en: '4 BB (just add 1 BB above 3 BB)', 'zh-CN': '4 BB（只需在 3 BB 上加 1 BB）' } },
      { id: 'c', label: { en: '6 BB (always double the previous total wager)', 'zh-CN': '6 BB（总是翻倍前一次总额）' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'From 1 BB to 3 BB is a +2 BB raise increment. The next minimum full raise adds at least that same increment: 3 + 2 = 5 BB.',
      'zh-CN': '从 1 BB 加注至 3 BB 的增量是 +2 BB，下一次最小完整加注至少再加同样的增量：3 + 2 = 5 BB。',
    },
  },
  {
    id: 'pl-f06-2',
    targetModuleId: 'F06',
    prompt: {
      en: 'Preflop, everyone folds to BTN who calls 1 BB, and SB completes to 1 BB. Action reaches BB (who posted 1 BB). Which actions are legal for BB?',
      'zh-CN': '翻前 BTN 平跟 1 BB，SB 补齐到 1 BB，轮到已下 1 BB 的大盲 BB。BB 有哪些合法动作？',
    },
    options: [
      { id: 'a', label: { en: 'Check (free) or Raise to at least 2 BB (BB Option)', 'zh-CN': '免费过牌（Check）或至少加注至 2 BB（大盲过牌/加注权）' } },
      { id: 'b', label: { en: 'No action — the Flop is dealt automatically because everyone matched 1 BB', 'zh-CN': '无行动权——所有人都匹配 1 BB 后自动发翻牌' } },
      { id: 'c', label: { en: 'Call 1 BB again or Fold', 'zh-CN': '必须再跟注 1 BB 或弃牌' } },
    ],
    expectedOptionId: 'a',
    explanation: {
      en: 'Because the Big Blind was a forced post (not a voluntary action), BB keeps the option to check for free or raise to at least 2 BB.',
      'zh-CN': '大盲注是强制下注而非自主行动，因此 BB 仍拥有免费过牌或至少加注至 2 BB 的权利。',
    },
  },
];

export interface PlacementEvaluation {
  suggestedSkipModules: CanonicalModuleId[];
  routedModules: CanonicalModuleId[];
  firstRecommendedModule: CanonicalModuleId;
  perModuleScore: Partial<Record<CanonicalModuleId, { correct: number; total: number }>>;
}

/**
 * Evaluates placement diagnostic answers strictly per SPEC_V2 REQ-PED-02:
 * - Never auto-bypasses R01-intro or non-bypassable modules.
 * - Requires 100% on a module's placement items to suggest skipping it.
 */
export function evaluatePlacementDiagnostic(
  answers: Record<string, string>
): PlacementEvaluation {
  const perModuleScore: Partial<Record<CanonicalModuleId, { correct: number; total: number }>> = {};

  for (const q of PLACEMENT_QUESTIONS) {
    const entry = perModuleScore[q.targetModuleId] ?? { correct: 0, total: 0 };
    entry.total += 1;
    if (answers[q.id] === q.expectedOptionId) {
      entry.correct += 1;
    }
    perModuleScore[q.targetModuleId] = entry;
  }

  const suggestedSkipModules: CanonicalModuleId[] = [];
  const routedModules: CanonicalModuleId[] = [];

  for (const [modId, score] of Object.entries(perModuleScore) as Array<
    [CanonicalModuleId, { correct: number; total: number }]
  >) {
    const reg = REGISTRY_BY_ID[modId];
    if (reg?.bypassableByPlacement && score.total > 0 && score.correct === score.total) {
      suggestedSkipModules.push(modId);
    } else {
      routedModules.push(modId);
    }
  }

  // R01-intro is always recommended first if not completed, otherwise first routed module or F01
  const firstRecommendedModule: CanonicalModuleId =
    routedModules.length > 0 ? routedModules[0] : 'F01';

  return {
    suggestedSkipModules,
    routedModules,
    firstRecommendedModule,
    perModuleScore,
  };
}
