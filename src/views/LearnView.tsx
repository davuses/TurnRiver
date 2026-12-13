import { useState } from 'react';
import { ArrowRight, CheckCircle2, Play, Sparkles } from 'lucide-react';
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
      <section className="club-panel rounded-2xl p-6 sm:p-8 border-t-2 border-t-emerald-400 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
              {isZh ? '打 5 手真牌，轻松学会德州。' : 'Learn poker by playing 5 real hands.'}
            </h1>
            <p className="text-sm sm:text-base text-[#B7C7DF] leading-relaxed">
              {isZh
                ? '没有冗长教材，也不考枯燥公式。直接坐上牌桌，每手只看一句温柔小提示，随时暂停或跳过。'
                : 'No rulebook walls and no math exams. Sit at a calm table with one short tip per hand, untimed and stress-free.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="learn-start-guided"
            onClick={onStartGuidedHands}
            className="min-h-[52px] px-6 py-3 rounded-xl font-bold text-[15px] bg-emerald-400 hover:bg-emerald-300 text-[#0B1713] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-[0_10px_24px_rgba(52,211,153,0.28)]"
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
              <div
                key={step.step}
                className={`rounded-xl p-3.5 border space-y-1.5 ${
                  done
                    ? 'bg-emerald-500/12 border-emerald-400/40'
                    : 'bg-[#0E1624] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-300">
                    {isZh ? `第 ${step.step} 手` : `Hand ${step.step}`}
                  </span>
                  {done && <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
                </div>
                <p className="text-sm font-bold text-white">
                  {isZh ? step.titleZh : step.titleEn}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Hand Rankings Ladder (Visual, 1-tap inspection) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-white">
              {isZh ? '牌型大小一览（从大到小）' : 'What beats what (strongest to weakest)'}
            </h2>
            <p className="text-sm text-[#9BAEC8]">
              {isZh
                ? '点击任意牌型，立刻查看 5 张牌图解。'
                : 'Tap any hand to see its exact 5-card example.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPuzzles}
            className="text-sm font-semibold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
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
                      ? 'bg-[#F2C45A] text-[#111622] border-[#F2C45A] font-extrabold'
                      : 'bg-[#121B2B] text-[#DCE6F5] border-white/10 hover:border-white/25 font-semibold'
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold tabular-nums w-5 ${
                      selected ? 'text-[#111622]/75' : 'text-amber-300'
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
          <div className="lg:col-span-7 felt-brooklyn rounded-2xl p-6 sm:p-8 border border-white/15 space-y-5 text-center">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-amber-200">
                #{activeRank.rank} / 10
              </p>
              <h3 className="text-2xl font-extrabold text-white">
                {isZh ? activeRank.nameZh : activeRank.nameEn}
              </h3>
              <p className="text-sm sm:text-base text-[#E2EEF0] max-w-md mx-auto">
                {isZh ? activeRank.shortZh : activeRank.shortEn}
              </p>
            </div>

            <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 flex-wrap">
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
          <h2 className="text-2xl font-bold text-white">
            {isZh ? '牌桌常用词（只讲真正用得上的）' : 'The only poker words you need'}
          </h2>
          <p className="text-sm text-[#9BAEC8]">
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
                className="club-panel rounded-xl p-4 space-y-1.5"
              >
                <h3 className="text-base font-bold text-amber-200">{term.label}</h3>
                <p className="text-sm text-[#DCE6F5] leading-relaxed">{term.short}</p>
                <p className="text-[13px] text-[#8FA4C2] leading-snug">{term.example}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
