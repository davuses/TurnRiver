import { useMemo, useState } from 'react';
import { AlertCircle, Calculator, CheckCircle2, Coins } from 'lucide-react';
import {
  requiredEquityToCall,
  terminalCallEV,
} from '../../domain';
import { useLocale } from '../../i18n/LocaleContext';

type ScaffoldMode = 'worked' | 'check_math' | 'unhinted';
type WorkbenchTab = 'call_odds' | 'bluff_alpha' | 'implied_odds';

interface PotOddsWorkbenchWidgetProps {
  initialPresetId?: string;
}

export function PotOddsWorkbenchWidget({ initialPresetId }: PotOddsWorkbenchWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [tab, setTab] = useState<WorkbenchTab>(
    initialPresetId === 'bluff_alpha'
      ? 'bluff_alpha'
      : initialPresetId === 'implied_odds'
      ? 'implied_odds'
      : 'call_odds'
  );
  const [pPrior, setPPrior] = useState(100);
  const [villainBet, setVillainBet] = useState(initialPresetId === 'third_pot' ? 33 : 50);
  const [heroStackCap, setHeroStackCap] = useState<number | null>(null);
  const [assumedEquityPct, setAssumedEquityPct] = useState(30);
  const [foldFreqPct, setFoldFreqPct] = useState(40);
  const [hitProbPct, setHitProbPct] = useState(19);
  const [expectedFutureWin, setExpectedFutureWin] = useState(80);
  const [scaffold, setScaffold] = useState<ScaffoldMode>('worked');
  const [guessInput, setGuessInput] = useState('');
  const [guessChecked, setGuessChecked] = useState(false);
  const [showFormula, setShowFormula] = useState(false);

  const callC = heroStackCap !== null ? Math.min(villainBet, heroStackCap) : villainBet;
  const matchedVillainBet = callC;
  const pElig = pPrior + matchedVillainBet;
  const pFinal = pElig + callC;

  const reqEq = useMemo(() => requiredEquityToCall(pElig, callC), [pElig, callC]);
  const reqEqPct = reqEq * 100;
  const evCall = useMemo(
    () => terminalCallEV(assumedEquityPct / 100, pElig, callC),
    [assumedEquityPct, pElig, callC]
  );

  const wrongOmissionPct = pElig > 0 ? (callC / pElig) * 100 : 0;

  // Bluff fold-equity (alpha) math: Bet B into Pot P_prior
  const bluffAlphaPct = pPrior + villainBet > 0 ? (villainBet / (pPrior + villainBet)) * 100 : 0;
  const bluffEv = (foldFreqPct / 100) * pPrior - (1 - foldFreqPct / 100) * villainBet;

  // Simplified conditional implied odds: W = C * (1 - p) / p - P_elig
  const hitP = Math.max(0.01, hitProbPct / 100);
  const requiredExtraWinnings = Math.max(0, (callC * (1 - hitP)) / hitP - pElig);
  const impliedNetEv = hitP * (pElig + expectedFutureWin) - (1 - hitP) * callC;

  const presets: Array<{ label: string; fraction: number }> = [
    { label: '1/4', fraction: 0.25 },
    { label: '1/3', fraction: 1 / 3 },
    { label: '1/2', fraction: 0.5 },
    { label: '2/3', fraction: 2 / 3 },
    { label: '3/4', fraction: 0.75 },
    { label: '1×', fraction: 1 },
    { label: '2×', fraction: 2 },
  ];

  const applyBetFraction = (frac: number) => {
    setVillainBet(Math.max(10, Math.round(pPrior * frac)));
    setGuessChecked(false);
  };

  const parsedGuess = Number.parseFloat(guessInput);
  const guessCorrect =
    guessChecked && Number.isFinite(parsedGuess) && Math.abs(parsedGuess - reqEqPct) <= 1.5;

  return (
    <section
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
      aria-label={isZh ? '底池赔率与终局 EV 工作台' : 'Actual-Pot Odds & EV Workbench'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {tab === 'bluff_alpha'
              ? isZh
                ? '交互实验：诈唬弃牌率 (α) 与沉没成本工作台'
                : 'Interactive Lab: Bluff Fold Equity (α) & Sunk Cost'
              : tab === 'implied_odds'
              ? isZh
                ? '交互实验：隐含赔率与后续街盈利测算'
                : 'Interactive Lab: Implied Odds & Future Payoff Explorer'
              : isZh
              ? '交互实验：可赢底池赔率与终局 EV 工作台'
              : 'Interactive Lab: Actual-Pot Odds & Terminal EV Workbench'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('call_odds')}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                tab === 'call_odds'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#121C19] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? '跟注赔率' : 'Calling Odds'}
            </button>
            <button
              type="button"
              onClick={() => setTab('bluff_alpha')}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                tab === 'bluff_alpha'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#121C19] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? '诈唬弃牌率 (α)' : 'Bluff Fold Equity (α)'}
            </button>
            <button
              type="button"
              onClick={() => setTab('implied_odds')}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                tab === 'implied_odds'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-[#121C19] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? '隐含赔率 (W)' : 'Implied Odds (W)'}
            </button>
          </div>

          {/* Scaffold Fade Controls (Calling Odds tab) */}
          {tab === 'call_odds' && (
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'worked', en: 'Worked', zh: '完整推导' },
                  { id: 'check_math', en: 'Check My Math', zh: '自测估算' },
                  { id: 'unhinted', en: 'Unhinted', zh: '无提示模式' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setScaffold(m.id);
                    setGuessChecked(false);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                    scaffold === m.id
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#121C19] border-[#243630] text-slate-300'
                  }`}
                >
                  {isZh ? m.zh : m.en}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {tab === 'bluff_alpha' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#1F2D28] bg-[#111A17] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">{isZh ? '当前底池' : 'Current Pot'}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease pot"
                    onClick={() => setPPrior((v) => Math.max(20, v - 20))}
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="min-w-[48px] text-center font-mono font-bold text-white tabular-nums">
                    {pPrior}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase pot"
                    onClick={() => setPPrior((v) => Math.min(500, v + 20))}
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">{isZh ? '你的诈唬下注额' : 'Your Bluff Size'}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease bluff size"
                    onClick={() => setVillainBet((v) => Math.max(10, v - 10))}
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    −
                  </button>
                  <span className="min-w-[48px] text-center font-mono font-bold text-amber-300 tabular-nums">
                    {villainBet}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase bluff size"
                    onClick={() => setVillainBet((v) => Math.min(600, v + 10))}
                    className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {presets.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => applyBetFraction(pr.fraction)}
                    className="min-h-[34px] px-2.5 py-1 rounded border border-[#2A3F38] bg-[#0D1512] text-xs font-mono text-slate-200 hover:border-sky-400 cursor-pointer"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2.5" aria-live="polite">
              <div className="text-xs font-semibold text-sky-300">
                {isZh ? '纯诈唬盈亏平衡点 (α)' : 'Pure-Bluff Break-Even Fold Rate (α)'}
              </div>
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-300">
                  {isZh ? '需要对手至少弃牌：' : 'Opponent must fold at least:'}
                </span>
                <strong className="font-mono text-base text-sky-200">
                  {bluffAlphaPct.toFixed(1)}%
                </strong>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                α = {villainBet} ÷ ({pPrior} + {villainBet}) = {bluffAlphaPct.toFixed(1)}%
              </div>
              <div className="rounded bg-[#0A100E] border border-[#1F2D28] px-2.5 py-2 text-[11px] text-emerald-200">
                {isZh
                  ? '沉没成本铁律：之前投入的筹码已属于底池。此刻过牌/弃牌的增量 EV 永远是 0。'
                  : 'Sunk-cost rule: prior chips already belong to the pot. Checking/folding right now always has EV = 0.'}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor="fold-freq-slider" className="text-slate-300">
                {isZh ? '预计对手弃牌率：' : 'Estimated opponent fold rate:'}{' '}
                <strong className="font-mono text-white">{foldFreqPct}%</strong>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFoldFreqPct((v) => Math.max(0, v - 5))}
                  className="min-w-[30px] min-h-[30px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                >
                  −5%
                </button>
                <input
                  id="fold-freq-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={foldFreqPct}
                  onChange={(e) => setFoldFreqPct(Number(e.target.value))}
                  className="w-28 sm:w-40 accent-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setFoldFreqPct((v) => Math.min(100, v + 5))}
                  className="min-w-[30px] min-h-[30px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200 cursor-pointer"
                >
                  +5%
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#1F2D28] tabular-nums">
              <span className="text-slate-300">
                {isZh ? '纯诈唬期望盈亏' : 'Bluff EV'} = ({foldFreqPct}% × {pPrior}) − ({100 - foldFreqPct}% × {villainBet})
              </span>
              <span
                className={`font-mono font-bold text-sm ${
                  bluffEv >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {bluffEv >= 0 ? '+' : ''}
                {bluffEv.toFixed(1)} {isZh ? '筹码（过牌/放弃 = 0）' : 'chips (Check/Give up = 0)'}
              </span>
            </div>
          </div>
        </div>
      ) : tab === 'implied_odds' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="implied-hit-slider" className="text-slate-300">
                  {isZh ? '下一张牌击中概率' : 'Next-card hit probability'}:{' '}
                  <strong className="font-mono text-white">{hitProbPct}%</strong>
                </label>
                <span className="text-[11px] text-slate-400">
                  {isZh ? `即时需 ${reqEqPct.toFixed(1)}%` : `Immediate need: ${reqEqPct.toFixed(1)}%`}
                </span>
              </div>
              <input
                id="implied-hit-slider"
                type="range"
                min={5}
                max={45}
                step={1}
                value={hitProbPct}
                onChange={(e) => setHitProbPct(Number(e.target.value))}
                className="w-full accent-amber-400"
              />

              <div className="flex items-center justify-between text-xs pt-1">
                <label htmlFor="implied-future-slider" className="text-slate-300">
                  {isZh ? '击中后预计多赢筹码' : 'Expected extra chips won when you hit'}:{' '}
                  <strong className="font-mono text-amber-200">+{expectedFutureWin}</strong>
                </label>
              </div>
              <input
                id="implied-future-slider"
                type="range"
                min={0}
                max={300}
                step={10}
                value={expectedFutureWin}
                onChange={(e) => setExpectedFutureWin(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
              <div className="text-[11px] text-slate-400 tabular-nums">
                {isZh
                  ? `当前跟注 ${callC} 筹码争夺可赢底池 ${pElig}（下注前底池 ${pPrior} + 对手下注 ${villainBet}）`
                  : `Calling ${callC} chips into ${pElig} eligible pot (${pPrior} prior + ${villainBet} bet)`}
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-[#0D1613] p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-200">
                {isZh ? '隐含赔率盈亏平衡测算' : 'Implied Odds Break-Even Check'}
              </div>
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-300">
                  {isZh ? '击中后至少需额外赢取：' : 'Minimum extra chips needed when you hit:'}
                </span>
                <strong className="font-mono text-base text-amber-200">
                  +{requiredExtraWinnings.toFixed(1)}
                </strong>
              </div>
              <div className="flex items-center justify-between text-xs tabular-nums pt-1 border-t border-[#1F2D28]">
                <span className="text-slate-300">
                  {isZh ? '按当前预计后续盈利算 EV：' : 'Estimated Call EV with future payoff:'}
                </span>
                <strong
                  className={`font-mono text-sm ${
                    impliedNetEv >= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {impliedNetEv >= 0 ? '+' : ''}
                  {impliedNetEv.toFixed(1)} {isZh ? '筹码' : 'chips'}
                </strong>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {isZh
                  ? '提示：只有对手后手足够深且击中后愿意支付时，隐含赔率才成立；若可能做成第二大牌（如小同花撞大同花），则要扣除反向隐含赔率。'
                  : 'Note: Implied odds only work when stacks are deep and your opponent will actually pay off when you hit. Watch out for reverse implied odds when your draw can make a second-best hand.'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Non-dragging Presets + Steppers (WCAG 2.5.7) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-[#1F2D28] bg-[#111A17] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {isZh ? '下注前底池' : 'Pot before bet'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Decrease prior pot"
                onClick={() => setPPrior((v) => Math.max(20, v - 20))}
                className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
              >
                −
              </button>
              <span className="min-w-[48px] text-center font-mono font-bold text-white tabular-nums">
                {pPrior}
              </span>
              <button
                type="button"
                aria-label="Increase prior pot"
                onClick={() => setPPrior((v) => Math.min(500, v + 20))}
                className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {isZh ? '对手下注额' : 'Opponent Bet'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Decrease villain bet"
                onClick={() => setVillainBet((v) => Math.max(10, v - 10))}
                className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
              >
                −
              </button>
              <span className="min-w-[48px] text-center font-mono font-bold text-amber-300 tabular-nums">
                {villainBet}
              </span>
              <button
                type="button"
                aria-label="Increase villain bet"
                onClick={() => setVillainBet((v) => Math.min(600, v + 10))}
                className="min-w-[32px] min-h-[32px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {presets.map((pr) => (
              <button
                key={pr.label}
                type="button"
                onClick={() => applyBetFraction(pr.fraction)}
                className="min-h-[34px] px-2.5 py-1 rounded border border-[#2A3F38] bg-[#0D1512] text-xs font-mono text-slate-200 hover:border-emerald-400"
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="pt-1 flex items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={heroStackCap !== null}
                onChange={(e) => setHeroStackCap(e.target.checked ? 50 : null)}
                className="rounded border-slate-500"
              />
              {isZh ? '模拟你的短码封顶 (50)' : 'Simulate Short-Stack Cap (50)'}
            </label>
          </div>
        </div>

        {/* Visual P_prior + B -> P_elig + C = P_final Breakdown */}
        <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-3" aria-live="polite">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
            {isZh ? '最终底池拆解（别忘了加上你的跟注！）' : 'Final Pot Breakdown (Include Your Call!)'}
          </div>

          {scaffold !== 'unhinted' || guessChecked ? (
            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded bg-[#0A100E] border border-[#1F2D28] p-2">
                <div className="text-[10px] text-slate-400">
                  {isZh ? '可赢底池' : 'Pot you can win'}
                </div>
                <div className="font-mono font-bold text-white">{pElig}</div>
                <div className="text-[10px] text-slate-400">
                  {pPrior} + {matchedVillainBet}
                </div>
              </div>
              <div className="rounded bg-emerald-950/30 border border-emerald-500/40 p-2">
                <div className="text-[10px] text-emerald-300">
                  + {isZh ? '你的跟注' : 'Your Call'}
                </div>
                <div className="font-mono font-bold text-emerald-300">+{callC}</div>
                <div className="text-[10px] text-emerald-300">
                  {isZh ? '加入最终底池' : 'added to pot'}
                </div>
              </div>
              <div className="rounded bg-sky-950/30 border border-sky-500/40 p-2">
                <div className="text-[10px] text-sky-300">
                  {isZh ? '最终底池' : 'Final pot'}
                </div>
                <div className="font-mono font-bold text-sky-200">{pFinal}</div>
                <div className="text-[10px] text-sky-300">
                  {pElig} + {callC}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded bg-[#0A100E] border border-[#1F2D28] p-2.5 text-xs text-slate-300">
              {isZh
                ? '无提示模式：请根据左侧底池、对手下注与封顶筹码自行计算可赢底池与最终底池，提交后核对拆解。'
                : 'Unhinted mode: work out the pot you can win and final pot from the left controls, then check your estimate to reveal the breakdown.'}
            </div>
          )}

          {scaffold === 'worked' ? (
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">
                  {isZh ? '盈亏平衡胜率（跟注 ÷ 最终底池）：' : 'Break-even win rate (Call ÷ Final pot):'}
                </span>
                <strong className="font-mono text-sm text-emerald-300">
                  {reqEqPct.toFixed(2)}%
                </strong>
              </div>
              <div className="text-[11px] text-rose-300/90">
                {isZh
                  ? `常见漏算陷阱：${callC} ÷ ${pElig} = ${wrongOmissionPct.toFixed(2)}%（错误！漏加了你的跟注）。`
                  : `Common trap: ${callC} ÷ ${pElig} = ${wrongOmissionPct.toFixed(2)}% (WRONG — forgot to include your call!).`}
              </div>
              <button
                type="button"
                onClick={() => setShowFormula((v) => !v)}
                className="min-h-[28px] text-[11px] text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
              >
                {showFormula
                  ? isZh ? '隐藏符号公式' : 'Hide exact formula'
                  : isZh ? '查看符号公式' : 'Show exact formula'}
              </button>
              {showFormula && (
                <div className="rounded bg-[#0A100E] border border-[#1F2D28] px-2.5 py-1.5 text-[11px] font-mono text-slate-300">
                  P_elig = P_prior + matched(B) = {pElig} · P_final = P_elig + C = {pFinal} · ReqEq = C / (P_elig + C) = {reqEqPct.toFixed(2)}%
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <label htmlFor="req-eq-guess" className="text-xs text-slate-300 shrink-0">
                  {isZh ? '输入盈亏平衡胜率 (%)' : 'Break-even win %'}:
                </label>
                <input
                  id="req-eq-guess"
                  type="number"
                  step="0.5"
                  value={guessInput}
                  onChange={(e) => {
                    setGuessInput(e.target.value);
                    setGuessChecked(false);
                  }}
                  placeholder="?"
                  className="w-24 min-h-[36px] rounded border border-[#2A3F38] bg-[#0A100E] px-2 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => setGuessChecked(true)}
                  className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  {isZh ? '校验' : 'Check'}
                </button>
              </div>
              {guessChecked && (
                <div
                  className={`text-xs flex items-center gap-1.5 ${
                    guessCorrect ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {guessCorrect ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {guessCorrect
                      ? isZh
                        ? `准确！精确值 = ${reqEqPct.toFixed(2)}%（允许 ±1.5 pp 误差）。`
                        : `Spot on! Exact ReqEq = ${reqEqPct.toFixed(2)}% (±1.5 pp tolerance).`
                      : scaffold === 'check_math'
                      ? isZh
                        ? `偏差较大：C / (P_elig + C) = ${callC} / ${pFinal} = ${reqEqPct.toFixed(2)}%。`
                        : `Off target: C / (P_elig + C) = ${callC} / ${pFinal} = ${reqEqPct.toFixed(2)}%.`
                      : isZh
                      ? '偏差超过 ±1.5 pp，请重新核对分母 P_final = P_elig + C。'
                      : 'Outside ±1.5 pp — recheck P_final = P_elig + C.'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Terminal EV Calculator + Future-Betting Caveat */}
      <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label htmlFor="assumed-eq-slider" className="text-slate-300">
            {isZh ? '假设你的摊牌胜率：' : 'Your assumed chance to win:'}{' '}
            <strong className="font-mono text-white">{assumedEquityPct}%</strong>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAssumedEquityPct((v) => Math.max(0, v - 5))}
              className="min-w-[30px] min-h-[30px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
            >
              −5%
            </button>
            <input
              id="assumed-eq-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={assumedEquityPct}
              onChange={(e) => setAssumedEquityPct(Number(e.target.value))}
              className="w-28 sm:w-40 accent-emerald-500"
            />
            <button
              type="button"
              onClick={() => setAssumedEquityPct((v) => Math.min(100, v + 5))}
              className="min-w-[30px] min-h-[30px] rounded border border-[#2A3F38] bg-[#16231F] text-xs font-bold text-slate-200"
            >
              +5%
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#1F2D28] tabular-nums">
          <span className="text-slate-300">
            {isZh ? '跟注期望盈亏' : 'Call EV'} = ({assumedEquityPct}% × {pFinal}) − {callC}
          </span>
          <span
            className={`font-mono font-bold text-sm ${
              evCall >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {evCall >= 0 ? '+' : ''}
            {evCall.toFixed(1)} {isZh ? '筹码（弃牌 = 0）' : 'chips (Fold = 0)'}
          </span>
        </div>

        <p className="text-[11px] text-amber-200/80">
          {isZh
            ? '适用边界：该 EV 公式仅在终局跟注（河牌或全下、无抽水、无后续下注）时严格成立；深筹码翻牌/转牌还需考虑后续下注与隐含赔率。'
            : 'Scope caveat: This EV formula is exact only for terminal calls (river or all-in, zero rake, no future betting). Deep-stack early streets also depend on future betting and implied odds.'}
        </p>
      </div>
        </>
      )}
    </section>
  );
}
