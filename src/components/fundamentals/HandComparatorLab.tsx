import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, HelpCircle, Scale, Shuffle, Sparkles } from 'lucide-react';
import {
  type CardCode,
  RANK_CHARS,
  SUIT_CHARS,
  SUIT_SYMBOLS,
  cardAccessibleName,
  cardCodeToCard,
  compareTwoHoldemHands,
  createShuffledDeck,
  encodeCard,
  parseCardCodes,
} from '../../domain';
import { PlayingCard, type CardHighlightState } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

type SlotId =
  | 'hero-0'
  | 'hero-1'
  | 'villain-0'
  | 'villain-1'
  | 'board-0'
  | 'board-1'
  | 'board-2'
  | 'board-3'
  | 'board-4';

interface ComparatorPreset {
  id: string;
  labelEn: string;
  labelZh: string;
  hero: [string, string];
  villain: [string, string];
  board: [string, string, string, string, string];
}

const PRESETS: readonly ComparatorPreset[] = [
  {
    id: 'board-royal',
    labelEn: 'Board-Only Royal Flush',
    labelZh: '公共牌皇家同花顺',
    hero: ['2c', '3d'],
    villain: ['Ah', 'Ad'],
    board: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
  },
  {
    id: 'two-pair-kicker',
    labelEn: 'Two-Pair Kicker',
    labelZh: '两对踢脚决胜',
    hero: ['As', 'Kh'],
    villain: ['Ad', 'Qc'],
    board: ['Ac', '9s', '9d', '4h', '2c'],
  },
  {
    id: 'wheel-straight',
    labelEn: 'Wheel Straight (A-2-3-4-5)',
    labelZh: '最小顺子 A-2-3-4-5',
    hero: ['As', '2h'],
    villain: ['Kd', '9c'],
    board: ['3d', '4c', '5s', 'Kh', 'Qd'],
  },
  {
    id: 'two-trips-fh',
    labelEn: 'Full House (Higher Trips)',
    labelZh: '葫芦比三条大小',
    hero: ['Ks', 'Kh'],
    villain: ['Qd', '7h'],
    board: ['Kd', 'Qs', 'Qc', '7s', '2c'],
  },
  {
    id: 'flush-fifth',
    labelEn: 'Flush 5th-Card Diff',
    labelZh: '同花第5张比大小',
    hero: ['6h', '2c'],
    villain: ['5h', '2d'],
    board: ['Ah', 'Kh', 'Qh', 'Jh', '9c'],
  },
  {
    id: 'counterfeit-2p',
    labelEn: 'Counterfeited Two Pair',
    labelZh: '口袋对被公牌反超',
    hero: ['2s', '2h'],
    villain: ['Qc', '3d'],
    board: ['As', 'Ah', 'Kd', 'Kc', '9s'],
  },
];

// Descending rank indices A (12) down to 2 (0) for intuitive poker picker order
const RANK_INDICES_DESC = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] as const;

interface HandComparatorLabProps {
  fourColor: boolean;
}

export function HandComparatorLab({ fourColor }: HandComparatorLabProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const initialPreset = PRESETS[1]; // Two-Pair Kicker default
  const [hero, setHero] = useState<[CardCode, CardCode]>(() => {
    const c = parseCardCodes(initialPreset.hero);
    return [c[0], c[1]];
  });
  const [villain, setVillain] = useState<[CardCode, CardCode]>(() => {
    const c = parseCardCodes(initialPreset.villain);
    return [c[0], c[1]];
  });
  const [board, setBoard] = useState<[CardCode, CardCode, CardCode, CardCode, CardCode]>(() => {
    const c = parseCardCodes(initialPreset.board);
    return [c[0], c[1], c[2], c[3], c[4]];
  });

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [activeSlot, setActiveSlot] = useState<SlotId | null>(null);
  const [pickerSuitIdx, setPickerSuitIdx] = useState<number>(0); // 0=s, 1=h, 2=d, 3=c
  const [focusedRankPos, setFocusedRankPos] = useState<number>(0); // 0..12 in RANK_INDICES_DESC
  const [predictMode, setPredictMode] = useState<boolean>(false);
  const [guess, setGuess] = useState<'hero' | 'villain' | 'split' | null>(null);
  const [dealCounter, setDealCounter] = useState<number>(1);
  const rankBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const comparison = useMemo(
    () => compareTwoHoldemHands(hero, villain, board),
    [hero, villain, board]
  );

  const usedCardOwner = useMemo(() => {
    const map = new Map<CardCode, { slot: SlotId; tag: string }>();
    map.set(hero[0], { slot: 'hero-0', tag: 'A' });
    map.set(hero[1], { slot: 'hero-1', tag: 'A' });
    map.set(villain[0], { slot: 'villain-0', tag: 'B' });
    map.set(villain[1], { slot: 'villain-1', tag: 'B' });
    board.forEach((c, idx) => {
      map.set(c, { slot: `board-${idx}` as SlotId, tag: isZh ? '公' : 'Bd' });
    });
    return map;
  }, [hero, villain, board, isZh]);

  const showResult = !predictMode || guess !== null;
  const heroBestSet = useMemo(() => new Set(comparison.hero.bestFive), [comparison]);
  const villainBestSet = useMemo(() => new Set(comparison.villain.bestFive), [comparison]);
  const decidingSet = useMemo(() => new Set(comparison.decidingCardCodes), [comparison]);

  const loadPreset = (preset: ComparatorPreset) => {
    const h = parseCardCodes(preset.hero);
    const v = parseCardCodes(preset.villain);
    const b = parseCardCodes(preset.board);
    setHero([h[0], h[1]]);
    setVillain([v[0], v[1]]);
    setBoard([b[0], b[1], b[2], b[3], b[4]]);
    setActivePresetId(preset.id);
    setActiveSlot(null);
    setGuess(null);
  };

  const handleRandomize = () => {
    const nextCount = dealCounter + 1;
    setDealCounter(nextCount);
    const deck = createShuffledDeck(`comparator-lab-seed-${nextCount}`);
    setHero([deck[0], deck[1]]);
    setVillain([deck[2], deck[3]]);
    setBoard([deck[4], deck[5], deck[6], deck[7], deck[8]]);
    setActivePresetId(null);
    setActiveSlot(null);
    setGuess(null);
  };

  const assignCardToActiveSlot = (code: CardCode) => {
    if (!activeSlot) return;
    const owner = usedCardOwner.get(code);
    if (owner && owner.slot !== activeSlot) return;

    if (activeSlot === 'hero-0') setHero([code, hero[1]]);
    else if (activeSlot === 'hero-1') setHero([hero[0], code]);
    else if (activeSlot === 'villain-0') setVillain([code, villain[1]]);
    else if (activeSlot === 'villain-1') setVillain([villain[0], code]);
    else {
      const idx = Number(activeSlot.split('-')[1]);
      const nextBoard = [...board] as [CardCode, CardCode, CardCode, CardCode, CardCode];
      nextBoard[idx] = code;
      setBoard(nextBoard);
    }
    setActivePresetId(null);
    setGuess(null);
  };

  const handleRankGridKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, pos: number) => {
    let nextPos = pos;
    if (e.key === 'ArrowRight') nextPos = (pos + 1) % 13;
    else if (e.key === 'ArrowLeft') nextPos = (pos + 12) % 13;
    else if (e.key === 'Home') nextPos = 0;
    else if (e.key === 'End') nextPos = 12;
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPickerSuitIdx((prev) => (prev + 1) % 4);
      return;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPickerSuitIdx((prev) => (prev + 3) % 4);
      return;
    } else {
      return;
    }
    e.preventDefault();
    setFocusedRankPos(nextPos);
    rankBtnRefs.current[nextPos]?.focus();
  };

  const slotHighlight = (code: CardCode, sideBest: Set<CardCode>): CardHighlightState => {
    if (!showResult) return 'none';
    if (decidingSet.has(code)) return 'decider';
    return sideBest.has(code) ? 'used' : 'dimmed';
  };

  const suitButtonStyle = (suitIdx: number, active: boolean): string => {
    if (active) {
      return 'bg-emerald-500 text-[#04110C] border-emerald-300 font-bold';
    }
    if (suitIdx === 1) return 'bg-[#0A100E] text-rose-300 border-[#243630] hover:border-rose-400/60';
    if (suitIdx === 2) {
      return fourColor
        ? 'bg-[#0A100E] text-sky-300 border-[#243630] hover:border-sky-400/60'
        : 'bg-[#0A100E] text-rose-300 border-[#243630] hover:border-rose-400/60';
    }
    if (suitIdx === 3) {
      return fourColor
        ? 'bg-[#0A100E] text-emerald-300 border-[#243630] hover:border-emerald-400/60'
        : 'bg-[#0A100E] text-slate-200 border-[#243630] hover:border-slate-400/60';
    }
    return 'bg-[#0A100E] text-slate-100 border-[#243630] hover:border-slate-400/60';
  };

  const slotLabel = (slot: SlotId): string => {
    if (slot === 'hero-0') return isZh ? '玩家 A 第 1 张' : 'Player A Card 1';
    if (slot === 'hero-1') return isZh ? '玩家 A 第 2 张' : 'Player A Card 2';
    if (slot === 'villain-0') return isZh ? '玩家 B 第 1 张' : 'Player B Card 1';
    if (slot === 'villain-1') return isZh ? '玩家 B 第 2 张' : 'Player B Card 2';
    const bNum = Number(slot.split('-')[1]) + 1;
    return isZh ? `公共牌第 ${bNum} 张` : `Board Card ${bNum}`;
  };

  const verdictBadgeText =
    comparison.winner === 'split'
      ? isZh
        ? '平分底池'
        : 'Split Pot'
      : comparison.winner === 'hero'
        ? isZh
          ? '玩家 A 获胜'
          : 'Player A Wins'
        : isZh
          ? '玩家 B 获胜'
          : 'Player B Wins';

  const holeUsageBadge = (usesCount: number, boardPlays: boolean): string => {
    if (boardPlays || usesCount === 0) {
      return isZh ? '打公共牌面（0张手牌）' : 'Board Plays (0 hole cards)';
    }
    if (usesCount === 1) {
      return isZh ? '用到 1 张手牌' : 'Uses 1 hole card';
    }
    return isZh ? '用到 2 张手牌' : 'Uses 2 hole cards';
  };

  return (
    <div data-testid="hand-comparator-lab" className="space-y-4">
      {/* Header Controls: Mode Toggle + Randomize */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#E5B95C]">
            {isZh
              ? '双人摊牌对比实验室 · 点击任意牌位自定义'
              : 'Compare Two Hands Lab · Tap any card slot to edit'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPredictMode((prev) => !prev);
              setGuess(null);
            }}
            aria-pressed={predictMode}
            className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              predictMode
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#0A100E] border-[#243630] text-slate-200 hover:text-white'
            }`}
          >
            {predictMode ? (
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {predictMode
                ? isZh
                  ? '预测模式：开'
                  : 'Predict First: On'
                : isZh
                  ? '即时对比模式'
                  : 'Instant Compare'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRandomize}
            className="min-h-[44px] px-3 py-2 text-xs font-medium rounded-lg bg-[#0A100E] border border-[#243630] text-slate-100 hover:border-emerald-400/60 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Shuffle className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>{isZh ? '随机发牌' : 'Randomize Deal'}</span>
          </button>
        </div>
      </div>

      {/* Curated Counterexamples Row */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          <span>{isZh ? '经典反直觉案例' : 'Curated Counterexamples'}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset)}
                className={`min-h-[36px] px-2.5 py-1.5 text-xs rounded-md border cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-500 text-[#04110C] border-emerald-300 font-semibold'
                    : 'bg-[#0A100E]/85 text-slate-200 border-[#22332D] hover:border-emerald-400/50 hover:text-white'
                }`}
              >
                {isZh ? preset.labelZh : preset.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared 5-Card Board */}
      <div className="bg-[#0A100E]/75 border border-[#1E2E28] rounded-lg p-3 space-y-2">
        <div className="text-[11px] font-medium text-slate-300 text-center">
          {isZh ? '5 张公共牌（点击任意一张更换）' : '5 Community Cards (tap any card to change)'}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {board.map((code, idx) => {
            const id = `board-${idx}` as SlotId;
            const selected = activeSlot === id;
            const boardHighlight: CardHighlightState = !showResult
              ? 'none'
              : decidingSet.has(code)
                ? 'decider'
                : heroBestSet.has(code) || villainBestSet.has(code)
                  ? 'used'
                  : 'dimmed';
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSlot(selected ? null : id)}
                aria-label={`${slotLabel(id)}: ${cardAccessibleName(code, locale)}`}
                aria-pressed={selected}
                className={`p-0.5 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  selected ? 'ring-2 ring-amber-300 scale-[1.03]' : 'hover:ring-1 hover:ring-emerald-400/60'
                }`}
              >
                <PlayingCard
                  card={cardCodeToCard(code)}
                  fourColor={fourColor}
                  size="sm"
                  highlightState={boardHighlight}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Two Player Cards Side-by-Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Player A */}
        <div
          className={`rounded-lg border p-3 space-y-2.5 ${
            showResult && comparison.winner === 'hero'
              ? 'bg-emerald-500/15 border-emerald-400/70'
              : 'bg-[#0A100E]/80 border-[#1F2D28]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <span>{isZh ? '玩家 A' : 'Player A'}</span>
                {showResult && comparison.winner === 'hero' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {isZh ? '获胜' : 'Wins'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {showResult
                  ? isZh
                    ? comparison.hero.labelZh
                    : comparison.hero.labelEn
                  : isZh
                    ? '先判断胜负'
                    : 'Predict winner first'}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {hero.map((code, idx) => {
                const id = `hero-${idx}` as SlotId;
                const selected = activeSlot === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSlot(selected ? null : id)}
                    aria-label={`${slotLabel(id)}: ${cardAccessibleName(code, locale)}`}
                    aria-pressed={selected}
                    className={`p-0.5 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                      selected ? 'ring-2 ring-amber-300 scale-[1.03]' : 'hover:ring-1 hover:ring-emerald-400/60'
                    }`}
                  >
                    <PlayingCard
                      card={cardCodeToCard(code)}
                      fourColor={fourColor}
                      size="sm"
                      highlightState={slotHighlight(code, heroBestSet)}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {showResult && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="text-slate-300">{isZh ? '最佳 5 张' : 'Best 5 of 7'}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/30">
                  {holeUsageBadge(comparison.heroUsesHoleCount, comparison.boardPlaysHero)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {comparison.hero.bestFive.map((c) => (
                  <PlayingCard
                    key={`hbest-${c}`}
                    card={cardCodeToCard(c)}
                    fourColor={fourColor}
                    size="xs"
                    highlightState={decidingSet.has(c) ? 'decider' : 'used'}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Player B */}
        <div
          className={`rounded-lg border p-3 space-y-2.5 ${
            showResult && comparison.winner === 'villain'
              ? 'bg-emerald-500/15 border-emerald-400/70'
              : 'bg-[#0A100E]/80 border-[#1F2D28]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <span>{isZh ? '玩家 B' : 'Player B'}</span>
                {showResult && comparison.winner === 'villain' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {isZh ? '获胜' : 'Wins'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {showResult
                  ? isZh
                    ? comparison.villain.labelZh
                    : comparison.villain.labelEn
                  : isZh
                    ? '先判断胜负'
                    : 'Predict winner first'}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {villain.map((code, idx) => {
                const id = `villain-${idx}` as SlotId;
                const selected = activeSlot === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSlot(selected ? null : id)}
                    aria-label={`${slotLabel(id)}: ${cardAccessibleName(code, locale)}`}
                    aria-pressed={selected}
                    className={`p-0.5 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                      selected ? 'ring-2 ring-amber-300 scale-[1.03]' : 'hover:ring-1 hover:ring-emerald-400/60'
                    }`}
                  >
                    <PlayingCard
                      card={cardCodeToCard(code)}
                      fourColor={fourColor}
                      size="sm"
                      highlightState={slotHighlight(code, villainBestSet)}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {showResult && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="text-slate-300">{isZh ? '最佳 5 张' : 'Best 5 of 7'}</span>
                <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-200 border border-sky-400/30">
                  {holeUsageBadge(comparison.villainUsesHoleCount, comparison.boardPlaysVillain)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {comparison.villain.bestFive.map((c) => (
                  <PlayingCard
                    key={`vbest-${c}`}
                    card={cardCodeToCard(c)}
                    fourColor={fourColor}
                    size="xs"
                    highlightState={decidingSet.has(c) ? 'decider' : 'used'}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive 52-Card Keyboard-Accessible Picker (opens when any slot is selected) */}
      {activeSlot && (
        <div
          data-testid="comparator-card-picker"
          className="bg-[#080E0C] border border-amber-400/40 rounded-lg p-3 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-200">
              {isZh
                ? `正在更换：${slotLabel(activeSlot)}（支持方向键切换）`
                : `Replacing: ${slotLabel(activeSlot)} (arrow keys supported)`}
            </span>
            <button
              type="button"
              onClick={() => setActiveSlot(null)}
              className="min-h-[36px] px-2.5 py-1 text-xs rounded-md bg-[#121D19] border border-[#243630] text-slate-200 hover:text-white cursor-pointer"
            >
              {isZh ? '完成' : 'Done'}
            </button>
          </div>

          {/* 4-Suit Selector Row (>=44px touch targets for 320px mobile usability) */}
          <div role="tablist" aria-label={isZh ? '选择花色' : 'Choose suit'} className="grid grid-cols-4 gap-2">
            {SUIT_CHARS.map((suit, sIdx) => {
              const active = pickerSuitIdx === sIdx;
              return (
                <button
                  key={suit}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPickerSuitIdx(sIdx)}
                  className={`min-h-[44px] rounded-lg border text-base cursor-pointer transition-colors flex items-center justify-center gap-1 ${suitButtonStyle(
                    sIdx,
                    active
                  )}`}
                >
                  <span aria-hidden="true">{SUIT_SYMBOLS[suit]}</span>
                  <span className="text-xs">
                    {suit === 's'
                      ? isZh
                        ? '黑桃'
                        : 'Spades'
                      : suit === 'h'
                        ? isZh
                          ? '红桃'
                          : 'Hearts'
                        : suit === 'd'
                          ? isZh
                            ? '方块'
                            : 'Diamonds'
                          : isZh
                            ? '梅花'
                            : 'Clubs'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 13 Ranks with Roving Tabindex & Duplicate Prevention */}
          <div
            role="grid"
            aria-label={isZh ? '选择点数' : 'Choose rank'}
            className="flex flex-wrap gap-1.5"
          >
            {RANK_INDICES_DESC.map((rankIdx, pos) => {
              const code = encodeCard(rankIdx, pickerSuitIdx);
              const owner = usedCardOwner.get(code);
              const isCurrentSlotCard = owner?.slot === activeSlot;
              const isUsedElsewhere = Boolean(owner && !isCurrentSlotCard);
              const suit = SUIT_CHARS[pickerSuitIdx];
              const rankText = RANK_CHARS[rankIdx];

              return (
                <button
                  key={code}
                  ref={(el) => {
                    rankBtnRefs.current[pos] = el;
                  }}
                  type="button"
                  tabIndex={pos === focusedRankPos ? 0 : -1}
                  disabled={isUsedElsewhere}
                  aria-label={`${cardAccessibleName(code, locale)}${
                    isUsedElsewhere ? (isZh ? '（已占用）' : ' (already used)') : ''
                  }`}
                  onClick={() => assignCardToActiveSlot(code)}
                  onFocus={() => setFocusedRankPos(pos)}
                  onKeyDown={(e) => handleRankGridKeyDown(e, pos)}
                  className={`min-w-[44px] min-h-[44px] px-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center transition-colors ${
                    isCurrentSlotCard
                      ? 'bg-amber-400 text-[#04110C] border-amber-300 cursor-pointer'
                      : isUsedElsewhere
                        ? 'bg-[#0C1311] text-slate-600 border-[#1A2622] cursor-not-allowed opacity-55'
                        : 'bg-[#101A17] text-slate-100 border-[#243630] hover:border-emerald-400 hover:bg-emerald-500/15 cursor-pointer'
                  }`}
                >
                  <span>
                    {rankText}
                    {SUIT_SYMBOLS[suit]}
                  </span>
                  {isUsedElsewhere && owner && (
                    <span className="text-[9px] font-mono text-slate-400">{owner.tag}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Predict-First Primary Action Buttons (>=44px height, >=8px spacing) */}
      {predictMode && guess === null && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'hero', en: 'Player A Wins', zh: '玩家 A 获胜' },
              { id: 'split', en: 'Split Pot (Tie)', zh: '平分底池' },
              { id: 'villain', en: 'Player B Wins', zh: '玩家 B 获胜' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setGuess(opt.id)}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#0E1815] border border-emerald-400/40 text-xs font-semibold text-white hover:bg-emerald-500/20 hover:border-emerald-300 cursor-pointer transition-colors"
            >
              {isZh ? opt.zh : opt.en}
            </button>
          ))}
        </div>
      )}

      {/* Polite Live Region Verdict & Kicker Explanation */}
      <div
        role="status"
        aria-live="polite"
        data-testid="comparator-verdict"
        className="rounded-lg bg-[#0A100E]/90 border border-[#22352E] p-3 space-y-1.5"
      >
        {showResult ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {verdictBadgeText}
              </span>
              {predictMode && guess !== null && (
                <span
                  className={`text-xs font-semibold ${
                    guess === comparison.winner ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {guess === comparison.winner
                    ? isZh
                      ? '✓ 你的判断完全正确'
                      : '✓ Your prediction matched'
                    : isZh
                      ? '× 这次判断不同，查看下方关键牌解析'
                      : '× Different outcome — inspect the deciding cards below'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {isZh ? comparison.explanationZh : comparison.explanationEn}
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-300">
            {isZh
              ? '请先选择你认为获胜的一方（玩家 A、平分底池或玩家 B），再揭晓最佳 5 张牌解析。'
              : 'Choose Player A, Split Pot, or Player B above to reveal both Best-5 hands and the kicker breakdown.'}
          </p>
        )}
      </div>
    </div>
  );
}
