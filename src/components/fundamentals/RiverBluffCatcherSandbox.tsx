import { useState } from 'react';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import {
  BLUFF_SHARE_PRESETS,
  computeRiverBluffCatcherEv,
  RIVER_BLUFF_CATCHER_SPOT,
} from '../../poker/bluffCatcherEv';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface RiverBluffCatcherSandboxProps {
  fourColor: boolean;
}

export function RiverBluffCatcherSandbox({ fourColor }: RiverBluffCatcherSandboxProps) {
  const { locale, t } = useLocale();
  const isZh = locale === 'zh-CN';

  const [betBb, setBetBb] = useState<number>(20);
  const [bluffSharePct, setBluffSharePct] = useState<number>(33.3);
  const [showMath, setShowMath] = useState<boolean>(false);

  const result = computeRiverBluffCatcherEv(
    RIVER_BLUFF_CATCHER_SPOT.potBb,
    betBb,
    bluffSharePct
  );

  const evFormatted =
    result.evCallBb > 0
      ? `+${result.evCallBb.toFixed(1)} bb`
      : result.evCallBb < 0
        ? `${result.evCallBb.toFixed(1)} bb`
        : '0.0 bb';

  const verdictColor =
    result.verdict === 'call'
      ? 'text-emerald-300 border-emerald-400/45 bg-emerald-500/12'
      : result.verdict === 'fold'
        ? 'text-rose-200 border-rose-400/45 bg-rose-500/12'
        : 'text-amber-200 border-amber-400/45 bg-amber-500/12';

  const verdictLabel =
    result.verdict === 'call'
      ? t('learn.evVerdictCall')
      : result.verdict === 'fold'
        ? t('learn.evVerdictFold')
        : t('learn.evVerdictEven');

  return (
    <div data-testid="river-bluff-catcher-sandbox" className="space-y-4">
      {/* Header & Bet Size Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <span className="text-xs font-semibold text-[#E5B95C] block">
            {t('learn.bluffCatcherTitle')}
          </span>
          <p className="text-[11px] text-slate-300">
            {t('learn.bluffCatcherDesc')}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {RIVER_BLUFF_CATCHER_SPOT.betOptionsBb.map((size) => {
            const pct = Math.round((size / RIVER_BLUFF_CATCHER_SPOT.potBb) * 100);
            const active = betBb === size;
            return (
              <button
                key={size}
                type="button"
                data-testid={`bluff-catcher-bet-${size}`}
                onClick={() => setBetBb(size)}
                className={`px-2.5 py-1 text-xs font-semibold tabular-nums rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-[#04110C] border-emerald-400'
                    : 'bg-[#0E1513] text-slate-300 border-[#22332D] hover:text-white'
                }`}
              >
                {isZh ? `下注 ${size}bb (${pct}%池)` : `Bet ${size}bb (${pct}%)`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fixed River Spot Cards */}
      <div className="felt-surface rounded-lg border border-emerald-400/20 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-col items-center sm:items-start gap-1">
          <span className="text-[11px] font-mono text-amber-200/85">
            {isZh
              ? `河牌底池 ${result.potBb}bb · 对手下注 ${result.betBb}bb`
              : `River Pot ${result.potBb}bb · Villain Bets ${result.betBb}bb`}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {RIVER_BLUFF_CATCHER_SPOT.board.map((c, idx) => (
              <PlayingCard key={idx} card={c} fourColor={fourColor} size="md" />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 bg-[#0A100E]/85 border border-[#1F2D28] rounded-lg px-3 py-2">
          <div className="text-right">
            <span className="text-[11px] font-semibold text-emerald-300 block">
              {isZh ? '你的抓诈唬牌' : 'Your Bluff-Catcher'}
            </span>
            <span className="text-[10px] text-slate-400 block">
              {isZh ? '顶对强踢脚' : 'Top Pair, Good Kicker'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {RIVER_BLUFF_CATCHER_SPOT.heroCards.map((c, idx) => (
              <PlayingCard key={idx} card={c} fourColor={fourColor} size="md" />
            ))}
          </div>
        </div>
      </div>

      {/* Villain Bluff Share Presets + Slider */}
      <div className="bg-[#0E1513] border border-[#1F2D28] rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="river-bluff-share-slider"
            className="text-xs font-medium text-slate-200"
          >
            {t('learn.villainBluffShare')}
          </label>
          <span
            data-testid="bluff-share-readout"
            className="text-xs font-mono font-semibold tabular-nums text-[#E5B95C]"
          >
            {result.bluffSharePct}% {isZh ? '诈唬' : 'Bluffs'} · {result.valueSharePct}%{' '}
            {isZh ? '价值' : 'Value'}
          </span>
        </div>

        <input
          id="river-bluff-share-slider"
          data-testid="river-bluff-share-slider"
          type="range"
          min={0}
          max={70}
          step={1}
          value={Math.round(bluffSharePct)}
          onChange={(e) => setBluffSharePct(Number(e.target.value))}
          className="w-full accent-emerald-400 cursor-pointer"
        />

        <div className="flex flex-wrap gap-1.5">
          {BLUFF_SHARE_PRESETS.map((preset) => {
            const active = Math.abs(bluffSharePct - preset.bluffSharePct) < 0.6;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`bluff-preset-${preset.id}`}
                onClick={() => setBluffSharePct(preset.bluffSharePct)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                    : 'bg-[#0A100E] border-[#22332D] text-slate-300 hover:text-white'
                }`}
              >
                {preset.label[locale]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live EV Readout & Verdict */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
        <div className="bg-[#0E1513] border border-[#1F2D28] rounded-lg p-3 text-center">
          <span className="text-[11px] text-slate-400 block">
            {isZh ? '盈亏平衡所需诈唬率' : 'Break-Even Bluff %'}
          </span>
          <span className="text-lg font-bold text-[#E5B95C]">{result.breakEvenPct}%</span>
        </div>

        <div className="bg-[#0E1513] border border-[#1F2D28] rounded-lg p-3 text-center">
          <span className="text-[11px] text-slate-400 block">
            {isZh ? '跟注期望收益 EV(Call)' : 'Call Expected Value'}
          </span>
          <span
            data-testid="bluff-catcher-ev-value"
            className={`text-lg font-bold ${
              result.verdict === 'call'
                ? 'text-emerald-400'
                : result.verdict === 'fold'
                  ? 'text-rose-400'
                  : 'text-amber-300'
            }`}
          >
            {evFormatted}
          </span>
        </div>

        <div
          data-testid="bluff-catcher-verdict"
          className={`rounded-lg border p-3 flex flex-col items-center justify-center text-center ${verdictColor}`}
        >
          <span className="text-[11px] opacity-85 block">
            {isZh ? '最优决策 (vs 弃牌 0bb)' : 'Best Play (vs Fold 0bb)'}
          </span>
          <span className="text-sm font-bold">{verdictLabel}</span>
        </div>
      </div>

      {/* Progressive Disclosure: Show the Math */}
      <div className="space-y-2">
        <button
          type="button"
          data-testid="show-the-math-toggle"
          onClick={() => setShowMath((prev) => !prev)}
          aria-expanded={showMath}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0E1513] border border-[#243630] text-slate-200 hover:border-emerald-400/60 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Calculator className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>{showMath ? t('learn.hideMath') : t('learn.showMath')}</span>
          {showMath ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {showMath && (
          <div
            data-testid="bluff-catcher-math-breakdown"
            className="bg-[#08100D] border border-[#1E2E28] rounded-lg p-3.5 space-y-2 text-xs text-slate-200 font-mono leading-relaxed tabular-nums"
          >
            <p className="text-emerald-300 font-sans font-semibold">
              {isZh
                ? '跟注 EV =（对手诈唬率 × 赢下筹码）−（对手价值率 × 输掉跟注额）'
                : 'EV(Call) = (Bluff% × Pot Won) − (Value% × Call Cost)'}
            </p>
            <p>
              {isZh
                ? `1. 对手诈唬时（${result.bluffSharePct}%）：赢下原底池 ${result.potBb}bb + 对手下注 ${result.betBb}bb = +${result.winAmountBb}bb`
                : `1. vs Bluffs (${result.bluffSharePct}%): win ${result.potBb}bb pot + ${result.betBb}bb bet = +${result.winAmountBb}bb`}
            </p>
            <p>
              {isZh
                ? `2. 对手拿价值时（${result.valueSharePct}%）：损失你的跟注额 = −${result.loseAmountBb}bb`
                : `2. vs Value (${result.valueSharePct}%): lose your call = −${result.loseAmountBb}bb`}
            </p>
            <p className="text-[#E5B95C]">
              {isZh
                ? `3. EV(跟注) = (${(result.bluffSharePct / 100).toFixed(3)} × ${result.winAmountBb}) − (${(result.valueSharePct / 100).toFixed(3)} × ${result.loseAmountBb}) = ${evFormatted}`
                : `3. EV(Call) = (${(result.bluffSharePct / 100).toFixed(3)} × ${result.winAmountBb}) − (${(result.valueSharePct / 100).toFixed(3)} × ${result.loseAmountBb}) = ${evFormatted}`}
            </p>
            <p className="text-slate-400 font-sans text-[11px] pt-1 border-t border-[#1A2622]">
              {isZh
                ? `盈亏平衡点 = ${result.betBb} ÷ (${result.potBb} + ${result.betBb} + ${result.betBb}) = ${result.breakEvenPct}%。只要对手诈唬占比高于 ${result.breakEvenPct}%，长期跟注就是正 EV！`
                : `Break-even = ${result.betBb} ÷ (${result.potBb} + ${result.betBb} + ${result.betBb}) = ${result.breakEvenPct}%. Whenever Villain bluffs more than ${result.breakEvenPct}%, calling beats folding (0bb) long-term!`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
