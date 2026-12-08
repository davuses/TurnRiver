import { useMemo, useState } from 'react';
import { AlertTriangle, Coins, Layers, RotateCcw, Trophy } from 'lucide-react';
import {
  InvalidLedgerError,
  buildPots,
  settlePots,
  type PotSeatContribution,
  type PotSeatStatus,
} from '../../domain';
import { useLocale } from '../../i18n/LocaleContext';

interface SeatRow extends PotSeatContribution {
  label: string;
  handRankScore: number; // Higher = stronger showdown hand
}

interface SidePotPreset {
  id: string;
  titleEn: string;
  titleZh: string;
  buttonSeat: number;
  seats: SeatRow[];
}

const PRESETS: readonly SidePotPreset[] = [
  {
    id: 'FIX-POT-DEAD',
    titleEn: 'Dead Money + Refund (FIX-POT-DEAD)',
    titleZh: '死钱 + 未跟注退回（FIX-POT-DEAD）',
    buttonSeat: 1,
    seats: [
      { seatIndex: 0, label: 'Seat A', totalCommitted: 200, status: 'FOLDED', handRankScore: 10 },
      { seatIndex: 1, label: 'Seat B (BTN)', totalCommitted: 80, status: 'ALL_IN', handRankScore: 90 },
      { seatIndex: 2, label: 'Seat C', totalCommitted: 400, status: 'ACTIVE', handRankScore: 50 },
    ],
  },
  {
    id: 'FIX-POT-CASCADE',
    titleEn: '5-Player Cascade + Split (FIX-POT-CASCADE)',
    titleZh: '五人阶梯边池 + 平分（FIX-POT-CASCADE）',
    buttonSeat: 2,
    seats: [
      { seatIndex: 0, label: 'P1 (Short)', totalCommitted: 25, status: 'ALL_IN', handRankScore: 95 },
      { seatIndex: 1, label: 'P2', totalCommitted: 75, status: 'FOLDED', handRankScore: 10 },
      { seatIndex: 2, label: 'P3 (BTN)', totalCommitted: 100, status: 'ACTIVE', handRankScore: 70 },
      { seatIndex: 3, label: 'P4', totalCommitted: 100, status: 'ACTIVE', handRankScore: 70 },
      { seatIndex: 4, label: 'P5', totalCommitted: 10, status: 'FOLDED', handRankScore: 5 },
    ],
  },
  {
    id: 'FIX-POT-ODD',
    titleEn: 'Odd-Chip Clockwise Split (FIX-POT-ODD)',
    titleZh: '顺时针零头筹码平分（FIX-POT-ODD）',
    buttonSeat: 0,
    seats: [
      { seatIndex: 0, label: 'BTN', totalCommitted: 100, status: 'ACTIVE', handRankScore: 80 },
      { seatIndex: 1, label: 'SB', totalCommitted: 51, status: 'FOLDED', handRankScore: 10 },
      { seatIndex: 2, label: 'BB', totalCommitted: 100, status: 'ACTIVE', handRankScore: 80 },
    ],
  },
];

interface SidePotSlicerWidgetProps {
  initialPresetId?: string;
}

export function SidePotSlicerWidget({ initialPresetId }: SidePotSlicerWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const defaultPreset = PRESETS.find((p) => p.id === initialPresetId) ?? PRESETS[0];
  const [presetId, setPresetId] = useState(defaultPreset.id);
  const [buttonSeat, setButtonSeat] = useState(defaultPreset.buttonSeat);
  const [seats, setSeats] = useState<SeatRow[]>(() => defaultPreset.seats.map((s) => ({ ...s })));
  const [displayUnit, setDisplayUnit] = useState<'bb' | 'chips'>('chips');

  const formatAmt = (chips: number) =>
    displayUnit === 'bb' ? `${(chips / 100).toFixed(2).replace(/\.00$/, '')} BB` : `${chips}`;

  const loadPreset = (id: string) => {
    const found = PRESETS.find((p) => p.id === id) ?? PRESETS[0];
    setPresetId(found.id);
    setButtonSeat(found.buttonSeat);
    setSeats(found.seats.map((s) => ({ ...s })));
  };

  const updateSeat = (seatIndex: number, patch: Partial<SeatRow>) => {
    setSeats((prev) =>
      prev.map((s) => (s.seatIndex === seatIndex ? { ...s, ...patch } : s))
    );
  };

  const calculation = useMemo(() => {
    try {
      const built = buildPots(seats, { extractUncalledRefund: true });
      const scores: Record<number, number> = {};
      for (const s of seats) scores[s.seatIndex] = s.handRankScore;
      const settled = settlePots(built.pots, scores, buttonSeat, seats.length);
      return { ok: true as const, built, settled };
    } catch (err) {
      const msg =
        err instanceof InvalidLedgerError
          ? `${err.code}: ${err.message}`
          : (err as Error).message;
      return { ok: false as const, error: msg };
    }
  }, [seats, buttonSeat]);

  const seatByIndex = useMemo(() => {
    const map = new Map<number, SeatRow>();
    for (const s of seats) map.set(s.seatIndex, s);
    return map;
  }, [seats]);

  return (
    <section
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
      aria-label={isZh ? '主边池与退回筹码拆解器' : 'Side-Pot & Refund Slicer'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {isZh ? '交互实验：主边池与未跟注退回拆解器' : 'Interactive Lab: Side-Pot & Refund Slicer'}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDisplayUnit((u) => (u === 'bb' ? 'chips' : 'bb'))}
            className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border border-[#2A3F38] bg-[#121C19] text-slate-200 hover:border-emerald-500/60"
          >
            {displayUnit === 'bb' ? 'BB (100=1BB)' : isZh ? '整数筹码' : 'Raw Chips'}
          </button>
          <button
            type="button"
            onClick={() => loadPreset(presetId)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border border-[#2A3F38] bg-[#121C19] text-slate-300 hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            {isZh ? '重置' : 'Reset'}
          </button>
        </div>
      </div>

      {/* Preset Selector */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => loadPreset(p.id)}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              presetId === p.id
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#121C19] border-[#243630] text-slate-300 hover:border-slate-500'
            }`}
          >
            {isZh ? p.titleZh : p.titleEn}
          </button>
        ))}
      </div>

      {/* Seat Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {seats.map((seat) => {
          const isBtn = seat.seatIndex === buttonSeat;
          return (
            <div
              key={seat.seatIndex}
              className="rounded-lg border border-[#1F2D28] bg-[#111A17] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-white">{seat.label}</span>
                  {isBtn && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-200">
                      BTN
                    </span>
                  )}
                </div>
                <select
                  aria-label={`${seat.label} status`}
                  value={seat.status}
                  onChange={(e) =>
                    updateSeat(seat.seatIndex, { status: e.target.value as PotSeatStatus })
                  }
                  className="min-h-[32px] rounded bg-[#0A100E] border border-[#2A3F38] px-2 text-xs text-slate-200"
                >
                  <option value="ACTIVE">{isZh ? '存活 ACTIVE' : 'ACTIVE'}</option>
                  <option value="ALL_IN">{isZh ? '全下 ALL_IN' : 'ALL_IN'}</option>
                  <option value="FOLDED">{isZh ? '弃牌 FOLDED' : 'FOLDED'}</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  {isZh ? '投入额' : 'Committed'}:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Decrease ${seat.label} commitment`}
                    onClick={() =>
                      updateSeat(seat.seatIndex, {
                        totalCommitted: Math.max(0, seat.totalCommitted - 25),
                      })
                    }
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 hover:border-emerald-400"
                  >
                    −
                  </button>
                  <span className="min-w-[54px] text-center text-xs font-mono font-semibold text-emerald-300 tabular-nums">
                    {formatAmt(seat.totalCommitted)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase ${seat.label} commitment`}
                    onClick={() =>
                      updateSeat(seat.seatIndex, {
                        totalCommitted: seat.totalCommitted + 25,
                      })
                    }
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 hover:border-emerald-400"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">{isZh ? '摊牌牌力分' : 'Hand Rank'}:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateSeat(seat.seatIndex, {
                        handRankScore: Math.max(10, seat.handRankScore - 10),
                      })
                    }
                    className="min-w-[28px] min-h-[28px] rounded border border-[#2A3F38] bg-[#0D1512] text-xs text-slate-300"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-mono text-slate-200 tabular-nums">
                    {seat.handRankScore}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSeat(seat.seatIndex, {
                        handRankScore: Math.min(100, seat.handRankScore + 10),
                      })
                    }
                    className="min-w-[28px] min-h-[28px] rounded border border-[#2A3F38] bg-[#0D1512] text-xs text-slate-300"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Output from Domain Engine (buildPots + settlePots) */}
      <div aria-live="polite" className="space-y-3">
        {!calculation.ok ? (
          <div className="rounded-lg border border-rose-500/50 bg-rose-950/30 p-3 flex items-start gap-2 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
            <div>
              <div className="font-semibold">
                {isZh ? '非法筹码账本（InvalidLedgerError）' : 'Invalid Ledger State (InvalidLedgerError)'}
              </div>
              <p className="mt-1 text-rose-200/90">{calculation.error}</p>
            </div>
          </div>
        ) : (
          <>
            {calculation.built.refundAmount > 0 && calculation.built.refundSeatIndex !== null && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>
                    {isZh ? '未跟注超额退回：' : 'Uncalled Excess Refunded: '}
                    <strong>{seatByIndex.get(calculation.built.refundSeatIndex)?.label}</strong>
                  </span>
                </div>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">
                  +{formatAmt(calculation.built.refundAmount)}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {calculation.settled.payouts.map((payout) => {
                const pot = calculation.built.pots[payout.potIndex];
                const potName =
                  payout.potIndex === 0
                    ? isZh
                      ? '主池 (Main Pot)'
                      : 'Main Pot'
                    : isZh
                    ? `边池 ${payout.potIndex} (Side Pot ${payout.potIndex})`
                    : `Side Pot ${payout.potIndex}`;
                return (
                  <div
                    key={payout.potIndex}
                    className="rounded-lg border border-emerald-500/30 bg-[#0F1A16] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-300">{potName}</span>
                      <span className="text-sm font-mono font-bold text-white tabular-nums">
                        {formatAmt(payout.potAmount)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {isZh ? '可争赢家：' : 'Eligible: '}
                      {pot.eligibleSeatIndices
                        .map((idx) => seatByIndex.get(idx)?.label ?? `Seat ${idx}`)
                        .join(', ')}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1F2D28]">
                      <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      {payout.winnerSeatIndices.map((wIdx) => (
                        <span
                          key={wIdx}
                          className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-medium text-emerald-200 tabular-nums"
                        >
                          {seatByIndex.get(wIdx)?.label}: +{formatAmt(payout.shares[wIdx])}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
