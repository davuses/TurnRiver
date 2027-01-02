import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import {
  CLUB_PUZZLES,
  getDailyThreePuzzles,
  getWinningBestFiveKeys,
  type ClubPuzzle,
  type PuzzleCategory,
  type PuzzleOption,
} from '../data/puzzlesCatalog';
import type { ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { playPokerSound } from '../utils/sound';
import { PokerCard } from '../components/ui/PokerCard';
import { cardKey } from '../poker/evaluator';

export interface PuzzlesViewProps {
  profile: ClubProfileState;
  initialPuzzleId?: string;
  onSolvePuzzle: (puzzleId: string, dailySlot?: string) => void;
  onPlaySolo: () => void;
}

export function PuzzlesView({
  profile,
  initialPuzzleId,
  onSolvePuzzle,
  onPlaySolo,
}: PuzzlesViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const dailyThree = useMemo(
    () => getDailyThreePuzzles(profile.dailyDateKey),
    [profile.dailyDateKey]
  );

  const [categoryFilter, setCategoryFilter] = useState<'all' | PuzzleCategory>('all');
  const [activeId, setActiveId] = useState<string>(
    () => initialPuzzleId ?? dailyThree[0]?.id ?? CLUB_PUZZLES[0].id
  );
  const [pickedOption, setPickedOption] = useState<PuzzleOption | null>(null);

  useEffect(() => {
    if (initialPuzzleId && CLUB_PUZZLES.some((p) => p.id === initialPuzzleId)) {
      setActiveId(initialPuzzleId);
      setPickedOption(null);
    }
  }, [initialPuzzleId]);

  const filteredPuzzles = useMemo(
    () =>
      categoryFilter === 'all'
        ? CLUB_PUZZLES
        : CLUB_PUZZLES.filter((p) => p.category === categoryFilter),
    [categoryFilter]
  );

  const activePuzzle: ClubPuzzle =
    CLUB_PUZZLES.find((p) => p.id === activeId) ?? filteredPuzzles[0] ?? CLUB_PUZZLES[0];

  const winningKeys = useMemo(
    () => (pickedOption ? getWinningBestFiveKeys(activePuzzle) : new Set<string>()),
    [activePuzzle, pickedOption]
  );

  const selectPuzzle = (id: string) => {
    setActiveId(id);
    setPickedOption(null);
    playPokerSound('card', profile.soundEnabled);
  };

  const handleChoose = (opt: PuzzleOption) => {
    if (pickedOption) return;
    setPickedOption(opt);
    const isGood = opt.grade === 'best' || opt.grade === 'playable';
    playPokerSound(isGood ? 'optimal' : 'mistake', profile.soundEnabled);
    if (isGood) {
      const dailySlotIdx = dailyThree.findIndex((d) => d.id === activePuzzle.id);
      const slotTag = dailySlotIdx >= 0 ? `slot-${dailySlotIdx}` : undefined;
      onSolvePuzzle(activePuzzle.id, slotTag);
    }
  };

  const handleNext = () => {
    const idx = filteredPuzzles.findIndex((p) => p.id === activePuzzle.id);
    const next = filteredPuzzles[(idx + 1) % filteredPuzzles.length] ?? CLUB_PUZZLES[0];
    selectPuzzle(next.id);
  };

  const categoryTabs: { id: 'all' | PuzzleCategory; labelEn: string; labelZh: string }[] = [
    { id: 'all', labelEn: 'All Puzzles', labelZh: '全部谜题' },
    { id: 'who_wins', labelEn: 'Who Wins?', labelZh: '谁赢底池？' },
    { id: 'read_board', labelEn: 'Read the Board', labelZh: '认出最大牌型' },
    { id: 'make_call', labelEn: "What's Your Move?", labelZh: '实战怎么选？' },
  ];

  const solvedCount = profile.solvedPuzzleIds.length;

  return (
    <div className="max-w-[1060px] mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-24 lg:pb-10 space-y-3.5 sm:space-y-4">
      {/* Header + Medals Strip */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#F5EFE6] tracking-[-0.02em]">
            {isZh ? '30 秒扑克小谜题' : '30-Second Poker Puzzles'}
          </h1>
          <p className="text-sm text-[#B8ABA0] leading-relaxed">
            {isZh
              ? '轻松有趣的牌桌瞬间，不计时、不扣连胜，每题一句大白话讲透。'
              : 'Quick, untimed poker moments with zero streak pressure and a 1-sentence plain-English takeaway.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-3 club-pill rounded-full px-3.5 py-1.5 text-sm">
          <Award className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
          <span className="font-mono font-bold text-[#F5EFE6] tabular-nums">
            {solvedCount} / {CLUB_PUZZLES.length} {isZh ? '枚奖章' : 'medals'}
          </span>
          <span className="text-[#D9B36C]/45" aria-hidden="true">
            ·
          </span>
          <span className="font-mono font-semibold text-[#E7C787] tabular-nums">
            {profile.xp} XP
          </span>
        </div>
      </div>

      {/* Daily Three Quick Bar */}
      <section className="club-panel rounded-2xl p-3 sm:p-3.5 space-y-2 border-l-4 border-l-[#D9B36C]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[#F5EFE6]">
              {isZh ? '今日三题挑战' : 'The Daily Three'}
            </h2>
            <span className="font-mono text-xs text-[#B8ABA0] tabular-nums">
              {profile.dailyDateKey}
            </span>
          </div>
          <div className="inline-flex items-center gap-2">
            <div
              className="inline-flex items-center gap-1"
              aria-hidden="true"
            >
              {[0, 1, 2].map((slot) => (
                <span
                  key={slot}
                  className={`h-1.5 w-4 rounded-full transition-colors ${
                    slot < profile.dailySolvedSlots.length
                      ? 'bg-[#D9B36C]'
                      : 'bg-[#110D0B] border border-[#D9B36C]/35'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
              {profile.dailySolvedSlots.length} / 3 {isZh ? '已完成' : 'solved'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {dailyThree.map((p, idx) => {
            const done = profile.dailySolvedSlots.includes(`slot-${idx}`);
            const selected = activePuzzle.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPuzzle(p.id)}
                className={`min-h-[44px] text-left rounded-xl px-3 py-1.5 border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#D9B36C]/16 border-[#D9B36C]/75 text-[#F5EFE6]'
                    : done
                    ? 'bg-[#0E4D3A]/32 border-[#2EB886]/45 text-emerald-100 hover:border-[#2EB886]/70'
                    : 'bg-[#110D0B] border-[#D9B36C]/18 hover:border-[#D9B36C]/45 hover:bg-[#1F1915] text-[#DDD3C6]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#E7C787]">
                    {idx === 0
                      ? isZh
                        ? '① 谁赢底池'
                        : '1. Who Wins?'
                      : idx === 1
                      ? isZh
                        ? '② 读懂牌面'
                        : '2. Read the Board'
                      : isZh
                      ? '③ 实战选择'
                      : "3. What's Your Move?"}
                  </p>
                  <p className="text-sm font-semibold truncate">{isZh ? p.titleZh : p.titleEn}</p>
                </div>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2EB886] shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Category Filter */}
      <div
        role="tablist"
        aria-label={isZh ? '谜题分类' : 'Puzzle categories'}
        className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5"
      >
        {categoryTabs.map((tab) => {
          const isActive = categoryFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setCategoryFilter(tab.id);
                const list =
                  tab.id === 'all'
                    ? CLUB_PUZZLES
                    : CLUB_PUZZLES.filter((p) => p.category === tab.id);
                if (list.length > 0 && !list.some((p) => p.id === activePuzzle.id)) {
                  selectPuzzle(list[0].id);
                }
              }}
              className={`min-h-[44px] sm:min-h-[36px] px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#D9B36C] text-[#14100C] font-bold shadow-[0_6px_18px_rgba(217,179,108,0.22)]'
                  : 'bg-[#161210] text-[#B8ABA0] border border-[#D9B36C]/22 hover:text-[#F5EFE6] hover:border-[#D9B36C]/45 hover:bg-[#1F1915]'
              }`}
            >
              {isZh ? tab.labelZh : tab.labelEn}
            </button>
          );
        })}
      </div>

      {/* Active Puzzle Felt Stage */}
      <div
        data-testid="puzzle-stage-card"
        className="club-panel rounded-2xl overflow-hidden"
      >
        {/* Felt Card Presentation */}
        <div className="relative felt-brooklyn px-4 sm:px-6 py-4 sm:py-5 space-y-3.5 sm:space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 sm:inset-3 rounded-xl border border-[#D9B36C]/22"
          />
          <div className="text-center space-y-1 max-w-xl mx-auto">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5EFE6]">
              {isZh ? activePuzzle.titleZh : activePuzzle.titleEn}
            </h2>
            <p className="text-sm sm:text-base text-[#F5EFE6]/90 leading-relaxed">
              {isZh ? activePuzzle.promptZh : activePuzzle.promptEn}
            </p>
            {typeof activePuzzle.potChips === 'number' && (
              <p className="inline-flex items-center px-3 py-1 rounded-full bg-[#0D0B0A]/55 border border-[#D9B36C]/35 font-mono text-xs font-semibold text-[#E7C787] tabular-nums">
                {isZh
                  ? `底池 ${activePuzzle.potChips} · 需要跟注 ${activePuzzle.toCallChips ?? 0}`
                  : `Pot ${activePuzzle.potChips} · To call ${activePuzzle.toCallChips ?? 0}`}
              </p>
            )}
          </div>

          {/* Shared Board */}
          <div className="space-y-1.5 text-center">
            <p className="text-xs font-bold tracking-wide text-[#E7C787]/90">
              {isZh ? '桌面公共牌' : 'Shared Board'}
            </p>
            <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
              {activePuzzle.board.map((c) => (
                <PokerCard
                  key={`${activePuzzle.id}-b-${cardKey(c)}`}
                  card={c}
                  fourColor={profile.fourColorDeck}
                  size="md"
                  winner={Boolean(pickedOption && winningKeys.has(cardKey(c)))}
                  animateDeal
                />
              ))}
            </div>
          </div>

          {/* Player Hands */}
          <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8 pt-0">
            <div className="flex flex-col items-center gap-1.5">
              <span className="text-xs font-bold text-emerald-200">
                {isZh ? '你的手牌' : 'Your Cards'}
              </span>
              <div className="flex items-center gap-2">
                {activePuzzle.heroCards.map((c) => (
                  <PokerCard
                    key={`${activePuzzle.id}-h-${cardKey(c)}`}
                    card={c}
                    fourColor={profile.fourColorDeck}
                    size="md"
                    winner={Boolean(pickedOption && winningKeys.has(cardKey(c)))}
                  />
                ))}
              </div>
            </div>

            {activePuzzle.villainCards && (
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-xs font-bold text-[#E7C787]">
                  {isZh
                    ? `${activePuzzle.villainNameZh ?? '对手'}的手牌`
                    : `${activePuzzle.villainNameEn ?? 'Opponent'}'s Cards`}
                </span>
                <div className="flex items-center gap-2">
                  {activePuzzle.villainCards.map((c) => (
                    <PokerCard
                      key={`${activePuzzle.id}-v-${cardKey(c)}`}
                      card={c}
                      fourColor={profile.fourColorDeck}
                      size="md"
                      winner={Boolean(pickedOption && winningKeys.has(cardKey(c)))}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Answer Options & Instant Feedback */}
        <div className="p-3.5 sm:p-4 space-y-3 bg-[#161210] border-t border-[#D9B36C]/22">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {activePuzzle.options.map((opt, idx) => {
              const isSelected = pickedOption?.id === opt.id;
              const revealed = Boolean(pickedOption);
              let styleClass =
                'bg-[#1F1915] hover:bg-[#2A221C] border-[#D9B36C]/28 hover:border-[#D9B36C]/60 text-[#F5EFE6]';

              if (revealed) {
                if (opt.grade === 'best') {
                  styleClass = 'bg-[#0E4D3A]/50 border-[#2EB886] text-emerald-100';
                } else if (isSelected && opt.grade === 'playable') {
                  styleClass = 'bg-[#D9B36C]/20 border-[#D9B36C] text-[#F5EFE6]';
                } else if (isSelected && opt.grade === 'wrong') {
                  styleClass = 'bg-[#D94254]/22 border-[#D94254] text-rose-100';
                } else {
                  styleClass = 'bg-[#110D0B] border-[#D9B36C]/12 text-[#B8ABA0] opacity-65';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`puzzle-opt-${opt.id}`}
                  disabled={revealed}
                  onClick={() => handleChoose(opt)}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-sm sm:text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer disabled:cursor-default ${styleClass}`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-md font-mono text-xs font-bold inline-flex items-center justify-center shrink-0 border ${
                      revealed && opt.grade === 'best'
                        ? 'bg-[#2EB886]/25 border-[#2EB886]/60 text-emerald-100'
                        : 'bg-[#110D0B]/70 border-[#D9B36C]/28 text-[#D9B36C]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span>{isZh ? opt.labelZh : opt.labelEn}</span>
                </button>
              );
            })}
          </div>

          {pickedOption && (
            <div
              data-testid="puzzle-feedback"
              className="animate-winner-pop rounded-xl bg-[#110D0B] border border-[#D9B36C]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                {pickedOption.grade === 'wrong' ? (
                  <XCircle className="w-5 h-5 text-[#D94254] shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-[#2EB886] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[#F5EFE6]">
                    {pickedOption.grade === 'best'
                      ? isZh
                        ? '答对了！+15 XP（金色高亮的是获胜 5 张牌）'
                        : 'Spot on! +15 XP (gold cards show the best 5)'
                      : pickedOption.grade === 'playable'
                      ? isZh
                        ? '不错的稳健选择！+15 XP'
                        : 'Solid playable line! +15 XP'
                      : isZh
                      ? '差一点点，看看原因：'
                      : 'Close! Here is why:'}
                  </p>
                  <p className="text-sm text-[#DDD3C6] leading-relaxed">
                    {isZh ? activePuzzle.explanationZh : activePuzzle.explanationEn}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="puzzle-next-btn"
                  onClick={handleNext}
                  className="min-h-[46px] px-5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-bold text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{isZh ? '下一题' : 'Next Puzzle'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onPlaySolo}
                  className="min-h-[46px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/28 text-[#F5EFE6] font-semibold text-sm transition-colors cursor-pointer"
                >
                  {isZh ? '去打牌' : 'Play Table'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Puzzle Picker Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {filteredPuzzles.map((p) => {
          const solved = profile.solvedPuzzleIds.includes(p.id);
          const current = p.id === activePuzzle.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPuzzle(p.id)}
              className={`min-h-[48px] text-left rounded-xl px-3 sm:px-3.5 py-2.5 border text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                current
                  ? 'bg-[#1F1915] border-[#D9B36C]/70 text-[#F5EFE6] shadow-[inset_0_1px_0_rgba(245,239,230,0.08)]'
                  : 'bg-[#161210] border-[#D9B36C]/18 hover:border-[#D9B36C]/45 hover:bg-[#1F1915] text-[#DDD3C6]'
              }`}
            >
              <span className="leading-snug line-clamp-2">{isZh ? p.titleZh : p.titleEn}</span>
              {solved && <CheckCircle2 className="w-4 h-4 text-[#2EB886] shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
