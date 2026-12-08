import { useMemo, useState } from 'react';
import { BarChart3, ShieldAlert } from 'lucide-react';
import {
  TRAINING_OPPONENT_DISCLAIMER_EN,
  TRAINING_OPPONENT_DISCLAIMER_ZH,
  runArchetypeTelemetrySession,
  type BotTelemetrySummary,
} from '../../opponents';
import { useLocale } from '../../i18n/LocaleContext';

const SAMPLE_OPTIONS = [10, 50, 200] as const;

function reliabilityBadge(
  band: BotTelemetrySummary['sampleReliability'],
  isZh: boolean
): { label: string; className: string } {
  switch (band) {
    case 'high':
      return {
        label: isZh ? '高样本可靠 (≥500)' : 'High Reliability (≥500)',
        className: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200',
      };
    case 'moderate':
      return {
        label: isZh ? '中等样本 (150–499)' : 'Moderate Sample (150–499)',
        className: 'bg-sky-500/15 border-sky-400/50 text-sky-200',
      };
    case 'low':
      return {
        label: isZh ? '低样本谨慎 (40–149)' : 'Low Sample Caution (40–149)',
        className: 'bg-amber-500/15 border-amber-400/50 text-amber-200',
      };
    default:
      return {
        label: isZh ? '极小样本高噪 (<40)' : 'Tiny Sample — High Noise (<40)',
        className: 'bg-rose-500/15 border-rose-400/50 text-rose-200',
      };
  }
}

export function ArchetypeHudWidget() {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [sampleHands, setSampleHands] = useState<(typeof SAMPLE_OPTIONS)[number]>(50);
  const [seedIndex, setSeedIndex] = useState(1);

  const reports = useMemo(
    () =>
      runArchetypeTelemetrySession({
        numHands: sampleHands,
        seedPrefix: `ui-hud-s${seedIndex}`,
      }),
    [sampleHands, seedIndex]
  );

  const badge = reliabilityBadge(reports[0]?.summary.sampleReliability ?? 'tiny', isZh);

  return (
    <section
      aria-label={isZh ? '五类对手原型与样本量 HUD 实验室' : '5-Archetype Training Bot Contrast & Sample-Size HUD'}
      data-testid="archetype-hud-widget"
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">
              {isZh
                ? '交互实验：五类对手原型与样本量 HUD (M4 选修)'
                : 'Interactive Lab: 5-Archetype Contrast & Sample-Size HUD (M4)'}
            </h3>
          </div>
          <p className="text-[11px] text-amber-200/90 inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isZh ? TRAINING_OPPONENT_DISCLAIMER_ZH : TRAINING_OPPONENT_DISCLAIMER_EN}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" role="group" aria-label={isZh ? '样本手数' : 'Sample size'}>
            {SAMPLE_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSampleHands(n)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer tabular-nums ${
                  sampleHands === n
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#121C19] border-[#243630] text-slate-300 hover:text-white'
                }`}
              >
                {n} {isZh ? '手' : 'hands'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setSeedIndex((s) => s + 1)}
            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border border-[#2A3F38] bg-[#121C19] text-slate-200 hover:text-white cursor-pointer"
          >
            {isZh ? '换一组随机种子' : 'New Deal Seed'}
          </button>
        </div>
      </div>

      {/* Formula & Sample-Size Uncertainty Banner */}
      <div className="rounded-lg border border-[#1E2E28] bg-[#101815] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-300 space-y-0.5">
          <div>
            <strong className="text-white">VPIP</strong> = voluntaryPreflopPuts / hands ·{' '}
            <strong className="text-white">PFR</strong> = preflopRaises / hands ·{' '}
            <strong className="text-white">AF</strong> = (bets + raises) / calls
          </div>
          <div className="text-[11px] text-slate-400">
            {isZh
              ? '当翻后跟注数为 0 时，若有主动下注/加注则 AF 显示 ∞，否则显示 N/A。小样本下统计波动极大！'
              : 'When postflop calls = 0, AF renders ∞ if aggressive actions > 0 else N/A. Notice how tiny samples swing wildly!'}
          </div>
        </div>
        <span
          data-testid="hud-sample-badge"
          className={`text-[11px] px-2.5 py-1 rounded-md border font-semibold shrink-0 ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>

      {/* 5-Archetype Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {reports.map(({ policy, summary }) => {
          const vpipPct = summary.vpip !== null ? `${(summary.vpip * 100).toFixed(0)}%` : 'N/A';
          const pfrPct = summary.pfr !== null ? `${(summary.pfr * 100).toFixed(0)}%` : 'N/A';
          return (
            <div
              key={policy.id}
              className="rounded-lg border border-[#1F2D28] bg-[#111A17] p-3 space-y-2"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  {isZh ? policy.labelZh : policy.labelEn}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                  {isZh ? policy.descriptionZh : policy.descriptionEn}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#1C2A25] text-center tabular-nums">
                <div className="rounded bg-[#0A110F] py-1.5 px-1">
                  <div className="text-[10px] text-slate-400">VPIP</div>
                  <div className="text-xs font-bold text-emerald-300">{vpipPct}</div>
                </div>
                <div className="rounded bg-[#0A110F] py-1.5 px-1">
                  <div className="text-[10px] text-slate-400">PFR</div>
                  <div className="text-xs font-bold text-sky-300">{pfrPct}</div>
                </div>
                <div className="rounded bg-[#0A110F] py-1.5 px-1">
                  <div className="text-[10px] text-slate-400">AF</div>
                  <div className="text-xs font-bold text-amber-200">{summary.afDisplay}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
