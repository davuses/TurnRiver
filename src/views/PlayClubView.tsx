import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, HelpCircle, Layers, Palette, Volume2, VolumeX } from 'lucide-react';
import {
  applyPlayerAction,
  chooseBotAction,
  computeBotThinkDelayMs,
  createTableFromConfig,
  DEFAULT_ARENA_CONFIG,
  getLegalActions,
  getSngTournamentStatus,
  isSngFormat,
  rebuyHeroTo100,
  startNewHand,
  type ArenaConfig,
  type PokerTableState,
} from '../poker/tableEngine';
import {
  BOT_BY_ID,
  PLAY_PRESET_BY_ID,
  PLAY_PRESETS,
  VENUE_BY_ID,
  VENUES,
  type BotCharacter,
  type BotId,
  type PlayPresetId,
  type VenueId,
} from '../data/botsAndVenues';
import type { ClubProfileState, SavedTableResume } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { buildPlainCoachHint, buildPlainHandRecap } from '../utils/plainCoach';
import { playPokerSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { TableActionDock } from '../components/table/TableActionDock';
import { GuidedHandsStrip } from '../components/table/GuidedHandsStrip';
import { BotBioDialog } from '../components/table/BotBioDialog';
import type { Seat3DSpec } from '../three/models';

const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);

export interface PlayClubViewProps {
  profile: ClubProfileState;
  initialPreset?: PlayPresetId;
  initialVenue?: VenueId;
  initialGuided?: boolean;
  onToggleFourColor: () => void;
  onToggleSound: () => void;
  onSetTableViewMode: (mode: '2d' | '3d') => void;
  onSetActiveVenue: (venueId: VenueId) => void;
  onRecordHandFinished: (deltaChips: number, won: boolean, resume: SavedTableResume) => void;
  onRecordCupWon: (bonusChips: number) => void;
  onAdvanceGuidedHand: (handIndex: number) => void;
  onOpenTerms: () => void;
}

function buildConfigForPresetAndVenue(presetId: PlayPresetId, venueId: VenueId): {
  config: ArenaConfig;
  botIds: BotId[];
} {
  const preset = PLAY_PRESET_BY_ID[presetId];
  const venue = VENUE_BY_ID[venueId];
  const sourceBots = presetId === 'welcome_6max' ? venue.botIds : preset.botIds;
  const botIds = sourceBots.slice(0, preset.tableSize - 1);
  const archetypes = botIds.map((id) => BOT_BY_ID[id].archetype);

  const config: ArenaConfig = {
    ...DEFAULT_ARENA_CONFIG,
    tableSize: preset.tableSize,
    startingStackBb: preset.startingStackBb,
    arenaFormat: preset.format,
    poolPreset: 'custom',
    botArchetypes: archetypes,
    speed: 'fast',
    botDifficulty: preset.difficulty,
  };
  return { config, botIds };
}

function createBootstrappedTable(presetId: PlayPresetId, venueId: VenueId): {
  state: PokerTableState;
  botIds: BotId[];
} {
  const { config, botIds } = buildConfigForPresetAndVenue(presetId, venueId);
  const base = createTableFromConfig(config);
  const dealt = startNewHand(base);
  return { state: dealt, botIds };
}

export function PlayClubView({
  profile,
  initialPreset,
  initialVenue,
  initialGuided = false,
  onToggleFourColor,
  onToggleSound,
  onSetTableViewMode,
  onSetActiveVenue,
  onRecordHandFinished,
  onRecordCupWon,
  onAdvanceGuidedHand,
  onOpenTerms,
}: PlayClubViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [presetId, setPresetId] = useState<PlayPresetId>(initialPreset ?? 'welcome_6max');
  const [venueId, setVenueId] = useState<VenueId>(initialVenue ?? profile.activeVenueId);
  const [guidedMode, setGuidedMode] = useState<boolean>(initialGuided);
  const [guidedHandIdx, setGuidedHandIdx] = useState<number>(1);
  const [coachHint, setCoachHint] = useState<string | null>(null);
  const [selectedBot, setSelectedBot] = useState<{ bot: BotCharacter; stackChips: number } | null>(
    null
  );

  const [{ table, botIds }, setSession] = useState(() => {
    const boot = createBootstrappedTable(initialPreset ?? 'welcome_6max', initialVenue ?? profile.activeVenueId);
    return { table: boot.state, botIds: boot.botIds };
  });

  const handStartHeroBbRef = useRef<number>(
    table.seats[0]?.stackBb ?? PLAY_PRESET_BY_ID[presetId].startingStackBb
  );
  const settledHandNumberRef = useRef<number>(0);

  const venue = VENUE_BY_ID[venueId];
  const preset = PLAY_PRESET_BY_ID[presetId];
  const bbChips = venue.bigBlindChips;
  const bbToChips = useCallback((bb: number) => Math.max(0, Math.round(bb * bbChips)), [bbChips]);

  // Reset table whenever user switches preset or venue
  const switchTable = useCallback(
    (nextPreset: PlayPresetId, nextVenue: VenueId, nextGuided = false) => {
      setPresetId(nextPreset);
      setVenueId(nextVenue);
      onSetActiveVenue(nextVenue);
      setGuidedMode(nextGuided);
      setGuidedHandIdx(1);
      setCoachHint(null);
      const boot = createBootstrappedTable(nextPreset, nextVenue);
      handStartHeroBbRef.current = boot.state.seats[0]?.stackBb ?? 100;
      settledHandNumberRef.current = 0;
      setSession({ table: boot.state, botIds: boot.botIds });
      playPokerSound('card', profile.soundEnabled);
    },
    [onSetActiveVenue, profile.soundEnabled]
  );

  // Sync incoming route changes (e.g. clicking "Learn in 5 Hands" from Home)
  useEffect(() => {
    if (initialGuided) {
      switchTable(initialPreset ?? 'welcome_6max', initialVenue ?? 'brooklyn', true);
    } else if (initialPreset && initialPreset !== presetId) {
      switchTable(initialPreset, initialVenue ?? venueId, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGuided, initialPreset, initialVenue]);

  // Bot turn runner
  useEffect(() => {
    if (table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return;
    const actingIdx = table.actingSeatIndex;
    if (actingIdx === null) return;
    const actingSeat = table.seats[actingIdx];
    if (!actingSeat || actingSeat.isHero) return;

    const delay = computeBotThinkDelayMs('fast', {
      isFreshStreetOrDeal: table.actionLog.length <= 3,
      isLateStreet: table.phase === 'TURN' || table.phase === 'RIVER',
      isBigSpot: table.potBb >= 18,
    });

    const timer = window.setTimeout(() => {
      setSession((prev) => {
        const cur = prev.table;
        if (cur.phase === 'SHOWDOWN' || cur.phase === 'IDLE') return prev;
        const idx = cur.actingSeatIndex;
        if (idx === null || cur.seats[idx]?.isHero) return prev;
        const botDecision = chooseBotAction(cur, idx);
        const next = applyPlayerAction(cur, idx, botDecision.type, botDecision.raiseToBb);
        if (botDecision.type === 'raise' || botDecision.type === 'call') {
          playPokerSound('chip', profile.soundEnabled);
        }
        return { ...prev, table: next };
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [table, profile.soundEnabled]);

  // Record finished hand once per showdown
  const cupStatus = useMemo(() => getSngTournamentStatus(table), [table]);

  useEffect(() => {
    if (table.phase !== 'SHOWDOWN') return;
    if (settledHandNumberRef.current === table.handNumber) return;
    settledHandNumberRef.current = table.handNumber;

    const hero = table.seats[0];
    const deltaBb = (hero?.stackBb ?? 0) - handStartHeroBbRef.current;
    const deltaChips = Math.round(deltaBb * bbChips);
    const heroWon = table.winnerSeatIndices.includes(0);

    playPokerSound(heroWon ? 'optimal' : 'card', profile.soundEnabled);

    onRecordHandFinished(deltaChips, heroWon, {
      presetId,
      venueId,
      handNumber: table.handNumber,
      stackChips: bbToChips(hero?.stackBb ?? 0),
      updatedAt: Date.now(),
    });

    if (guidedMode) {
      onAdvanceGuidedHand(guidedHandIdx);
    }

    if (cupStatus.isSng && cupStatus.isFinished && cupStatus.heroWon) {
      const bonus = presetId === 'cup_champ_6' ? 2500 : 1000;
      onRecordCupWon(bonus);
    }
  }, [
    table.phase,
    table.handNumber,
    table.seats,
    table.winnerSeatIndices,
    bbChips,
    bbToChips,
    presetId,
    venueId,
    guidedMode,
    guidedHandIdx,
    cupStatus,
    profile.soundEnabled,
    onRecordHandFinished,
    onAdvanceGuidedHand,
    onRecordCupWon,
  ]);

  const heroSeat = table.seats[0];
  const isHeroTurn =
    table.phase !== 'SHOWDOWN' && table.phase !== 'IDLE' && table.actingSeatIndex === 0;
  const legal = useMemo(() => getLegalActions(table, 0), [table]);

  const handleHeroFold = () => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound('card', profile.soundEnabled);
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, 'fold'),
    }));
  };

  const handleHeroCheckOrCall = () => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound(legal.canCheck ? 'card' : 'chip', profile.soundEnabled);
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, legal.canCheck ? 'check' : 'call'),
    }));
  };

  const handleHeroRaiseTo = (totalChips: number) => {
    if (!isHeroTurn) return;
    setCoachHint(null);
    playPokerSound('chip', profile.soundEnabled);
    const totalBb = Math.max(
      legal.minTotalBetBb,
      Math.min(legal.maxTotalBetBb, totalChips / bbChips)
    );
    setSession((prev) => ({
      ...prev,
      table: applyPlayerAction(prev.table, 0, 'raise', totalBb),
    }));
  };

  const handleNextHand = () => {
    setCoachHint(null);
    playPokerSound('card', profile.soundEnabled);
    if (guidedMode) {
      if (guidedHandIdx >= 5) {
        setGuidedMode(false);
      } else {
        setGuidedHandIdx((n) => n + 1);
      }
    }
    setSession((prev) => {
      let prepared = prev.table;
      if (!isSngFormat(prepared.config.arenaFormat) && (prepared.seats[0]?.stackBb ?? 0) < 5) {
        prepared = rebuyHeroTo100(prepared);
      }
      const next = startNewHand(prepared);
      handStartHeroBbRef.current = next.seats[0]?.stackBb ?? 100;
      return { ...prev, table: next };
    });
  };

  const handleRestartCup = () => {
    switchTable(presetId, venueId, false);
  };

  // Build localized 2D seat view models with bot characters
  const seatViews: Table2DSeatView[] = useMemo(() => {
    const isShowdown = table.phase === 'SHOWDOWN';
    const anyOpponentRevealed =
      isShowdown && table.seats.filter((s) => !s.folded).length >= 2;

    return table.seats.map((seat, idx) => {
      const botId = idx === 0 ? null : botIds[(idx - 1) % botIds.length];
      const bot = botId ? BOT_BY_ID[botId] : null;
      const displayName = seat.isHero
        ? profile.nickname || (isZh ? '你' : 'You')
        : bot
        ? isZh
          ? bot.nameZh
          : bot.nameEn
        : seat.name;

      let statusTag: string | undefined;
      if (seat.folded) {
        statusTag = isZh ? '已弃牌' : 'Folded';
      } else if (seat.allIn) {
        statusTag = isZh ? '全下' : 'All-In';
      } else if (seat.lastActionSpec?.kind === 'check') {
        statusTag = isZh ? '过牌' : 'Check';
      } else if (seat.streetBetBb > 0) {
        const amt = bbToChips(seat.streetBetBb).toLocaleString();
        if (seat.lastActionSpec?.kind === 'raise' || seat.lastActionSpec?.kind === 'three_bet') {
          statusTag = isZh ? `加注 ${amt}` : `Raise ${amt}`;
        } else if (seat.lastActionSpec?.kind === 'bet') {
          statusTag = isZh ? `下注 ${amt}` : `Bet ${amt}`;
        } else if (seat.lastActionSpec?.kind === 'call') {
          statusTag = isZh ? `跟注 ${amt}` : `Call ${amt}`;
        } else {
          statusTag = amt;
        }
      }

      const subtitleTag =
        seat.position === 'SB'
          ? isZh
            ? '小盲'
            : 'Small Blind'
          : seat.position === 'BB'
          ? isZh
            ? '大盲'
            : 'Big Blind'
          : undefined;

      return {
        seatIndex: seat.seatIndex,
        name: displayName,
        avatarId: seat.isHero ? 'hero' : botId ?? 'sam',
        accentColor: bot?.accentColor,
        isHero: seat.isHero,
        isDealer: seat.seatIndex === table.buttonSeatIndex,
        isActiveTurn:
          table.phase !== 'SHOWDOWN' && table.actingSeatIndex === seat.seatIndex,
        isWinner: isShowdown && table.winnerSeatIndices.includes(seat.seatIndex),
        folded: seat.folded,
        allIn: seat.allIn,
        stackChips: bbToChips(seat.stackBb),
        streetBetChips: bbToChips(seat.streetBetBb),
        cards: seat.cards,
        revealCards: seat.isHero || (anyOpponentRevealed && !seat.folded),
        statusTag,
        subtitleTag,
      };
    });
  }, [table, botIds, profile.nickname, isZh, bbToChips]);

  const winnerBanner = useMemo(() => {
    if (table.phase !== 'SHOWDOWN' || table.winnerSeatIndices.length === 0) return null;
    const names = table.winnerSeatIndices
      .map((i) => seatViews[i]?.name ?? '')
      .filter(Boolean)
      .join(' & ');
    return isZh ? `${names} 赢下底池` : `${names} won the pot`;
  }, [table.phase, table.winnerSeatIndices, seatViews, isZh]);

  const handRecap = useMemo(() => {
    if (table.phase !== 'SHOWDOWN') return null;
    return buildPlainHandRecap(table.heroAudits, table.winnerSeatIndices.includes(0), locale);
  }, [table.phase, table.heroAudits, table.winnerSeatIndices, locale]);

  // 3D adapter specs when optional 3D View is active
  const seats3D: Seat3DSpec[] = useMemo(
    () =>
      seatViews.map((sv) => ({
        seatIndex: sv.seatIndex,
        label: sv.name,
        position: table.seats[sv.seatIndex]?.position ?? 'BTN',
        stackBb: table.seats[sv.seatIndex]?.stackBb ?? 0,
        stackText: sv.stackChips.toLocaleString(),
        streetBetBb: table.seats[sv.seatIndex]?.streetBetBb ?? 0,
        betText: sv.streetBetChips > 0 ? sv.streetBetChips.toLocaleString() : undefined,
        cards: sv.cards,
        revealCards: sv.revealCards,
        folded: sv.folded,
        isHero: sv.isHero,
        isDealer: sv.isDealer,
        isActiveTurn: sv.isActiveTurn,
        isWinner: sv.isWinner,
        actionText: sv.statusTag,
        accentColor: sv.accentColor,
        roleLabel: sv.subtitleTag,
      })),
    [seatViews, table.seats]
  );

  const callChips = bbToChips(legal.callAmountBb);
  const heroStackChips = bbToChips(heroSeat?.stackBb ?? 0);
  const leavesAfterCallChips = Math.max(0, heroStackChips - callChips);
  const minRaiseToChips = Math.max(bbChips, bbToChips(legal.minTotalBetBb));
  const maxRaiseToChips = Math.max(minRaiseToChips, bbToChips(legal.maxTotalBetBb));

  const streetLabel =
    table.phase === 'PREFLOP'
      ? isZh
        ? '翻牌前'
        : 'Before the Flop'
      : table.phase === 'FLOP'
      ? isZh
        ? '翻牌'
        : 'Flop'
      : table.phase === 'TURN'
      ? isZh
        ? '转牌'
        : 'Turn'
      : table.phase === 'RIVER'
      ? isZh
        ? '河牌'
        : 'River'
      : isZh
      ? '摊牌'
      : 'Showdown';

  return (
    <div className="max-w-[1180px] mx-auto px-2.5 sm:px-6 pt-3 pb-24 lg:pb-8 space-y-3">
      {/* Compact Lounge Control Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {/* Venue Selector */}
          <label className="sr-only" htmlFor="venue-select">
            {isZh ? '选择场馆' : 'Select venue'}
          </label>
          <select
            id="venue-select"
            value={venueId}
            onChange={(e) => switchTable(presetId, e.target.value as VenueId, guidedMode)}
            className="min-h-[36px] sm:min-h-[40px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs sm:text-sm font-bold text-white cursor-pointer truncate"
          >
            {VENUES.map((v) => (
              <option key={v.id} value={v.id}>
                {isZh ? v.nameZh : v.nameEn} ({v.blindsLabel})
              </option>
            ))}
          </select>

          {/* Format Selector */}
          <label className="sr-only" htmlFor="preset-select">
            {isZh ? '选择玩法模式' : 'Select game mode'}
          </label>
          <select
            id="preset-select"
            value={presetId}
            onChange={(e) => switchTable(e.target.value as PlayPresetId, venueId, false)}
            className="min-h-[36px] sm:min-h-[40px] rounded-xl bg-[#131E30] border border-white/15 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold text-[#D6E3F4] cursor-pointer truncate"
          >
            {PLAY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {isZh ? p.titleZh : p.titleEn}
              </option>
            ))}
          </select>

          <span className="hidden md:inline text-xs font-semibold text-[#9BAEC8] tabular-nums pl-1">
            {isZh ? `第 ${table.handNumber} 手` : `Hand ${table.handNumber}`} · {streetLabel}
          </span>
        </div>

        {/* Clean Right Utility Controls: 2D/3D toggle, 4-color, Sound, Quick Words */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 2D-First / Optional 3D Toggle */}
          <div
            role="group"
            aria-label={isZh ? '牌桌视角切换' : 'Table view mode'}
            className="inline-flex shrink-0 rounded-xl bg-[#111B2B] border border-white/15 p-0.5"
          >
            <button
              type="button"
              data-testid="toggle-view-2d"
              onClick={() => onSetTableViewMode('2d')}
              aria-pressed={profile.tableViewMode === '2d'}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                profile.tableViewMode === '2d'
                  ? 'bg-[#F2C45A] text-[#111622]'
                  : 'text-[#9BAEC8] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2D</span>
            </button>
            <button
              type="button"
              data-testid="toggle-view-3d"
              onClick={() => onSetTableViewMode('3d')}
              aria-pressed={profile.tableViewMode === '3d'}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                profile.tableViewMode === '3d'
                  ? 'bg-[#F2C45A] text-[#111622]'
                  : 'text-[#9BAEC8] hover:text-white'
              }`}
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              <span>3D</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFourColor}
            title={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            aria-label={isZh ? '切换四色牌面' : 'Toggle 4-color deck'}
            className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              profile.fourColorDeck
                ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                : 'bg-[#131E30] border-white/15 text-[#9BAEC8]'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{isZh ? '四色牌' : '4-Color'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={
              profile.soundEnabled
                ? isZh
                  ? '静音音效'
                  : 'Mute sound'
                : isZh
                ? '开启音效'
                : 'Enable sound'
            }
            className="min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-[#131E30] border border-white/15 text-[#C7D5E8] hover:text-white inline-flex items-center justify-center cursor-pointer"
          >
            {profile.soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-500" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenTerms}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#131E30] border border-white/15 text-xs font-semibold text-amber-200 hover:border-amber-300/50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{isZh ? '术语速查' : 'Words'}</span>
          </button>
        </div>
      </div>

      {/* Main Table Stage: Atmospheric 2D by default, Optional 3D when toggled */}
      {profile.tableViewMode === '3d' ? (
        <div className="relative rounded-2xl overflow-hidden border border-white/12 bg-[#0A111D] h-[420px] sm:h-[500px]">
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-sm text-[#9BAEC8]">
                {isZh ? '正在加载 3D 牌桌…' : 'Loading 3D table…'}
              </div>
            }
          >
            <Studio3DTable
              board={table.board}
              potBb={table.potBb}
              potText={bbToChips(table.potBb).toLocaleString()}
              streetLabel={streetLabel}
              seats={seats3D}
              venueId={venueId}
              fourColorDeck={profile.fourColorDeck}
              soundEnabled={profile.soundEnabled}
              onToggleSound={onToggleSound}
              showSoundToggle={false}
              fillParent
              onFallbackTo2D={() => onSetTableViewMode('2d')}
            />
          </Suspense>
        </div>
      ) : (
        <Table2DStage
          venue={venue}
          seats={seatViews}
          board={table.board}
          potChips={bbToChips(table.potBb)}
          phase={table.phase}
          fourColorDeck={profile.fourColorDeck}
          winnerBanner={winnerBanner}
          handNumber={table.handNumber}
          onOpenTerms={onOpenTerms}
          onSelectBotSeat={(seatIdx) => {
            if (seatIdx === 0) return;
            const botId = botIds[(seatIdx - 1) % botIds.length];
            const bot = BOT_BY_ID[botId];
            if (bot) {
              setSelectedBot({ bot, stackChips: seatViews[seatIdx]?.stackChips ?? 0 });
            }
          }}
        />
      )}

      {/* Optional Live "5 Guided Hands" Strip */}
      {guidedMode && (
        <GuidedHandsStrip
          handNumber={guidedHandIdx}
          fourColorDeck={profile.fourColorDeck}
          onSkip={() => setGuidedMode(false)}
        />
      )}

      {/* Anti-Anxiety Bottom Action Dock */}
      <TableActionDock
        isHeroTurn={isHeroTurn}
        isShowdown={table.phase === 'SHOWDOWN'}
        allInOrFoldOnly={preset.allInOrFold}
        canFold={legal.canFold}
        canCheck={legal.canCheck}
        canCall={!legal.canCheck && legal.callAmountBb > 0}
        callChips={callChips}
        leavesAfterCallChips={leavesAfterCallChips}
        canRaise={legal.canBetOrRaise}
        isBet={legal.isBet}
        minRaiseToChips={minRaiseToChips}
        maxRaiseToChips={maxRaiseToChips}
        potChips={bbToChips(table.potBb)}
        bigBlindChips={bbChips}
        onFold={handleHeroFold}
        onCheckOrCall={handleHeroCheckOrCall}
        onRaiseTo={handleHeroRaiseTo}
        onNextHand={handleNextHand}
        cupFinished={
          cupStatus.isSng && cupStatus.isFinished
            ? {
                won: cupStatus.heroWon,
                place: cupStatus.heroFinishPlace ?? cupStatus.totalSeats,
                total: cupStatus.totalSeats,
              }
            : null
        }
        onRestartCup={handleRestartCup}
        coachHint={coachHint}
        onRequestCoachHint={() => setCoachHint(buildPlainCoachHint(table, 0, locale))}
        handRecap={handRecap}
      />

      <BotBioDialog
        bot={selectedBot?.bot ?? null}
        stackChips={selectedBot?.stackChips}
        onClose={() => setSelectedBot(null)}
      />
    </div>
  );
}
