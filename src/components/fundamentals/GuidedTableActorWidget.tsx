import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Eye,
  HelpCircle,
  Play,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  DIGITAL_NLHE_CASH_V1,
  applyAction,
  cardCodeToCard,
  createHand,
  getObservation,
  type Chips,
  type EngineHandState,
  type PlayerCommand,
  type SeatConfig,
} from '../../domain';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

export type GuidedTablePresetId =
  | 'f04_positions'
  | 'f04_reopen_orbit'
  | 'f04_headsup'
  | 'f05_lifecycle'
  | 'f06_sizing'
  | 'f06_short_bb';

interface GuidedScenarioDef {
  id: GuidedTablePresetId;
  labelEn: string;
  labelZh: string;
  descriptionEn: string;
  descriptionZh: string;
  seatCount: 2 | 6;
  buttonSeat: number;
  seed: number;
  seatConfigs: SeatConfig[];
  initialCommands?: PlayerCommand[];
}

const SIX_MAX_LABELS = ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'] as const;

const SCENARIOS: readonly GuidedScenarioDef[] = [
  {
    id: 'f04_positions',
    labelEn: '6-Max Action Order',
    labelZh: '6 人桌行动顺序',
    descriptionEn: 'Predict who acts next clockwise preflop (starts at UTG) and postflop (starts left of BTN).',
    descriptionZh: '预测翻前（从 UTG 起）与翻后（从 BTN 左侧起）顺时针下一位行动座位。',
    seatCount: 6,
    buttonSeat: 0,
    seed: 1041,
    seatConfigs: SIX_MAX_LABELS.map((label, idx) => ({
      seatIndex: idx,
      playerId: label,
      stack: 10_000, // 100 BB
    })),
  },
  {
    id: 'f04_reopen_orbit',
    labelEn: 'Raised Orbit (Action Reopens)',
    labelZh: '加注后重开行动轮',
    descriptionEn: 'UTG limps and HJ raises to 3 BB — observe how a raise reopens action so the orbit no longer closes at BB.',
    descriptionZh: 'UTG 溜入后 HJ 加注至 3 BB —— 观察加注如何重开行动，行动轮不再止步于大盲位。',
    seatCount: 6,
    buttonSeat: 0,
    seed: 1049,
    seatConfigs: SIX_MAX_LABELS.map((label, idx) => ({
      seatIndex: idx,
      playerId: label,
      stack: 10_000,
    })),
    initialCommands: [
      { seatIndex: 3, kind: 'CALL' },
      { seatIndex: 4, kind: 'RAISE', targetStreetCommitment: 300 },
    ],
  },
  {
    id: 'f04_headsup',
    labelEn: 'Heads-Up (BTN = SB)',
    labelZh: '单挑局 (BTN = SB)',
    descriptionEn: '2-player exception: Button posts the Small Blind, acts FIRST preflop, and acts LAST postflop.',
    descriptionZh: '2 人单挑例外：按钮位下小盲，翻前第一个行动，翻后每条街最后行动。',
    seatCount: 2,
    buttonSeat: 0,
    seed: 2042,
    seatConfigs: [
      { seatIndex: 0, playerId: 'BTN/SB', stack: 10_000 },
      { seatIndex: 1, playerId: 'BB', stack: 10_000 },
    ],
  },
  {
    id: 'f05_lifecycle',
    labelEn: 'Full Hand Lifecycle',
    labelZh: '完整手牌流程',
    descriptionEn: 'Play a clean 3-player spot from Preflop through Flop, Turn, River, and Showdown.',
    descriptionZh: '体验从翻前到翻牌、转牌、河牌与摊牌的完整街次流转。',
    seatCount: 6,
    buttonSeat: 0,
    seed: 3053,
    seatConfigs: SIX_MAX_LABELS.map((label, idx) => ({
      seatIndex: idx,
      playerId: label,
      stack: 10_000,
    })),
    initialCommands: [
      { seatIndex: 3, kind: 'FOLD' }, // UTG
      { seatIndex: 4, kind: 'FOLD' }, // HJ
      { seatIndex: 5, kind: 'FOLD' }, // CO
    ],
  },
  {
    id: 'f06_sizing',
    labelEn: 'Legal Actions & Min-Raise Sizing',
    labelZh: '合法动作与最小加注尺度',
    descriptionEn: 'UTG raises to 3 BB (300 chips). Practice legal Fold, Call, and exact Min-Raise-To (5 BB) bounds in a normal 100 BB cash game.',
    descriptionZh: 'UTG 加注至 3 BB（300 筹码）。在标准 100 BB 牌局中练习合法弃牌、跟注以及精确的最小加注至（5 BB）下限。',
    seatCount: 6,
    buttonSeat: 0,
    seed: 4061,
    seatConfigs: SIX_MAX_LABELS.map((label, idx) => ({
      seatIndex: idx,
      playerId: label,
      stack: 10_000,
    })),
    initialCommands: [
      { seatIndex: 3, kind: 'RAISE', targetStreetCommitment: 300 },
    ],
  },
  {
    id: 'f06_short_bb',
    labelEn: 'Edge Case: Short-BB Bring-In',
    labelZh: '特殊规则：短大盲补齐',
    descriptionEn: 'BB posted all-in for only 0.3 BB (30 chips). Observe how UTG still faces nominal 1 BB bring-in and exact raise-to bounds.',
    descriptionZh: '大盲仅剩 0.3 BB（30 筹码）全下盲注。观察 UTG 仍需按标准 1 BB 补齐及精确加注下限。',
    seatCount: 6,
    buttonSeat: 0,
    seed: 4064,
    seatConfigs: [
      { seatIndex: 0, playerId: 'BTN', stack: 10_000 },
      { seatIndex: 1, playerId: 'SB', stack: 10_000 },
      { seatIndex: 2, playerId: 'BB (Short)', stack: 30 },
      { seatIndex: 3, playerId: 'UTG', stack: 10_000 },
      { seatIndex: 4, playerId: 'HJ', stack: 10_000 },
      { seatIndex: 5, playerId: 'CO', stack: 10_000 },
    ],
  },
];

function buildScenarioState(scenario: GuidedScenarioDef): EngineHandState {
  let state = createHand({
    handId: `guided-${scenario.id}`,
    ruleset: DIGITAL_NLHE_CASH_V1,
    buttonSeat: scenario.buttonSeat,
    seatConfigs: scenario.seatConfigs,
    deckSeed: `guided-${scenario.id}-${scenario.seed}`,
  });
  for (const cmd of scenario.initialCommands ?? []) {
    const res = applyAction(state, cmd);
    if (res.ok) state = res.value.nextState;
  }
  return state;
}

function formatAmount(chips: Chips, useBb: boolean): string {
  if (!useBb) {
    return `${chips.toLocaleString()} chips`;
  }
  const bb = chips / DIGITAL_NLHE_CASH_V1.bigBlind;
  const formatted = Number.isInteger(bb) ? String(bb) : bb.toFixed(2).replace(/0$/, '');
  return `${formatted} BB`;
}

function streetLabel(street: string, isZh: boolean): string {
  const map: Record<string, { en: string; zh: string }> = {
    PREFLOP: { en: 'Preflop', zh: '翻前' },
    FLOP: { en: 'Flop', zh: '翻牌圈' },
    TURN: { en: 'Turn', zh: '转牌圈' },
    RIVER: { en: 'River', zh: '河牌圈' },
    SHOWDOWN: { en: 'Showdown', zh: '摊牌' },
    COMPLETE: { en: 'Hand Complete', zh: '本手结束' },
  };
  const entry = map[street];
  return entry ? (isZh ? entry.zh : entry.en) : street;
}

interface GuidedTableActorWidgetProps {
  fourColor: boolean;
  initialPresetId?: GuidedTablePresetId;
}

export function GuidedTableActorWidget({
  fourColor,
  initialPresetId = 'f04_positions',
}: GuidedTableActorWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [scenarioId, setScenarioId] = useState<GuidedTablePresetId>(initialPresetId);
  const activeScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0],
    [scenarioId]
  );

  const [engineState, setEngineState] = useState<EngineHandState>(() =>
    buildScenarioState(activeScenario)
  );
  const [useBbDisplay, setUseBbDisplay] = useState<boolean>(true);
  const [predictActorMode, setPredictActorMode] = useState<boolean>(true);
  const [actorPredictedCorrectly, setActorPredictedCorrectly] = useState<boolean>(false);
  const [wrongActorSeat, setWrongActorSeat] = useState<number | null>(null);
  const [customWagerTo, setCustomWagerTo] = useState<string>('');
  const [announcement, setAnnouncement] = useState<string>('');

  // Observe from the current actor's seat (or seat 0 if terminal) so engine enforces strict public observation
  const viewerSeat = engineState.actorSeatIndex ?? 0;
  const obs = useMemo(() => getObservation(engineState, viewerSeat), [engineState, viewerSeat]);
  const legal = obs.viewerLegalActions;
  const actorSeat = obs.actorSeatIndex !== null ? obs.seats[obs.actorSeatIndex] : null;

  const handleSelectScenario = (nextId: GuidedTablePresetId) => {
    const nextScenario = SCENARIOS.find((s) => s.id === nextId) ?? SCENARIOS[0];
    setScenarioId(nextId);
    setEngineState(buildScenarioState(nextScenario));
    setActorPredictedCorrectly(false);
    setWrongActorSeat(null);
    setCustomWagerTo('');
    setAnnouncement(
      isZh ? `已切换场景：${nextScenario.labelZh}` : `Loaded scenario: ${nextScenario.labelEn}`
    );
  };

  const handleResetHand = () => {
    setEngineState(buildScenarioState(activeScenario));
    setActorPredictedCorrectly(false);
    setWrongActorSeat(null);
    setCustomWagerTo('');
    setAnnouncement(isZh ? '已重置当前手牌' : 'Hand reset to start');
  };

  const handlePredictSeat = (seatIdx: number) => {
    if (obs.terminal || obs.actorSeatIndex === null) return;
    if (seatIdx === obs.actorSeatIndex) {
      setActorPredictedCorrectly(true);
      setWrongActorSeat(null);
      const seatName = obs.seats[seatIdx].playerId;
      setAnnouncement(
        isZh
          ? `预测正确！当前轮到 ${seatName} 行动。`
          : `Correct! ${seatName} is next to act.`
      );
    } else {
      setWrongActorSeat(seatIdx);
      const expectedSeat = obs.seats[obs.actorSeatIndex];
      setAnnouncement(
        isZh
          ? `再想想：现在处于${streetLabel(obs.street, true)}，按顺时针规则应轮到 ${expectedSeat.playerId}。`
          : `Try again: on ${streetLabel(obs.street, false)}, clockwise order moves to ${expectedSeat.playerId}.`
      );
    }
  };

  const dispatchCommand = (cmd: PlayerCommand) => {
    const res = applyAction(engineState, cmd);
    if (!res.ok) {
      setAnnouncement(res.error.message);
      return;
    }
    const next = res.value.nextState;
    setEngineState(next);
    setActorPredictedCorrectly(false);
    setWrongActorSeat(null);
    setCustomWagerTo('');
    const nextActor =
      next.actorSeatIndex !== null ? next.seats[next.actorSeatIndex].playerId : null;
    if (next.terminal) {
      setAnnouncement(
        isZh ? '本手牌已结算完成！' : 'Hand settled and complete!'
      );
    } else if (nextActor) {
      setAnnouncement(
        isZh
          ? `动作已执行。当前街次：${streetLabel(next.street, true)}。`
          : `Action applied. Street: ${streetLabel(next.street, false)}.`
      );
    }
  };

  const minWager = legal?.minWagerTo ?? null;
  const maxWager = legal?.maxWagerTo ?? null;
  const effectiveWagerTo: Chips | null = (() => {
    if (minWager === null || maxWager === null) return null;
    const raw = Number(customWagerTo);
    if (!customWagerTo.trim() || !Number.isFinite(raw)) return minWager;
    const chips = useBbDisplay
      ? Math.round(raw * DIGITAL_NLHE_CASH_V1.bigBlind)
      : Math.round(raw);
    return Math.min(maxWager, Math.max(minWager, chips));
  })();

  const actionsUnlocked = !predictActorMode || actorPredictedCorrectly || obs.terminal;

  return (
    <section
      aria-label={isZh ? '引导牌桌与行动预测器' : 'Guided Table & Actor Predictor'}
      className="bg-[#0A100E] border border-[#1E2E28] rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {isZh ? '引导牌桌与行动顺序预测器' : 'Guided Table & Actor Predictor'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPredictActorMode((v) => !v);
              setActorPredictedCorrectly(false);
              setWrongActorSeat(null);
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              predictActorMode
                ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                : 'bg-[#101815] border-[#253630] text-slate-300 hover:text-white'
            }`}
          >
            {predictActorMode ? (
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {predictActorMode
                ? isZh
                  ? '预测下一行动者：开'
                  : 'Predict Actor: ON'
                : isZh
                ? '直接操作模式'
                : 'Direct Play Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setUseBbDisplay((v) => !v)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border bg-[#101815] border-[#253630] text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Coins className="w-3.5 h-3.5 text-[#E5B95C]" aria-hidden="true" />
            <span>{useBbDisplay ? 'BB' : isZh ? '筹码单位' : 'Chips'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetHand}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border bg-[#101815] border-[#253630] text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isZh ? '重置手牌' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Scenario Selector */}
      <div className="flex flex-wrap gap-2">
        {SCENARIOS.map((sc) => {
          const active = sc.id === scenarioId;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => handleSelectScenario(sc.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                  : 'bg-[#0E1614] border-[#1E2D28] text-slate-300 hover:text-white'
              }`}
            >
              {isZh ? sc.labelZh : sc.labelEn}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">
        {isZh ? activeScenario.descriptionZh : activeScenario.descriptionEn}
      </p>

      {/* Street / Pot / Board Banner */}
      <div className="bg-[#0F1815] border border-[#21332D] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-semibold">
            {streetLabel(obs.street, isZh)}
          </span>
          <span className="text-slate-300 tabular-nums">
            {isZh ? '总底池：' : 'Pot: '}
            <strong className="text-white">{formatAmount(obs.totalPot, useBbDisplay)}</strong>
          </span>
          <span className="text-slate-400 tabular-nums">
            {isZh ? '当前最高注：' : 'Wager: '}
            <strong className="text-slate-200">
              {formatAmount(obs.betting.currentWagerW, useBbDisplay)}
            </strong>
          </span>
        </div>

        {/* Community Cards */}
        <div className="flex items-center gap-1.5">
          {obs.board.length === 0 ? (
            <span className="text-xs text-slate-400 italic">
              {isZh ? '翻前（尚无公共牌）' : 'Preflop (no board cards yet)'}
            </span>
          ) : (
            obs.board.map((code, idx) => (
              <PlayingCard
                key={`${code}-${idx}`}
                card={cardCodeToCard(code)}
                fourColor={fourColor}
                size="sm"
              />
            ))
          )}
        </div>
      </div>

      {/* Seat Grid (responsive, zero overflow at 320px) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {obs.seats.map((seat) => {
          const isCurrentActor = obs.actorSeatIndex === seat.seatIndex;
          const showActiveHighlight = actionsUnlocked && isCurrentActor;
          const isBtn = obs.buttonSeat === seat.seatIndex;
          const isWrongGuess = wrongActorSeat === seat.seatIndex;

          return (
            <button
              key={seat.seatIndex}
              type="button"
              onClick={() => {
                if (predictActorMode && !actorPredictedCorrectly && !obs.terminal) {
                  handlePredictSeat(seat.seatIndex);
                }
              }}
              aria-pressed={showActiveHighlight}
              className={`min-h-[82px] text-left rounded-xl border p-3 transition-colors space-y-1.5 ${
                predictActorMode && !actorPredictedCorrectly && !obs.terminal
                  ? 'cursor-pointer hover:border-amber-400/70'
                  : 'cursor-default'
              } ${
                showActiveHighlight
                  ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400/50'
                  : isWrongGuess
                  ? 'bg-rose-500/10 border-rose-400/70'
                  : seat.status === 'FOLDED'
                  ? 'bg-[#0B110F] border-[#1A2521] opacity-55'
                  : 'bg-[#0E1614] border-[#1E2E28]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-white truncate">{seat.playerId}</span>
                {isBtn && (
                  <span className="px-1.5 py-0.5 rounded bg-[#E5B95C]/20 border border-[#E5B95C]/50 text-[10px] font-bold text-[#F5D283]">
                    D
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-300 tabular-nums">
                {formatAmount(seat.stack, useBbDisplay)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span
                  className={
                    seat.status === 'FOLDED'
                      ? 'text-slate-400'
                      : seat.status === 'ALL_IN'
                      ? 'text-amber-300 font-semibold'
                      : 'text-emerald-300'
                  }
                >
                  {seat.status === 'FOLDED'
                    ? isZh
                      ? '已弃牌'
                      : 'Folded'
                    : seat.status === 'ALL_IN'
                    ? isZh
                      ? '全下'
                      : 'All-In'
                    : isZh
                    ? '在池中'
                    : 'Active'}
                </span>
                {seat.streetCommitted > 0 && (
                  <span className="text-[#E5B95C] tabular-nums">
                    {isZh ? '本街 ' : 'In: '}
                    {formatAmount(seat.streetCommitted, useBbDisplay)}
                  </span>
                )}
              </div>

              {seat.revealedHoleCards && (
                <div className="flex items-center gap-1 pt-1">
                  {seat.revealedHoleCards.map((c, idx) => (
                    <PlayingCard
                      key={`${c}-${idx}`}
                      card={cardCodeToCard(c)}
                      fourColor={fourColor}
                      size="sm"
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Live Announcement Banner */}
      <div
        role="status"
        aria-live="polite"
        className="text-xs text-slate-200 bg-[#0E1714] border border-[#1E2E28] rounded-lg px-3 py-2 min-h-[36px] flex items-center gap-2"
      >
        {obs.terminal ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
        ) : (
          <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
        )}
        <span>
          {announcement ||
            (predictActorMode && !actorPredictedCorrectly && !obs.terminal
              ? isZh
                ? '第一步：点击上方座位卡片，预测当前轮到哪一位玩家行动。'
                : 'Step 1: Click the seat card above to predict which player acts next.'
              : isZh
              ? '选择合法动作推进手牌。'
              : 'Choose a legal action to advance the hand.')}
        </span>
      </div>

      {/* Legal Action Console (unlocked once actor is predicted or in direct mode) */}
      {!obs.terminal && actionsUnlocked && legal && actorSeat && (
        <div className="bg-[#0E1614] border border-[#22342E] rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">
              {isZh ? `当前行动者：${actorSeat.playerId}` : `Acting Seat: ${actorSeat.playerId}`}
            </span>
            <span className="text-slate-400 tabular-nums">
              {legal.callAmount !== null
                ? isZh
                  ? `需补齐跟注：+${formatAmount(legal.callAmount, useBbDisplay)}`
                  : `Owed to Call: +${formatAmount(legal.callAmount, useBbDisplay)}`
                : isZh
                ? '欠补额为 0（可免费过牌）'
                : '0 owed (free Check available)'}
            </span>
          </div>

          {/* Primary Action Buttons (>=44px height per WCAG 2.5.5) */}
          <div className="flex flex-wrap gap-2">
            {/* Free-Fold UI Safeguard (UD-03): hide Fold in guided drills when checking is free */}
            {legal.canFold && !legal.isFreeFold && (
              <button
                type="button"
                onClick={() => dispatchCommand({ seatIndex: legal.seatIndex, kind: 'FOLD' })}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-rose-500/15 border border-rose-400/60 text-rose-200 hover:bg-rose-500/25 text-sm font-semibold cursor-pointer"
              >
                {isZh ? '弃牌 Fold' : 'Fold'}
              </button>
            )}

            {legal.canCheck && (
              <button
                type="button"
                onClick={() => dispatchCommand({ seatIndex: legal.seatIndex, kind: 'CHECK' })}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/70 text-emerald-100 hover:bg-emerald-500/30 text-sm font-semibold cursor-pointer"
              >
                {isZh ? '过牌 Check (免费)' : 'Check (Free)'}
              </button>
            )}

            {legal.callAmount !== null && (
              <button
                type="button"
                onClick={() => dispatchCommand({ seatIndex: legal.seatIndex, kind: 'CALL' })}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/70 text-emerald-100 hover:bg-emerald-500/30 text-sm font-semibold tabular-nums cursor-pointer"
              >
                {isZh
                  ? `跟注 +${formatAmount(legal.callAmount, useBbDisplay)}`
                  : `Call +${formatAmount(legal.callAmount, useBbDisplay)}`}
              </button>
            )}

            {(legal.canBet || legal.canRaise) && effectiveWagerTo !== null && (
              <button
                type="button"
                onClick={() =>
                  dispatchCommand({
                    seatIndex: legal.seatIndex,
                    kind: legal.canBet ? 'BET' : 'RAISE',
                    targetStreetCommitment: effectiveWagerTo,
                  })
                }
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#E5B95C]/20 border border-[#E5B95C]/70 text-[#FCE2A6] hover:bg-[#E5B95C]/30 text-sm font-semibold tabular-nums cursor-pointer"
              >
                {legal.canBet
                  ? isZh
                    ? `下注至 ${formatAmount(effectiveWagerTo, useBbDisplay)}`
                    : `Bet to ${formatAmount(effectiveWagerTo, useBbDisplay)}`
                  : isZh
                  ? `加注至 ${formatAmount(effectiveWagerTo, useBbDisplay)}`
                  : `Raise to ${formatAmount(effectiveWagerTo, useBbDisplay)}`}
              </button>
            )}
          </div>

          {/* Non-dragging sizing presets & numeric input (WCAG 2.5.7) */}
          {(legal.canBet || legal.canRaise) && minWager !== null && maxWager !== null && (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#1D2D27]">
              <button
                type="button"
                onClick={() =>
                  setCustomWagerTo(
                    useBbDisplay
                      ? String(minWager / DIGITAL_NLHE_CASH_V1.bigBlind)
                      : String(minWager)
                  )
                }
                className="min-h-[36px] px-2.5 py-1 rounded bg-[#141E1B] border border-[#263832] text-xs text-slate-200 hover:text-white cursor-pointer tabular-nums"
              >
                {isZh ? '最小' : 'Min'} ({formatAmount(minWager, useBbDisplay)})
              </button>

              {minWager + DIGITAL_NLHE_CASH_V1.bigBlind <= maxWager && (
                <button
                  type="button"
                  onClick={() => {
                    const target = Math.min(
                      maxWager,
                      (effectiveWagerTo ?? minWager) + DIGITAL_NLHE_CASH_V1.bigBlind
                    );
                    setCustomWagerTo(
                      useBbDisplay
                        ? String(target / DIGITAL_NLHE_CASH_V1.bigBlind)
                        : String(target)
                    );
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded bg-[#141E1B] border border-[#263832] text-xs text-slate-200 hover:text-white cursor-pointer"
                >
                  +1 BB
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setCustomWagerTo(
                    useBbDisplay
                      ? String(maxWager / DIGITAL_NLHE_CASH_V1.bigBlind)
                      : String(maxWager)
                  )
                }
                className="min-h-[36px] px-2.5 py-1 rounded bg-[#141E1B] border border-[#263832] text-xs text-amber-200 hover:text-white cursor-pointer tabular-nums"
              >
                {isZh ? '全下' : 'All-In'} ({formatAmount(maxWager, useBbDisplay)})
              </button>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <span>{useBbDisplay ? (isZh ? '目标 BB:' : 'Target BB:') : isZh ? '目标筹码:' : 'Target chips:'}</span>
                <input
                  type="number"
                  step={useBbDisplay ? '0.5' : '50'}
                  value={customWagerTo}
                  onChange={(e) => setCustomWagerTo(e.target.value)}
                  placeholder={
                    useBbDisplay
                      ? String(minWager / DIGITAL_NLHE_CASH_V1.bigBlind)
                      : String(minWager)
                  }
                  className="w-20 min-h-[36px] px-2 rounded bg-[#0A100E] border border-[#2A3E37] text-white text-xs tabular-nums"
                />
              </label>
            </div>
          )}

          {legal.isFreeFold && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                {isZh
                  ? '教学保护：当前可免费过牌，引导模式已隐藏“免费弃牌”按钮以防误触。'
                  : 'Teaching UI safeguard: Fold is hidden here because checking is free (0 owed).'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Terminal Settlement Summary */}
      {obs.terminal && (
        <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-200">
            {isZh
              ? '手牌已由确定性引擎完成结算。你可以点击“重置手牌”再次练习或切换其他场景。'
              : 'Hand settled by the deterministic engine. Click Reset to practice again or try another scenario.'}
          </div>
          <button
            type="button"
            onClick={handleResetHand}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 text-[#04110C] text-xs font-semibold cursor-pointer"
          >
            {isZh ? '再来一手' : 'Play Again'}
          </button>
        </div>
      )}
    </section>
  );
}
