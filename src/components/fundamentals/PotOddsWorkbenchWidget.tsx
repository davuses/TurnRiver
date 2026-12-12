import { useMemo, useState } from 'react';
import { AlertCircle, Calculator, CheckCircle2, Coins } from 'lucide-react';
import {
  requiredEquityToCall,
  terminalCallEV,
} from '../../domain';
import { useLocale } from '../../i18n/LocaleContext';

type ScaffoldMode = 'worked' | 'check_math' | 'unhinted';

interface PotOddsWorkbenchWidgetProps {
  initialPresetId?: string;
}

export function PotOddsWorkbenchWidget({ initialPresetId }: PotOddsWorkbenchWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [pPrior, setPPrior] = useState(100);
  const [villainBet, setVillainBet] = useState(initialPresetId === 'third_pot' ? 33 : 50);
  const [heroStackCap, setHeroStackCap] = useState<number | null>(null);
  const [assumedEquityPct, setAssumedEquityPct] = useState(30);
  const [scaffold, setScaffold] = useState<ScaffoldMode>('worked');
  const [guessInput, setGuessInput] = useState('');
  const [guessChecked, setGuessChecked] = useState(false);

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
            {isZh
              ? '交互实验：可赢底池赔率与终局 EV 工作台'
              : 'Interactive Lab: Actual-Pot Odds & Terminal EV Workbench'}
          </h3>
        </div>

        {/* Scaffold Fade Controls */}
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
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border ${
                scaffold === m.id
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#121C19] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? m.zh : m.en}
            </button>
          ))}
        </div>
      </div>

      {/* Non-dragging Presets + Steppers (WCAG 2.5.7) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-[#1F2D28] bg-[#111A17] p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {isZh ? '先前底池 P_prior' : 'Prior Pot (P_prior)'}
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
              {isZh ? '对手下注额 B' : 'Villain Bet (B)'}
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
              {isZh ? '模拟 Hero 短码封顶 (50)' : 'Simulate Hero Short-Stack Cap (50)'}
            </label>
          </div>
        </div>

        {/* Visual P_prior + B -> P_elig + C = P_final Breakdown */}
        <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-3" aria-live="polite">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <Coins className="w-3.5 h-3.5" aria-hidden="true" />
            {isZh ? '终局底池分母构成（拒绝漏加 C）' : 'Final Pot Denominator (Include Your Call C!)'}
          </div>

          {scaffold !== 'unhinted' || guessChecked ? (
            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded bg-[#0A100E] border border-[#1F2D28] p-2">
                <div className="text-[10px] text-slate-400">P_elig</div>
                <div className="font-mono font-bold text-white">{pElig}</div>
                <div className="text-[10px] text-slate-400">
                  {pPrior} + {matchedVillainBet}
                </div>
              </div>
              <div className="rounded bg-emerald-950/30 border border-emerald-500/40 p-2">
                <div className="text-[10px] text-emerald-300">
                  + {isZh ? '你的跟注 C' : 'Your Call C'}
                </div>
                <div className="font-mono font-bold text-emerald-300">+{callC}</div>
                <div className="text-[10px] text-emerald-300">
                  {isZh ? '并入终局底池' : 'enters P_final'}
                </div>
              </div>
              <div className="rounded bg-sky-950/30 border border-sky-500/40 p-2">
                <div className="text-[10px] text-sky-300">P_final</div>
                <div className="font-mono font-bold text-sky-200">{pFinal}</div>
                <div className="text-[10px] text-sky-300">P_elig + C</div>
              </div>
            </div>
          ) : (
            <div className="rounded bg-[#0A100E] border border-[#1F2D28] p-2.5 text-xs text-slate-300">
              {isZh
                ? '无提示模式：请自行根据左侧底池、对手下注与封顶筹码计算 P_elig 与 P_final，提交后核对分母拆解。'
                : 'Unhinted mode: construct P_elig and P_final from the left controls (including any stack cap), then check your estimate to reveal the breakdown.'}
            </div>
          )}

          {scaffold === 'worked' ? (
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">
                  {isZh ? '所需胜率 ReqEq = C / (P_elig + C)：' : 'Required Equity C / (P_elig + C):'}
                </span>
                <strong className="font-mono text-sm text-emerald-300">
                  {reqEqPct.toFixed(2)}%
                </strong>
              </div>
              <div className="text-[11px] text-rose-300/90">
                {isZh
                  ? `常见漏算陷阱：C / P_elig = ${callC}/${pElig} = ${wrongOmissionPct.toFixed(2)}%（错误！漏加了你的跟注 C）。`
                  : `Denominator-omission trap: C / P_elig = ${callC}/${pElig} = ${wrongOmissionPct.toFixed(2)}% (WRONG — omitted C!).`}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <label htmlFor="req-eq-guess" className="text-xs text-slate-300 shrink-0">
                  {isZh ? '输入所需胜率 (%)' : 'Your ReqEq (%)'}:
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
            {isZh ? '假设你的摊牌胜率 e：' : 'Assumed Showdown Equity (e):'}{' '}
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
            EV_call = ({assumedEquityPct}% × {pFinal}) − {callC}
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
    </section>
  );
}
