import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, RotateCcw } from 'lucide-react';
import { cardKey, evaluateHand } from '../../poker/evaluator';
import {
  HAND_RANK_TIERS,
  HAND_RECOGNITION_CASES,
  type HandRankTier,
} from '../../poker/handRecognitionDrill';
import { PlayingCard, type CardHighlightState } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';
import { translateHandRank } from '../../i18n/drillContentZh';

const RECOG_SOLVED_STORAGE_KEY = 'turnriver_hand_recog_v1';

function readSolvedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(RECOG_SOLVED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const valid = new Set(HAND_RECOGNITION_CASES.map((c) => c.id));
    return new Set(parsed.filter((s): s is string => typeof s === 'string' && valid.has(s)));
  } catch {
    return new Set();
  }
}

interface NameThatHandDrillProps {
  fourColor: boolean;
}

export function NameThatHandDrill({ fourColor }: NameThatHandDrillProps) {
  const { locale, t } = useLocale();
  const isZh = locale === 'zh-CN';

  const [caseIdx, setCaseIdx] = useState(0);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(readSolvedIds);
  const [wrongPicks, setWrongPicks] = useState<HandRankTier[]>([]);
  const [isSolvedCurrent, setIsSolvedCurrent] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECOG_SOLVED_STORAGE_KEY,
        JSON.stringify(Array.from(solvedIds))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [solvedIds]);

  const current = HAND_RECOGNITION_CASES[caseIdx] ?? HAND_RECOGNITION_CASES[0];
  const evaluated = useMemo(
    () => evaluateHand([...current.hole, ...current.board]),
    [current]
  );
  const bestFiveKeys = useMemo(
    () => new Set(evaluated.bestFive.map(cardKey)),
    [evaluated]
  );
  const evaluatedLabel = translateHandRank(locale, evaluated.label);

  const selectCase = (nextIdx: number) => {
    const wrapped = (nextIdx + HAND_RECOGNITION_CASES.length) % HAND_RECOGNITION_CASES.length;
    setCaseIdx(wrapped);
    setWrongPicks([]);
    setIsSolvedCurrent(false);
    setShowHint(false);
  };

  const handlePick = (tier: HandRankTier) => {
    if (isSolvedCurrent || wrongPicks.includes(tier)) return;
    if (tier === current.answerTier) {
      setIsSolvedCurrent(true);
      setSolvedIds((prev) => new Set(prev).add(current.id));
    } else {
      setWrongPicks((prev) => [...prev, tier]);
      setShowHint(true);
    }
  };

  const handleResetAll = () => {
    setSolvedIds(new Set());
    setCaseIdx(0);
    setWrongPicks([]);
    setIsSolvedCurrent(false);
    setShowHint(false);
  };

  const cardHighlight = (key: string): CardHighlightState => {
    if (!isSolvedCurrent) return 'none';
    return bestFiveKeys.has(key) ? 'used' : 'dimmed';
  };

  const allMastered = solvedIds.size === HAND_RECOGNITION_CASES.length;

  return (
    <div data-testid="name-that-hand-drill" className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#E5B95C]">
            {t('learn.nameHandTitle')} · {caseIdx + 1} / {HAND_RECOGNITION_CASES.length}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-emerald-300">
            {solvedIds.size}/{HAND_RECOGNITION_CASES.length} {t('learn.nameHandSolved')}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {solvedIds.size > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              className="min-h-[34px] px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#0A100E]/90 border border-[#243630] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>{t('learn.nameHandReset')}</span>
            </button>
          )}
          <button
            type="button"
            aria-label={isZh ? '上一手' : 'Previous hand'}
            onClick={() => selectCase(caseIdx - 1)}
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md bg-[#0A100E]/90 border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={isZh ? '下一手' : 'Next hand'}
            onClick={() => selectCase(caseIdx + 1)}
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md bg-[#0A100E]/90 border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 10-Hand Progress Pill Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {HAND_RECOGNITION_CASES.map((item, idx) => {
          const active = idx === caseIdx;
          const done = solvedIds.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectCase(idx)}
              className={`min-h-[32px] min-w-[32px] px-2 py-1 text-xs font-mono rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center ${
                active
                  ? 'bg-emerald-500 text-[#04110C] border-emerald-400 font-semibold'
                  : done
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'
                    : 'bg-[#0A100E]/80 text-slate-400 border-[#1F2D28] hover:text-white'
              }`}
            >
              {idx + 1}
              {done ? ' ✓' : ''}
            </button>
          );
        })}
      </div>

      {/* 7-Card Display: 5 Board + 2 Hole */}
      <div className="flex flex-col items-center gap-3.5 bg-[#0A100E]/80 border border-[#1E2E28] rounded-lg p-3.5 sm:p-4">
        <div className="space-y-1 text-center">
          <span className="text-[11px] font-mono text-amber-200/80 block">
            {isZh ? '公共牌（5 张）' : 'Community Board (5)'}
          </span>
          <div className="flex items-center justify-center gap-1.5 sm:gap-2">
            {current.board.map((c, idx) => (
              <PlayingCard
                key={idx}
                card={c}
                fourColor={fourColor}
                size="sm"
                highlightState={cardHighlight(cardKey(c))}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[#0E1513] border border-[#1F2D28] rounded-lg px-3.5 py-2">
          <span className="text-xs font-semibold text-emerald-300">
            {isZh ? '你的 2 张底牌' : 'Your 2 Hole Cards'}
          </span>
          <div className="flex items-center gap-1.5">
            {current.hole.map((c, idx) => (
              <PlayingCard
                key={idx}
                card={c}
                fourColor={fourColor}
                size="xs"
                highlightState={cardHighlight(cardKey(c))}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 w-full pt-0.5">
          <p className="text-xs font-medium text-white">
            {t('learn.nameHandPrompt')}
          </p>
          {!isSolvedCurrent && !showHint && (
            <button
              type="button"
              data-testid="name-hand-hint-btn"
              onClick={() => setShowHint(true)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-amber-500/12 border border-amber-400/35 text-amber-200 hover:bg-amber-500/20 inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Lightbulb className="w-3 h-3" aria-hidden="true" />
              <span>{t('learn.giveHint')}</span>
            </button>
          )}
        </div>

        {/* 4 Choice Buttons */}
        <div className="grid grid-cols-2 gap-2 w-full">
          {current.optionTiers.map((tier) => {
            const meta = HAND_RANK_TIERS[tier];
            const isCorrectPick = isSolvedCurrent && tier === current.answerTier;
            const isWrongPick = wrongPicks.includes(tier);

            let cls =
              'bg-[#0E1513] border-[#243630] text-slate-200 hover:border-emerald-400/60 hover:text-white';
            if (isCorrectPick) {
              cls = 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold';
            } else if (isWrongPick) {
              cls = 'bg-rose-500/15 border-rose-400/55 text-rose-200/80 line-through';
            } else if (isSolvedCurrent) {
              cls = 'bg-[#0E1513]/60 border-[#1B2823] text-slate-500';
            }

            return (
              <button
                key={tier}
                type="button"
                data-testid={`name-hand-opt-${tier}`}
                disabled={isSolvedCurrent || isWrongPick}
                onClick={() => handlePick(tier)}
                className={`min-h-[42px] px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer disabled:cursor-default flex items-center justify-between gap-2 ${cls}`}
              >
                <span>{meta.label[locale]}</span>
                <span className="text-[10px] font-mono opacity-75">#{meta.rankNumber}</span>
              </button>
            );
          })}
        </div>

        {/* Hint / Retry Callout */}
        {!isSolvedCurrent && (showHint || wrongPicks.length > 0) && (
          <div
            data-testid="name-hand-hint-box"
            className="w-full rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-100"
          >
            <span className="font-semibold text-amber-300 mr-1.5">
              {wrongPicks.length > 0 ? t('learn.retryNoPenalty') : t('learn.hintLabel')}
            </span>
            <span className="text-slate-200">{current.hint[locale]}</span>
          </div>
        )}

        {/* Solved Feedback + Best-5 Confirmation */}
        {isSolvedCurrent && (
          <div
            data-testid="name-hand-feedback"
            className="w-full rounded-lg border border-emerald-400/40 bg-emerald-500/12 px-3.5 py-2.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs leading-relaxed text-emerald-100">
                <span className="font-semibold text-emerald-300 mr-1.5">
                  {t('learn.correct')} ({evaluatedLabel})
                </span>
                <span className="text-slate-200">{current.explanation[locale]}</span>
              </p>
              <button
                type="button"
                onClick={() => selectCase(caseIdx + 1)}
                className="min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#04110C] cursor-pointer shrink-0"
              >
                {t('learn.nameHandNext')}
              </button>
            </div>
            <p className="text-[11px] text-emerald-200/80">
              {isZh
                ? '上方高亮的 5 张牌即为组成此成牌的最佳 5 张组合（其余 2 张不计入）。'
                : 'The 5 highlighted cards above form your exact best 5-card hand (unused cards are dimmed).'}
            </p>
          </div>
        )}

        {/* 10/10 Completion Banner */}
        {allMastered && (
          <div className="w-full rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>{t('learn.nameHandMastered')}</span>
            </span>
            <button
              type="button"
              onClick={handleResetAll}
              className="px-2.5 py-1 rounded-md bg-[#0A100E] border border-emerald-400/40 text-emerald-200 hover:text-white cursor-pointer"
            >
              {t('learn.nameHandReset')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
