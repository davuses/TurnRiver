import { useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Play, Sparkles } from 'lucide-react';
import { GUIDED_STEPS } from '../data/guidedHands';
import { HAND_RANK_LADDER } from '../data/puzzlesCatalog';
import { ESSENTIAL_TERM_IDS, getTermText } from '../data/pokerTerms';
import type { ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { PokerCard } from '../components/ui/PokerCard';

export interface LearnViewProps {
  profile: ClubProfileState;
  onStartGuidedHands: () => void;
  onOpenPuzzles: () => void;
}

export function LearnView({
  profile,
  onStartGuidedHands,
  onOpenPuzzles,
}: LearnViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const [selectedRank, setSelectedRank] = useState<number>(1);
  const activeRank = HAND_RANK_LADDER.find((r) => r.rank === selectedRank) ?? HAND_RANK_LADDER[0];

  return (
    <div className="max-w-[1100px] mx-auto px-3 sm:px-6 pt-5 pb-24 lg:pb-14 space-y-12">
      {/* Play-to-Learn Hero: 5 Guided Hands */}
      <section className="club-panel rounded-2xl p-6 sm:p-8 border-t-2 border-t-[#D9B36C] space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#F5EFE6] tracking-[-0.02em]">
                {isZh ? '打 5 手真牌，轻松学会德州。' : 'Learn poker by playing 5 real hands.'}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0E4D3A]/45 border border-[#2EB886]/45 font-mono text-xs font-bold text-emerald-200 tabular-nums shrink-0">
                {Math.min(5, profile.guidedHandsDone)}/5
              </span>
            </div>
            <p className="text-sm sm:text-base text-[#B8ABA0] leading-relaxed">
              {isZh
                ? '没有冗长教材，也不考枯燥公式。直接坐上牌桌，每手只看一句温柔小提示，随时暂停或跳过。'
                : 'No rulebook walls and no math exams. Sit at a calm table with one short tip per hand, untimed and stress-free.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="learn-start-guided"
            onClick={onStartGuidedHands}
            className="min-h-[52px] px-6 py-3 rounded-xl font-bold text-[15px] bg-[#2EB886] hover:bg-[#38C994] text-[#0D0B0A] inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer shadow-[0_10px_24px_rgba(46,184,134,0.28)]"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>
              {profile.guidedCompleted
                ? isZh
                  ? '再玩一次 5 手引导'
                  : 'Replay 5 Guided Hands'
                : isZh
                ? '开始 5 手引导对局'
                : 'Start 5 Guided Hands'}
            </span>
          </button>
        </div>

        {/* The 5 Bite-Sized Milestones */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {GUIDED_STEPS.map((step) => {
            const done = profile.guidedHandsDone >= step.step;
            return (
              <button
                key={step.step}
                type="button"
                onClick={onStartGuidedHands}
                className={`text-left rounded-xl p-3.5 border space-y-1.5 cursor-pointer transition-colors ${
                  done
                    ? 'bg-[#0E4D3A]/35 border-[#2EB886]/50 hover:border-[#2EB886]/75'
                    : 'bg-[#110D0B] border-[#D9B36C]/18 hover:border-[#D9B36C]/45 hover:bg-[#1A1411]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#D9B36C] tabular-nums">
                    {isZh ? `第 ${step.step} 手` : `Hand ${step.step}`}
                  </span>
                  {done && <CheckCircle2 className="w-4 h-4 text-[#2EB886]" aria-hidden="true" />}
                </div>
                <p className="text-sm font-bold text-[#F5EFE6]">
                  {isZh ? step.titleZh : step.titleEn}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Hand Rankings Ladder (Visual, 1-tap inspection) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-[#F5EFE6]">
              {isZh ? '牌型大小一览（从大到小）' : 'What beats what (strongest to weakest)'}
            </h2>
            <p className="text-sm text-[#B8ABA0]">
              {isZh
                ? '点击任意牌型，立刻查看 5 张牌图解。'
                : 'Tap any hand to see its exact 5-card example.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPuzzles}
            className="text-sm font-semibold text-[#D9B36C] hover:text-[#E7C787] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{isZh ? '用小谜题练练眼力' : 'Test yourself with quick puzzles'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Rank Selector */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-2">
            {HAND_RANK_LADDER.map((item) => {
              const selected = item.rank === activeRank.rank;
              return (
                <button
                  key={item.rank}
                  type="button"
                  onClick={() => setSelectedRank(item.rank)}
                  className={`min-h-[46px] text-left rounded-xl px-3.5 py-2.5 border flex items-center gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#D9B36C] text-[#14100C] border-[#D9B36C] font-extrabold shadow-[0_6px_18px_rgba(217,179,108,0.22)]'
                      : 'bg-[#161210] text-[#F5EFE6] border-[#D9B36C]/18 hover:border-[#D9B36C]/45 hover:bg-[#1F1915] font-semibold'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-extrabold tabular-nums w-6 ${
                      selected ? 'text-[#14100C]/75' : 'text-[#D9B36C]'
                    }`}
                  >
                    #{item.rank}
                  </span>
                  <span className="text-sm truncate">{isZh ? item.nameZh : item.nameEn}</span>
                </button>
              );
            })}
          </div>

          {/* Live 5-Card Visual Preview */}
          <div className="relative lg:col-span-7 felt-brooklyn rounded-2xl px-3.5 py-6 sm:p-8 border border-[#D9B36C]/35 space-y-5 text-center overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#D9B36C]/22"
            />
            <div className="relative z-10 space-y-2">
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  aria-label={isZh ? '上一个牌型' : 'Previous hand rank'}
                  onClick={() =>
                    setSelectedRank((r) => (r <= 1 ? HAND_RANK_LADDER.length : r - 1))
                  }
                  className="w-8 h-8 rounded-full bg-[#0D0B0A]/55 hover:bg-[#0D0B0A]/80 border border-[#D9B36C]/35 text-[#E7C787] inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <p className="inline-flex items-center px-3 py-1 rounded-full bg-[#0D0B0A]/50 border border-[#D9B36C]/35 font-mono text-xs font-bold text-[#E7C787] tabular-nums">
                  #{activeRank.rank} / 10
                </p>
                <button
                  type="button"
                  aria-label={isZh ? '下一个牌型' : 'Next hand rank'}
                  onClick={() =>
                    setSelectedRank((r) => (r >= HAND_RANK_LADDER.length ? 1 : r + 1))
                  }
                  className="w-8 h-8 rounded-full bg-[#0D0B0A]/55 hover:bg-[#0D0B0A]/80 border border-[#D9B36C]/35 text-[#E7C787] inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#F5EFE6]">
                {isZh ? activeRank.nameZh : activeRank.nameEn}
              </h3>
              <p className="text-sm sm:text-base text-[#F5EFE6]/90 max-w-md mx-auto leading-relaxed">
                {isZh ? activeRank.shortZh : activeRank.shortEn}
              </p>
            </div>

            <div className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
              {activeRank.cards.map((c, idx) => (
                <PokerCard
                  key={`${activeRank.rank}-${idx}`}
                  card={c}
                  fourColor={profile.fourColorDeck}
                  size="md"
                  winner
                  animateDeal
                  dealDelayMs={idx * 45}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Essential Poker Words — Few, Necessary, Always Explained */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#F5EFE6]">
            {isZh ? '牌桌常用词（只讲真正用得上的）' : 'The only poker words you need'}
          </h2>
          <p className="text-sm text-[#B8ABA0]">
            {isZh
              ? '不用背复杂黑话，这几个词就足够畅玩任何一局德州。'
              : 'Skip the confusing jargon. These plain everyday words cover an entire night of poker.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ESSENTIAL_TERM_IDS.map((id) => {
            const term = getTermText(id, locale);
            return (
              <div
                key={id}
                className="club-panel rounded-xl p-4 sm:p-5 space-y-2 hover:border-[#D9B36C]/40 transition-colors"
              >
                <h3 className="font-display text-base font-bold text-[#E7C787]">{term.label}</h3>
                <p className="text-sm text-[#F5EFE6] leading-relaxed">{term.short}</p>
                <p className="text-[13px] text-[#B8ABA0] leading-snug pt-1.5 border-t border-[#D9B36C]/15">
                  <span className="italic text-[#D9B36C]/85 mr-1">
                    {isZh ? '举例：' : 'Example:'}
                  </span>
                  {term.example}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
