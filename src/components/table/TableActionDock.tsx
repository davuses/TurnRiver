import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Award, Eye, Lightbulb, ReceiptText, RotateCcw, Swords, Trophy, Undo2 } from 'lucide-react';
import type { MatchKind } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import { playSliderDetent, playUiDetent } from '../../utils/sound';
import { inspectShortcutTarget, resolveTableActionShortcut } from './actionShortcuts';

export interface TableActionDockProps {
  isHeroTurn: boolean;
  isShowdown: boolean;
  isWaitingOpponent?: boolean;
  waitingText?: string;
  waitingAction?: {
    label: string;
    onClick: () => void;
    testId?: string;
    tone?: 'brass' | 'emerald';
  } | null;
  showdownSecondaryAction?: {
    label: string;
    onClick: () => void;
    testId?: string;
    tone?: 'brass' | 'emerald';
  } | null;
  allInOrFoldOnly?: boolean;
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callChips: number;
  leavesAfterCallChips: number;
  canRaise: boolean;
  isBet: boolean; // true when currentBet === 0 (Bet), false when raising (Raise)
  minRaiseToChips: number;
  maxRaiseToChips: number;
  potChips: number;
  bigBlindChips: number;
  onFold: () => void;
  onCheckOrCall: () => void;
  onRaiseTo: (totalChips: number) => void;
  onNextHand: () => void;
  canDealNextHand?: boolean;
  cupFinished?: { won: boolean; place: number; total: number } | null;
  onRestartCup?: () => void;
  friendsFinished?: {
    winnerName: string;
    isHost: boolean;
    isWinner: boolean;
    handsPlayed: number;
    isSitAndGo?: boolean;
    blindLevel?: number;
    totalSeats?: number;
  } | null;
  onRestartFriendsTable?: () => void;
  onViewFriendsLedger?: () => void;
  matchFinished?: {
    kind: MatchKind;
    won: boolean;
    netBb: number;
    bbPer100: number;
    handsPlayed: number;
  } | null;
  onViewMatchSummary?: () => void;
  onRestartMatch?: () => void;
  coachHint?: string | null;
  onRequestCoachHint?: () => void;
  handRecap?: { badge: string; tone: 'gold' | 'emerald' | 'amber'; line: string } | null;
  onRabbitHunt?: () => void;
  canRewind?: boolean;
  onRewind?: () => void;
  inTheater?: boolean;
  shortcutsDisabled?: boolean;
  soundEnabled?: boolean;
}

export function TableActionDock({
  isHeroTurn,
  isShowdown,
  isWaitingOpponent = false,
  waitingText,
  waitingAction = null,
  showdownSecondaryAction = null,
  allInOrFoldOnly = false,
  canFold,
  canCheck,
  canCall,
  callChips,
  leavesAfterCallChips,
  canRaise,
  isBet,
  minRaiseToChips,
  maxRaiseToChips,
  potChips,
  bigBlindChips,
  onFold,
  onCheckOrCall,
  onRaiseTo,
  onNextHand,
  canDealNextHand = true,
  cupFinished,
  onRestartCup,
  friendsFinished,
  onRestartFriendsTable,
  onViewFriendsLedger,
  matchFinished,
  onViewMatchSummary,
  onRestartMatch,
  coachHint,
  onRequestCoachHint,
  handRecap,
  onRabbitHunt,
  canRewind = false,
  onRewind,
  inTheater = false,
  shortcutsDisabled = false,
  soundEnabled = true,
}: TableActionDockProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [targetChips, setTargetChips] = useState(minRaiseToChips);
  const [confirmAllIn, setConfirmAllIn] = useState(false);

  useEffect(() => {
    setRaiseOpen(false);
    setConfirmAllIn(false);
    setTargetChips(minRaiseToChips);
  }, [isHeroTurn, isShowdown, minRaiseToChips, maxRaiseToChips]);

  const clampTarget = (val: number) => {
    const step = Math.max(1, Math.round(bigBlindChips / 2));
    const snapped = Math.round(val / step) * step;
    return Math.max(minRaiseToChips, Math.min(maxRaiseToChips, snapped));
  };

  const halfPotTarget = clampTarget(Math.max(minRaiseToChips, Math.round(potChips * 0.5)));
  const fullPotTarget = clampTarget(Math.max(minRaiseToChips, potChips));
  const isTargetAllIn = targetChips >= maxRaiseToChips;

  const handleConfirmRaise = () => {
    if (isTargetAllIn && !allInOrFoldOnly && !confirmAllIn) {
      playUiDetent(soundEnabled);
      setConfirmAllIn(true);
      return;
    }
    setRaiseOpen(false);
    setConfirmAllIn(false);
    onRaiseTo(targetChips);
  };

  // Global keyboard shortcuts for Fold (F), Check/Call (C; X check-only), Raise/Bet (R; -/+ adjust, R/Enter confirm, Esc cancel), and Deal Next Hand (Enter / Space)
  const shortcutRuntimeRef = useRef({
    isHeroTurn,
    isShowdown,
    isWaitingOpponent,
    hasMatchFinished: Boolean(matchFinished),
    hasCupFinished: Boolean(cupFinished) || Boolean(friendsFinished),
    canDealNextHand,
    shortcutsDisabled,
    allInOrFoldOnly,
    raiseOpen,
    canFold,
    canCheck,
    canCall,
    canRaise,
    minRaiseToChips,
    maxRaiseToChips,
    bigBlindChips,
    onFold,
    onCheckOrCall,
    onRaiseTo,
    onNextHand,
    clampTarget,
    handleConfirmRaise,
  });
  shortcutRuntimeRef.current = {
    isHeroTurn,
    isShowdown,
    isWaitingOpponent,
    hasMatchFinished: Boolean(matchFinished),
    hasCupFinished: Boolean(cupFinished) || Boolean(friendsFinished),
    canDealNextHand,
    shortcutsDisabled,
    allInOrFoldOnly,
    raiseOpen,
    canFold,
    canCheck,
    canCall,
    canRaise,
    minRaiseToChips,
    maxRaiseToChips,
    bigBlindChips,
    onFold,
    onCheckOrCall,
    onRaiseTo,
    onNextHand,
    clampTarget,
    handleConfirmRaise,
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const rt = shortcutRuntimeRef.current;
      const hasOpenDialog = Boolean(
        document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
      );
      const intent = resolveTableActionShortcut(
        e,
        {
          isHeroTurn: rt.isHeroTurn,
          isShowdown: rt.isShowdown,
          isWaitingOpponent: rt.isWaitingOpponent,
          hasMatchFinished: rt.hasMatchFinished,
          hasCupFinished: rt.hasCupFinished,
          canDealNextHand: rt.canDealNextHand,
          shortcutsDisabled: rt.shortcutsDisabled,
          hasOpenDialog,
          allInOrFoldOnly: rt.allInOrFoldOnly,
          raiseOpen: rt.raiseOpen,
          canFold: rt.canFold,
          canCheck: rt.canCheck,
          canCall: rt.canCall,
          canRaise: rt.canRaise,
        },
        inspectShortcutTarget(e.target)
      );
      if (!intent) return;

      e.preventDefault();
      switch (intent) {
        case 'fold':
          rt.onFold();
          break;
        case 'check_or_call':
          rt.onCheckOrCall();
          break;
        case 'open_raise':
          setTargetChips(rt.minRaiseToChips);
          setConfirmAllIn(false);
          setRaiseOpen(true);
          break;
        case 'confirm_raise':
          rt.handleConfirmRaise();
          break;
        case 'cancel_raise':
          e.stopImmediatePropagation();
          setRaiseOpen(false);
          setConfirmAllIn(false);
          break;
        case 'decrease_raise':
          setTargetChips((v) => rt.clampTarget(v - rt.bigBlindChips));
          setConfirmAllIn(false);
          break;
        case 'increase_raise':
          setTargetChips((v) => rt.clampTarget(v + rt.bigBlindChips));
          setConfirmAllIn(false);
          break;
        case 'all_in_or_fold_shove':
          if (rt.canRaise) {
            rt.onRaiseTo(rt.maxRaiseToChips);
          } else {
            rt.onCheckOrCall();
          }
          break;
        case 'deal_next_hand':
          rt.onNextHand();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div
      data-testid="table-action-dock"
      className={`club-dock rounded-2xl ${
        inTheater
          ? 'relative h-[74px] sm:h-[78px] px-1.5 sm:px-3.5 flex flex-col justify-center'
          : 'relative p-2.5 sm:p-3.5 space-y-2.5'
      }`}
    >
      {/* Optional friendly 1-sentence Coach Hint (floats above Hero zone in Theater so table never shifts & cards stay clear) */}
      {coachHint && isHeroTurn && !isShowdown && (
        <div
          data-testid="coach-hint-banner"
          className={
            inTheater
              ? 'absolute inset-x-0 bottom-[calc(100%+104px)] sm:bottom-[calc(100%+112px)] [@media(max-height:520px)]:bottom-[calc(100%+6px)] z-40 rounded-xl bg-[#161210]/96 border border-[#D9B36C]/45 px-3.5 py-2 text-xs sm:text-sm text-[#F5EFE6] flex items-start gap-2 shadow-[0_14px_34px_rgba(4,2,2,0.75)] backdrop-blur-md'
              : 'rounded-xl bg-[#1F1915] border border-[#D9B36C]/38 px-3.5 py-2 text-xs sm:text-sm text-[#F5EFE6] flex items-start gap-2'
          }
        >
          <Lightbulb className="w-4 h-4 text-[#D9B36C] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-snug">{coachHint}</p>
        </div>
      )}

      {/* Post-Hand 1-Line Recap (omitted in Theater so bottom dock stays fixed-height & never covers Hero) */}
      {!inTheater && isShowdown && handRecap && (
        <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/20 px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span
            className={`px-2 py-0.5 rounded-md font-bold text-xs border ${
              handRecap.tone === 'gold'
                ? 'bg-[#D9B36C]/18 text-[#E7C787] border-[#D9B36C]/35'
                : handRecap.tone === 'emerald'
                  ? 'bg-[#0F4D3A]/70 text-[#A7F3D0] border-[#2EB886]/40'
                  : 'bg-[#1F1915] text-[#E7C787] border-[#D9B36C]/25'
            }`}
          >
            {handRecap.badge}
          </span>
          <span className="text-[#F5EFE6]">{handRecap.line}</span>
        </div>
      )}

      {/* SHOWDOWN / NEXT HAND STATE */}
      {isShowdown || Boolean(matchFinished) ? (
        matchFinished ? (
          <div
            data-testid="dock-match-finished"
            className={
              inTheater
                ? 'h-[54px] flex items-center justify-between gap-2'
                : 'flex flex-col sm:flex-row items-center justify-between gap-3'
            }
          >
            <div className="flex items-center gap-2 font-bold text-xs sm:text-base min-w-0">
              {matchFinished.kind === 'hu_freezeout' ? (
                matchFinished.won ? (
                  <Trophy className="w-5 h-5 text-[#D9B36C] shrink-0" aria-hidden="true" />
                ) : (
                  <Swords className="w-5 h-5 text-[#FDA4AF] shrink-0" aria-hidden="true" />
                )
              ) : (
                <Award className="w-5 h-5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              )}
              <span className={`${inTheater ? 'truncate' : ''} text-[#F5EFE6] font-mono tabular-nums`}>
                {matchFinished.kind === 'hu_freezeout'
                  ? matchFinished.won
                    ? isZh
                      ? `1v1 淘汰赛夺冠！（${matchFinished.handsPlayed} 手）`
                      : `Freezeout Champion! (${matchFinished.handsPlayed} hands)`
                    : isZh
                      ? `1v1 淘汰赛结束 · 坚持 ${matchFinished.handsPlayed} 手`
                      : `Freezeout finished · ${matchFinished.handsPlayed} hands`
                  : isZh
                    ? `${matchFinished.handsPlayed} 手定级完成 · ${matchFinished.netBb >= 0 ? '+' : ''}${matchFinished.netBb.toFixed(1)} BB (${matchFinished.bbPer100 >= 0 ? '+' : ''}${matchFinished.bbPer100.toFixed(1)} BB/100)`
                    : `${matchFinished.handsPlayed}-Hand Rated Complete · ${matchFinished.netBb >= 0 ? '+' : ''}${matchFinished.netBb.toFixed(1)} BB (${matchFinished.bbPer100 >= 0 ? '+' : ''}${matchFinished.bbPer100.toFixed(1)} BB/100)`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              {onViewMatchSummary && (
                <button
                  type="button"
                  data-testid="dock-match-report"
                  onClick={onViewMatchSummary}
                  className={`${
                    inTheater
                      ? 'min-h-[46px] h-[48px] px-3 text-xs whitespace-nowrap'
                      : 'min-h-[48px] flex-1 sm:flex-initial px-4 py-2.5 text-sm'
                  } rounded-xl font-bold bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/35 text-[#E7C787] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors`}
                >
                  <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isZh ? '赛果报告' : 'Match Report'}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="dock-restart-match"
                onClick={onRestartMatch ?? onNextHand}
                className={`${
                  inTheater
                    ? 'min-h-[46px] h-[48px] px-4 text-xs sm:text-sm whitespace-nowrap'
                    : 'min-h-[48px] flex-1 sm:flex-initial px-5 py-2.5 text-sm sm:text-[15px]'
                } rounded-xl font-bold bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(217,179,108,0.26)]`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isZh ? '再来一场' : 'Rematch'}</span>
              </button>
            </div>
          </div>
        ) : cupFinished ? (
          <div
            className={
              inTheater
                ? 'h-[54px] flex items-center justify-between gap-2'
                : 'flex flex-col sm:flex-row items-center justify-between gap-3'
            }
          >
            <div className="flex items-center gap-2 text-[#E7C787] font-bold text-xs sm:text-base min-w-0">
              <Trophy className="w-5 h-5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <span className={inTheater ? 'truncate' : ''}>
                {cupFinished.won ? (
                  <>
                    <span className="sm:hidden">{isZh ? '夺得冠军杯！' : 'Cup Champion!'}</span>
                    <span className="hidden sm:inline">
                      {isZh
                        ? '恭喜夺得冠军杯！筹码奖励已到账'
                        : 'Cup Champion! Bonus chips added to your bankroll.'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">
                      {isZh
                        ? `第 ${cupFinished.place}/${cupFinished.total} 名`
                        : `Placed #${cupFinished.place}/${cupFinished.total}`}
                    </span>
                    <span className="hidden sm:inline">
                      {isZh
                        ? `杯赛结束 · 获得第 ${cupFinished.place} / ${cupFinished.total} 名`
                        : `Cup finished · Placed #${cupFinished.place} of ${cupFinished.total}`}
                    </span>
                  </>
                )}
              </span>
            </div>
            <div
              className={`flex items-center gap-2 shrink-0 ${
                inTheater ? '' : 'w-full sm:w-auto'
              }`}
            >
              {onRewind && (
                <button
                  type="button"
                  data-testid="action-rewind"
                  onClick={onRewind}
                  disabled={!canRewind}
                  aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
                  title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
                  className={`${
                    inTheater
                      ? 'min-h-[46px] h-[48px] px-3 sm:px-4 text-xs sm:text-sm'
                      : 'min-h-[50px] px-4 py-3 text-sm sm:text-[15px]'
                  } rounded-xl bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#D9B36C]/24 font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap`}
                >
                  <Undo2 className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                  <span>{isZh ? '撤回' : 'Rewind'}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="dock-restart-cup"
                onClick={onRestartCup ?? onNextHand}
                className={`${
                  inTheater
                    ? 'min-h-[46px] h-[48px] px-3 sm:px-4 text-xs sm:text-sm shrink-0 whitespace-nowrap'
                    : 'min-h-[50px] flex-1 sm:flex-initial px-6 py-3 text-[15px]'
                } rounded-xl font-bold bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(217,179,108,0.26)]`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{isZh ? '新一届' : 'New Cup'}</span>
                <span className="hidden sm:inline">{isZh ? '再来一届杯赛' : 'Play New Cup'}</span>
              </button>
            </div>
          </div>
        ) : friendsFinished ? (
          <div
            data-testid="dock-friends-finished"
            className={
              inTheater
                ? 'h-[54px] flex items-center justify-between gap-2'
                : 'flex flex-col sm:flex-row items-center justify-between gap-3'
            }
          >
            <div className="flex items-center gap-2 text-[#E7C787] font-bold text-xs sm:text-base min-w-0">
              <Trophy className="w-5 h-5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <span className={inTheater ? 'truncate' : ''}>
                {friendsFinished.isSitAndGo
                  ? isZh
                    ? `${friendsFinished.winnerName} 夺得 SNG 冠军！（${friendsFinished.handsPlayed} 手 · Lv.${friendsFinished.blindLevel ?? 1}）`
                    : `${friendsFinished.winnerName} won the Sit & Go! (${friendsFinished.handsPlayed} hands · Lv.${friendsFinished.blindLevel ?? 1})`
                  : isZh
                    ? `${friendsFinished.winnerName} 赢下本桌！（${friendsFinished.handsPlayed} 手）`
                    : `${friendsFinished.winnerName} won the table! (${friendsFinished.handsPlayed} hands)`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onViewFriendsLedger && (
                <button
                  type="button"
                  data-testid="dock-friends-ledger"
                  onClick={onViewFriendsLedger}
                  className={`${
                    inTheater
                      ? 'min-h-[46px] h-[48px] px-3 text-xs sm:text-sm whitespace-nowrap'
                      : 'min-h-[50px] px-4 py-3 text-sm sm:text-[15px]'
                  } rounded-xl font-bold bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/35 text-[#E7C787] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0`}
                >
                  <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">{isZh ? '排名' : 'Standings'}</span>
                  <span className="hidden sm:inline">{isZh ? '最终排名' : 'Standings'}</span>
                </button>
              )}
              {friendsFinished.isHost ? (
                <button
                  type="button"
                  data-testid="dock-friends-rematch"
                  onClick={onRestartFriendsTable ?? onNextHand}
                  className={`${
                    inTheater
                      ? 'min-h-[46px] h-[48px] px-3.5 sm:px-4 text-xs sm:text-sm shrink-0 whitespace-nowrap'
                      : 'min-h-[50px] w-full sm:w-auto px-6 py-3 text-[15px]'
                  } rounded-xl font-bold bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(217,179,108,0.26)]`}
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {friendsFinished.isSitAndGo
                      ? isZh
                        ? '再来一局'
                        : 'New SNG'
                      : isZh
                        ? '重开'
                        : 'Rematch'}
                  </span>
                </button>
              ) : (
                <span className="hidden sm:inline text-xs sm:text-sm font-medium text-[#B8ABA0] shrink-0 whitespace-nowrap">
                  {isZh
                    ? '等待房主重置筹码…'
                    : 'Waiting for host…'}
                </span>
              )}
            </div>
          </div>
        ) : !canDealNextHand ? (
          <div
            key="dock-showdown-wait"
            data-testid="dock-waiting-bar"
            className={`${
              inTheater ? 'h-[54px]' : 'min-h-[54px]'
            } flex items-center justify-center gap-3 px-2`}
          >
            <span className="text-center text-sm font-medium text-[#B8ABA0] truncate">
              {waitingText ??
                (isZh ? '等待房主发下一手牌…' : 'Waiting for host to deal next hand…')}
            </span>
            {waitingAction && (
              <button
                type="button"
                data-testid={waitingAction.testId}
                onClick={waitingAction.onClick}
                className={`min-h-[42px] px-3.5 rounded-xl font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
                  waitingAction.tone === 'emerald'
                    ? 'bg-[#16664D] hover:bg-[#1C7C5E] border border-[#2EB886]/50 text-[#F5EFE6]'
                    : 'bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C]'
                }`}
              >
                {waitingAction.label}
              </button>
            )}
          </div>
        ) : (
          <div key="dock-showdown-bar" className="flex items-stretch gap-2">
            {showdownSecondaryAction && (
              <button
                type="button"
                data-testid={showdownSecondaryAction.testId}
                onClick={showdownSecondaryAction.onClick}
                className={`${
                  inTheater ? 'min-h-[46px] h-[54px]' : 'min-h-[48px] sm:min-h-[52px]'
                } px-3 sm:px-4 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap ${
                  showdownSecondaryAction.tone === 'emerald'
                    ? 'bg-[#16664D] hover:bg-[#1C7C5E] border border-[#2EB886]/50 text-[#F5EFE6]'
                    : 'bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/35 text-[#E7C787]'
                }`}
              >
                <span>{showdownSecondaryAction.label}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="dock-next-hand"
              onClick={onNextHand}
              aria-keyshortcuts={canDealNextHand ? 'Enter Space' : undefined}
              title={
                canDealNextHand
                  ? isZh
                    ? '发下一手牌 (Enter / Space)'
                    : 'Deal Next Hand (Enter / Space)'
                  : undefined
              }
              className={`${
                inTheater ? 'min-h-[46px] h-[54px]' : 'min-h-[48px] sm:min-h-[52px]'
              } flex-1 px-4 sm:px-6 py-2 rounded-xl font-bold text-sm sm:text-[15px] bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shadow-[0_8px_22px_rgba(217,179,108,0.28)] whitespace-nowrap`}
            >
              <span>{isZh ? '发下一手牌' : 'Deal Next Hand'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              {canDealNextHand && (
                <kbd
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center justify-center px-1.5 h-[19px] rounded text-[10px] font-mono font-bold leading-none bg-[#14100C] text-[#E7C787] border border-[#14100C]/40"
                >
                  Enter
                </kbd>
              )}
            </button>
            {onRewind && (
              <button
                type="button"
                data-testid="action-rewind"
                onClick={onRewind}
                disabled={!canRewind}
                aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
                title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
                className={`${
                  inTheater ? 'min-h-[46px] h-[54px]' : 'min-h-[48px] sm:min-h-[52px]'
                } px-3 sm:px-4 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#D9B36C]/24 text-xs sm:text-sm font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap`}
              >
                <Undo2 className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                <span>{isZh ? '撤回' : 'Rewind'}</span>
              </button>
            )}
            {onRabbitHunt && (
              <button
                type="button"
                data-testid="rabbit-hunt-btn"
                onClick={onRabbitHunt}
                aria-label={isZh ? '偷看剩余公共牌' : 'Peek remaining board'}
                className={`${
                  inTheater ? 'min-h-[46px] h-[54px]' : 'min-h-[48px] sm:min-h-[52px]'
                } px-3 sm:px-4 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs sm:text-sm font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap`}
              >
                <Eye className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{isZh ? '偷看' : 'Peek'}</span>
                <span className="hidden sm:inline">
                  {isZh ? '偷看剩余公共牌' : 'Peek remaining board'}
                </span>
              </button>
            )}
          </div>
        )
      ) : !isHeroTurn || isWaitingOpponent ? (
        <div
          className={`${
            inTheater ? 'h-[54px]' : 'min-h-[54px]'
          } flex items-center justify-between gap-3 px-1`}
        >
          <span className="flex-1 text-center text-sm font-medium text-[#B8ABA0] truncate">
            {waitingText ?? (isZh ? '等待对手行动…' : 'Waiting for opponents…')}
          </span>
          {waitingAction && (
            <button
              type="button"
              data-testid={waitingAction.testId}
              onClick={waitingAction.onClick}
              className={`min-h-[42px] px-3.5 rounded-xl font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
                waitingAction.tone === 'emerald'
                  ? 'bg-[#16664D] hover:bg-[#1C7C5E] border border-[#2EB886]/50 text-[#F5EFE6]'
                  : 'bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C]'
              }`}
            >
              {waitingAction.label}
            </button>
          )}
          {onRewind && canRewind && (
            <button
              type="button"
              data-testid="action-rewind"
              onClick={onRewind}
              aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
              title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
              className="min-h-[42px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <span>{isZh ? '撤回' : 'Rewind'}</span>
            </button>
          )}
        </div>
      ) : allInOrFoldOnly ? (
        /* ALL-IN OR FOLD MODE */
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            data-testid="action-fold"
            onClick={onFold}
            disabled={!canFold}
            aria-keyshortcuts={canFold ? 'f' : undefined}
            title={canFold ? (isZh ? '弃牌 (F)' : 'Fold (F)') : undefined}
            className="flex-1 min-h-[46px] h-[54px] rounded-xl bg-[#2A1217] hover:bg-[#3A1921] disabled:opacity-40 text-[#F5EFE6] border border-[#D94254]/45 flex flex-col items-center justify-center px-3 py-1.5 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[15px] font-bold leading-tight">
              <span>{isZh ? '弃牌' : 'Fold'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#16090C] text-[#FDA4AF] border border-[#D94254]/40"
              >
                F
              </kbd>
            </span>
            <span className="text-[12px] text-[#FDA4AF] leading-tight">
              {isZh ? '放弃这手' : 'Give up'}
            </span>
          </button>
          <button
            type="button"
            data-testid="action-allin"
            onClick={() => (canRaise ? onRaiseTo(maxRaiseToChips) : onCheckOrCall())}
            aria-keyshortcuts={canRaise ? 'r' : 'r c'}
            title={isZh ? '全下 (R)' : 'All-In (R)'}
            className="flex-1 min-h-[46px] h-[54px] rounded-xl bg-[#A61E31] hover:bg-[#BE243A] text-white border border-[#FDA4AF]/30 flex flex-col items-center justify-center px-3 py-1.5 cursor-pointer transition-colors shadow-[0_8px_20px_rgba(166,30,49,0.34)]"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[15px] font-extrabold leading-tight">
              <span>{isZh ? '全下！' : 'All-In!'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#5A0E19] text-white border border-white/35"
              >
                R
              </kbd>
            </span>
            <span className="text-[12px] font-mono text-[#FFE4E8] tabular-nums leading-tight">
              {maxRaiseToChips.toLocaleString()}
            </span>
          </button>
          {onRewind && (
            <button
              type="button"
              data-testid="action-rewind"
              onClick={onRewind}
              disabled={!canRewind}
              aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
              title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
              className="min-h-[46px] h-[54px] w-[44px] sm:w-auto sm:px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#D9B36C]/24 text-[#F5EFE6] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
            >
              <Undo2 className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              <span className="hidden sm:inline text-[11px] font-semibold leading-none text-[#B8ABA0]">
                {isZh ? '撤回' : 'Rewind'}
              </span>
            </button>
          )}
        </div>
      ) : raiseOpen && canRaise ? (
        /* COMPACT IN-PLACE SAVILE SALON RAISE TRAY
           In Theater mode, stays strictly compact (~92px total) anchored to the bottom of the dock so
           Hero hole cards, Hero seat plate, and the 3D Camera button remain completely unobstructed
           while keeping zero layout shift on the table stage. */
        <div
          className={
            inTheater
              ? 'absolute inset-x-0 bottom-0 z-40 rounded-2xl bg-[#161210]/98 border border-[#D9B36C]/42 px-2 py-1.5 sm:px-3 sm:py-1.5 shadow-[0_-8px_24px_rgba(4,2,2,0.78)] backdrop-blur-md space-y-1.5'
              : 'space-y-2.5 max-lg:fixed max-lg:inset-x-2.5 max-lg:bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] max-lg:z-50 max-lg:rounded-2xl max-lg:bg-[#161210]/98 max-lg:border max-lg:border-[#D9B36C]/38 max-lg:p-3 max-lg:shadow-[0_-14px_40px_rgba(4,2,2,0.82)] max-lg:backdrop-blur-md'
          }
          data-testid="raise-sizing-drawer"
        >
          {/* Row 1 (2 stacked touch rows on mobile, single compact strip on sm+): Quick-Size Pills + Stepper & Brass Slider */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 min-w-0">
            {/* Tactile Min / ½ Pot / Pot / All-In Pills */}
            <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips(minRaiseToChips);
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] sm:min-h-[30px] sm:h-[30px] px-2 sm:px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '最小' : 'Min'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips(halfPotTarget);
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] sm:min-h-[30px] sm:h-[30px] px-2 sm:px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '半池' : '½ Pot'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips(fullPotTarget);
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] sm:min-h-[30px] sm:h-[30px] px-2 sm:px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '满池' : 'Pot'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips(maxRaiseToChips);
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] sm:min-h-[30px] sm:h-[30px] px-2 sm:px-2.5 rounded-lg bg-[#2A1217] hover:bg-[#3A1921] border border-[#D94254]/50 text-xs font-bold text-[#FDA4AF] cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '全下' : 'All-In'}
              </button>
            </div>

            {/* Stepper + Brass Range Slider (separated onto its own full-width row on mobile so All-In never sits beside −) */}
            <div className="flex items-center gap-2 sm:gap-1.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips((v) => clampTarget(v - bigBlindChips));
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] h-[38px] w-[42px] sm:min-h-[30px] sm:h-[30px] sm:w-[30px] shrink-0 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/26 text-[#F5EFE6] font-bold text-base sm:text-sm leading-none inline-flex items-center justify-center cursor-pointer transition-colors"
                aria-label={isZh ? '减少下注额' : 'Decrease bet'}
              >
                −
              </button>
              <input
                type="range"
                min={minRaiseToChips}
                max={maxRaiseToChips}
                step={Math.max(1, Math.round(bigBlindChips / 2))}
                value={targetChips}
                onChange={(e) => {
                  playSliderDetent(soundEnabled);
                  setTargetChips(Number(e.target.value));
                  setConfirmAllIn(false);
                }}
                aria-label={isZh ? '选择下注金额' : 'Choose bet amount'}
                className="club-range flex-1 min-w-[48px] h-8 sm:h-6"
              />
              <button
                type="button"
                onClick={() => {
                  playUiDetent(soundEnabled);
                  setTargetChips((v) => clampTarget(v + bigBlindChips));
                  setConfirmAllIn(false);
                }}
                className="min-h-[38px] h-[38px] w-[42px] sm:min-h-[30px] sm:h-[30px] sm:w-[30px] shrink-0 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/26 text-[#F5EFE6] font-bold text-base sm:text-sm leading-none inline-flex items-center justify-center cursor-pointer transition-colors"
                aria-label={isZh ? '增加下注额' : 'Increase bet'}
              >
                +
              </button>
            </div>
          </div>

          {/* Row 2: 44px Thumb-Zone Cancel + Confirm Action Bar */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                playUiDetent(soundEnabled);
                setRaiseOpen(false);
                setConfirmAllIn(false);
              }}
              aria-keyshortcuts="Escape"
              title={isZh ? '取消 (Esc)' : 'Cancel (Esc)'}
              className="min-h-[44px] h-[44px] rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{isZh ? '取消' : 'Cancel'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center px-1.5 h-[18px] rounded text-[10px] font-mono font-bold leading-none bg-[#110D0B] text-[#E7C787] border border-[#D9B36C]/30"
              >
                Esc
              </kbd>
            </button>
            <button
              type="button"
              data-testid="confirm-raise-btn"
              onClick={handleConfirmRaise}
              aria-keyshortcuts="r Enter"
              title={isZh ? '确认下注 (R / Enter)' : 'Confirm bet (R / Enter)'}
              className={`col-span-2 min-h-[44px] h-[44px] rounded-xl font-extrabold text-sm sm:text-[15px] font-mono tabular-nums inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                isTargetAllIn || confirmAllIn
                  ? 'bg-[#A61E31] hover:bg-[#BE243A] text-white border border-[#FDA4AF]/35 shadow-[0_8px_20px_rgba(166,30,49,0.34)]'
                  : 'bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] border border-[#F3DEB4]/40 shadow-[0_8px_22px_rgba(217,179,108,0.28)]'
              }`}
            >
              <span className="truncate px-1">
                {confirmAllIn
                  ? isZh
                    ? `再次点击确认全下 (${maxRaiseToChips.toLocaleString()})`
                    : `Tap again to confirm All-In (${maxRaiseToChips.toLocaleString()})`
                  : isTargetAllIn
                    ? isZh
                      ? `全下 ${maxRaiseToChips.toLocaleString()}`
                      : `All-In ${maxRaiseToChips.toLocaleString()}`
                    : isBet
                      ? isZh
                        ? `下注 ${targetChips.toLocaleString()}`
                        : `Bet ${targetChips.toLocaleString()}`
                      : isZh
                        ? `加注到 ${targetChips.toLocaleString()}`
                        : `Raise to ${targetChips.toLocaleString()}`}
              </span>
              <kbd
                aria-hidden="true"
                className={`hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none ${
                  isTargetAllIn || confirmAllIn
                    ? 'bg-[#5A0E19] text-white border border-white/35'
                    : 'bg-[#14100C] text-[#E7C787] border border-[#14100C]/40'
                }`}
              >
                R
              </kbd>
            </button>
          </div>
        </div>
      ) : (
        /* PRIMARY 3-BUTTON SCULPTED CLUB DOCK + COMPACT UTILITY PILLS */
        <div className="flex items-stretch gap-2 sm:gap-2.5">
          <button
            type="button"
            data-testid="action-fold"
            onClick={onFold}
            disabled={!canFold}
            aria-keyshortcuts={canFold ? 'f' : undefined}
            title={canFold ? (isZh ? '弃牌 (F)' : 'Fold (F)') : undefined}
            className="flex-[0.9] sm:flex-1 min-w-0 min-h-[46px] h-[54px] rounded-xl bg-[#2A1217] hover:bg-[#3A1921] disabled:opacity-40 text-[#F5EFE6] border border-[#D94254]/45 flex flex-col items-center justify-center px-1 sm:px-2.5 py-1.5 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-bold leading-tight whitespace-nowrap">
              <span>{isZh ? '弃牌' : 'Fold'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#16090C] text-[#FDA4AF] border border-[#D94254]/40"
              >
                F
              </kbd>
            </span>
            <span className="text-[11px] sm:text-[12px] text-[#FDA4AF] leading-tight whitespace-nowrap">
              {isZh ? '放弃这手' : 'Give up'}
            </span>
          </button>

          <button
            type="button"
            data-testid="action-check-call"
            onClick={onCheckOrCall}
            disabled={!canCheck && !canCall}
            aria-keyshortcuts={canCheck ? 'c x' : canCall ? 'c' : undefined}
            title={
              canCheck
                ? isZh
                  ? '过牌 (C / X)'
                  : 'Check (C / X)'
                : canCall
                  ? isZh
                    ? '跟注 (C)'
                    : 'Call (C)'
                  : undefined
            }
            className="flex-[1.25] sm:flex-1 min-w-0 min-h-[46px] h-[54px] rounded-xl bg-[#103A2E] hover:bg-[#154B3B] disabled:opacity-40 text-[#F5EFE6] border border-[#2EB886]/45 flex flex-col items-center justify-center px-1 sm:px-2.5 py-1.5 cursor-pointer transition-colors"
          >
            {canCheck ? (
              <>
                <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-bold leading-tight whitespace-nowrap">
                  <span>{isZh ? '过牌' : 'Check'}</span>
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#082019] text-[#A7F3D0] border border-[#2EB886]/40"
                  >
                    C
                  </kbd>
                </span>
                <span className="text-[11px] sm:text-[12px] text-[#A7F3D0] leading-tight whitespace-nowrap">
                  {isZh ? '免费' : 'Free'}
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center justify-center gap-1.5 text-[13px] sm:text-[15px] font-bold font-mono tabular-nums leading-tight whitespace-nowrap max-w-full">
                  <span className="truncate">
                    {isZh ? `跟注 ${callChips.toLocaleString()}` : `Call ${callChips.toLocaleString()}`}
                  </span>
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#082019] text-[#A7F3D0] border border-[#2EB886]/40 shrink-0"
                  >
                    C
                  </kbd>
                </span>
                <span className="text-[10.5px] sm:text-[12px] font-mono text-[#A7F3D0] tabular-nums leading-tight whitespace-nowrap truncate max-w-full">
                  {isZh
                    ? `剩 ${leavesAfterCallChips.toLocaleString()}`
                    : `${leavesAfterCallChips.toLocaleString()} left`}
                </span>
              </>
            )}
          </button>

          {canRaise && (
            <button
              type="button"
              data-testid="action-raise"
              onClick={() => {
                playUiDetent(soundEnabled);
                setTargetChips(minRaiseToChips);
                setRaiseOpen(true);
              }}
              aria-keyshortcuts="r"
              title={isBet ? (isZh ? '下注 (R)' : 'Bet (R)') : isZh ? '加注 (R)' : 'Raise (R)'}
              className="flex-[0.95] sm:flex-1 min-w-0 min-h-[46px] h-[54px] rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] border border-[#F3DEB4]/40 flex flex-col items-center justify-center px-1 sm:px-2.5 py-1.5 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(217,179,108,0.26)]"
            >
              <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-extrabold leading-tight whitespace-nowrap">
                <span>{isBet ? (isZh ? '下注' : 'Bet') : isZh ? '加注' : 'Raise'}</span>
                <kbd
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#14100C] text-[#E7C787] border border-[#14100C]/40"
                >
                  R
                </kbd>
              </span>
              <span className="text-[11px] sm:text-[12px] font-semibold text-[#241B11] leading-tight whitespace-nowrap">
                {isZh ? '选择金额' : 'Pick size'}
              </span>
            </button>
          )}

          {/* Subtle Compact Utility Pills (Rewind / Coach Tip) */}
          {(onRewind || onRequestCoachHint) && (
            <div className="flex items-stretch gap-1.5 shrink-0">
              {onRewind && (
                <button
                  type="button"
                  data-testid="action-rewind"
                  onClick={onRewind}
                  disabled={!canRewind}
                  aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
                  title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
                  className="min-h-[46px] h-[54px] w-[44px] sm:w-auto sm:min-w-[50px] sm:px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#D9B36C]/24 text-[#F5EFE6] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
                >
                  <Undo2 className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
                  <span className="hidden sm:inline text-[11px] font-semibold leading-none text-[#B8ABA0]">
                    {isZh ? '撤回' : 'Rewind'}
                  </span>
                </button>
              )}

              {onRequestCoachHint && (
                <button
                  type="button"
                  data-testid="action-coach-hint"
                  onClick={onRequestCoachHint}
                  aria-label={isZh ? '获取一句教练提示' : 'Get a quick coach tip'}
                  title={isZh ? '教练提示' : 'Coach hint'}
                  className="min-h-[46px] h-[54px] w-[44px] sm:w-auto sm:min-w-[50px] sm:px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/35 text-[#E7C787] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
                >
                  <Lightbulb className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
                  <span className="hidden sm:inline text-[11px] font-semibold leading-none">
                    {isZh ? '提示' : 'Hint'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
