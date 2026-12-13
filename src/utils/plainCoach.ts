import type { Locale } from '../i18n/translations';
import { evaluateHand, HandCategory } from '../poker/evaluator';
import type { Card } from '../poker/types';
import {
  getLegalActions,
  type HeroStreetAudit,
  type PokerTableState,
} from '../poker/tableEngine';

export function formatHandCategoryPlain(category: HandCategory, locale: Locale): string {
  const isZh = locale === 'zh-CN';
  switch (category) {
    case HandCategory.StraightFlush:
      return isZh ? '同花顺' : 'Straight Flush';
    case HandCategory.FourOfAKind:
      return isZh ? '四条' : 'Four of a Kind';
    case HandCategory.FullHouse:
      return isZh ? '葫芦' : 'Full House';
    case HandCategory.Flush:
      return isZh ? '同花' : 'Flush';
    case HandCategory.Straight:
      return isZh ? '顺子' : 'Straight';
    case HandCategory.ThreeOfAKind:
      return isZh ? '三条' : 'Three of a Kind';
    case HandCategory.TwoPair:
      return isZh ? '两对' : 'Two Pair';
    case HandCategory.OnePair:
      return isZh ? '一对' : 'One Pair';
    default:
      return isZh ? '高牌' : 'High Card';
  }
}

export function getLiveHandStrengthLabel(
  hole: [Card, Card] | null,
  board: Card[],
  locale: Locale
): string | null {
  if (!hole) return null;
  const isZh = locale === 'zh-CN';
  if (board.length === 0) {
    if (hole[0].rank === hole[1].rank) {
      return isZh ? '口袋对子' : 'Pocket Pair';
    }
    if (hole[0].suit === hole[1].suit) {
      return isZh ? '同花起手' : 'Suited Cards';
    }
    return isZh ? '两张高牌' : 'Two Cards';
  }
  const evaluated = evaluateHand([...hole, ...board]);
  return formatHandCategoryPlain(evaluated.category, locale);
}

/**
 * Friendly 1-sentence Coach Hint for the active turn in plain everyday language.
 */
export function buildPlainCoachHint(
  state: PokerTableState,
  seatIndex: number,
  locale: Locale
): string {
  const isZh = locale === 'zh-CN';
  const seat = state.seats[seatIndex];
  if (!seat || !seat.cards) {
    return isZh ? '先看清桌面局势，再决定动作。' : 'Take a breath and check the pot size first.';
  }

  const legal = getLegalActions(state, seatIndex);
  const [c1, c2] = seat.cards;
  const highRanks = new Set(['A', 'K', 'Q', 'J', 'T']);
  const isPair = c1.rank === c2.rank;
  const isSuited = c1.suit === c2.suit;
  const bothHigh = highRanks.has(c1.rank) && highRanks.has(c2.rank);
  const oneHigh = highRanks.has(c1.rank) || highRanks.has(c2.rank);

  if (state.board.length === 0) {
    if (isPair && highRanks.has(c1.rank)) {
      return isZh
        ? '你拿到了顶级大对子！大胆加注，把底池做大。'
        : 'You have a premium pocket pair. Raising builds a big pot while you are ahead.';
    }
    if (bothHigh || isPair) {
      return legal.canCheck
        ? isZh
          ? '手牌质量很不错，主动下注或加注能掌握主动权。'
          : 'Strong starting hand. Raising here puts pressure on weaker hands.'
        : isZh
        ? '起手牌很有竞争力，跟注看翻牌或小幅加注都是好选择。'
        : 'Very playable hand. Calling to see the flop or raising both work nicely.';
    }
    if (legal.canCheck) {
      return isZh
        ? '现在过牌完全免费，先白看三张翻牌再说！'
        : 'Checking is free right now. Take a free look at the flop.';
    }
    if (isSuited && oneHigh && legal.callAmountBb <= 3) {
      return isZh
        ? '同花带高牌且补注很便宜，可以跟注看看翻牌有没有击中。'
        : 'Suited high card for a small price. Worth calling to see if the flop connects.';
    }
    return isZh
      ? '这手起手牌偏弱。果断弃牌省下筹码，等下一手好牌更划算。'
      : 'This starting hand is fairly weak. Folding saves chips for a much better spot.';
  }

  const evalNow = evaluateHand([...seat.cards, ...state.board]);
  if (evalNow.category >= HandCategory.TwoPair) {
    return isZh
      ? `你已经做成${formatHandCategoryPlain(evalNow.category, locale)}！这是很强的牌，放心下注或加注赢更多筹码。`
      : `You made ${formatHandCategoryPlain(evalNow.category, locale)}! That is a strong hand, so betting or raising gets more chips in the pot.`;
  }

  if (evalNow.category === HandCategory.OnePair) {
    if (legal.canCheck) {
      return isZh
        ? '你有一对，牌力不错。下个中等注拿价值，或过牌控制底池都很稳妥。'
        : 'You have a pair. A modest bet can get paid by worse hands, or a check keeps the pot calm.';
    }
    if (legal.callAmountBb <= state.potBb * 0.6) {
      return isZh
        ? '价格很划算，拿着一对值得跟注继续看牌。'
        : 'The price to call is reasonable for a pair. Staying in makes sense here.';
    }
    return isZh
      ? '对手下了重注，你的对子要小心。如果不确定自己领先，弃牌也是明智的。'
      : 'That is a hefty bet against just one pair. Folding is totally fine if you feel beat.';
  }

  // Check for a 4-card flush draw on flop/turn
  if (state.board.length < 5) {
    const suitCounts: Record<string, number> = {};
    for (const c of [...seat.cards, ...state.board]) {
      suitCounts[c.suit] = (suitCounts[c.suit] ?? 0) + 1;
    }
    if (Object.values(suitCounts).some((n) => n === 4)) {
      return legal.canCheck
        ? isZh
          ? '你差一张就成同花！免费过牌看下一张，或者小注半诈唬都不错。'
          : 'You are one card away from a flush. Check for a free card or try a small bet.'
        : legal.callAmountBb <= state.potBb * 0.45
        ? isZh
          ? '你差一张成同花，跟注价格便宜，值得追下一张牌。'
          : 'You are chasing a flush at a fair price. Calling to see the next card is worth a shot.'
        : isZh
        ? '虽然差一张成同花，但这个下注太贵了，不划算硬追。'
        : 'You have a flush draw, but this bet is steep. Folding saves your stack.';
    }
  }

  if (legal.canCheck) {
    return isZh
      ? '目前还没击中牌型，免费过牌看下一张牌最轻松。'
      : 'Nothing connected yet. Take the free check and see what comes next.';
  }
  return isZh
    ? '目前只是高牌，面对下注直接弃牌能帮你保住筹码。'
    : 'You only have High Card right now. Folding to a bet protects your stack.';
}

/**
 * Turns post-hand audits into a warm, 1-line Chess.com-style recap.
 */
export function buildPlainHandRecap(
  audits: HeroStreetAudit[],
  heroWon: boolean,
  locale: Locale
): { badge: string; tone: 'gold' | 'emerald' | 'amber'; line: string } | null {
  const isZh = locale === 'zh-CN';
  const graded = audits.filter((a) => !a.ungraded);
  if (graded.length === 0) {
    return heroWon
      ? {
          badge: isZh ? '漂亮拿下' : 'Nice Pot!',
          tone: 'gold',
          line: isZh ? '这手打得干脆利落，底池稳稳收下。' : 'Clean hand, chips straight to your stack.',
        }
      : null;
  }

  const worst = [...graded].sort((a, b) => a.accuracyScore - b.accuracyScore)[0];
  if (worst.grade === 'Optimal' || worst.grade === 'Acceptable') {
    return {
      badge: heroWon ? (isZh ? '精彩发挥' : 'Sharp Play!') : isZh ? '稳健决策' : 'Smart Line',
      tone: heroWon ? 'gold' : 'emerald',
      line: heroWon
        ? isZh
          ? '你每个关键回合的选择都很到位，赢下这池实至名归。'
          : 'Every key decision was on point. Well-earned pot!'
        : isZh
        ? '就算这手没赢，你的选择依然非常稳健。好牌马上就来！'
        : 'Even when cards run cold, your decisions were solid. Keep it up!',
    };
  }

  return {
    badge: isZh ? '小提示' : 'Quick Tip',
    tone: 'amber',
    line: isZh
      ? `这手关键时刻原本更适合“${worst.recommendedAction}”，下次遇到类似局面可以试试看。`
      : `Next time in a spot like this, "${worst.recommendedAction}" usually works out even better.`,
  };
}
