import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Award, Eye, Lightbulb, RotateCcw, Swords, Trophy, Undo2 } from 'lucide-react';
import type { MatchKind } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import { inspectShortcutTarget, resolveTableActionShortcut } from './actionShortcuts';

export interface TableActionDockProps {
  isHeroTurn: boolean;
  isShowdown: boolean;
  isWaitingOpponent?: boolean;
  waitingText?: string;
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
}

export function TableActionDock({
  isHeroTurn,
  isShowdown,
  isWaitingOpponent = false,
  waitingText,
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
    hasCupFinished: Boolean(cupFinished),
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
    hasCupFinished: Boolean(cupFinished),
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
      className={`club-panel rounded-2xl border border-white/15 ${
        inTheater
          ? 'relative h-[74px] sm:h-[78px] px-2.5 sm:px-3 flex flex-col justify-center'
          : 'p-3 sm:p-4 space-y-2.5'
      }`}
    >
      {/* Optional friendly 1-sentence Coach Hint (floating above Hero zone in Theater so table never shifts & cards stay clear) */}
      {coachHint && isHeroTurn && !isShowdown && (
        <div
          data-testid="coach-hint-banner"
          className={
            inTheater
              ? 'absolute inset-x-0 bottom-[calc(100%+104px)] sm:bottom-[calc(100%+112px)] [@media(max-height:520px)]:bottom-[calc(100%+6px)] z-40 rounded-xl bg-[#111C2E]/96 border border-amber-300/45 px-3.5 py-2 text-xs sm:text-sm text-amber-100 flex items-start gap-2 shadow-xl backdrop-blur-md'
              : 'rounded-xl bg-amber-400/12 border border-amber-300/35 px-3.5 py-2 text-xs sm:text-sm text-amber-100 flex items-start gap-2'
          }
        >
          <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-snug">{coachHint}</p>
        </div>
      )}

      {/* Post-Hand 1-Line Recap (omitted in Theater so bottom dock stays fixed-height & never covers Hero) */}
      {!inTheater && isShowdown && handRecap && (
        <div className="rounded-xl bg-[#0D1625] border border-white/12 px-3.5 py-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span
            className={`px-2 py-0.5 rounded-md font-bold text-xs ${
              handRecap.tone === 'gold'
                ? 'bg-amber-400/20 text-amber-200'
                : handRecap.tone === 'emerald'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'bg-sky-500/20 text-sky-200'
            }`}
          >
            {handRecap.badge}
          </span>
          <span className="text-[#D2DFEF]">{handRecap.line}</span>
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
                  <Trophy className="w-5 h-5 text-[#F2C45A] shrink-0" aria-hidden="true" />
                ) : (
                  <Swords className="w-5 h-5 text-rose-300 shrink-0" aria-hidden="true" />
                )
              ) : (
                <Award className="w-5 h-5 text-[#F2C45A] shrink-0" aria-hidden="true" />
              )}
              <span className={`${inTheater ? 'truncate' : ''} text-amber-100 tabular-nums`}>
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
                      ? 'h-[46px] px-3 text-xs whitespace-nowrap'
                      : 'min-h-[48px] flex-1 sm:flex-initial px-4 py-2.5 text-sm'
                  } rounded-xl font-bold bg-[#162338] hover:bg-[#1F304D] border border-amber-300/35 text-amber-200 inline-flex items-center justify-center gap-1.5 cursor-pointer`}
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
                    ? 'h-[46px] px-4 text-xs sm:text-sm whitespace-nowrap'
                    : 'min-h-[48px] flex-1 sm:flex-initial px-5 py-2.5 text-sm sm:text-[15px]'
                } rounded-xl font-bold bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] inline-flex items-center justify-center gap-1.5 cursor-pointer`}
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
            <div className="flex items-center gap-2 text-amber-200 font-bold text-xs sm:text-base min-w-0">
              <Trophy className="w-5 h-5 text-[#F2C45A] shrink-0" aria-hidden="true" />
              <span className={inTheater ? 'truncate' : ''}>
                {cupFinished.won
                  ? isZh
                    ? '恭喜夺得冠军杯！筹码奖励已到账'
                    : 'Cup Champion! Bonus chips added to your bankroll.'
                  : isZh
                  ? `杯赛结束 · 获得第 ${cupFinished.place} / ${cupFinished.total} 名`
                  : `Cup finished · Placed #${cupFinished.place} of ${cupFinished.total}`}
              </span>
            </div>
            <button
              type="button"
              data-testid="dock-restart-cup"
              onClick={onRestartCup ?? onNextHand}
              className={`${
                inTheater
                  ? 'h-[48px] px-4 text-xs sm:text-sm shrink-0 whitespace-nowrap'
                  : 'min-h-[52px] w-full sm:w-auto px-6 py-3 text-[15px]'
              } rounded-xl font-bold bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] inline-flex items-center justify-center gap-2 cursor-pointer`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isZh ? '再来一届杯赛' : 'Play New Cup'}</span>
            </button>
          </div>
        ) : (
          <div key="dock-showdown-bar" className="flex items-stretch gap-2">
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
                inTheater ? 'h-[54px]' : 'min-h-[48px] sm:min-h-[50px]'
              } flex-1 px-4 sm:px-6 py-2 rounded-xl font-bold text-sm sm:text-[15px] bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer shadow-[0_8px_22px_rgba(242,196,90,0.28)] whitespace-nowrap`}
            >
              <span>{isZh ? '发下一手牌' : 'Deal Next Hand'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              {canDealNextHand && (
                <kbd
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center justify-center px-1.5 h-[19px] rounded text-[10px] font-mono font-bold leading-none bg-[#111622] text-[#F2C45A] border border-[#111622]/30"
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
                  inTheater ? 'h-[54px]' : 'min-h-[48px] sm:min-h-[50px]'
                } px-3 sm:px-4 rounded-xl bg-[#131E30] hover:bg-[#1A2942] disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 text-xs sm:text-sm font-semibold text-[#C7D5E8] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap`}
              >
                <Undo2 className="w-4 h-4 text-[#F2C45A] shrink-0" aria-hidden="true" />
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
                  inTheater ? 'h-[54px]' : 'min-h-[48px] sm:min-h-[50px]'
                } px-3 sm:px-4 rounded-xl bg-[#131E30] hover:bg-[#1A2942] border border-white/15 text-xs sm:text-sm font-semibold text-[#C7D5E8] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap`}
              >
                <Eye className="w-4 h-4 text-[#F2C45A] shrink-0" aria-hidden="true" />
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
          <span className="flex-1 text-center text-sm font-medium text-[#9BAEC8] truncate">
            {waitingText ?? (isZh ? '等待对手行动…' : 'Waiting for opponents…')}
          </span>
          {onRewind && canRewind && (
            <button
              type="button"
              data-testid="action-rewind"
              onClick={onRewind}
              aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
              title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
              className="min-h-[42px] px-3 rounded-xl bg-[#131E30] hover:bg-[#1A2942] border border-white/15 text-xs font-semibold text-[#C7D5E8] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5 text-[#F2C45A] shrink-0" aria-hidden="true" />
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
            className="flex-1 h-[54px] rounded-xl bg-[#1A263B] hover:bg-[#23334F] disabled:opacity-40 text-white border border-white/15 flex flex-col items-center justify-center px-3 py-1.5 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[15px] font-bold leading-tight">
              <span>{isZh ? '弃牌' : 'Fold'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#0B1220] text-[#E2ECF8] border border-white/25"
              >
                F
              </kbd>
            </span>
            <span className="text-[12px] text-[#9BAEC8] leading-tight">
              {isZh ? '放弃这手' : 'Give up'}
            </span>
          </button>
          <button
            type="button"
            data-testid="action-allin"
            onClick={() => (canRaise ? onRaiseTo(maxRaiseToChips) : onCheckOrCall())}
            aria-keyshortcuts={canRaise ? 'r' : 'r c'}
            title={isZh ? '全下 (R)' : 'All-In (R)'}
            className="flex-1 h-[54px] rounded-xl bg-[#C82641] hover:bg-[#D8314D] text-white flex flex-col items-center justify-center px-3 py-1.5 cursor-pointer transition-colors shadow-[0_8px_20px_rgba(200,38,65,0.3)]"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[15px] font-extrabold leading-tight">
              <span>{isZh ? '全下！' : 'All-In!'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#6E1223] text-white border border-white/35"
              >
                R
              </kbd>
            </span>
            <span className="text-[12px] text-[#FFE8EC] tabular-nums leading-tight">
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
              className="h-[54px] min-w-[46px] px-2.5 rounded-xl bg-[#162338] hover:bg-[#213352] disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 text-[#C7D5E8] hover:text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
            >
              <Undo2 className="w-4 h-4 text-[#F2C45A]" aria-hidden="true" />
              <span className="text-[11px] font-semibold leading-none">
                {isZh ? '撤回' : 'Rewind'}
              </span>
            </button>
          )}
        </div>
      ) : raiseOpen && canRaise ? (
        /* ERGONOMIC BET / RAISE SIZING DRAWER
           In Theater mode, overlays anchored to the bottom of the fixed-height dock so the table & avatars never move.
           In standard mobile/tablet (< lg), docks cleanly above the fixed bottom navigation bar. */
        <div
          className={`space-y-2 sm:space-y-3 ${
            inTheater
              ? 'absolute inset-x-0 bottom-0 z-40 rounded-2xl bg-[#0D1626]/98 border border-amber-300/35 p-2.5 sm:p-3 shadow-[0_-12px_36px_rgba(0,0,0,0.78)] backdrop-blur-md'
              : 'max-lg:fixed max-lg:inset-x-2.5 max-lg:bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] max-lg:z-50 max-lg:rounded-2xl max-lg:bg-[#0D1626]/98 max-lg:border max-lg:border-amber-300/35 max-lg:p-3 max-lg:shadow-[0_-12px_36px_rgba(0,0,0,0.72)] max-lg:backdrop-blur-md'
          }`}
          data-testid="raise-sizing-drawer"
        >
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  setTargetChips((v) => clampTarget(v - bigBlindChips));
                  setConfirmAllIn(false);
                }}
                className="min-h-[44px] min-w-[44px] shrink-0 rounded-lg bg-[#1A273D] hover:bg-[#253652] text-white font-bold text-lg cursor-pointer"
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
                  setTargetChips(Number(e.target.value));
                  setConfirmAllIn(false);
                }}
                aria-label={isZh ? '选择下注金额' : 'Choose bet amount'}
                className="flex-1 min-w-0 sm:w-56 accent-[#F2C45A] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  setTargetChips((v) => clampTarget(v + bigBlindChips));
                  setConfirmAllIn(false);
                }}
                className="min-h-[44px] min-w-[44px] shrink-0 rounded-lg bg-[#1A273D] hover:bg-[#253652] text-white font-bold text-lg cursor-pointer"
                aria-label={isZh ? '增加下注额' : 'Increase bet'}
              >
                +
              </button>
            </div>

            <div className="grid grid-cols-3 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTargetChips(halfPotTarget);
                  setConfirmAllIn(false);
                }}
                className="min-h-[44px] px-3 rounded-lg bg-[#162338] hover:bg-[#223452] border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                {isZh ? '半池' : '½ Pot'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetChips(fullPotTarget);
                  setConfirmAllIn(false);
                }}
                className="min-h-[44px] px-3 rounded-lg bg-[#162338] hover:bg-[#223452] border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                {isZh ? '满池' : 'Pot'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetChips(maxRaiseToChips);
                  setConfirmAllIn(false);
                }}
                className="min-h-[44px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 text-xs sm:text-sm font-bold text-rose-200 cursor-pointer whitespace-nowrap"
              >
                {isZh ? '全下' : 'All-In'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setRaiseOpen(false);
                setConfirmAllIn(false);
              }}
              aria-keyshortcuts="Escape"
              title={isZh ? '取消 (Esc)' : 'Cancel (Esc)'}
              className="min-h-[48px] rounded-xl bg-[#1A263B] hover:bg-[#24344F] text-[#C7D5E8] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{isZh ? '取消' : 'Cancel'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center px-1.5 h-[18px] rounded text-[10px] font-mono font-bold leading-none bg-[#0B1220] text-[#DCE6F5] border border-white/20"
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
              className="col-span-2 min-h-[48px] rounded-xl bg-[#C82641] hover:bg-[#D8314D] text-white font-extrabold text-[15px] tabular-nums inline-flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_20px_rgba(200,38,65,0.3)]"
            >
              <span>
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
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#6E1223] text-white border border-white/35"
              >
                R
              </kbd>
            </button>
          </div>
        </div>
      ) : (
        /* PRIMARY 3-BUTTON ANTI-ANXIETY ACTION BAR */
        <div className="flex items-stretch gap-2 sm:gap-2.5">
          <button
            type="button"
            data-testid="action-fold"
            onClick={onFold}
            disabled={!canFold}
            aria-keyshortcuts={canFold ? 'f' : undefined}
            title={canFold ? (isZh ? '弃牌 (F)' : 'Fold (F)') : undefined}
            className="flex-1 min-w-0 h-[54px] rounded-xl bg-[#1A263B] hover:bg-[#23334F] disabled:opacity-40 text-white border border-white/15 flex flex-col items-center justify-center px-1.5 sm:px-2 py-1.5 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-bold leading-tight whitespace-nowrap">
              <span>{isZh ? '弃牌' : 'Fold'}</span>
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#0B1220] text-[#E2ECF8] border border-white/25"
              >
                F
              </kbd>
            </span>
            <span className="text-[11px] sm:text-[12px] text-[#9BAEC8] leading-tight whitespace-nowrap">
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
            className="flex-1 min-w-0 h-[54px] rounded-xl bg-[#184B47] hover:bg-[#1E5E59] disabled:opacity-40 text-white border border-emerald-400/35 flex flex-col items-center justify-center px-1.5 sm:px-2 py-1.5 cursor-pointer transition-colors"
          >
            {canCheck ? (
              <>
                <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-bold leading-tight whitespace-nowrap">
                  <span>{isZh ? '过牌' : 'Check'}</span>
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#0B2927] text-[#DCFCE7] border border-emerald-200/35"
                  >
                    C
                  </kbd>
                </span>
                <span className="text-[11px] sm:text-[12px] text-emerald-200 leading-tight whitespace-nowrap">
                  {isZh ? '免费' : 'Free'}
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-bold tabular-nums leading-tight whitespace-nowrap">
                  <span>
                    {isZh ? `跟注 ${callChips.toLocaleString()}` : `Call ${callChips.toLocaleString()}`}
                  </span>
                  <kbd
                    aria-hidden="true"
                    className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#0B2927] text-[#DCFCE7] border border-emerald-200/35"
                  >
                    C
                  </kbd>
                </span>
                <span className="text-[11px] sm:text-[12px] text-emerald-200 tabular-nums leading-tight whitespace-nowrap">
                  {isZh
                    ? `剩 ${leavesAfterCallChips.toLocaleString()}`
                    : `Leaves ${leavesAfterCallChips.toLocaleString()}`}
                </span>
              </>
            )}
          </button>

          {canRaise && (
            <button
              type="button"
              data-testid="action-raise"
              onClick={() => {
                setTargetChips(minRaiseToChips);
                setRaiseOpen(true);
              }}
              aria-keyshortcuts="r"
              title={isBet ? (isZh ? '下注 (R)' : 'Bet (R)') : isZh ? '加注 (R)' : 'Raise (R)'}
              className="flex-1 min-w-0 h-[54px] rounded-xl bg-[#C82641] hover:bg-[#D8314D] text-white flex flex-col items-center justify-center px-1.5 sm:px-2 py-1.5 cursor-pointer transition-colors shadow-[0_8px_20px_rgba(200,38,65,0.28)]"
            >
              <span className="inline-flex items-center justify-center gap-1.5 text-[14px] sm:text-[15px] font-extrabold leading-tight whitespace-nowrap">
                <span>{isBet ? (isZh ? '下注' : 'Bet') : isZh ? '加注' : 'Raise'}</span>
                <kbd
                  aria-hidden="true"
                  className="hidden sm:inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded text-[10px] font-mono font-bold leading-none bg-[#6E1223] text-white border border-white/35"
                >
                  R
                </kbd>
              </span>
              <span className="text-[11px] sm:text-[12px] text-[#FFE8EC] leading-tight whitespace-nowrap">
                {isZh ? '选择金额' : 'Pick size'}
              </span>
            </button>
          )}

          {onRewind && (
            <button
              type="button"
              data-testid="action-rewind"
              onClick={onRewind}
              disabled={!canRewind}
              aria-label={isZh ? '撤回上一步操作' : 'Rewind one step'}
              title={isZh ? '撤回上一步 (Z)' : 'Rewind one step (Z)'}
              className="h-[54px] min-w-[44px] sm:min-w-[48px] px-2 sm:px-3 rounded-xl bg-[#162338] hover:bg-[#213352] disabled:opacity-40 disabled:cursor-not-allowed border border-white/15 text-[#C7D5E8] hover:text-white flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
            >
              <Undo2 className="w-4 h-4 text-[#F2C45A]" aria-hidden="true" />
              <span className="text-[11px] font-semibold leading-none">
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
              className="h-[54px] min-w-[44px] sm:min-w-[48px] px-2 sm:px-3 rounded-xl bg-[#162338] hover:bg-[#213352] border border-amber-300/35 text-amber-200 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shrink-0"
            >
              <Lightbulb className="w-4 h-4" aria-hidden="true" />
              <span className="text-[11px] font-semibold leading-none">
                {isZh ? '提示' : 'Hint'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
