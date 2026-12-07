import { useRef, useState, type KeyboardEvent } from 'react';
import type { PreflopCellStrategy } from '../poker/preflopRanges';
import { gridCellLabel } from '../poker/evaluator';
import { useLocale } from '../i18n/LocaleContext';

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;

interface SolverMatrixProps {
  mode: 'solver';
  matrix: Record<string, PreflopCellStrategy>;
  heroHandKey?: string;
  inspectedHandKey?: string | null;
  onInspectHand?: (handKey: string) => void;
}

interface BuilderMatrixProps {
  mode: 'builder';
  selectedHands: Set<string>;
  targetHands?: Set<string>;
  showDiff?: boolean;
  viewMode?: 'mine' | 'solver' | 'diff';
  onToggleHand: (handKey: string) => void;
  disabled?: boolean;
}

type RangeMatrixProps = SolverMatrixProps | BuilderMatrixProps;

export function RangeMatrix13x13(props: RangeMatrixProps) {
  const { locale, t } = useLocale();
  const [focusedCell, setFocusedCell] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [zoomRow, setZoomRow] = useState<number | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const rows: { row: number; cells: { row: number; col: number; hand: string }[] }[] = [];
  for (let r = 0; r < 13; r++) {
    const rowCells: { row: number; col: number; hand: string }[] = [];
    for (let c = 0; c < 13; c++) {
      rowCells.push({ row: r, col: c, hand: gridCellLabel(r, c) });
    }
    rows.push({ row: r, cells: rowCells });
  }

  const moveFocus = (nextRow: number, nextCol: number) => {
    const clampedRow = Math.max(0, Math.min(12, nextRow));
    const clampedCol = Math.max(0, Math.min(12, nextCol));
    setFocusedCell({ row: clampedRow, col: clampedCol });
    const btn = buttonRefs.current[clampedRow * 13 + clampedCol];
    btn?.focus();
    if (props.mode === 'solver') {
      props.onInspectHand?.(gridCellLabel(clampedRow, clampedCol));
    }
  };

  const handleCellKeyDown = (row: number, col: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault();
        moveFocus(row, col + 1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        moveFocus(row, col - 1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        moveFocus(row + 1, col);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveFocus(row - 1, col);
        break;
      case 'Home':
        e.preventDefault();
        moveFocus(e.ctrlKey ? 0 : row, 0);
        break;
      case 'End':
        e.preventDefault();
        moveFocus(e.ctrlKey ? 12 : row, 12);
        break;
      case 'PageUp':
        e.preventDefault();
        moveFocus(0, col);
        break;
      case 'PageDown':
        e.preventDefault();
        moveFocus(12, col);
        break;
      default:
        break;
    }
  };

  return (
    <div className="w-full min-w-0 select-none space-y-2">
      <div
        className="w-full min-w-0 flex flex-col gap-[1px] sm:gap-[2px] bg-[#0A100E] p-0.5 sm:p-1.5 rounded-lg border border-[#1F2D28]"
        role="grid"
        aria-label={t('matrix.ariaGrid')}
      >
        {rows.map(({ row, cells }) => (
          <div key={row} role="row" className="grid grid-cols-13 gap-[1px] sm:gap-[2px]">
            {cells.map(({ col, hand }) => {
              const flatIndex = row * 13 + col;
              const isRovingActive = focusedCell.row === row && focusedCell.col === col;

              if (props.mode === 'solver') {
                const strat = props.matrix[hand];
                const isHero = props.heroHandKey === hand;
                const isInspected = props.inspectedHandKey === hand;
                const raisePct = strat?.raise ?? 0;
                const callPct = strat?.call ?? 0;
                const foldPct = strat?.fold ?? 100;
                const activePct = raisePct + callPct;

                // Stacked horizontal bar inside cell: Emerald (Raise), Sky (Call), Obsidian (Fold)
                const bgStyle =
                  raisePct === 0 && callPct === 0
                    ? { backgroundColor: '#111917' }
                    : {
                        backgroundImage: `linear-gradient(90deg, #10B981 0%, #10B981 ${raisePct}%, #38BDF8 ${raisePct}%, #38BDF8 ${
                          activePct
                        }%, #111917 ${activePct}%, #111917 100%)`,
                      };

                const isSplit = activePct > 12 && activePct < 88;
                const isActive = activePct >= 88;
                const solverAriaLabel =
                  locale === 'zh-CN'
                    ? `${hand}：加注 ${raisePct}%，跟注 ${callPct}%，弃牌 ${foldPct}%`
                    : `${hand}: Raise ${raisePct}%, Call ${callPct}%, Fold ${foldPct}%`;

                return (
                  <div key={hand} role="gridcell" className="min-w-0">
                    <button
                      ref={(el) => {
                        buttonRefs.current[flatIndex] = el;
                      }}
                      type="button"
                      tabIndex={isRovingActive ? 0 : -1}
                      onFocus={() => {
                        setFocusedCell({ row, col });
                        props.onInspectHand?.(hand);
                      }}
                      onKeyDown={handleCellKeyDown(row, col)}
                      onClick={() => props.onInspectHand?.(hand)}
                      onMouseEnter={() => props.onInspectHand?.(hand)}
                      style={bgStyle}
                      aria-label={solverAriaLabel}
                      className={`relative aspect-square w-full rounded-[2px] sm:rounded-[3px] flex items-center justify-center text-[8.5px] sm:text-[10px] md:text-[11px] leading-none font-mono tabular-nums font-semibold transition-transform duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                        isHero
                          ? 'ring-2 ring-amber-300 z-10 scale-105 text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95)] shadow-md'
                          : isInspected
                            ? 'ring-1 ring-white/80 z-10 text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]'
                            : isSplit
                              ? 'text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]'
                              : isActive
                                ? 'text-slate-950'
                                : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {hand}
                    </button>
                  </div>
                );
              }

              // Builder / Hand Reading mode
              const isSelected = props.selectedHands.has(hand);
              const isTarget = props.targetHands?.has(hand) ?? false;
              const view = props.viewMode ?? 'mine';

              let cellClasses = 'bg-[#111917] text-slate-400 hover:bg-[#192823] hover:text-slate-200';
              if (!props.showDiff) {
                if (isSelected) {
                  cellClasses = 'bg-emerald-500 text-slate-950 font-bold';
                }
              } else if (view === 'solver') {
                if (isTarget) {
                  cellClasses = 'bg-sky-400 text-slate-950 font-bold';
                }
              } else if (view === 'mine') {
                if (isSelected) {
                  cellClasses = 'bg-emerald-500 text-slate-950 font-bold';
                }
              } else {
                // Diff overlay
                if (isSelected && isTarget) {
                  cellClasses = 'bg-emerald-400 text-slate-950 font-bold';
                } else if (!isSelected && isTarget) {
                  cellClasses = 'bg-sky-400 text-slate-950 font-bold ring-1 ring-sky-200';
                } else if (isSelected && !isTarget) {
                  cellClasses = 'bg-rose-500 text-white font-bold';
                }
              }

              const builderAriaLabel =
                locale === 'zh-CN'
                  ? `切换对手范围中的 ${hand}`
                  : `Toggle ${hand} in villain range`;

              return (
                <div key={hand} role="gridcell" className="min-w-0">
                  <button
                    ref={(el) => {
                      buttonRefs.current[flatIndex] = el;
                    }}
                    type="button"
                    tabIndex={isRovingActive ? 0 : -1}
                    disabled={props.disabled}
                    onFocus={() => setFocusedCell({ row, col })}
                    onKeyDown={handleCellKeyDown(row, col)}
                    onClick={() => props.onToggleHand(hand)}
                    aria-pressed={isSelected}
                    aria-label={builderAriaLabel}
                    className={`aspect-square w-full rounded-[2px] sm:rounded-[3px] flex items-center justify-center text-[8.5px] sm:text-[10px] md:text-[11px] leading-none font-mono tabular-nums transition-colors duration-100 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${cellClasses}`}
                  >
                    {hand}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Mobile Touch-Friendly Row Zoom Picker (<640px) — 40px+ targets without breaking the 13x13 overview */}
      <div className="sm:hidden rounded-lg bg-[#0A100E] border border-[#1F2D28] p-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-300">
            {locale === 'zh-CN' ? '放大按行点选 (适合小屏)' : 'Zoom row (large touch targets)'}
          </span>
          {zoomRow !== null && (
            <button
              type="button"
              onClick={() => setZoomRow(null)}
              className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200 px-1.5 py-0.5 cursor-pointer"
            >
              {locale === 'zh-CN' ? '收起' : 'Hide'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {RANKS.map((rank, rIdx) => {
            const active = zoomRow === rIdx;
            return (
              <button
                key={rank}
                type="button"
                aria-pressed={active}
                onClick={() => setZoomRow(active ? null : rIdx)}
                className={`min-h-[36px] min-w-[34px] px-2 rounded-md text-xs font-mono font-semibold border transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                    : 'bg-[#111917] text-slate-200 border-[#22332D] hover:border-emerald-500/40'
                }`}
              >
                {rank}
              </button>
            );
          })}
        </div>
        {zoomRow !== null && (
          <div className="grid grid-cols-5 gap-1.5 pt-1 border-t border-[#1A2622]">
            {rows[zoomRow].cells.map(({ hand }) => {
              if (props.mode === 'solver') {
                const strat = props.matrix[hand];
                const isInspected = props.inspectedHandKey === hand;
                const raisePct = strat?.raise ?? 0;
                const callPct = strat?.call ?? 0;
                const activePct = raisePct + callPct;
                return (
                  <button
                    key={hand}
                    type="button"
                    onClick={() => props.onInspectHand?.(hand)}
                    className={`min-h-[40px] rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                      isInspected
                        ? 'bg-emerald-500 text-slate-950 border-white'
                        : activePct > 0
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                          : 'bg-[#111917] text-slate-300 border-[#22332D]'
                    }`}
                  >
                    {hand}
                  </button>
                );
              }
              const isSelected = props.selectedHands.has(hand);
              return (
                <button
                  key={hand}
                  type="button"
                  disabled={props.disabled}
                  aria-pressed={isSelected}
                  onClick={() => props.onToggleHand(hand)}
                  className={`min-h-[40px] rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-[#111917] text-slate-200 border-[#22332D]'
                  }`}
                >
                  {hand}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
