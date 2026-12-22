import type { Locale } from '../../i18n/translations';
import { evaluateHand } from '../../poker/evaluator';
import type { PotPayoutBreakdown, WinnerSummarySpec } from '../../poker/tableEngine';
import type { Card } from '../../poker/types';

export interface PotDisplaySeatInput {
  seatIndex: number;
  name: string;
  totalInvestedBb: number;
  folded: boolean;
  allIn: boolean;
  cards?: [Card, Card] | null;
  revealCards?: boolean;
}

export interface PotDisplayItem {
  kind: 'main' | 'side';
  potIndex: number;
  label: string;
  amountChips: number;
}

export interface TablePotDisplayResult {
  /** Contested pots only (uncalled excess returns excluded). */
  potPills: PotDisplayItem[];
  /** Total chips won by each seat across all contested pots (uncalled excess returns excluded). */
  payoutBySeat: Map<number, number>;
  /** Crisp badge text per winning seat, e.g. "WIN +14,100" / "赢 +14,100". */
  winnerLabelBySeat: Map<number, string>;
  /**
   * Separate showdown result lines when multiple contested pots exist (Main Pot + Side Pot(s))
   * so unequal winners are never merged under a single "won the pot" string.
   * Returns null for single-pot hands or uncontested wins.
   */
  winnerBannerLines: string[] | null;
  /**
   * Specific winning hand label for single-pot contested showdowns (e.g. "Pair of Queens"),
   * "Everyone folded" for uncontested wins, or null when winnerBannerLines already states each hand.
   */
  winningReasonLabel: string | null;
}

const RANK_WORD_ZH: Record<string, string> = {
  Ace: 'A',
  Aces: 'A',
  King: 'K',
  Kings: 'K',
  Queen: 'Q',
  Queens: 'Q',
  Jack: 'J',
  Jacks: 'J',
  Ten: '10',
  Tens: '10',
  Nine: '9',
  Nines: '9',
  Eight: '8',
  Eights: '8',
  Seven: '7',
  Sevens: '7',
  Six: '6',
  Sixes: '6',
  Five: '5',
  Fives: '5',
  Four: '4',
  Fours: '4',
  Three: '3',
  Threes: '3',
  Two: '2',
  Twos: '2',
};

function rankWordToZh(word: string): string {
  return RANK_WORD_ZH[word] ?? word;
}

export function translateHandLabelPlain(label: string | undefined, locale: Locale): string {
  if (!label) return '';
  if (locale !== 'zh-CN') return label;
  if (label === 'Royal Flush') return '皇家同花顺';

  const sf = label.match(/^Straight Flush,\s+(\w+)-high$/);
  if (sf) return `同花顺（${rankWordToZh(sf[1])} 高）`;

  const quads = label.match(/^Four of a Kind,\s+(\w+)$/);
  if (quads) return `四条（${rankWordToZh(quads[1])}）`;

  const fh = label.match(/^Full House,\s+(\w+)\s+full of\s+(\w+)$/);
  if (fh) return `葫芦（${rankWordToZh(fh[1])} 带 ${rankWordToZh(fh[2])}）`;

  const flush = label.match(/^Flush,\s+(\w+)-high$/);
  if (flush) return `同花（${rankWordToZh(flush[1])} 高）`;

  const straight = label.match(/^Straight,\s+(\w+)-high$/);
  if (straight) return `顺子（${rankWordToZh(straight[1])} 高）`;

  const trips = label.match(/^Three of a Kind,\s+(\w+)$/);
  if (trips) return `三条（${rankWordToZh(trips[1])}）`;

  const twoPair = label.match(/^Two Pair,\s+(\w+)\s*&\s*(\w+)$/);
  if (twoPair) return `两对（${rankWordToZh(twoPair[1])} 与 ${rankWordToZh(twoPair[2])}）`;

  const onePair = label.match(/^Pair of\s+(\w+)$/);
  if (onePair) return `一对 ${rankWordToZh(onePair[1])}`;

  const highCard = label.match(/^(\w+)-high$/);
  if (highCard) return `${rankWordToZh(highCard[1])} 高牌`;

  return label;
}

function getPotLabel(
  idx: number,
  totalSidePots: number,
  locale: Locale,
  runBoard?: 1 | 2
): string {
  const isZh = locale === 'zh-CN';
  if (runBoard === 1 || runBoard === 2) {
    return isZh ? `第 ${runBoard} 副牌` : `Board ${runBoard}`;
  }
  if (idx === 0) {
    return isZh ? '主池' : 'Main Pot';
  }
  if (totalSidePots <= 1) {
    return isZh ? '边池' : 'Side Pot';
  }
  return isZh ? `边池 ${idx}` : `Side Pot ${idx}`;
}

export function formatWinnerBadgeLabel(
  payoutChips: number | undefined,
  locale: Locale
): string {
  const isZh = locale === 'zh-CN';
  const base = isZh ? '赢' : 'WIN';
  if (typeof payoutChips === 'number' && Number.isFinite(payoutChips) && payoutChips > 0) {
    return `${base} +${Math.round(payoutChips).toLocaleString()}`;
  }
  return base;
}

function buildContestedSlicesFromSeats(
  seats: PotDisplaySeatInput[],
  totalPotBb: number
): Array<{ potIndex: number; amountBb: number; eligibleSeatIndices: number[] }> {
  const normalized = seats.map((s) => ({
    seatIndex: s.seatIndex,
    committedCents: Math.max(
      0,
      Math.round((Number.isFinite(s.totalInvestedBb) ? s.totalInvestedBb : 0) * 100)
    ),
    folded: s.folded,
    allIn: s.allIn,
  }));
  const liveSeats = normalized.filter((s) => !s.folded);
  const contenders = liveSeats.map((s) => s.seatIndex).sort((a, b) => a - b);
  const singleFallback = () =>
    totalPotBb > 0
      ? [{ potIndex: 0, amountBb: totalPotBb, eligibleSeatIndices: contenders }]
      : [];

  // During live play, only non-folded ALL_IN caps create side pots.
  // ACTIVE players who have not acted yet (e.g. blinds or facing a bet) must never slice the pot.
  const allInCaps = Array.from(
    new Set(
      liveSeats
        .filter((s) => s.allIn && s.committedCents > 0)
        .map((s) => s.committedCents)
    )
  ).sort((a, b) => a - b);
  if (allInCaps.length === 0 || liveSeats.length < 2) {
    return singleFallback();
  }

  const committedDesc = normalized.map((s) => s.committedCents).sort((a, b) => b - a);
  const maxCommitted = committedDesc[0] ?? 0;
  const secondHighest = committedDesc[1] ?? 0;
  const splitCaps = allInCaps.filter((cap) => cap < secondHighest);
  if (splitCaps.length === 0) {
    return singleFallback();
  }

  const boundaries = [...splitCaps, maxCommitted];
  const slices: Array<{ potIndex: number; amountBb: number; eligibleSeatIndices: number[] }> = [];
  let prevLevel = 0;

  for (const level of boundaries) {
    let amountCents = 0;
    for (const s of normalized) {
      amountCents += Math.max(0, Math.min(s.committedCents, level) - prevLevel);
    }
    if (amountCents > 0) {
      const eligibleSeatIndices = liveSeats
        .filter((s) => !s.allIn || s.committedCents >= level)
        .map((s) => s.seatIndex)
        .sort((a, b) => a - b);
      slices.push({
        potIndex: slices.length,
        amountBb: amountCents / 100,
        eligibleSeatIndices,
      });
    }
    prevLevel = level;
  }

  if (slices.length === 0 && totalPotBb > 0) {
    return singleFallback();
  }
  const totalFromSlices = slices.reduce((sum, s) => sum + s.amountBb, 0);
  if (slices.length > 0 && totalPotBb > 0 && Math.abs(totalFromSlices - totalPotBb) >= 0.005) {
    const drift = totalPotBb - totalFromSlices;
    slices[0].amountBb = Math.max(0, Math.round((slices[0].amountBb + drift) * 100) / 100);
  }
  return slices;
}

export function resolveTablePotDisplay(options: {
  phase: 'IDLE' | 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN';
  seats: PotDisplaySeatInput[];
  board: Card[];
  potBb: number;
  winnerSeatIndices: number[];
  winnerSpec?: WinnerSummarySpec | null;
  wonByFold: boolean;
  locale: Locale;
  bbToChips: (bb: number) => number;
  getSeatName?: (seatIndex: number, fallbackName: string) => string;
  eliminatedNames?: string[];
}): TablePotDisplayResult {
  const {
    phase,
    seats,
    board,
    potBb,
    winnerSeatIndices,
    winnerSpec,
    wonByFold,
    locale,
    bbToChips,
    getSeatName,
    eliminatedNames = [],
  } = options;
  const isZh = locale === 'zh-CN';
  const nameFor = (seatIndex: number, fallbackName: string) =>
    getSeatName ? getSeatName(seatIndex, fallbackName) : fallbackName;

  const isShowdown = phase === 'SHOWDOWN';
  const specContestedPots: PotPayoutBreakdown[] =
    isShowdown && winnerSpec?.potBreakdowns
      ? winnerSpec.potBreakdowns.filter((p) => !p.isUncalledReturn && p.amountBb > 0)
      : [];

  // 1. Live / Showdown Pot Pills (Main Pot + Side Pot(s))
  const potPills: PotDisplayItem[] = [];
  if (specContestedPots.length > 0) {
    const sideCount = specContestedPots.filter((p) => !p.runBoard).length - 1;
    specContestedPots.forEach((p, idx) => {
      potPills.push({
        kind: idx === 0 && !p.runBoard ? 'main' : 'side',
        potIndex: p.potIndex,
        label: getPotLabel(idx, Math.max(0, sideCount), locale, p.runBoard),
        amountChips: bbToChips(p.amountBb),
      });
    });
  } else {
    const slices = buildContestedSlicesFromSeats(seats, potBb).filter((s) => s.amountBb > 0);
    const sideCount = Math.max(0, slices.length - 1);
    slices.forEach((s, idx) => {
      potPills.push({
        kind: idx === 0 ? 'main' : 'side',
        potIndex: s.potIndex,
        label: getPotLabel(idx, sideCount, locale),
        amountChips: bbToChips(s.amountBb),
      });
    });
  }

  // 2. Per-seat Payout Totals & Badge Labels
  const payoutBySeat = new Map<number, number>();
  const winnerLabelBySeat = new Map<number, string>();

  if (isShowdown) {
    if (specContestedPots.length > 0) {
      for (const pot of specContestedPots) {
        for (const w of pot.winners) {
          const prev = payoutBySeat.get(w.seatIndex) ?? 0;
          payoutBySeat.set(w.seatIndex, prev + bbToChips(w.payoutBb));
        }
      }
    } else if (winnerSeatIndices.length > 0) {
      const awardBb =
        winnerSpec?.type === 'uncontested' && winnerSpec.potBb > 0 ? winnerSpec.potBb : potBb;
      const totalChips = bbToChips(awardBb);
      if (winnerSeatIndices.length === 1) {
        payoutBySeat.set(winnerSeatIndices[0], totalChips);
      } else if (totalChips > 0) {
        const share = Math.floor(totalChips / winnerSeatIndices.length);
        let rem = totalChips - share * winnerSeatIndices.length;
        for (const idx of winnerSeatIndices) {
          payoutBySeat.set(idx, share + (rem > 0 ? 1 : 0));
          rem = Math.max(0, rem - 1);
        }
      }
    }

    for (const seatIdx of winnerSeatIndices) {
      winnerLabelBySeat.set(
        seatIdx,
        formatWinnerBadgeLabel(payoutBySeat.get(seatIdx), locale)
      );
    }
  }

  // 3. Showdown Banner Lines & Specific Winning Hand Label
  if (!isShowdown) {
    return {
      potPills,
      payoutBySeat,
      winnerLabelBySeat,
      winnerBannerLines: null,
      winningReasonLabel: null,
    };
  }

  if (wonByFold) {
    return {
      potPills,
      payoutBySeat,
      winnerLabelBySeat,
      winnerBannerLines: null,
      winningReasonLabel: isZh ? '所有人弃牌' : 'Everyone folded',
    };
  }

  if (specContestedPots.length > 1) {
    const sideCount = Math.max(0, specContestedPots.filter((p) => !p.runBoard).length - 1);
    const lines = specContestedPots.map((pot, idx) => {
      const potLabel = getPotLabel(idx, sideCount, locale, pot.runBoard);
      const potAmt = bbToChips(pot.amountBb).toLocaleString();
      const winnerNames = pot.winners
        .map((w) => nameFor(w.seatIndex, w.name))
        .join(isZh ? '、' : ' & ');

      // Resolve exact winning hand label (prefer revealed card eval for consistency, fall back to spec)
      let rawHandLabel = pot.handLabel;
      if (!rawHandLabel && board.length >= 3 && pot.winners.length > 0) {
        const wSeat = seats.find((s) => s.seatIndex === pot.winners[0].seatIndex);
        if (wSeat?.cards && wSeat.revealCards) {
          rawHandLabel = evaluateHand([...wSeat.cards, ...board]).label;
        }
      }
      const handText = translateHandLabelPlain(rawHandLabel, locale);

      if (isZh) {
        const verb = pot.isSplit ? '平分' : '赢得';
        const base = `${winnerNames} ${verb}${potLabel} (${potAmt})`;
        return handText ? `${base} · ${handText}` : base;
      }
      const verb = pot.isSplit ? 'split' : 'won';
      const base = `${winnerNames} ${verb} ${potLabel} (${potAmt})`;
      return handText ? `${base} · ${handText}` : base;
    });

    if (eliminatedNames.length > 0) {
      const joined = eliminatedNames.join(isZh ? '、' : ' & ');
      lines.push(isZh ? `${joined} 已淘汰` : `${joined} eliminated`);
    }

    return {
      potPills,
      payoutBySeat,
      winnerLabelBySeat,
      winnerBannerLines: lines,
      winningReasonLabel: null,
    };
  }

  // Single-pot contested showdown: prefer exact hand label (e.g. "Pair of Queens") over vague "One Pair"
  let singleHandLabel = specContestedPots[0]?.handLabel ?? winnerSpec?.handLabel;
  if (!singleHandLabel && board.length >= 3 && winnerSeatIndices.length > 0) {
    const firstWinner = seats.find(
      (s) => winnerSeatIndices.includes(s.seatIndex) && s.cards && s.revealCards
    );
    if (firstWinner?.cards) {
      singleHandLabel = evaluateHand([...firstWinner.cards, ...board]).label;
    }
  }

  return {
    potPills,
    payoutBySeat,
    winnerLabelBySeat,
    winnerBannerLines: null,
    winningReasonLabel: singleHandLabel ? translateHandLabelPlain(singleHandLabel, locale) : null,
  };
}
