import { useEffect, useId, useRef } from 'react';
import { Award, BarChart3, Coins, RotateCcw, Swords, Trophy, X } from 'lucide-react';
import type { AiDifficulty } from '../../ai/types';
import { VENUE_BY_ID } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import type { CompletedMatchRecord } from '../../storage/matchRecords';

export interface MatchSummaryDialogProps {
  record: CompletedMatchRecord | null;
  onRematch: () => void;
  onOpenMyGame: () => void;
  onClose: () => void;
}

const DIFFICULTY_LABELS: Record<AiDifficulty, { en: string; zh: string }> = {
  relaxed: { en: 'Relaxed', zh: '休闲' },
  balanced: { en: 'Balanced', zh: '标准' },
  sharp: { en: 'Sharp', zh: '进阶' },
  expert: { en: 'Expert', zh: '大师' },
};

function formatSignedBb(val: number): string {
  if (val > 0) return `+${val.toFixed(1)} BB`;
  if (val < 0) return `${val.toFixed(1)} BB`;
  return '0.0 BB';
}

export function MatchSummaryDialog({
  record,
  onRematch,
  onOpenMyGame,
  onClose,
}: MatchSummaryDialogProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const rematchBtnRef = useRef<HTMLButtonElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const open = record !== null;

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      rematchBtnRef.current?.focus();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const getHeadline = (rec: CompletedMatchRecord): { title: string; subtitle: string } => {
    if (rec.kind === 'hu_freezeout') {
      if (rec.won) {
        return {
          title: isZh ? '1v1 淘汰赛夺冠！' : 'Freezeout Duel Champion!',
          subtitle: isZh
            ? `经过 ${rec.handsPlayed} 手激战，你拿下了对手全部筹码。`
            : `You captured every chip across ${rec.handsPlayed} hands.`,
        };
      }
      return {
        title: isZh ? '1v1 淘汰赛结束' : 'Freezeout Duel Complete',
        subtitle: isZh
          ? `你坚持了 ${rec.handsPlayed} 手牌。所有牌局已自动归档，去复盘再战一局！`
          : `You battled for ${rec.handsPlayed} hands. Every hand is saved in My Game for review.`,
      };
    }

    const label = rec.kind === 'rated_cash_100'
      ? isZh
        ? '100 手定级挑战完成'
        : '100-Hand Challenge Complete'
      : isZh
        ? '50 手定级挑战完成'
        : '50-Hand Challenge Complete';

    if (rec.ratingTier === 'master') {
      return {
        title: label,
        subtitle: isZh
          ? '统治级发挥！你的盈利速度已达到俱乐部顶尖水准。'
          : 'Standout session — your win pace beat the table convincingly.',
      };
    }
    if (rec.ratingTier === 'strong') {
      return {
        title: label,
        subtitle: isZh
          ? '稳健盈利收官，成绩已记入你的定级战绩簿。'
          : 'Solid winning session — logged into your match ledger.',
      };
    }
    if (rec.ratingTier === 'even') {
      return {
        title: label,
        subtitle: isZh
          ? '势均力敌的较量！查看复盘寻找几个关键提升点。'
          : 'A close, hard-fought stretch — check My Game to spot a few key edges.',
      };
    }
    return {
      title: label,
      subtitle: isZh
        ? '这一轮波动偏大，所有牌局已保存，随时在我的战绩里逐手回看。'
        : 'Tough run this round — every hand is archived in My Game to review.',
    };
  };

  const tierBadge = (rec: CompletedMatchRecord): { label: string; cls: string } => {
    if (rec.kind === 'hu_freezeout') {
      return rec.won
        ? {
            label: isZh ? '胜出' : 'Victory',
            cls: 'bg-[#0F4D3A]/75 text-[#A7F3D0] border-[#2EB886]/45',
          }
        : {
            label: isZh ? '惜败' : 'Runner-Up',
            cls: 'bg-[#2A1217] text-[#FDA4AF] border-[#D94254]/45',
          };
    }
    if (rec.ratingTier === 'master') {
      return {
        label: isZh ? '大师级表现' : 'Master Pace',
        cls: 'bg-[#D9B36C]/18 text-[#E7C787] border-[#D9B36C]/45',
      };
    }
    if (rec.ratingTier === 'strong') {
      return {
        label: isZh ? '盈利收官' : 'Winning Pace',
        cls: 'bg-[#0F4D3A]/75 text-[#A7F3D0] border-[#2EB886]/45',
      };
    }
    if (rec.ratingTier === 'even') {
      return {
        label: isZh ? '旗鼓相当' : 'Even Pace',
        cls: 'bg-[#1F1915] text-[#F5EFE6] border-[#D9B36C]/30',
      };
    }
    return {
      label: isZh ? '逆风历练' : 'Tough Run',
      cls: 'bg-[#2A1217] text-[#FDA4AF] border-[#D94254]/45',
    };
  };

  const headline = record ? getHeadline(record) : null;
  const badge = record ? tierBadge(record) : null;
  const venue = record ? VENUE_BY_ID[record.venueId] : null;
  const winPct = record
    ? Math.round((record.handsWon / Math.max(1, record.handsPlayed)) * 100)
    : 0;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="match-summary-dialog"
      onCancel={onClose}
      onClose={onClose}
      onPointerDown={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        pressedOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        if (pressedOutsideRef.current && isOutsideDialog(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="w-[min(540px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/35 shadow-[0_24px_64px_rgba(4,2,2,0.82)] overflow-hidden"
    >
      {record && headline && badge && venue && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/18 bg-[#110D0B]">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#D9B36C]/16 border border-[#D9B36C]/40 text-[#D9B36C] inline-flex items-center justify-center shrink-0">
                {record.kind === 'hu_freezeout' ? (
                  record.won ? (
                    <Trophy className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Swords className="w-5 h-5" aria-hidden="true" />
                  )
                ) : (
                  <Award className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <span className="text-xs font-semibold text-[#B8ABA0]">
                    {isZh
                      ? DIFFICULTY_LABELS[record.botDifficulty].zh
                      : DIFFICULTY_LABELS[record.botDifficulty].en}{' '}
                    · {isZh ? venue.nameZh : venue.nameEn}
                  </span>
                </div>
                <h1 id={titleId} className="text-xl font-bold text-[#F5EFE6] leading-tight">
                  {headline.title}
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? '关闭赛果窗口' : 'Close match summary'}
              className="min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4 overflow-y-auto">
            <p className="text-sm text-[#B8ABA0] leading-relaxed">{headline.subtitle}</p>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#B8ABA0]">
                  {isZh ? '本场净盈亏' : 'Net Results'}
                </p>
                <p
                  data-testid="match-summary-netbb"
                  className={`text-2xl font-extrabold font-mono tabular-nums ${
                    record.netBb > 0
                      ? 'text-[#6EE7B7]'
                      : record.netBb < 0
                        ? 'text-[#FDA4AF]'
                        : 'text-[#F5EFE6]'
                  }`}
                >
                  {formatSignedBb(record.netBb)}
                </p>
                <p className="text-xs font-mono text-[#B8ABA0] tabular-nums">
                  {record.netChips >= 0 ? '+' : ''}
                  {record.netChips.toLocaleString()} {isZh ? '筹码' : 'chips'}
                </p>
              </div>

              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#B8ABA0]">
                  {isZh ? '每百手大盲' : 'Win Rate (BB/100)'}
                </p>
                <p
                  data-testid="match-summary-bb100"
                  className={`text-2xl font-extrabold font-mono tabular-nums ${
                    record.bbPer100 > 0
                      ? 'text-[#6EE7B7]'
                      : record.bbPer100 < 0
                        ? 'text-[#FDA4AF]'
                        : 'text-[#F5EFE6]'
                  }`}
                >
                  {record.bbPer100 > 0 ? '+' : ''}
                  {record.bbPer100.toFixed(1)}
                </p>
                <p className="text-xs font-mono text-[#B8ABA0] tabular-nums">
                  {isZh ? `共 ${record.handsPlayed} 手牌` : `Across ${record.handsPlayed} hands`}
                </p>
              </div>

              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#B8ABA0]">
                  {isZh ? '赢池手数' : 'Hands Won'}
                </p>
                <p className="text-xl font-extrabold font-mono text-[#F5EFE6] tabular-nums">
                  {record.handsWon} / {record.handsPlayed}
                </p>
                <p className="text-xs font-mono text-[#B8ABA0] tabular-nums">{winPct}%</p>
              </div>

              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#B8ABA0]">
                  {isZh ? '关键决策评分' : 'Decision Rating'}
                </p>
                <p className="text-xl font-extrabold font-mono text-[#F5EFE6] tabular-nums">
                  {record.avgDecisionAccuracy !== null ? `${record.avgDecisionAccuracy}%` : '--'}
                </p>
                <p className="text-xs text-[#B8ABA0]">
                  {isZh ? '全部手牌已归档' : 'All hands archived'}
                </p>
              </div>
            </div>

            {record.bonusChips > 0 && (
              <div className="rounded-xl bg-[#D9B36C]/14 border border-[#D9B36C]/38 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[#E7C787] text-sm font-bold">
                  <Coins className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                  <span>{isZh ? '俱乐部奖金已发放' : 'Club Match Bonus Added'}</span>
                </div>
                <span className="text-sm font-extrabold font-mono text-[#E7C787] tabular-nums">
                  +{record.bonusChips.toLocaleString()} {isZh ? '筹码' : 'chips'}
                </span>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-[#D9B36C]/18 bg-[#110D0B]">
            <button
              type="button"
              data-testid="match-summary-open-mygame"
              onClick={() => {
                onClose();
                onOpenMyGame();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-sm font-bold text-[#F5EFE6] inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <BarChart3 className="w-4 h-4 text-[#6EE7B7]" aria-hidden="true" />
              <span>{isZh ? '在我的战绩查看' : 'Review in My Game'}</span>
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
              >
                {isZh ? '关闭' : 'Close'}
              </button>
              <button
                ref={rematchBtnRef}
                type="button"
                data-testid="match-summary-rematch"
                onClick={() => {
                  onClose();
                  onRematch();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-sm font-extrabold text-[#14100C] inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '再来一场' : 'Play Again'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
