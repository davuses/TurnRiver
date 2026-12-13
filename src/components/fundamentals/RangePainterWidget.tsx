import { useMemo, useRef, useState } from 'react';
import { Grid3X3, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  TOTAL_STARTING_COMBOS,
  countAvailableCombos,
  parseCardCodes,
  parseHandClass,
} from '../../domain';
import { useLocale } from '../../i18n/LocaleContext';

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
const WEIGHT_BRUSHES = [100, 50, 25, 0] as const;

function cellLabel(row: number, col: number): string {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

function parseNotationToWeights(notation: string): Record<string, number> {
  const weights: Record<string, number> = {};
  const tokens = notation
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const [rawClass, rawPct] = token.split(':');
    try {
      const parsed = parseHandClass(rawClass);
      const pct =
        rawPct !== undefined
          ? Math.max(0, Math.min(100, Math.round(Number(rawPct))))
          : 100;
      if (Number.isFinite(pct) && pct > 0) {
        weights[parsed.canonical] = pct;
      }
    } catch {
      // Ignore incomplete user typing until valid
    }
  }
  return weights;
}

function serializeWeightsToNotation(weights: Record<string, number>): string {
  const parts: string[] = [];
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      const cls = cellLabel(r, c);
      const w = weights[cls] ?? 0;
      if (w > 0) {
        parts.push(w === 100 ? cls : `${cls}:${w}`);
      }
    }
  }
  return parts.join(', ');
}

interface RangePreset {
  id: string;
  labelEn: string;
  labelZh: string;
  notation: string;
  deadCards: string[];
  noteEn: string;
  noteZh: string;
}

const RANGE_PRESETS: readonly RangePreset[] = [
  {
    id: 'm01_combo_weights',
    labelEn: 'Combo Weights: Pairs (6) vs. Suited (4) vs. Offsuit (12)',
    labelZh: '组合权重对照：对子 (6) vs. 同花 (4) vs. 非同花 (12)',
    notation: 'AA, AKs, AKo',
    deadCards: [],
    noteEn: 'Compare 3 hand classes side by side: AA = 6 combos, AKs = 4 combos, AKo = 12 combos (22 total). Try adding A♠ as a dead card to watch AA drop 6→3!',
    noteZh: '直观对比三类起手牌组合数：AA = 6 组、AKs = 4 组、AKo = 12 组（共 22 组）。试着勾选 A♠ 作为已知阻断牌，观察 AA 从 6 组减半为 3 组！',
  },
  {
    id: 's02_blocker_audit',
    labelEn: '4-Bet Core + A♠ Q♠ Blocker Audit',
    labelZh: '4-Bet 核心范围 + A♠ Q♠ 阻断审计',
    notation: 'AA, KK, QQ:50, AKs, AKo',
    deadCards: ['As', 'Qs'],
    noteEn: 'Illustrative range showing how holding A♠ cuts AA from 6→3 and AKo from 12→9.',
    noteZh: '教学示例范围：观察手握 A♠ 如何将 AA 从 6 组减半至 3 组、AKo 从 12 组减至 9 组。',
  },
  {
    id: 's03_preflop_open',
    labelEn: 'Illustrative 6-Max UTG Open (10.6%, 141/1,326)',
    labelZh: '示例 6 人桌 UTG 开池范围（10.6%，141/1,326）',
    notation:
      'AA, KK, QQ, JJ, TT, 99, 88, 77, 66:50, AKs, AQs, AJs, ATs, A5s, KQs, KJs, KTs, QJs, QTs, JTs, T9s, AKo, AQo, AJo:50, KQo',
    deadCards: [],
    noteEn: 'Tight illustrative 100 BB 6-max UTG subset (141/1,326 weighted combos = 10.63%; narrower than the 13.46% Preflop Lab baseline, not universal solver law).',
    noteZh: '较紧的 100 BB 6 人现金桌 UTG 开池示例（141/1,326 加权组合 = 10.63%，窄于翻前实验室 13.46% 基准，非普适求解器铁律）。',
  },
  {
    id: 's02_board_removal',
    labelEn: 'King-High Flop Blocker Audit (K♠ 7♦ 2♣)',
    labelZh: 'K 高翻牌阻断审计（K♠ 7♦ 2♣）',
    notation: 'AA, KK, AKs, AKo, KQs, KQo:50, 77',
    deadCards: ['Ks', '7d', '2c', 'Kh', 'Qh'],
    noteEn: 'Two dead Kings (K♠ on board + Hero’s K♥) cut Villain’s KK from 6 combos down to just 1.',
    noteZh: '两张可见 K（公牌 K♠ + Hero 手牌 K♥）使对手 KK 从 6 组锐减至仅剩 1 组。',
  },
];

const BLOCKER_PRESETS: ReadonlyArray<{ id: string; labelEn: string; labelZh: string; cards: string[] }> = [
  { id: 'none', labelEn: 'No Dead Cards', labelZh: '无死牌', cards: [] },
  { id: 'asqs', labelEn: 'Hero A♠ Q♠', labelZh: 'Hero A♠ Q♠', cards: ['As', 'Qs'] },
  { id: 'k72_khqh', labelEn: 'Board K♠ 7♦ 2♣ + Hero K♥ Q♥', labelZh: '公牌 K♠ 7♦ 2♣ + K♥ Q♥', cards: ['Ks', '7d', '2c', 'Kh', 'Qh'] },
];

interface RangePainterWidgetProps {
  initialPresetId?: string;
}

export function RangePainterWidget({ initialPresetId }: RangePainterWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const initialPreset =
    RANGE_PRESETS.find((p) => p.id === initialPresetId) ?? RANGE_PRESETS[0];

  const [weights, setWeights] = useState<Record<string, number>>(() =>
    parseNotationToWeights(initialPreset.notation)
  );
  const [notationText, setNotationText] = useState<string>(initialPreset.notation);
  const [deadCards, setDeadCards] = useState<string[]>(initialPreset.deadCards);
  const [brushWeight, setBrushWeight] = useState<number>(100);
  const [focusedRow, setFocusedRow] = useState<number>(0);
  const [focusedCol, setFocusedCol] = useState<number>(0);
  const [mobileRankIdx, setMobileRankIdx] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<{ en: string; zh: string }>({
    en: initialPreset.noteEn,
    zh: initialPreset.noteZh,
  });

  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const deadCardCodes = useMemo(() => parseCardCodes(deadCards), [deadCards]);

  const stats = useMemo(() => {
    let baselineSelected = 0;
    let availableSelected = 0;
    let totalAvailableDeck = 0;
    let activeClasses = 0;

    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        const cls = cellLabel(r, c);
        const parsed = parseHandClass(cls);
        const avail = countAvailableCombos(cls, deadCardCodes);
        totalAvailableDeck += avail;
        const w = (weights[cls] ?? 0) / 100;
        if (w > 0) {
          activeClasses += 1;
          baselineSelected += parsed.baseCombos * w;
          availableSelected += avail * w;
        }
      }
    }

    return {
      baselineSelected,
      availableSelected,
      totalAvailableDeck,
      activeClasses,
      baselinePct: (baselineSelected / TOTAL_STARTING_COMBOS) * 100,
      availablePct: totalAvailableDeck > 0 ? (availableSelected / totalAvailableDeck) * 100 : 0,
    };
  }, [weights, deadCardCodes]);

  const focusedClass = cellLabel(focusedRow, focusedCol);
  const focusedBase = parseHandClass(focusedClass).baseCombos;
  const focusedAvail = countAvailableCombos(focusedClass, deadCardCodes);
  const focusedWeight = weights[focusedClass] ?? 0;

  const paintCell = (cls: string) => {
    setWeights((prev) => {
      const current = prev[cls] ?? 0;
      const nextVal = current === brushWeight ? 0 : brushWeight;
      const next = { ...prev };
      if (nextVal <= 0) {
        delete next[cls];
      } else {
        next[cls] = nextVal;
      }
      setNotationText(serializeWeightsToNotation(next));
      return next;
    });
  };

  const applyPreset = (preset: RangePreset) => {
    const parsed = parseNotationToWeights(preset.notation);
    setWeights(parsed);
    setNotationText(preset.notation);
    setDeadCards(preset.deadCards);
    setStatusNote({ en: preset.noteEn, zh: preset.noteZh });
  };

  const handleNotationChange = (val: string) => {
    setNotationText(val);
    setWeights(parseNotationToWeights(val));
  };

  const handleGridKeyDown = (e: React.KeyboardEvent, r: number, c: number) => {
    let nr = r;
    let nc = c;
    if (e.key === 'ArrowRight') nc = (c + 1) % 13;
    else if (e.key === 'ArrowLeft') nc = (c + 12) % 13;
    else if (e.key === 'ArrowDown') nr = (r + 1) % 13;
    else if (e.key === 'ArrowUp') nr = (r + 12) % 13;
    else if (e.key === 'Home') nc = 0;
    else if (e.key === 'End') nc = 12;
    else return;

    e.preventDefault();
    setFocusedRow(nr);
    setFocusedCol(nc);
    const key = `${nr}-${nc}`;
    cellRefs.current[key]?.focus();
  };

  const mobileRowClasses = useMemo(() => {
    const items: Array<{ cls: string; base: number; avail: number; weight: number }> = [];
    for (let c = 0; c < 13; c++) {
      const cls = cellLabel(mobileRankIdx, c);
      items.push({
        cls,
        base: parseHandClass(cls).baseCombos,
        avail: countAvailableCombos(cls, deadCardCodes),
        weight: weights[cls] ?? 0,
      });
    }
    return items;
  }, [mobileRankIdx, deadCardCodes, weights]);

  return (
    <section
      data-testid="widget-range-painter"
      aria-label={isZh ? '13×13 范围绘制器与阻断牌审计器' : 'Accessible 13×13 Range Painter & Blocker Auditor'}
      className="bg-[#0B1210] border border-[#22352E] rounded-xl p-4 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Grid3X3 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>
              {isZh
                ? '交互实验：13×13 范围绘制与阻断牌审计'
                : 'Interactive Lab: 13×13 Range Painter & Blocker Auditor'}
            </span>
          </div>
          <p className="text-xs text-slate-400">{isZh ? statusNote.zh : statusNote.en}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          {isZh ? '示例基线 · 作者校验' : 'Illustrative · Author-Verified'}
        </span>
      </div>

      {/* Presets & Blockers */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#111B18] border border-[#243630] text-xs text-slate-200 hover:border-emerald-400/60 cursor-pointer"
          >
            {isZh ? p.labelZh : p.labelEn}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setWeights({});
            setNotationText('');
          }}
          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#141E1B] border border-[#2A3E37] text-xs text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>{isZh ? '清空' : 'Clear'}</span>
        </button>
      </div>

      {/* Brush Weights & Dead-Card Blockers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-300">
            {isZh ? '画笔权重 (0–100%)' : 'Brush Weight (0–100%)'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEIGHT_BRUSHES.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setBrushWeight(w)}
                className={`min-h-[36px] px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
                  brushWeight === w
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#0A100E] border-[#22342D] text-slate-300'
                }`}
              >
                {w}%
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-300">
            {isZh ? '可见阻断牌 (Dead Cards)' : 'Visible Dead Cards (Blockers)'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BLOCKER_PRESETS.map((bp) => {
              const active = bp.cards.join(',') === deadCards.join(',');
              return (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => setDeadCards([...bp.cards])}
                  className={`min-h-[36px] px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0A100E] border-[#22342D] text-slate-300'
                  }`}
                >
                  {isZh ? bp.labelZh : bp.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Baseline 1,326 vs. Blocker-Adjusted Metrics */}
      <div
        role="status"
        aria-live="polite"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs"
      >
        <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-2.5">
          <div className="text-slate-400">{isZh ? '基线组合 (/1,326)' : 'Baseline (/1,326)'}</div>
          <div className="text-sm font-bold text-white tabular-nums">
            {stats.baselineSelected.toFixed(1)} ({stats.baselinePct.toFixed(1)}%)
          </div>
        </div>
        <div className="bg-[#0E1614] border border-emerald-500/30 rounded-lg p-2.5">
          <div className="text-slate-400">
            {isZh ? `阻断后可用 (/${stats.totalAvailableDeck})` : `Blocker-Adj (/${stats.totalAvailableDeck})`}
          </div>
          <div className="text-sm font-bold text-emerald-300 tabular-nums">
            {stats.availableSelected.toFixed(1)} ({stats.availablePct.toFixed(1)}%)
          </div>
        </div>
        <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-2.5">
          <div className="text-slate-400">{isZh ? '选中牌类' : 'Active Classes'}</div>
          <div className="text-sm font-bold text-sky-300 tabular-nums">{stats.activeClasses} / 169</div>
        </div>
        <div className="bg-[#0E1614] border border-[#1E2E28] rounded-lg p-2.5">
          <div className="text-slate-400">{isZh ? '当前格详情' : 'Focused Cell'}</div>
          <div className="text-sm font-bold text-amber-200 tabular-nums">
            {focusedClass}: {focusedAvail}/{focusedBase} ({focusedWeight}%)
          </div>
        </div>
      </div>

      {/* Desktop / Tablet Accessible 13x13 Roving-Tabindex Matrix (>=640px) */}
      <div className="hidden sm:block space-y-1.5">
        <div className="text-[11px] text-slate-400">
          {isZh
            ? '键盘支持：方向键移动焦点，Enter/空格按当前权重涂色。对角线=口袋对(6)，右上=同花(4)，左下=非同花(12)。'
            : 'Keyboard: Arrow keys move focus, Enter/Space paints with active weight. Diagonal=Pairs(6), Upper=Suited(4), Lower=Offsuit(12).'}
        </div>
        <div
          role="grid"
          aria-label={isZh ? '13乘13起手牌范围矩阵' : '13 by 13 starting hand range matrix'}
          className="space-y-1"
        >
          {RANKS.map((rowRank, r) => (
            <div key={rowRank} role="row" className="grid grid-cols-13 gap-1">
              {RANKS.map((__, c) => {
                const cls = cellLabel(r, c);
                const w = weights[cls] ?? 0;
                const avail = countAvailableCombos(cls, deadCardCodes);
                const base = parseHandClass(cls).baseCombos;
                const isFocused = r === focusedRow && c === focusedCol;
                const bgClass =
                  w >= 100
                    ? 'bg-emerald-500/35 border-emerald-400 text-white'
                    : w >= 50
                    ? 'bg-sky-500/30 border-sky-400/70 text-sky-100'
                    : w > 0
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                    : 'bg-[#0E1614] border-[#1D2D27] text-slate-400 hover:border-slate-500';

                return (
                  <button
                    key={cls}
                    ref={(el) => {
                      cellRefs.current[`${r}-${c}`] = el;
                    }}
                    type="button"
                    role="gridcell"
                    tabIndex={isFocused ? 0 : -1}
                    aria-label={`${cls} ${w}% (${avail} of ${base} combos)`}
                    aria-selected={w > 0}
                    onFocus={() => {
                      setFocusedRow(r);
                      setFocusedCol(c);
                    }}
                    onKeyDown={(e) => handleGridKeyDown(e, r, c)}
                    onClick={() => {
                      setFocusedRow(r);
                      setFocusedCol(c);
                      paintCell(cls);
                    }}
                    className={`min-h-[34px] min-w-[24px] rounded border text-[11px] font-semibold flex flex-col items-center justify-center leading-tight cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-400 ${bgClass}`}
                  >
                    <span>{cls}</span>
                    {w > 0 && (
                      <>
                        {' '}
                        <span className="text-[9px] opacity-85 tabular-nums">{w}%</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile Accessible Row/Class List (<640px — zero sub-24px grid buttons, zero horizontal overflow) */}
      <div className="sm:hidden space-y-2.5" data-testid="range-painter-mobile-list">
        <div className="text-xs text-slate-300 font-medium">
          {isZh ? '移动端牌类列表（按高张行筛选，大触控按钮）：' : 'Mobile Hand-Class List (select row rank):'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RANKS.map((rk, idx) => (
            <button
              key={rk}
              type="button"
              onClick={() => setMobileRankIdx(idx)}
              className={`min-h-[36px] min-w-[36px] rounded-md border text-xs font-bold cursor-pointer ${
                mobileRankIdx === idx
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#0E1614] border-[#1F2F29] text-slate-300'
              }`}
            >
              {rk}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {mobileRowClasses.map((item) => (
            <button
              key={item.cls}
              type="button"
              onClick={() => paintCell(item.cls)}
              aria-pressed={item.weight > 0}
              className={`min-h-[44px] px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between cursor-pointer ${
                item.weight > 0
                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                  : 'bg-[#0E1614] border-[#1F2F29] text-slate-300'
              }`}
            >
              <span className="font-semibold">{item.cls}</span>
              <span className="text-[11px] tabular-nums text-slate-300">
                {item.avail}/{item.base} · {item.weight}%
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Text Notation Sync */}
      <label className="block space-y-1 text-xs text-slate-300">
        <span>{isZh ? '文本范围同步（如 AA, KK, AKs:50）：' : 'Text Notation Sync (e.g., AA, KK, AKs:50):'}</span>
        <input
          type="text"
          value={notationText}
          onChange={(e) => handleNotationChange(e.target.value)}
          className="w-full min-h-[40px] rounded-lg bg-[#070B0A] border border-[#243630] px-3 py-2 text-xs text-slate-100 font-mono"
        />
      </label>
    </section>
  );
}
