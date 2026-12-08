import { Calculator, Download, GitBranch, History, Play, Trophy } from 'lucide-react';
import type { Card, CoachMode } from '../../poker/types';
import {
  computeHudDisplay,
  type HeroStreetAudit,
  type PokerTableState,
  type TableActionLogItem,
} from '../../poker/tableEngine';
import { ARENA_CHALLENGES, type ArenaChallengeSpec } from '../../poker/arenaChallenges';
import { exportSessionHandsText } from '../../poker/handHistoryExport';
import { formatChips, formatSignedChips, type ChipDisplayConfig } from '../../poker/currency';
import {
  ALL_SHOWDOWN_STAMPS,
  COLOR_TAG_DOT,
  EMPTY_OPPONENT_NOTE,
  type HeroArenaLifetime,
  type OpponentScoutingNote,
  type SessionPoint,
  type ShowdownHandStamp,
} from '../../store/useArenaSessionStore';
import { GradeBadge } from '../GradeBadge';
import { SessionGraphSvg, type SessionChallengeItem } from './SessionGraphSvg';
import { useLocale } from '../../i18n/LocaleContext';
import { translateArchetype, translateStreetLabel } from '../../i18n/translations';
import {
  formatArenaAction,
  formatArenaAuditNote,
  formatSeatDisplayName,
} from '../../i18n/drillContentZh';
import {
  ARCHETYPE_SHORT,
  ARCHETYPE_SHORT_ZH,
  STAMP_LABELS,
  SUIT_GLYPH,
  downloadTextFile,
  mapAuditToDrillTarget,
  type HandReplayRecord,
} from './arenaHelpers';

export type ArenaRightTab = 'hud' | 'session' | 'feed' | 'replay';

export interface ArenaAnalyticsPanelProps {
  activeTable: PokerTableState;
  rightTab: ArenaRightTab;
  onChangeRightTab: (tab: ArenaRightTab) => void;
  coachMode: CoachMode;
  mathTutorEnabled: boolean;
  onToggleMathTutor: () => void;
  isFlashback: boolean;
  chipDisplay: ChipDisplayConfig;
  displayedActionLog: TableActionLogItem[];
  replayHistory: HandReplayRecord[];
  replayRecord: HandReplayRecord | null;
  onStartReplay: (record: HandReplayRecord) => void;
  onClearReplayHistory: () => void;
  onInspectSeat: (seatIndex: number) => void;
  onOpenMathLab?: () => void;
  onNavigateDrill?: (module: 'preflop' | 'postflop' | 'math') => void;
  onRetryAuditInFlashback: (street: HeroStreetAudit['street']) => void;
  onLaunchChallenge: (spec: ArenaChallengeSpec) => void;
  sessionChallenges: SessionChallengeItem[];
  opponentNotes: Record<string, OpponentScoutingNote>;
  completedChallengeIds: string[];
  sessionPoints: SessionPoint[];
  bankrollBb: number;
  sessionNetBb: number;
  sessionHands: number;
  heroLifetime: HeroArenaLifetime;
  handStamps: ShowdownHandStamp[];
  sngWins: number;
  sngPlayed: number;
  onResetBankroll: () => void;
}

export function ArenaAnalyticsPanel({
  activeTable,
  rightTab,
  onChangeRightTab,
  coachMode,
  mathTutorEnabled,
  onToggleMathTutor,
  isFlashback,
  chipDisplay,
  displayedActionLog,
  replayHistory,
  replayRecord,
  onStartReplay,
  onClearReplayHistory,
  onInspectSeat,
  onOpenMathLab,
  onNavigateDrill,
  onRetryAuditInFlashback,
  onLaunchChallenge,
  sessionChallenges,
  opponentNotes,
  completedChallengeIds,
  sessionPoints,
  bankrollBb,
  sessionNetBb,
  sessionHands,
  heroLifetime,
  handStamps,
  sngWins,
  sngPlayed,
  onResetBankroll,
}: ArenaAnalyticsPanelProps) {
  const { locale, t } = useLocale();

  const handLabelText = (n: number) =>
    locale === 'zh-CN' ? `${t('table.hand')} ${n} 手` : `${t('table.hand')} #${n}`;

  const renderCardsText = (cards: Card[] | null) =>
    cards ? (
      <span className="inline-flex items-center gap-1 font-mono">
        {cards.map((c, i) => (
          <span
            key={i}
            className={c.suit === 'h' || c.suit === 'd' ? 'text-rose-300' : 'text-slate-100'}
          >
            {c.rank}
            {SUIT_GLYPH[c.suit]}
          </span>
        ))}
      </span>
    ) : (
      <span className="text-slate-400">--</span>
    );

  return (
    <div className="space-y-4">
      {/* Compact 4-Tab Switcher: HUD | Session | Log | Replay */}
      <div
        role="tablist"
        aria-label={t('table.ariaAnalyticsTabs')}
        className="grid grid-cols-4 gap-1 p-1 bg-[#0A100E] border border-[#1B2823] rounded-lg"
      >
        <button
          id="arena-tab-hud"
          type="button"
          role="tab"
          aria-selected={rightTab === 'hud'}
          aria-controls="arena-panel-hud"
          onClick={() => onChangeRightTab('hud')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'hud' ? 'bg-[#192823] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabHud')}
        </button>
        <button
          id="arena-tab-session"
          type="button"
          role="tab"
          data-testid="arena-tab-session"
          aria-selected={rightTab === 'session'}
          aria-controls="arena-panel-session"
          onClick={() => onChangeRightTab('session')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'session'
              ? 'bg-[#192823] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabSession')}
        </button>
        <button
          id="arena-tab-feed"
          type="button"
          role="tab"
          aria-selected={rightTab === 'feed'}
          aria-controls="arena-panel-feed"
          onClick={() => onChangeRightTab('feed')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'feed' ? 'bg-[#192823] text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabFeed')} ({displayedActionLog.length})
        </button>
        <button
          id="arena-tab-replay"
          type="button"
          role="tab"
          data-testid="arena-tab-replay"
          aria-selected={rightTab === 'replay'}
          aria-controls="arena-panel-replay"
          onClick={() => onChangeRightTab('replay')}
          className={`py-1.5 px-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
            rightTab === 'replay'
              ? 'bg-[#192823] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {t('arena.tabReplay')} ({replayHistory.length})
        </button>
      </div>

      {rightTab === 'hud' ? (
        <div
          id="arena-panel-hud"
          role="tabpanel"
          aria-labelledby="arena-tab-hud"
          className="space-y-5"
        >
          {/* Live Opponent HUD Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">{t('arena.hudTitle')}</h2>
              {activeTable.config.blindReadMode && (
                <span className="text-[11px] font-mono text-amber-300">{t('arena.hudHidden')}</span>
              )}
            </div>

            <div className="overflow-x-auto border border-[#1B2823] rounded-lg bg-[#0A100E]">
              <table className="w-full text-left text-[11px] font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[#1B2823] text-slate-400">
                    <th className="py-2 px-2 font-medium">{t('arena.hudColPlayer')}</th>
                    <th className="py-2 px-1 text-right font-medium">
                      {locale === 'zh-CN' ? '筹码' : 'Stack'}
                    </th>
                    <th className="py-2 px-1.5 font-medium">{t('arena.hudColStyle')}</th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={locale === 'zh-CN' ? '已观察的手牌数量' : 'Hands observed at this table'}
                    >
                      {t('arena.hudColHands')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '主动入池率（VPIP）：翻前主动跟注或加注的频率'
                          : 'VPIP (Voluntarily Put Money In Pot): % of hands entered preflop'
                      }
                    >
                      {t('arena.hudColVpip')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '翻前加注率（PFR）：翻前主动加注或再加注的频率'
                          : 'PFR (Preflop Raise): % of hands raised preflop'
                      }
                    >
                      {t('arena.hudColPfr')}
                    </th>
                    <th
                      className="py-2 px-1 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '3-Bet 率（3B）：面对开池时翻前再加注的频率'
                          : '3B (3-Bet %): % of times player re-raises an open preflop'
                      }
                    >
                      {t('arena.hudCol3b')}
                    </th>
                    <th
                      className="py-2 px-1.5 text-right font-medium cursor-help underline decoration-dotted decoration-slate-600 underline-offset-2"
                      title={
                        locale === 'zh-CN'
                          ? '激进因子（AF）：翻后下注与加注次数 ÷ 跟注次数'
                          : 'AF (Aggression Factor): postflop (bets + raises) ÷ calls'
                      }
                    >
                      {t('arena.hudColAf')}
                    </th>
                  </tr>
                </thead>
                <tbody data-testid="opponent-hud-rows">
                  {activeTable.seats
                    .filter((s) => !s.isHero)
                    .map((bot) => {
                      const hud = computeHudDisplay(bot.stats);
                      const note = opponentNotes[bot.name] ?? EMPTY_OPPONENT_NOTE;
                      const isActing = activeTable.actingSeatIndex === bot.seatIndex;
                      const styleLabel = activeTable.config.blindReadMode
                        ? t('arena.hiddenTag')
                        : translateArchetype(locale, bot.archetype);
                      const compactStyleLabel = activeTable.config.blindReadMode
                        ? t('arena.hiddenTag')
                        : locale === 'zh-CN'
                          ? (ARCHETYPE_SHORT_ZH[bot.archetype] ?? styleLabel)
                          : (ARCHETYPE_SHORT[bot.archetype] ?? styleLabel);
                      return (
                        <tr
                          key={bot.seatIndex}
                          data-testid={`opponent-hud-row-${bot.seatIndex}`}
                          onClick={() => onInspectSeat(bot.seatIndex)}
                          className={`border-b border-[#141E1B] last:border-0 hover:bg-[#14201C] transition-colors cursor-pointer ${
                            isActing ? 'bg-emerald-500/10' : bot.folded ? 'bg-[#080C0B]' : ''
                          }`}
                        >
                          <td className="py-2 px-2 text-slate-200 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectSeat(bot.seatIndex);
                              }}
                              className={`inline-flex items-center gap-1.5 text-left hover:text-emerald-300 cursor-pointer ${
                                bot.folded ? 'text-slate-400' : ''
                              }`}
                            >
                              <span
                                className={`inline-block w-2 h-2 rounded-full shrink-0 ${COLOR_TAG_DOT[note.colorTag]}`}
                                aria-hidden="true"
                              />
                              <span className={bot.folded ? 'text-slate-400' : 'text-emerald-400'}>
                                {bot.position}
                              </span>
                              <span className={bot.folded ? 'line-through decoration-slate-500' : ''}>
                                {bot.name.split(' ')[1] ?? bot.name}
                              </span>
                            </button>
                          </td>
                          <td
                            data-testid={`hud-stack-${bot.seatIndex}`}
                            className={`py-2 px-1 text-right whitespace-nowrap ${
                              bot.folded ? 'text-slate-400' : 'text-slate-200 font-semibold'
                            }`}
                          >
                            {formatChips(bot.stackBb, chipDisplay, { compact: true })}
                          </td>
                          <td
                            className="py-2 px-1.5 text-slate-300 whitespace-nowrap"
                            title={styleLabel}
                          >
                            {activeTable.config.blindReadMode ? (
                              <span className="text-amber-300">{compactStyleLabel}</span>
                            ) : (
                              compactStyleLabel
                            )}
                          </td>
                          <td className="py-2 px-1 text-right text-slate-400">
                            {bot.stats.handsDealt}
                          </td>
                          <td className="py-2 px-1 text-right text-slate-200">{hud.vpipPct}%</td>
                          <td className="py-2 px-1 text-right text-slate-300">{hud.pfrPct}%</td>
                          <td className="py-2 px-1 text-right text-sky-300">
                            {hud.threeBetPct}%
                          </td>
                          <td className="py-2 px-1.5 text-right text-amber-300">{hud.af}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exploitative EV Audit (hidden when Coach Mode is Off) */}
          {coachMode !== 'off' && (
            <div className="border-t border-[#1C2A25] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">{t('table.auditTitle')}</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="toggle-math-tutor"
                    onClick={onToggleMathTutor}
                    aria-pressed={mathTutorEnabled}
                    title={t('arena.mathTutorTitle')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-md border inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      mathTutorEnabled
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                        : 'bg-[#0A100E] border-[#22332D] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Calculator className="w-3 h-3" aria-hidden="true" />
                    <span>{t('arena.mathTutorToggle')}</span>
                  </button>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {activeTable.heroAudits.length}{' '}
                    {activeTable.heroAudits.length === 1
                      ? t('table.actionSingular')
                      : t('table.actionPlural')}
                  </span>
                </div>
              </div>

              {activeTable.heroAudits.length === 0 ? (
                <p className="text-xs text-slate-400 bg-[#0A100E] border border-[#1B2823] rounded-lg p-3.5 leading-relaxed">
                  {t('table.auditEmpty')}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {activeTable.heroAudits.map((audit, idx) => {
                    const mb = audit.mathBreakdown;
                    const drawLabel =
                      mb?.drawKind === 'flush'
                        ? t('arena.drawKind.flush')
                        : mb?.drawKind === 'oesd'
                          ? t('arena.drawKind.oesd')
                          : mb?.drawKind === 'gutshot'
                            ? t('arena.drawKind.gutshot')
                            : mb?.drawKind === 'combo_oesd'
                              ? t('arena.drawKind.combo_oesd')
                              : mb?.drawKind === 'combo_gutshot'
                                ? t('arena.drawKind.combo_gutshot')
                                : '';
                    return (
                      <div
                        key={idx}
                        className="bg-[#0A100E] border border-[#1B2823] rounded-lg p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-slate-300">
                            {translateStreetLabel(locale, audit.street)} ·{' '}
                            {formatArenaAction(
                              locale,
                              audit.chosenActionSpec,
                              audit.chosenAction,
                              chipDisplay
                            )}
                          </span>
                          <GradeBadge
                            grade={audit.grade}
                            metricLabel={
                              audit.noteSpec?.toCallBb && audit.noteSpec.toCallBb > 0
                                ? `${t('metric.potOddsPrefix')} ${audit.noteSpec.reqEqPct}%`
                                : undefined
                            }
                            size="sm"
                          />
                        </div>
                        <p className="text-slate-400 leading-relaxed">
                          {formatArenaAuditNote(locale, audit.noteSpec, audit.note, chipDisplay)}
                        </p>
                        {mathTutorEnabled && mb && (
                          <div
                            data-testid="audit-math-breakdown"
                            className="mt-1.5 pt-2 border-t border-[#1A2924] space-y-1.5 text-[11px] font-mono tabular-nums"
                          >
                            {mb.effectiveCallBb > 0 && (
                              <div className="text-sky-200/95 leading-snug">
                                <span className="text-slate-400 font-sans">
                                  {t('arena.mathPotOddsLabel')}:{' '}
                                </span>
                                {formatChips(mb.effectiveCallBb, chipDisplay, { compact: true })} ÷ (
                                {formatChips(mb.effectivePotBeforeCallBb, chipDisplay, {
                                  compact: true,
                                })}{' '}
                                + {formatChips(mb.effectiveCallBb, chipDisplay, { compact: true })})
                                {' = '}
                                <span className="font-semibold text-sky-300">
                                  {mb.requiredEquityPct.toFixed(1)}%
                                </span>{' '}
                                <span className="text-slate-400">
                                  ({mb.oddsRatio.toFixed(1)}:1)
                                </span>
                              </div>
                            )}
                            {mb.cleanDrawOuts > 0 &&
                              mb.exactDrawHitPct !== undefined &&
                              mb.ruleOf42Pct !== undefined && (
                                <div className="text-emerald-200/95 leading-snug">
                                  <span className="text-slate-400 font-sans">
                                    {t('arena.mathDrawEquityLabel')} ({drawLabel}):{' '}
                                  </span>
                                  {mb.cleanDrawOuts} × {mb.street === 'flop' ? '4' : '2'} ≈{' '}
                                  <span className="font-semibold text-emerald-300">
                                    {mb.ruleOf42Pct}%
                                  </span>{' '}
                                  <span className="text-slate-400 font-sans">
                                    ({mb.street === 'flop'
                                      ? t('arena.mathRuleOf4')
                                      : t('arena.mathRuleOf2')}
                                    {' · '}
                                    {t('arena.mathExactLabel')}{' '}
                                    <span className="font-mono text-slate-300">
                                      {mb.exactDrawHitPct.toFixed(1)}%
                                    </span>
                                    )
                                  </span>
                                </div>
                              )}
                            {mb.directOddsFavorable !== undefined ? (
                              <p
                                className={`font-sans text-[11px] ${
                                  mb.directOddsFavorable ? 'text-emerald-300' : 'text-amber-300'
                                }`}
                              >
                                {mb.directOddsFavorable
                                  ? t('arena.mathOddsGood')
                                  : t('arena.mathOddsNeedImplied')}
                              </p>
                            ) : (
                              mb.street === 'river' &&
                              mb.effectiveCallBb > 0 && (
                                <p className="font-sans text-[11px] text-slate-400">
                                  {t('arena.mathRiverBreakeven')}
                                </p>
                              )
                            )}
                            {onOpenMathLab &&
                              (audit.grade === 'Mistake' || audit.grade === 'Blunder') &&
                              mb.effectiveCallBb > 0 && (
                                <button
                                  type="button"
                                  onClick={onOpenMathLab}
                                  className="font-sans text-[11px] text-emerald-400 hover:text-emerald-300 underline underline-offset-2 cursor-pointer"
                                >
                                  {t('arena.mathPracticeLink')}
                                </button>
                              )}
                          </div>
                        )}
                        {(() => {
                          const drillTarget = mapAuditToDrillTarget(audit);
                          const canRetryFlashback =
                            !isFlashback &&
                            activeTable.phase === 'SHOWDOWN' &&
                            replayHistory.some((r) => r.handNumber === activeTable.handNumber);
                          if (!drillTarget && !canRetryFlashback) return null;
                          return (
                            <div
                              data-testid="audit-coaching-actions"
                              className="pt-1.5 flex flex-wrap items-center gap-2 border-t border-[#16231F]"
                            >
                              {drillTarget && onNavigateDrill && (
                                <button
                                  type="button"
                                  data-testid={`audit-drill-cta-${drillTarget.module}`}
                                  onClick={() => onNavigateDrill(drillTarget.module)}
                                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 transition-colors cursor-pointer"
                                >
                                  {locale === 'zh-CN' ? drillTarget.labelZh : drillTarget.labelEn}
                                </button>
                              )}
                              {canRetryFlashback && (
                                <button
                                  type="button"
                                  data-testid="audit-retry-flashback-btn"
                                  onClick={() => onRetryAuditInFlashback(audit.street)}
                                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-amber-400/12 hover:bg-amber-400/22 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <GitBranch className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    {locale === 'zh-CN' ? '闪回重打此手' : 'Retry in Flashback'}
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Compact Arena Challenges Card directly visible in the default HUD rail */}
          {!isFlashback && (
            <div
              data-testid="hud-arena-challenges"
              className="space-y-2 pt-3 border-t border-[#1B2823]"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t('arena.challengesHeading')}</span>
                </h2>
                <span className="text-[11px] font-mono tabular-nums text-amber-300/90">
                  {completedChallengeIds.length} / {ARENA_CHALLENGES.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {sessionChallenges.map(({ spec, current, target, completed }) => {
                  const pct = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
                  return (
                    <div
                      key={spec.id}
                      data-testid={`hud-challenge-${spec.id}`}
                      className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
                        completed
                          ? 'bg-emerald-500/10 border-emerald-400/40'
                          : 'bg-[#0A100E] border-[#1B2823]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white leading-snug">
                            {locale === 'zh-CN' ? spec.titleZh : spec.titleEn}
                            {completed && (
                              <span className="ml-1.5 text-[10px] font-mono text-emerald-300">
                                ✓ {t('arena.challengeDone')}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                            {locale === 'zh-CN' ? spec.descZh : spec.descEn}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLaunchChallenge(spec)}
                          className="px-2 py-1 text-[10px] font-semibold rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>{t('arena.challengeLaunch')}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1 rounded-full bg-[#16211D] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-200 ${
                              completed ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${completed ? 100 : pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                          {completed ? `${target}/${target}` : `${current}/${target}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : rightTab === 'session' ? (
        /* Persistent Bankroll, Session P&L Graph, Hero HUD & Challenges Tab */
        <div
          id="arena-panel-session"
          role="tabpanel"
          aria-labelledby="arena-tab-session"
          data-testid="arena-panel-session"
        >
          <SessionGraphSvg
            points={sessionPoints}
            bankrollBb={bankrollBb}
            sessionNetBb={sessionNetBb}
            sessionHands={sessionHands}
            heroLifetime={heroLifetime}
            chipDisplay={chipDisplay}
            challenges={sessionChallenges}
            onResetBankroll={onResetBankroll}
            onLaunchChallenge={onLaunchChallenge}
          />

          {/* 10-Stamp Showdown Hand Collection & SNG Record */}
          <div
            data-testid="hand-stamp-collection"
            className="mt-4 bg-[#0A100E] border border-[#1B2823] rounded-xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white">{t('arena.handStampsTitle')}</span>
              <span className="font-mono tabular-nums text-emerald-300">
                {handStamps.length} / {ALL_SHOWDOWN_STAMPS.length}
                {sngPlayed > 0 ? ` · SNG ${sngWins}/${sngPlayed}` : ''}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_SHOWDOWN_STAMPS.map((stamp) => {
                const earned = handStamps.includes(stamp);
                const lbl = locale === 'zh-CN' ? STAMP_LABELS[stamp].zh : STAMP_LABELS[stamp].en;
                return (
                  <div
                    key={stamp}
                    className={`px-2 py-1 rounded-md border text-[11px] flex items-center justify-between ${
                      earned
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 font-medium'
                        : 'bg-[#0E1513] border-[#1A2622] text-slate-400'
                    }`}
                  >
                    <span className="truncate">{lbl}</span>
                    <span>{earned ? '✓' : '·'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : rightTab === 'feed' ? (
        /* Live or Replayed Table Action Feed Tab */
        <div
          id="arena-panel-feed"
          role="tabpanel"
          aria-labelledby="arena-tab-feed"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              {replayRecord ? t('arena.replayFeedLabel') : t('table.actionFeedTitle')}
            </h3>
            {replayRecord && (
              <span className="text-[11px] font-mono text-amber-300">
                {handLabelText(replayRecord.handNumber)}
              </span>
            )}
          </div>
          <ol className="space-y-1 max-h-[480px] overflow-y-auto text-xs font-mono pr-1">
            {displayedActionLog.map((item, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 py-1.5 border-b border-[#182130] last:border-0"
              >
                <span className="text-slate-300 truncate">
                  <span className="text-emerald-400 mr-1.5">{item.position}</span>
                  {formatSeatDisplayName(locale, item.seatName, item.isHero)}
                </span>
                <span className="text-slate-400 shrink-0">
                  {formatArenaAction(locale, item.actionSpec, item.text, chipDisplay, 'log')}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        /* Hand History Replay Tab */
        <div
          id="arena-panel-replay"
          role="tabpanel"
          aria-labelledby="arena-tab-replay"
          data-testid="arena-panel-replay"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">{t('arena.replayTitle')}</h3>
            {replayHistory.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="export-session-btn"
                  onClick={() => {
                    const text = exportSessionHandsText(replayHistory, chipDisplay);
                    downloadTextFile('turnriver-session-hands.txt', text);
                  }}
                  className="px-2 py-1 text-[11px] font-medium rounded-md bg-[#141E1B] hover:bg-[#1F2F29] border border-[#273A33] text-emerald-300 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>{t('arena.exportSession')}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearReplayHistory}
                  className="text-[11px] text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  {t('arena.replayClear')}
                </button>
              </div>
            )}
          </div>
          {replayHistory.length === 0 ? (
            <p className="text-xs text-slate-400 bg-[#0A100E] border border-[#1B2823] rounded-lg p-3.5 leading-relaxed">
              {t('arena.replayEmpty')}
            </p>
          ) : (
            <ol className="space-y-1.5 max-h-[480px] overflow-y-auto pr-1">
              {replayHistory.map((rec) => {
                const selected = replayRecord?.id === rec.id;
                const netLabel =
                  rec.netBb > 0
                    ? t('arena.replayWon')
                    : rec.netBb < 0
                      ? t('arena.replayLost')
                      : t('arena.replayEven');
                return (
                  <li key={rec.id}>
                    <button
                      type="button"
                      data-testid="replay-hand-item"
                      onClick={() => onStartReplay(rec)}
                      className={`w-full text-left rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        selected
                          ? 'bg-emerald-500/10 border-emerald-400/50'
                          : 'bg-[#0A100E] border-[#1B2823] hover:border-emerald-500/40'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-slate-300">
                          {handLabelText(rec.handNumber)}
                        </span>
                        {renderCardsText(rec.heroCards)}
                        <span
                          className={`font-mono tabular-nums ${
                            rec.netBb > 0
                              ? 'text-emerald-300'
                              : rec.netBb < 0
                                ? 'text-rose-300'
                                : 'text-slate-300'
                          }`}
                        >
                          {netLabel} {formatSignedChips(rec.netBb, chipDisplay, { compact: true })}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="font-mono tabular-nums">
                          {t('common.pot')}{' '}
                          {formatChips(rec.totalPotBb, chipDisplay, { compact: true })}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <History className="w-3 h-3" aria-hidden="true" />
                          {t('arena.replayWatch')}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
