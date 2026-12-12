import {
  AlertTriangle,
  Dices,
  Eye,
  Play,
  RotateCcw,
  Sparkles,
  Split,
  Trophy,
  X,
} from 'lucide-react';
import type { UserPreferences } from '../../poker/types';
import {
  getLegalActions,
  getSngTournamentStatus,
  roundBb,
  type HeroStreetAudit,
  type PokerTableState,
  type TableSeat,
} from '../../poker/tableEngine';
import { cardKey, compareShowdownCards } from '../../poker/evaluator';
import {
  formatChips,
  getSliderStepBb,
  snapRaiseBb,
  type ChipDisplayConfig,
} from '../../poker/currency';
import { GradeBadge } from '../GradeBadge';
import { PlayingCard } from '../PlayingCard';
import { sharedCasinoSoundEngine } from '../../three/soundEngine';
import { useLocale } from '../../i18n/LocaleContext';
import { formatArenaAuditNote, formatWinnerSummary } from '../../i18n/drillContentZh';

export interface ArenaActionConsoleProps {
  activeTable: PokerTableState;
  unassisted: boolean;
  heroSeat: TableSeat;
  legal: ReturnType<typeof getLegalActions>;
  sngStatus: ReturnType<typeof getSngTournamentStatus>;
  sngWins: number;
  sngPlayed: number;
  prefs: UserPreferences;
  chipDisplay: ChipDisplayConfig;
  theaterMode: boolean;
  isHeroTurn: boolean;
  isHeroCallOnly: boolean;
  isReplayActive: boolean;
  activeActorName: string | null;
  raiseAmount: number;
  onChangeRaiseAmount: (next: number) => void;
  rngEnabled: boolean;
  rngRoll: number;
  onRerollRng: () => void;
  livePotOdds: { reqEqPct: number; oddsRatio: number } | null;
  liveSprLabel: string | null;
  liveCoachAlert: HeroStreetAudit | null;
  hasPreHeroState: boolean;
  onUndoRetry: () => void;
  onDismissCoachAlert: () => void;
  preAction: 'none' | 'check_fold' | 'auto_check';
  onTogglePreAction: (action: 'check_fold' | 'auto_check') => void;
  onHeroAction: (action: 'fold' | 'check' | 'call' | 'raise', raiseToBb?: number) => void;
  onOpenConfirmFreeFold: () => void;
  onResolveRunItTwice: (runTwice: boolean) => void;
  onRevealRabbitHunt: () => void;
  onToggleHeroShowHand: () => void;
  onQuickFormatSwitch: (targetMode: 'cash' | 'sng') => void;
  onRestartSng: () => void;
  onDealNext: () => void;
  onJumpToResult: () => void;
}

export function ArenaActionConsole({
  activeTable,
  unassisted,
  heroSeat,
  legal,
  sngStatus,
  sngWins,
  sngPlayed,
  prefs,
  chipDisplay,
  theaterMode,
  isHeroTurn,
  isHeroCallOnly,
  isReplayActive,
  activeActorName,
  raiseAmount,
  onChangeRaiseAmount,
  rngEnabled,
  rngRoll,
  onRerollRng,
  livePotOdds,
  liveSprLabel,
  liveCoachAlert,
  hasPreHeroState,
  onUndoRetry,
  onDismissCoachAlert,
  preAction,
  onTogglePreAction,
  onHeroAction,
  onOpenConfirmFreeFold,
  onResolveRunItTwice,
  onRevealRabbitHunt,
  onToggleHeroShowHand,
  onQuickFormatSwitch,
  onRestartSng,
  onDealNext,
  onJumpToResult,
}: ArenaActionConsoleProps) {
  const { locale, t } = useLocale();

  const isRaiseAllIn = legal.canBetOrRaise && raiseAmount >= legal.maxTotalBetBb - 1e-6;

  const canRabbitHunt =
    activeTable.phase === 'SHOWDOWN' &&
    !activeTable.rabbitHuntBoard &&
    activeTable.board.length < 5 &&
    activeTable.deck.length >= 5 - activeTable.board.length;

  const canShowUncontestedHand =
    activeTable.phase === 'SHOWDOWN' &&
    activeTable.winnerSpec?.type === 'uncontested' &&
    activeTable.winnerSpec.winners.some((w) => w.isHero);

  const canShowPreActions =
    !isHeroTurn &&
    !heroSeat.folded &&
    activeTable.phase !== 'SHOWDOWN' &&
    !activeTable.awaitingRunItTwiceChoice &&
    !isReplayActive;

  const rngChipClass =
    rngRoll <= 33
      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
      : rngRoll <= 66
        ? 'bg-amber-400/15 border-amber-400/45 text-amber-200 hover:bg-amber-400/25'
        : 'bg-violet-500/15 border-violet-400/45 text-violet-200 hover:bg-violet-500/25';

  const liveCoachAlertNode = liveCoachAlert ? (
    <div
      data-testid="live-coach-alert"
      role="status"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
        liveCoachAlert.grade === 'Blunder'
          ? 'bg-rose-500/12 border-rose-400/45 text-rose-100'
          : 'bg-amber-400/12 border-amber-400/45 text-amber-100'
      }`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertTriangle
          className={`w-4 h-4 mt-0.5 shrink-0 ${
            liveCoachAlert.grade === 'Blunder' ? 'text-rose-300' : 'text-amber-300'
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white">{t('arena.coachAlertTitle')}</span>
            <GradeBadge grade={liveCoachAlert.grade} size="sm" />
          </div>
          <p className="text-slate-200 leading-relaxed">
            {formatArenaAuditNote(locale, liveCoachAlert.noteSpec, liveCoachAlert.note, chipDisplay)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {hasPreHeroState && (
          <button
            type="button"
            data-testid="coach-undo-retry-btn"
            onClick={onUndoRetry}
            className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-semibold text-slate-950 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('arena.undoRetry')}</span>
          </button>
        )}
        <button
          type="button"
          data-testid="coach-alert-dismiss"
          onClick={onDismissCoachAlert}
          aria-label={t('common.close')}
          className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] p-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  if (activeTable.awaitingRunItTwiceChoice) {
    return (
      <div
        data-testid="run-it-twice-prompt"
        className="flex flex-wrap items-center justify-between gap-3 bg-[#0C1814] border border-amber-400/45 rounded-lg p-3.5"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Split className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-xs font-mono font-semibold text-amber-300">
              {t('arena.runItTwice')}
            </p>
            <p className="text-sm font-medium text-white">{t('arena.runItTwicePrompt')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="run-it-once-btn"
            onClick={() => onResolveRunItTwice(false)}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#16211D] hover:bg-[#20302A] border border-[#2B3E37] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {t('arena.runOnce')}
          </button>
          <button
            type="button"
            data-testid="run-it-twice-btn"
            onClick={() => onResolveRunItTwice(true)}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            {t('arena.runTwice')}
          </button>
        </div>
      </div>
    );
  }

  if (activeTable.phase === 'SHOWDOWN') {
    return (
      <div className="space-y-2.5">
        {liveCoachAlertNode}
        <div className="bg-[#0C1814] border border-emerald-500/30 rounded-lg px-3.5 py-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-[220px] flex-1">
              <p className="text-xs font-mono text-emerald-400">{t('table.showdownResult')}</p>
              <p className="text-sm font-semibold text-white">
                {formatWinnerSummary(
                  locale,
                  activeTable.winnerSpec,
                  activeTable.winnerSummary,
                  chipDisplay
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!unassisted && canRabbitHunt && (
                <button
                  type="button"
                  data-testid="rabbit-hunt-btn"
                  onClick={onRevealRabbitHunt}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('arena.rabbitHunt')}</span>
                </button>
              )}
              {canShowUncontestedHand && (
                <button
                  type="button"
                  data-testid="show-hand-btn"
                  disabled={Boolean(activeTable.heroShowedUncontested)}
                  onClick={onToggleHeroShowHand}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTable.heroShowedUncontested
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 cursor-default'
                      : 'bg-[#141E1B] hover:bg-[#1F2F29] border-[#283B34] text-slate-200 cursor-pointer'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {activeTable.heroShowedUncontested
                      ? t('arena.handShown')
                      : t('arena.showHand')}
                  </span>
                </button>
              )}
              {sngStatus.isFinished ? (
                <>
                  <button
                    type="button"
                    data-testid="sng-switch-cash-btn"
                    onClick={() => onQuickFormatSwitch('cash')}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {t('arena.sngBackToCash')}
                  </button>
                  <button
                    type="button"
                    data-testid="sng-play-again-btn"
                    onClick={onRestartSng}
                    className="min-h-[44px] px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-sm font-semibold text-slate-950 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                    <span>{t('arena.sngPlayNew')}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onDealNext}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>{t('table.dealNext')}</span>
                  <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-950/15 text-slate-950">
                    Enter
                  </kbd>
                </button>
              )}
            </div>
          </div>

          {/* SNG Tournament Finish Banner (Victory or Elimination) */}
          {sngStatus.isFinished && (
            <div
              data-testid="sng-finished-banner"
              className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                sngStatus.heroWon
                  ? 'bg-amber-400/15 border-amber-400/50 text-amber-100'
                  : 'bg-rose-500/12 border-rose-400/45 text-rose-100'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <Trophy
                  className={`w-4 h-4 shrink-0 ${
                    sngStatus.heroWon ? 'text-amber-300' : 'text-rose-300'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {sngStatus.heroWon
                    ? t('arena.sngVictoryBanner')
                    : locale === 'zh-CN'
                      ? `${t('arena.sngEliminatedBanner')}（第 ${sngStatus.heroFinishPlace ?? sngStatus.totalSeats} / ${sngStatus.totalSeats} 名）`
                      : `${t('arena.sngEliminatedBanner')} (#${sngStatus.heroFinishPlace ?? sngStatus.totalSeats} of ${sngStatus.totalSeats})`}
                </span>
              </span>
              <span className="font-mono text-[11px] opacity-90">
                {locale === 'zh-CN'
                  ? `SNG 战绩：${sngWins} 胜 / ${sngPlayed} 场`
                  : `SNG Record: ${sngWins}W / ${sngPlayed} played`}
              </span>
            </div>
          )}

          {/* Visual Best-5 Showdown Comparison with Gold Decider Highlight */}
          {!unassisted && activeTable.board.length === 5 &&
            activeTable.seats[0]?.cards &&
            !activeTable.seats[0].folded &&
            (() => {
              const hero = activeTable.seats[0];
              const rival = activeTable.seats.find(
                (s) => !s.isHero && !s.folded && Boolean(s.cards)
              );
              if (!rival || !hero.cards || !rival.cards) return null;
              const cmp = compareShowdownCards(hero.cards, rival.cards, activeTable.board);
              const decSet = new Set(cmp.decidingCardKeys);
              return (
                <div
                  data-testid="arena-showdown-best5"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-emerald-500/20"
                >
                  <div className="space-y-1.5">
                    <span className="text-[11px] text-emerald-300 font-medium block">
                      {t('common.hero')} · {cmp.heroEval.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cmp.heroEval.bestFive.map((c, idx) => (
                        <PlayingCard
                          key={idx}
                          card={c}
                          fourColor={prefs.fourColorDeck}
                          size="sm"
                          highlightState={decSet.has(cardKey(c)) ? 'decider' : 'used'}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] text-sky-300 font-medium block">
                      {rival.name} · {cmp.villainEval.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cmp.villainEval.bestFive.map((c, idx) => (
                        <PlayingCard
                          key={idx}
                          card={c}
                          fourColor={prefs.fourColorDeck}
                          size="sm"
                          highlightState={decSet.has(cardKey(c)) ? 'decider' : 'used'}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* Run It Twice dual-board display */}
          {activeTable.runItTwiceBoards && (
            <div
              data-testid="run-it-twice-boards"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-emerald-500/20"
            >
              {activeTable.runItTwiceBoards.map((boardCards, boardIdx) => (
                <div
                  key={boardIdx}
                  className="flex flex-wrap items-center gap-2.5 bg-[#09120F] border border-[#1E312B] rounded-lg px-3 py-2"
                >
                  <span className="text-xs font-mono font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                    {boardIdx === 0 ? t('arena.board1') : t('arena.board2')}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {boardCards.map((c, idx) => (
                      <PlayingCard
                        key={`${boardIdx}-${idx}`}
                        card={c}
                        fourColor={prefs.fourColorDeck}
                        size="sm"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Rabbit Hunt revealed community cards */}
          {activeTable.rabbitHuntBoard && activeTable.rabbitHuntBoard.length > 0 && (
            <div
              data-testid="rabbit-hunt-board"
              className="flex flex-wrap items-center gap-3 pt-3 border-t border-amber-400/25"
            >
              <span className="text-xs font-mono font-semibold text-amber-300 inline-flex items-center gap-1.5 shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{t('arena.rabbitBoard')}</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {activeTable.rabbitHuntBoard.map((c, idx) => (
                  <PlayingCard
                    key={`rabbit-${idx}`}
                    card={c}
                    fourColor={prefs.fourColorDeck}
                    size="md"
                    highlightState={idx >= activeTable.board.length ? 'decider' : 'none'}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isHeroTurn) {
    const hasContextPills =
      Boolean(livePotOdds) ||
      (activeTable.phase !== 'PREFLOP' && Boolean(liveSprLabel)) ||
      isHeroCallOnly ||
      rngEnabled;

    return (
      <div className={theaterMode ? 'space-y-1.5' : 'space-y-2'}>
        {liveCoachAlertNode}
        {/* Context strip (always reserves 24px on sm+; compact on mobile when empty to save felt space) */}
        <div
          className={`${
            hasContextPills ? 'flex min-h-[24px]' : 'hidden'
          } flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] font-mono tabular-nums`}
        >
          {livePotOdds && (
            <span
              data-testid="live-pot-odds-pill"
              className="px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-400/35 text-sky-200"
            >
              {t('arena.potOddsNeed')} {livePotOdds.reqEqPct.toFixed(1)}% ·{' '}
              {livePotOdds.oddsRatio.toFixed(1)}:1
            </span>
          )}
          {activeTable.phase !== 'PREFLOP' && liveSprLabel && (
            <span
              data-testid="live-spr-pill"
              className="px-2 py-0.5 rounded-md bg-[#121D19] border border-[#253832] text-slate-300"
            >
              {liveSprLabel}
            </span>
          )}
          {isHeroCallOnly && (
            <span
              data-testid="hero-call-only-pill"
              className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-400/35 text-amber-200 font-sans"
            >
              {locale === 'zh-CN'
                ? '短筹全下未重开加注（仅可跟注或弃牌）'
                : 'Short all-in — raising not reopened (Call or Fold only)'}
            </span>
          )}
          {rngEnabled && (
            <button
              type="button"
              data-testid="rng-roll-chip"
              onClick={onRerollRng}
              className={`min-h-[32px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-md border inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer whitespace-nowrap ${rngChipClass}`}
              title={t('arena.rngDesc')}
            >
              <Dices className="w-3 h-3" aria-hidden="true" />
              <span>
                {t('arena.rngRoll')} {rngRoll}
              </span>
            </button>
          )}
        </div>

        <div className={theaterMode ? 'flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-3' : 'space-y-2 sm:space-y-2.5'}>
          {/* Primary Action Row: single non-wrapping 3-col (or 2-col) grid on mobile, >=44px tap targets */}
          <div
            className={`grid ${legal.canBetOrRaise ? 'grid-cols-3' : 'grid-cols-2'} sm:flex sm:flex-wrap items-stretch sm:items-center gap-1.5 sm:gap-2.5 ${theaterMode ? 'sm:flex-1 sm:min-w-[300px]' : ''}`}
          >
            <button
              type="button"
              data-testid="hero-fold-btn"
              onClick={() => {
                if (legal.canFold) {
                  onHeroAction('fold');
                } else {
                  onOpenConfirmFreeFold();
                }
              }}
              title={!legal.canFold ? t('arena.freeFoldTitle') : undefined}
              className={`min-w-0 sm:flex-1 sm:min-w-[96px] min-h-[44px] px-2 sm:px-4 py-2 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                legal.canFold
                  ? 'bg-[#16211D] hover:bg-[#20302A] border-[#2B3E37] text-slate-200'
                  : 'bg-[#101715]/70 hover:bg-[#18221F] border-[#1F2C27] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="truncate">{t('common.fold')}</span>
              <kbd
                className={`hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded border ${
                  legal.canFold
                    ? 'bg-black/35 text-slate-300 border-white/10'
                    : 'bg-black/25 text-slate-300 border-white/10'
                }`}
              >
                F
              </kbd>
            </button>
            {legal.canCheck ? (
              <button
                type="button"
                onClick={() => onHeroAction('check')}
                className="min-w-0 sm:flex-1 sm:min-w-[106px] min-h-[44px] px-2 sm:px-4 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-xs sm:text-sm font-semibold text-amber-200 inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
              >
                <span className="truncate">{t('common.check')}</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-950/50 text-amber-300/80 border border-amber-400/25">
                  C
                </kbd>
              </button>
            ) : (
              <button
                type="button"
                data-testid="hero-call-btn"
                onClick={() => onHeroAction('call')}
                className="min-w-0 sm:flex-1 sm:min-w-[118px] min-h-[44px] px-2 sm:px-4 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs sm:text-sm font-semibold text-sky-200 font-mono tabular-nums inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
              >
                <span className="truncate">
                  {t('common.call')} {formatChips(legal.callAmountBb, chipDisplay, { compact: true })}
                </span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-950/60 text-sky-300/80 border border-sky-400/25">
                  C
                </kbd>
              </button>
            )}
            {legal.canBetOrRaise && (
              <button
                type="button"
                data-testid="hero-raise-btn"
                onClick={() => onHeroAction('raise', raiseAmount)}
                className="min-w-0 sm:flex-1 sm:min-w-[144px] min-h-[44px] px-2 sm:px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs sm:text-sm font-semibold text-slate-950 font-mono tabular-nums inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
              >
                <span className="truncate">
                  {isRaiseAllIn
                    ? t('common.allIn')
                    : legal.isBet
                      ? t('common.bet')
                      : t('common.raise')}{' '}
                  {formatChips(raiseAmount, chipDisplay, { compact: true })}
                </span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-950/15 text-slate-950">
                  R
                </kbd>
              </button>
            )}
          </div>

          {legal.canBetOrRaise && (
            <div
              className={`flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-1.5 sm:gap-3 bg-[#0A100E] border border-[#1B2823] rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-1 ${
                theaterMode ? 'sm:flex-1 sm:min-w-[320px]' : ''
              }`}
            >
              {!unassisted && <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                {(activeTable.phase === 'PREFLOP'
                  ? (() => {
                      const preflopBase = Math.max(1, activeTable.currentBetBb);
                      return [
                        { label: '2.2x', val: roundBb(preflopBase * 2.2) },
                        { label: '2.5x', val: roundBb(preflopBase * 2.5) },
                        { label: '3x', val: roundBb(preflopBase * 3) },
                        { label: '4x', val: roundBb(preflopBase * 4) },
                        { label: t('common.allIn'), val: legal.maxTotalBetBb },
                      ];
                    })()
                  : activeTable.currentBetBb > 0
                    ? [
                        { label: '2.2x', val: roundBb(activeTable.currentBetBb * 2.2) },
                        { label: '2.5x', val: roundBb(activeTable.currentBetBb * 2.5) },
                        { label: '3x', val: roundBb(activeTable.currentBetBb * 3) },
                        {
                          label: t('common.pot'),
                          val: roundBb(
                            activeTable.currentBetBb + activeTable.potBb + legal.callAmountBb
                          ),
                        },
                        { label: t('common.allIn'), val: legal.maxTotalBetBb },
                      ]
                    : [
                        { label: '33%', val: roundBb(activeTable.potBb * 0.33) },
                        { label: '50%', val: roundBb(activeTable.potBb * 0.5) },
                        { label: '75%', val: roundBb(activeTable.potBb * 0.75) },
                        { label: t('common.pot'), val: roundBb(activeTable.potBb) },
                        { label: t('common.allIn'), val: legal.maxTotalBetBb },
                      ]
                ).map((preset) => {
                  const snapped = snapRaiseBb(
                    preset.val,
                    chipDisplay,
                    legal.minTotalBetBb,
                    legal.maxTotalBetBb
                  );
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onChangeRaiseAmount(snapped);
                        if (prefs.soundEnabled) {
                          sharedCasinoSoundEngine.enabled = true;
                          sharedCasinoSoundEngine.playUiTick();
                        }
                      }}
                      className="min-h-[44px] sm:min-h-[38px] min-w-[44px] px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#141E1B] hover:bg-[#1F2F29] border border-[#273A33] text-slate-200 inline-flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>}

              <div className="w-full sm:flex-1 sm:min-w-[140px] flex items-center gap-2.5">
                <label htmlFor="table-raise-slider" className="sr-only">
                  {t('table.ariaRaiseSlider')}
                </label>
                <input
                  id="table-raise-slider"
                  type="range"
                  min={legal.minTotalBetBb}
                  max={legal.maxTotalBetBb}
                  step={getSliderStepBb(chipDisplay)}
                  value={raiseAmount}
                  onChange={(e) =>
                    onChangeRaiseAmount(
                      snapRaiseBb(
                        Number(e.target.value),
                        chipDisplay,
                        legal.minTotalBetBb,
                        legal.maxTotalBetBb
                      )
                    )
                  }
                  className="w-full min-h-[44px] h-11 sm:h-9 accent-emerald-500 cursor-pointer touch-pan-x [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 sm:[&::-webkit-slider-thumb]:w-5 sm:[&::-webkit-slider-thumb]:h-5 [&::-moz-range-thumb]:w-6 [&::-moz-range-thumb]:h-6 sm:[&::-moz-range-thumb]:w-5 sm:[&::-moz-range-thumb]:h-5"
                />
                <span className="font-mono tabular-nums text-xs text-emerald-300 min-w-[4.5rem] text-right shrink-0">
                  {formatChips(raiseAmount, chipDisplay, { compact: true })}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (heroSeat.folded) {
    return (
      <div className="space-y-2.5">
        {liveCoachAlertNode}
        <div className="bg-[#0C1814] border border-emerald-500/30 rounded-lg px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-300">{t('table.foldedWait')}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="jump-to-result-btn"
                onClick={onJumpToResult}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#141E1B] hover:bg-[#1F2F29] border border-[#283B34] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t('table.jumpToResult')}
              </button>
              <button
                type="button"
                data-testid="skip-next-hand-btn"
                onClick={onDealNext}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>{t('table.dealNext')}</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-950/15 text-slate-950">
                  Enter
                </kbd>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {liveCoachAlertNode}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 py-0.5">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <span className="truncate">
            {`${t('table.waitingFor')} ${activeActorName ?? '...'}`}
          </span>
          {canShowPreActions && (
            <div className="flex items-center gap-1.5 shrink-0" role="group">
              <button
                type="button"
                data-testid="pre-action-check-fold"
                aria-pressed={preAction === 'check_fold'}
                onClick={() => onTogglePreAction('check_fold')}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  preAction === 'check_fold'
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-200 font-semibold'
                    : 'bg-[#121D19] hover:bg-[#1B2B25] border-[#253832] text-slate-300'
                }`}
              >
                {t('arena.preCheckFold')}
              </button>
              <button
                type="button"
                data-testid="pre-action-auto-check"
                aria-pressed={preAction === 'auto_check'}
                onClick={() => onTogglePreAction('auto_check')}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  preAction === 'auto_check'
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200 font-semibold'
                    : 'bg-[#121D19] hover:bg-[#1B2B25] border-[#253832] text-slate-300'
                }`}
              >
                {t('arena.preAutoCheck')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
