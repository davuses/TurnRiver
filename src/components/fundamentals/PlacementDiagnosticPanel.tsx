import { ordered, formSeed } from '../../learning/options';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, Compass, X } from 'lucide-react';
import { PLACEMENT_QUESTIONS, type PlacementEvaluation } from '../../content/placementDiagnostic';
import { REGISTRY_BY_ID } from '../../content/curriculumRegistry';
import type { CanonicalModuleId } from '../../content/types';
import { cardCodeToCard, parseCardCodes } from '../../domain';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface PlacementDiagnosticPanelProps {
  fourColor: boolean;
  onComplete: (answers: Record<string, string>) => PlacementEvaluation;
  onJumpToModule: (moduleId: CanonicalModuleId) => void;
  onClose: () => void;
}

export function PlacementDiagnosticPanel({
  fourColor,
  onComplete,
  onJumpToModule,
  onClose,
}: PlacementDiagnosticPanelProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [seed] = useState(formSeed);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evaluation, setEvaluation] = useState<PlacementEvaluation | null>(null);

  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === PLACEMENT_QUESTIONS.length;

  const handleSubmit = () => {
    const result = onComplete(answers);
    setEvaluation(result);
  };

  return (
    <section
      aria-label={isZh ? '短平快分班诊断测试' : 'Short Placement Diagnostic'}
      className="bg-[#0D1613] border border-emerald-500/40 rounded-xl p-4 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E2E28] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold text-white">
              {isZh ? '分班诊断测试（按模块精准映射）' : 'Skill-Mapped Placement Check'}
            </h2>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-w-[68ch]">
            {isZh
              ? '每道题明确对应 F01–F06 中的具体模块。全部答对某模块题目才会标记为“建议跳过（仍可随时查阅）”；R01-intro 启航导读永远不会自动跳过。'
              : 'Each question maps explicitly to F01–F06. Passing all items for a module marks it Placement-Suggested Skip (still inspectable). R01-intro is never auto-bypassed.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={isZh ? '关闭诊断' : 'Close placement check'}
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#141F1B] border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {!evaluation ? (
        <div className="space-y-4">
          <div className="text-xs text-slate-400 tabular-nums">
            {isZh
              ? `已作答：${answeredCount} / ${PLACEMENT_QUESTIONS.length}`
              : `Answered: ${answeredCount} / ${PLACEMENT_QUESTIONS.length}`}
          </div>

          <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
            {PLACEMENT_QUESTIONS.map((q, idx) => {
              const selected = answers[q.id];
              return (
                <div
                  key={q.id}
                  className="bg-[#0A100E] border border-[#1C2A25] rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-300">
                      {q.targetModuleId} · {REGISTRY_BY_ID[q.targetModuleId].title[locale]}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      #{idx + 1} / {PLACEMENT_QUESTIONS.length}
                    </span>
                  </div>

                  <p className="text-sm text-white font-medium leading-snug">
                    {q.prompt[locale]}
                  </p>

                  {q.cards && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {q.cards.board && (
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-400 mr-1">
                            {isZh ? '公牌' : 'Board'}
                          </span>
                          {parseCardCodes(q.cards.board).map((code, cIdx) => (
                            <PlayingCard
                              key={`${code}-${cIdx}`}
                              card={cardCodeToCard(code)}
                              fourColor={fourColor}
                              size="sm"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    {ordered(q.options, o => o.id === q.expectedOptionId, seed, idx).map((opt) => {
                      const active = selected === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                          aria-pressed={active}
                          className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-400 text-white'
                              : 'bg-[#0E1614] border-[#1F2F29] text-slate-300 hover:text-white'
                          }`}
                        >
                          {opt.label[locale]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1E2E28]">
            <span className="text-xs text-slate-400">
              {allAnswered
                ? isZh
                  ? '全部题目已答完，可提交查看各模块建议。'
                  : 'All questions answered — ready to generate your module map.'
                : isZh
                ? '完成全部题目即可生成精准分班路径。'
                : 'Answer all items to generate your skill-mapped path.'}
            </span>
            <button
              type="button"
              disabled={!allAnswered}
              onClick={handleSubmit}
              className={`min-h-[44px] px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                allAnswered
                  ? 'bg-emerald-500 text-[#04110C] hover:bg-emerald-400 cursor-pointer'
                  : 'bg-[#17231F] text-slate-500 cursor-not-allowed'
              }`}
            >
              <span>{isZh ? '提交诊断并生成路径' : 'Submit Placement Check'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4" role="status" aria-live="polite">
          <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{isZh ? '分班诊断完成' : 'Placement Diagnostic Complete'}</span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {isZh
                ? 'R01-intro 启航导读始终保留为必修第一站。其余 F01–F06 模块已按你的作答逐一标注：'
                : 'R01-intro always stays active as your starting orientation. F01–F06 modules have been mapped individually:'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(['F01', 'F02', 'F03', 'F04', 'F05', 'F06'] as CanonicalModuleId[]).map((modId) => {
              const score = evaluation.perModuleScore[modId];
              const suggestedSkip = evaluation.suggestedSkipModules.includes(modId);
              return (
                <button
                  key={modId}
                  type="button"
                  onClick={() => {
                    onJumpToModule(modId);
                    onClose();
                  }}
                  className="text-left p-3 rounded-lg bg-[#0A100E] border border-[#1E2E28] hover:border-emerald-400/60 transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      {modId} · {REGISTRY_BY_ID[modId].title[locale]}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        suggestedSkip
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {suggestedSkip
                        ? isZh
                          ? '建议跳过'
                          : 'Suggested Skip'
                        : isZh
                        ? '建议学习'
                        : 'Recommended'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {score ? `${score.correct} / ${score.total}` : '—'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                onJumpToModule('R01-intro');
                onClose();
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 text-[#04110C] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>{isZh ? '进入 R01-intro 启航导读' : 'Start with R01-intro'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onJumpToModule(evaluation.firstRecommendedModule);
                onClose();
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141E1B] border border-[#253731] text-slate-200 hover:text-white text-sm font-medium cursor-pointer"
            >
              {isZh
                ? `直达首个推荐模块 (${evaluation.firstRecommendedModule})`
                : `Jump to First Recommended (${evaluation.firstRecommendedModule})`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
