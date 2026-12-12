import { ordered } from '../../learning/options';
import { useState } from 'react';
import { CheckCircle2, Lightbulb, ShieldCheck } from 'lucide-react';
import type { RubricAssessmentItem } from '../../content';
import type { ItemAttemptRecord, RubricGradeResult } from '../../learning';
import { cardCodeToCard, parseCardCodes } from '../../domain';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface RubricAssessmentCardProps {
  seed: number;
  onHint: () => void;
  previouslyHinted: boolean;
  index: number;
  item: RubricAssessmentItem;
  fourColor: boolean;
  attemptRecord?: ItemAttemptRecord;
  lastGrade?: RubricGradeResult;
  onSubmit: (
    item: RubricAssessmentItem,
    selectedActionId: string,
    selectedReasoningIds: string[],
    hinted: boolean
  ) => void;
}

export function RubricAssessmentCard({
  seed, onHint, previouslyHinted, index,
  item,
  fourColor,
  attemptRecord,
  lastGrade,
  onSubmit,
}: RubricAssessmentCardProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [selectedAction, setSelectedAction] = useState<string>('');
  const [selectedReasoning, setSelectedReasoning] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<'low' | 'medium' | 'high'>('medium');
  const [hintVisible, setHintVisible] = useState(previouslyHinted);

  const toggleReasoning = (id: string) => {
    setSelectedReasoning((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const canSubmit = selectedAction.length > 0 && selectedReasoning.length > 0;

  return (
    <div
      data-testid={`rubric-item-${item.itemId}`}
      className="bg-[#0A100E] border border-[#1B2823] rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 flex-1 min-w-[200px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200">
              {isZh ? '条件策略评分 (Rubric)' : 'Conditional Rubric'}
            </span>
            {item.counterfactualVariantId && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-200">
                {isZh ? '对照变体' : 'Counterfactual Pair'}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
              <ShieldCheck className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              {isZh ? '示例基线 · 作者校验' : 'Illustrative · Author-Verified'}
            </span>
          </div>
          <p className="text-sm font-medium text-white leading-snug pt-1">
            {index + 1}. {item.prompt[locale]}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {attemptRecord?.unhintedPassed && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '练习正确' : 'Practice correct'}</span>
            </span>
          )}
          {!hintVisible && !attemptRecord?.unhintedPassed && (
            <button
              type="button"
              onClick={() => { onHint(); setHintVisible(true); }}
              className="min-h-[32px] px-2.5 py-1 rounded-md bg-[#131E1A] border border-[#243630] text-[11px] text-amber-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Lightbulb className="w-3 h-3" aria-hidden="true" />
              <span>{isZh ? '查看提示 (不计入掌握)' : 'Hint (excludes mastery)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit Assumptions Box */}
      <div className="rounded-lg bg-[#0E1614] border border-[#1E2D28] px-3 py-2 text-[11px] text-slate-300 space-y-0.5">
        <div className="font-semibold text-emerald-300">
          {isZh ? '给定前提假设：' : 'Explicit Assumptions:'}
        </div>
        {item.assumptions.map((a, i) => (
          <div key={i}>• {a[locale]}</div>
        ))}
      </div>

      {/* Cards if present */}
      {item.cards && (
        <div className="flex flex-wrap items-center gap-4">
          {item.cards.hero && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-slate-400 mr-1">Hero</span>
              {parseCardCodes(item.cards.hero).map((c, cIdx) => (
                <PlayingCard key={`${c}-${cIdx}`} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
              ))}
            </div>
          )}
          {item.cards.board && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-slate-400 mr-1">{isZh ? '公牌' : 'Board'}</span>
              {parseCardCodes(item.cards.board).map((c, cIdx) => (
                <PlayingCard key={`${c}-${cIdx}`} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
              ))}
            </div>
          )}
        </div>
      )}

      {hintVisible && (
        <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {item.hint[locale]}
        </div>
      )}

      {/* Step 1: Choose Action */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-300">
          {isZh ? '第 1 步：选择路线（多条合理路线均可满分）' : 'Step 1: Choose Action (equally supported lines earn full credit)'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ordered(item.actionOptions, o => item.acceptedAlternatives.includes(o.id), seed, index).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedAction(opt.id)}
              className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors cursor-pointer ${
                selectedAction === opt.id
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#0E1614] border-[#1F2F29] text-slate-200 hover:border-slate-500'
              }`}
            >
              {opt.label[locale]}
            </button>
          ))}
        </div>
      </div>

      {/* Step 2: Select Core Reasoning */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-300">
          {isZh ? '第 2 步：勾选核心推理依据（可多选，避开误区）' : 'Step 2: Select Core Reasoning (avoid misconceptions)'}
        </div>
        <div className="space-y-1.5">
          {ordered(item.reasoningOptions, o => item.requiredReasoningIds.includes(o.id), seed >>> 5, index).map((rOpt) => {
            const checked = selectedReasoning.includes(rOpt.id);
            return (
              <label
                key={rOpt.id}
                className={`flex items-start gap-2.5 min-h-[42px] px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-sky-500/15 border-sky-400/60 text-sky-100'
                    : 'bg-[#0E1614] border-[#1F2F29] text-slate-300 hover:border-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleReasoning(rOpt.id)}
                  className="mt-0.5 rounded border-slate-500"
                />
                <span>{rOpt.label[locale]}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isZh ? '提交前信心评估' : 'Pre-commit confidence'}>
          <span className="text-[11px] text-slate-400 mr-1">
            {isZh ? '信心：' : 'Confidence:'}
          </span>
          {(['low', 'medium', 'high'] as const).map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={confidence === level}
              onClick={() => setConfidence(level)}
              className={`min-h-[32px] px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                confidence === level
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-[#0E1614] border-[#1F2F29] text-slate-300 hover:border-slate-500'
              }`}
            >
              {level === 'low'
                ? isZh ? '低' : 'Low'
                : level === 'medium'
                  ? isZh ? '中' : 'Medium'
                  : isZh ? '高' : 'High'}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => onSubmit(item, selectedAction, selectedReasoning, hintVisible)}
          className="min-h-[44px] px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs sm:text-sm font-semibold text-white cursor-pointer"
        >
          {isZh ? '提交动作与推理评分' : 'Submit Action & Reasoning'}
        </button>
      </div>

      {lastGrade && (
        <div
          role="status"
          aria-live="polite"
          className={`text-xs rounded-lg p-3 border space-y-1.5 leading-relaxed ${
            lastGrade.passed
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="font-semibold">
            {lastGrade.passed
              ? isZh
                ? '通过！动作与条件推理均符合前提假设。'
                : 'Passed! Both your action and conditional reasoning match the assumptions.'
              : isZh
              ? '未完全通过：请查看下方动作与推理反馈。'
              : 'Not yet passed: review the action and reasoning feedback below.'}
          </div>
          <div>{lastGrade.actionFeedback[locale]}</div>
          <div className="text-slate-200 pt-1 border-t border-white/10">
            {lastGrade.reasoningFeedback[locale]}
          </div>
          {lastGrade.disqualifiedByMisconception && (
            <div className="text-amber-300 font-medium">
              {isZh
                ? '提示：你勾选了一项典型概念误区，取消该选项后可重新提交。'
                : 'Note: You selected a disqualifying misconception—uncheck it and resubmit.'}
            </div>
          )}
          {!lastGrade.passed && confidence === 'high' && (
            <div className="text-amber-200 font-medium">
              {isZh
                ? '高信心纠偏提醒：你在本题选择了“高信心”但未通过，请重点复核前提假设与决定性变量。'
                : 'Calibration alert: High confidence on a missed check—re-examine the explicit assumptions and decisive variable.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
