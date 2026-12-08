import { useState } from 'react';
import { CheckCircle2, Scale, Sparkles } from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext';

interface ContrastCase {
  id: string;
  titleEn: string;
  titleZh: string;
  decisionEn: string;
  decisionZh: string;
  outcomeEn: string;
  outcomeZh: string;
  verdictGoodDecision: boolean;
  explanationEn: string;
  explanationZh: string;
}

const CASES: readonly ContrastCase[] = [
  {
    id: 'good-lost',
    titleEn: 'Case A: 80% Favorite Loses on the River',
    titleZh: '案例 A：80% 胜率在河牌被反超',
    decisionEn: 'You call all-in on the Turn needing 40% equity, and you hold 80% equity.',
    decisionZh: '转牌圈你需要 40% 胜率即可跟注全下，而你实际拥有 80% 胜率。',
    outcomeEn: 'River hits your opponent’s 20% card. You lose the pot.',
    outcomeZh: '河牌恰好发出对手仅有的 20% 补牌，你输掉了底池。',
    verdictGoodDecision: true,
    explanationEn: 'Sound decision! Winning 80% when you only need 40% is massively profitable over time. Losing 1 in 5 times is expected variance.',
    explanationZh: '正确决策！仅需 40% 却拥有 80% 胜率长期大赚；每 5 次输 1 次属于正常数学波动。',
  },
  {
    id: 'bad-won',
    titleEn: 'Case B: 18% Underdog Spikes a Lucky River',
    titleZh: '案例 B：18% 弱牌河牌奇迹逆转',
    decisionEn: 'You call all-in on the Turn needing 45% equity, while holding only 18% equity.',
    decisionZh: '转牌圈你需要 45% 胜率才能跟注，但你手牌仅有 18% 胜率。',
    outcomeEn: 'River spikes your miracle card! You win the whole pot.',
    outcomeZh: '河牌发出奇迹救命牌！你赢下了全部底池。',
    verdictGoodDecision: false,
    explanationEn: 'Bad decision despite winning! Paying 45% price for an 18% chance loses chips rapidly in the long run. Crediting this play is Outcome Bias.',
    explanationZh: '即便赢池仍是坏决策！花 45% 的代价去买 18% 的概率长期必亏，因侥幸赢牌而肯定它就是结果偏差。',
  },
];

export function OutcomeContrastWidget() {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const [guesses, setGuesses] = useState<Record<string, 'good' | 'bad'>>({});

  return (
    <section
      aria-label={isZh ? '决策与结果分离对照卡' : 'Decision vs Outcome Contrast'}
      className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <Scale className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-white">
          {isZh
            ? '互动对照：先评判决策，再看结果偏差'
            : 'Interactive Contrast: Judge the Decision, Not the Outcome'}
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CASES.map((c) => {
          const guess = guesses[c.id];
          const isCorrect =
            guess !== undefined &&
            ((guess === 'good' && c.verdictGoodDecision) ||
              (guess === 'bad' && !c.verdictGoodDecision));

          return (
            <div
              key={c.id}
              className="bg-[#0E1614] border border-[#1F2F29] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#E5B95C]">
                  {isZh ? c.titleZh : c.titleEn}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  <strong>{isZh ? '决策时：' : 'At Decision: '}</strong>
                  {isZh ? c.decisionZh : c.decisionEn}
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  <strong>{isZh ? '发牌结果：' : 'Outcome: '}</strong>
                  {isZh ? c.outcomeZh : c.outcomeEn}
                </p>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGuesses((prev) => ({ ...prev, [c.id]: 'good' }))}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      guess === 'good'
                        ? isCorrect
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-[#121C19] border-[#243630] text-slate-200 hover:text-white'
                    }`}
                  >
                    {isZh ? '好决策' : 'Good Decision'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuesses((prev) => ({ ...prev, [c.id]: 'bad' }))}
                    className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      guess === 'bad'
                        ? isCorrect
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-[#121C19] border-[#243630] text-slate-200 hover:text-white'
                    }`}
                  >
                    {isZh ? '坏决策' : 'Bad Decision'}
                  </button>
                </div>

                {guess !== undefined && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`text-xs rounded-lg p-2.5 border leading-relaxed flex items-start gap-2 ${
                      isCorrect
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                        : 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>{isZh ? c.explanationZh : c.explanationEn}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
