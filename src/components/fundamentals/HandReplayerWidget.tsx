import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileJson,
  History,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  cardCodeToCard,
  exportInternalLogToOhh,
  importOhhToPublicSummary,
  type OhhPublicReplaySummary,
  type PlayerCommand,
} from '../../domain';
import {
  buildReplayerFrames,
  getCuratedM2ReplayHands,
} from '../../opponents';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

function formatCommandLabel(cmd: PlayerCommand | null, isZh: boolean): string {
  if (!cmd) return isZh ? '发牌与盲注完成（初始局面）' : 'Blinds posted & hole cards dealt';
  const bb = (chips: number) => `${(chips / 100).toFixed(2).replace(/\.00$/, '')} BB`;
  switch (cmd.kind) {
    case 'FOLD':
      return isZh ? `座位 ${cmd.seatIndex} 弃牌 (FOLD)` : `Seat ${cmd.seatIndex} FOLDS`;
    case 'CHECK':
      return isZh ? `座位 ${cmd.seatIndex} 过牌 (CHECK)` : `Seat ${cmd.seatIndex} CHECKS`;
    case 'CALL':
      return isZh ? `座位 ${cmd.seatIndex} 跟注 (CALL)` : `Seat ${cmd.seatIndex} CALLS`;
    case 'BET':
      return isZh
        ? `座位 ${cmd.seatIndex} 下注至 ${bb(cmd.targetStreetCommitment)}`
        : `Seat ${cmd.seatIndex} BETS to ${bb(cmd.targetStreetCommitment)}`;
    case 'RAISE':
      return isZh
        ? `座位 ${cmd.seatIndex} 加注至 ${bb(cmd.targetStreetCommitment)}`
        : `Seat ${cmd.seatIndex} RAISES to ${bb(cmd.targetStreetCommitment)}`;
  }
}

interface HandReplayerWidgetProps {
  initialPresetId?: string;
  fourColor?: boolean;
}

export function HandReplayerWidget({
  initialPresetId,
  fourColor = true,
}: HandReplayerWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const curatedHands = useMemo(() => getCuratedM2ReplayHands(), []);
  const initialHand = curatedHands.find((h) => h.id === initialPresetId) ?? curatedHands[0];

  const [selectedHandId, setSelectedHandId] = useState(initialHand.id);
  const [stepIndex, setStepIndex] = useState(0);
  const [xrayEnabled, setXrayEnabled] = useState(false);
  const [unit, setUnit] = useState<'bb' | 'chips'>('bb');
  const [ohhOpen, setOhhOpen] = useState(false);
  const [ohhInput, setOhhInput] = useState('');
  const [ohhSummary, setOhhSummary] = useState<OhhPublicReplaySummary | null>(null);
  const [ohhError, setOhhError] = useState<string | null>(null);

  const activeHand = curatedHands.find((h) => h.id === selectedHandId) ?? curatedHands[0];
  const frames = useMemo(
    () => buildReplayerFrames(activeHand.handLog, activeHand.viewerSeatIndex),
    [activeHand]
  );

  const clampedStep = Math.min(stepIndex, frames.length - 1);
  const frame = frames[clampedStep];
  const obs = frame.observation;

  const fmt = (chips: number) =>
    unit === 'bb' ? `${(chips / 100).toFixed(2).replace(/\.00$/, '')} BB` : `${chips}`;

  const totalPot = obs.pots.reduce((s, p) => s + p.amount, 0);

  return (
    <section
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
      aria-label={isZh ? '确定性手牌回放器' : 'Deterministic Hand Replayer'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {isZh ? '交互实验：确定性手牌回放器 (InternalHandLog)' : 'Interactive Lab: Deterministic Hand Replayer'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUnit((u) => (u === 'bb' ? 'chips' : 'bb'))}
            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border border-[#2A3F38] bg-[#121C19] text-slate-200"
          >
            {unit === 'bb' ? 'BB' : isZh ? '筹码' : 'Chips'}
          </button>
          <button
            type="button"
            onClick={() => setXrayEnabled((v) => !v)}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
              xrayEnabled
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-[#121C19] border-[#2A3F38] text-slate-300'
            }`}
          >
            {xrayEnabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {xrayEnabled
              ? isZh
                ? '关闭复盘 X 光'
                : 'Hide Post-Hand X-Ray'
              : isZh
              ? '开启复盘 X 光'
              : 'Post-Hand X-Ray'}
          </button>
          <button
            type="button"
            onClick={() => {
              const nextOpen = !ohhOpen;
              setOhhOpen(nextOpen);
              if (nextOpen) {
                const exported = exportInternalLogToOhh(activeHand.handLog);
                const pretty = JSON.stringify(exported, null, 2);
                setOhhInput(pretty);
                setOhhSummary(importOhhToPublicSummary(exported));
                setOhhError(null);
              }
            }}
            data-testid="ohh-panel-toggle"
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
              ohhOpen
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-[#121C19] border-[#2A3F38] text-slate-300'
            }`}
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isZh ? '公开牌谱 (OHH)' : 'Hand History (OHH)'}</span>
          </button>
        </div>
      </div>

      {/* Hand Preset Tabs */}
      <div className="flex flex-wrap gap-2">
        {curatedHands.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => {
              setSelectedHandId(h.id);
              setStepIndex(0);
              setXrayEnabled(false);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border ${
              selectedHandId === h.id
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#121C19] border-[#243630] text-slate-300'
            }`}
          >
            {isZh ? h.titleZh : h.titleEn}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-400">
        {isZh ? activeHand.summaryZh : activeHand.summaryEn}
      </p>

      {/* Street + Board + Pot Summary */}
      <div
        className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 flex flex-wrap items-center justify-between gap-3"
        aria-live="polite"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/50 font-semibold text-emerald-200">
              {obs.street}
            </span>
            <span className="font-mono text-slate-300 tabular-nums">
              {isZh ? '底池' : 'Pot'}: <strong className="text-white">{fmt(totalPot)}</strong>
            </span>
          </div>
          <div className="text-xs text-slate-200">{formatCommandLabel(frame.commandApplied, isZh)}</div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {obs.board.length === 0 ? (
            <span className="text-xs text-slate-400 italic">
              {isZh ? '翻前（尚未发公共牌）' : 'Preflop (no board cards yet)'}
            </span>
          ) : (
            obs.board.map((c) => (
              <PlayingCard key={c} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
            ))
          )}
        </div>
      </div>

      {/* Seats Grid (Strict PlayerObservation unless X-Ray explicitly toggled) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {obs.seats.map((seat) => {
          const isHero = seat.seatIndex === activeHand.viewerSeatIndex;
          const isActor = obs.actorSeatIndex === seat.seatIndex;
          const isBtn = obs.buttonSeat === seat.seatIndex;

          const visibleCards = isHero
            ? obs.viewerHoleCards
            : seat.revealedHoleCards ?? (xrayEnabled ? frame.reviewSnapshot.holeCardsBySeat[seat.seatIndex] : null);

          return (
            <div
              key={seat.seatIndex}
              className={`rounded-lg border p-3 space-y-2 ${
                isActor
                  ? 'border-emerald-400 bg-emerald-950/20'
                  : seat.status === 'FOLDED'
                  ? 'border-[#1A2421] bg-[#0B110F] opacity-60'
                  : 'border-[#1F2D28] bg-[#111A17]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <span>{seat.playerId}</span>
                  {isBtn && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] text-amber-200">
                      BTN
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-400">{seat.status}</span>
              </div>

              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-400">
                  {isZh ? '后手' : 'Stack'}: <strong className="text-slate-100">{fmt(seat.stack)}</strong>
                </span>
                <span className="text-emerald-300 font-mono">
                  {isZh ? '本街' : 'St'}: {fmt(seat.streetCommitted)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 min-h-[42px]">
                {visibleCards ? (
                  visibleCards.map((c) => (
                    <PlayingCard key={c} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
                  ))
                ) : (
                  <span className="text-[11px] text-slate-400 italic">
                    {isZh ? '隐藏底牌（仅显示公开信息）' : 'Hidden (face-down opponent cards)'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Non-Mutating Timeline Scrubber */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1F2D28]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label={isZh ? '回到第一步' : 'First step'}
            disabled={clampedStep === 0}
            onClick={() => setStepIndex(0)}
            className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A3F38] bg-[#121C19] flex items-center justify-center text-slate-200 disabled:opacity-40"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isZh ? '上一步' : 'Previous step'}
            disabled={clampedStep === 0}
            onClick={() => setStepIndex((s) => Math.max(0, s - 1))}
            className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A3F38] bg-[#121C19] flex items-center justify-center text-slate-200 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isZh ? '下一步' : 'Next step'}
            disabled={clampedStep >= frames.length - 1}
            onClick={() => setStepIndex((s) => Math.min(frames.length - 1, s + 1))}
            className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A3F38] bg-[#121C19] flex items-center justify-center text-slate-200 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={isZh ? '跳到终局' : 'Last step'}
            disabled={clampedStep >= frames.length - 1}
            onClick={() => setStepIndex(frames.length - 1)}
            className="min-w-[40px] min-h-[40px] rounded-lg border border-[#2A3F38] bg-[#121C19] flex items-center justify-center text-slate-200 disabled:opacity-40"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-w-[160px] flex items-center gap-2">
          <input
            type="range"
            aria-label={isZh ? '回放进度条' : 'Replay step scrubber'}
            min={0}
            max={frames.length - 1}
            value={clampedStep}
            onChange={(e) => setStepIndex(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
          <span className="text-xs font-mono text-slate-300 tabular-nums shrink-0">
            {clampedStep}/{frames.length - 1}
          </span>
        </div>
      </div>

      {/* Optional M4 OHH v1.4.9 Public-History Export / Local Inspector */}
      {ohhOpen && (
        <div
          data-testid="ohh-inspector-panel"
          className="rounded-lg border border-sky-500/30 bg-[#08100E] p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-sky-200">
              {isZh
                ? '公开牌谱导入 / 导出（OHH 格式，绝不泄露未摊牌底牌）'
                : 'Public Hand History Export / Inspector (OHH format — never reveals mucked cards)'}
            </div>
            <button
              type="button"
              onClick={() => {
                try {
                  const summary = importOhhToPublicSummary(ohhInput);
                  setOhhSummary(summary);
                  setOhhError(null);
                } catch (err) {
                  setOhhSummary(null);
                  setOhhError(err instanceof Error ? err.message : 'Invalid OHH JSON');
                }
              }}
              className="min-h-[34px] px-3 py-1 rounded-md bg-sky-500/20 border border-sky-400/60 text-sky-200 text-xs font-medium cursor-pointer"
            >
              {isZh ? '校验并解析 OHH JSON' : 'Validate & Parse OHH JSON'}
            </button>
          </div>

          <textarea
            value={ohhInput}
            onChange={(e) => setOhhInput(e.target.value)}
            rows={5}
            aria-label={isZh ? 'OHH v1.4.9 JSON 内容' : 'OHH v1.4.9 JSON payload'}
            className="w-full rounded-lg bg-[#050908] border border-[#22352E] p-2 text-[11px] text-slate-200 font-mono"
          />

          {ohhError && (
            <div role="alert" className="text-xs text-rose-300">
              {ohhError}
            </div>
          )}

          {ohhSummary && (
            <div className="rounded-lg border border-[#1E2E28] bg-[#0E1714] p-2.5 space-y-1 text-[11px] text-slate-300">
              <div>
                <strong className="text-white">OHH v{ohhSummary.specVersion}</strong> ·{' '}
                {ohhSummary.siteName} · {ohhSummary.gameNumber} · {ohhSummary.blindsLabel} ·{' '}
                {isZh ? '总底池' : 'Pot'}: {ohhSummary.totalPot}
              </div>
              <div>
                {isZh ? '公牌' : 'Board'}:{' '}
                <span className="font-mono text-emerald-300">
                  {ohhSummary.boardCards.length > 0 ? ohhSummary.boardCards.join(' ') : '—'}
                </span>{' '}
                · {isZh ? '街数' : 'Streets'}: {ohhSummary.streets.length} ·{' '}
                {isZh ? '已公开摊牌人数' : 'Shown hands'}:{' '}
                {Object.keys(ohhSummary.shownCardsByPlayerId).length}
              </div>
              <div className="text-[10px] text-slate-400 italic">{ohhSummary.localOnlyNotice}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
