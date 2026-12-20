import { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RotateCcw,
} from 'lucide-react';
import type { Card, Street } from '../../poker/types';
import type { ArchivedHandRecord } from '../../storage/handArchiveDb';
import { PokerCard } from '../ui/PokerCard';

const STREET_ORDER: Street[] = ['preflop', 'flop', 'turn', 'river'];

const STREET_LABELS: Record<Street, { en: string; zh: string }> = {
  preflop: { en: 'Preflop', zh: '翻前' },
  flop: { en: 'Flop', zh: '翻牌' },
  turn: { en: 'Turn', zh: '转牌' },
  river: { en: 'River', zh: '河牌' },
};

const SUIT_SYMBOLS: Record<Card['suit'], string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

export function getBoardCountForStreet(street: Street, totalBoardLen: number): number {
  const clamped = Math.max(0, Math.min(5, totalBoardLen));
  if (street === 'preflop') return 0;
  if (street === 'flop') return Math.min(3, clamped);
  if (street === 'turn') return Math.min(4, clamped);
  return clamped;
}

export function formatCardShort(card: Card): string {
  const rank = card.rank === 'T' ? '10' : card.rank;
  return `${rank}${SUIT_SYMBOLS[card.suit]}`;
}

export function formatHandReplayText(
  hand: ArchivedHandRecord,
  opts: { isZh: boolean; venueName: string; modeLabel: string }
): string {
  const { isZh, venueName, modeLabel } = opts;
  const heroCardsStr = hand.heroCards
    ? hand.heroCards.map(formatCardShort).join(' ')
    : '--';
  const boardStr =
    hand.board.length > 0 ? hand.board.map(formatCardShort).join(' ') : isZh ? '无公共牌' : 'No board';
  const signedBb =
    hand.deltaBb > 0
      ? `+${hand.deltaBb.toFixed(1)} BB`
      : `${hand.deltaBb.toFixed(1)} BB`;

  const lines: string[] = [
    isZh
      ? `TurnRiver 第 ${hand.handNumber} 手 · ${venueName} · ${modeLabel}`
      : `TurnRiver Hand #${hand.handNumber} · ${venueName} · ${modeLabel}`,
    isZh
      ? `手牌 (${hand.heroPosition}): ${heroCardsStr} | 公共牌: ${boardStr}`
      : `Hero (${hand.heroPosition}): ${heroCardsStr} | Board: ${boardStr}`,
    isZh
      ? `底池: ${hand.potBb.toFixed(1)} BB | 结果: ${signedBb}`
      : `Pot: ${hand.potBb.toFixed(1)} BB | Result: ${signedBb}`,
  ];

  if (hand.actionLog.length > 0) {
    lines.push(isZh ? '--- 行动回放 ---' : '--- Action Replay ---');
    for (const entry of hand.actionLog) {
      const st = isZh ? STREET_LABELS[entry.street].zh : STREET_LABELS[entry.street].en;
      lines.push(`[${st}] ${entry.seatName} (${entry.position}): ${entry.text}`);
    }
  }
  return lines.join('\n');
}

export interface HandReplayStepperProps {
  hand: ArchivedHandRecord;
  fourColor: boolean;
  isZh: boolean;
  venueName: string;
  modeLabel: string;
}

export function HandReplayStepper({
  hand,
  fourColor,
  isZh,
  venueName,
  modeLabel,
}: HandReplayStepperProps) {
  const totalSteps = hand.actionLog.length;
  // Start at final step so the complete board & outcome are visible immediately,
  // while players can scrub backward or jump to any street to replay step-by-step.
  const [stepIdx, setStepIdx] = useState<number>(Math.max(0, totalSteps - 1));
  const [copied, setCopied] = useState(false);

  const clampedStepIdx = totalSteps > 0 ? Math.max(0, Math.min(totalSteps - 1, stepIdx)) : 0;
  const currentEntry = totalSteps > 0 ? hand.actionLog[clampedStepIdx] : null;
  const activeStreet: Street = currentEntry?.street ?? hand.finalStreet;

  const streetFirstIndex = useMemo(() => {
    const map = new Map<Street, number>();
    hand.actionLog.forEach((entry, idx) => {
      if (!map.has(entry.street)) {
        map.set(entry.street, idx);
      }
    });
    return map;
  }, [hand.actionLog]);

  const availableStreets = useMemo(
    () => STREET_ORDER.filter((st) => streetFirstIndex.has(st)),
    [streetFirstIndex]
  );

  const visibleBoardCount =
    totalSteps > 0
      ? getBoardCountForStreet(activeStreet, hand.board.length)
      : hand.board.length;

  const gradedAudits = useMemo(
    () => hand.audits.filter((a) => !a.ungraded),
    [hand.audits]
  );

  const handleCopySummary = async () => {
    const text = formatHandReplayText(hand, { isZh, venueName, modeLabel });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid={`hand-replay-stepper-${hand.id}`}
      className="border-t border-[#D9B36C]/18 bg-[#0D0B0A] px-4 py-4 space-y-4"
    >
      {/* Interactive Replay Header + Street Jump Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {availableStreets.length > 0 && (
            <div
              role="group"
              aria-label={isZh ? '按阶段跳转回放' : 'Jump replay by street'}
              className="flex flex-wrap items-center gap-1"
            >
              {availableStreets.map((st) => {
                const isCurrent = activeStreet === st;
                const jumpIdx = streetFirstIndex.get(st) ?? 0;
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => setStepIdx(jumpIdx)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#D9B36C] border-[#D9B36C] text-[#14100C]'
                        : 'bg-[#161210] border-[#D9B36C]/20 text-[#B8ABA0] hover:text-[#F5EFE6] hover:border-[#D9B36C]/45'
                    }`}
                  >
                    {isZh ? STREET_LABELS[st].zh : STREET_LABELS[st].en}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {totalSteps > 1 && (
            <>
              <button
                type="button"
                onClick={() => setStepIdx(0)}
                disabled={clampedStepIdx === 0}
                title={isZh ? '从头回放' : 'Replay from start'}
                aria-label={isZh ? '从头回放' : 'Replay from start'}
                className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-[#E7C787] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid={`replay-prev-${hand.id}`}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                disabled={clampedStepIdx <= 0}
                aria-label={isZh ? '上一步' : 'Previous step'}
                className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-[#F5EFE6] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                className="px-2 font-mono text-[11px] font-bold text-[#E7C787] tabular-nums"
              >
                {clampedStepIdx + 1}/{totalSteps}
              </span>
              <button
                type="button"
                data-testid={`replay-next-${hand.id}`}
                onClick={() => setStepIdx((i) => Math.min(totalSteps - 1, i + 1))}
                disabled={clampedStepIdx >= totalSteps - 1}
                aria-label={isZh ? '下一步' : 'Next step'}
                className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-[#F5EFE6] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            data-testid={`replay-copy-${hand.id}`}
            onClick={() => void handleCopySummary()}
            className="min-h-[32px] px-2.5 rounded-lg bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-[11px] font-semibold text-[#F5EFE6] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#2EB886]" aria-hidden="true" />
                <span>{isZh ? '已复制' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                <span>{isZh ? '复制牌谱' : 'Copy'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Synchronized Board Cards Stage */}
      {hand.board.length > 0 && (
        <div className="rounded-xl bg-[#14100D] border border-[#D9B36C]/16 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#B8ABA0]">
              {isZh ? '桌面公共牌' : 'Shared Board'} ·{' '}
              <span className="text-[#E7C787]">
                {isZh ? STREET_LABELS[activeStreet].zh : STREET_LABELS[activeStreet].en}
              </span>
            </p>
            {currentEntry && (
              <span className="text-[11px] font-semibold text-[#F5EFE6] truncate">
                {currentEntry.seatName} ({currentEntry.position}) · {currentEntry.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {hand.board.map((c, idx) =>
              idx < visibleBoardCount ? (
                <PokerCard
                  key={`${hand.id}-exp-b-${idx}`}
                  card={c}
                  fourColor={fourColor}
                  size="xs"
                />
              ) : (
                <PokerCard
                  key={`${hand.id}-exp-b-hidden-${idx}`}
                  faceDown
                  fourColor={fourColor}
                  size="xs"
                />
              )
            )}
          </div>
        </div>
      )}

      {/* Key Decision Review */}
      {gradedAudits.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#D9B36C]">
            {isZh ? '关键回合复盘' : 'Key Decision Review'}
          </p>
          <div className="space-y-1.5">
            {gradedAudits.map((a, idx) => {
              const matchesStreet = a.street === activeStreet;
              return (
                <div
                  key={idx}
                  className={`rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border transition-colors ${
                    matchesStreet
                      ? 'bg-[#1F1915] border-[#D9B36C]/45'
                      : 'bg-[#161210] border-[#D9B36C]/18'
                  }`}
                >
                  <span className="font-semibold text-[#F5EFE6]">
                    {isZh ? STREET_LABELS[a.street].zh : STREET_LABELS[a.street].en} ·{' '}
                    {isZh ? `你的选择：${a.chosenAction}` : `You chose ${a.chosenAction}`}
                  </span>
                  <span className="text-[#B8ABA0]">
                    {isZh ? `推荐：${a.recommendedAction}` : `Suggested: ${a.recommendedAction}`} ·{' '}
                    <strong className="font-mono text-[#E7C787] tabular-nums">{a.accuracyScore}%</strong>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Clickable Interactive Action Timeline */}
      {hand.actionLog.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#B8ABA0]">
            {isZh ? '行动时间线（点击任意一步可跳转）' : 'Action Timeline (tap any step to jump)'}
          </p>
          <ol className="space-y-1 text-xs text-[#DDD3C6]">
            {hand.actionLog.map((entry, idx) => {
              const isCurrent = idx === clampedStepIdx;
              const isFuture = idx > clampedStepIdx;
              return (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => setStepIdx(idx)}
                    className={`w-full text-left px-2 py-1 rounded-lg flex items-baseline gap-2 cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-[#1F1915] border border-[#D9B36C]/40'
                        : isFuture
                          ? 'opacity-45 hover:opacity-80 border border-transparent'
                          : 'hover:bg-[#161210] border border-transparent'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-bold text-[#B8ABA0] w-14 whitespace-nowrap shrink-0">
                      {isZh
                        ? STREET_LABELS[entry.street].zh
                        : STREET_LABELS[entry.street].en}
                    </span>
                    <span
                      className={
                        entry.isHero ? 'font-bold text-[#E7C787]' : 'text-[#F5EFE6]'
                      }
                    >
                      {entry.seatName} ({entry.position})
                    </span>
                    <span className="text-[#B8ABA0]">{entry.text}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
