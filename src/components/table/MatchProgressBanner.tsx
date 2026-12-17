import { Award, Flame, Swords, Trophy } from 'lucide-react';
import type { AiDifficulty } from '../../ai/types';
import type { PlayPresetId } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import {
  computeMatchBbPer100,
  type ActiveMatchProgress,
} from '../../storage/matchRecords';

export interface MatchProgressBannerProps {
  match: ActiveMatchProgress;
  heroStackBb: number;
  opponentStackBb: number;
  onSwitchRatedLength?: (nextPreset: Extract<PlayPresetId, 'rated_cash_50' | 'rated_cash_100'>) => void;
  onOpenSummary?: () => void;
}

const DIFFICULTY_BADGE: Record<AiDifficulty, { en: string; zh: string }> = {
  relaxed: { en: 'Relaxed', zh: '休闲' },
  balanced: { en: 'Balanced', zh: '标准' },
  sharp: { en: 'Sharp', zh: '进阶' },
  expert: { en: 'Expert', zh: '大师' },
};

function formatSignedBb(val: number): string {
  if (val > 0) return `+${val.toFixed(1)} BB`;
  if (val < 0) return `${val.toFixed(1)} BB`;
  return '0.0 BB';
}

export function MatchProgressBanner({
  match,
  heroStackBb,
  opponentStackBb,
  onSwitchRatedLength,
  onOpenSummary,
}: MatchProgressBannerProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const diffLabel = isZh
    ? DIFFICULTY_BADGE[match.botDifficulty].zh
    : DIFFICULTY_BADGE[match.botDifficulty].en;

  if (match.kind === 'hu_freezeout') {
    const safeHero = Math.max(0, Math.round(heroStackBb * 10) / 10);
    const safeOpp = Math.max(0, Math.round(opponentStackBb * 10) / 10);
    const totalBb = Math.max(1, safeHero + safeOpp);
    const heroLeading = safeHero >= safeOpp;

    return (
      <div
        data-testid="match-progress-banner"
        className="club-panel rounded-2xl border border-[#D9B36C]/28 px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D9B36C]/15 border border-[#D9B36C]/40 text-xs font-bold text-[#E7C787] whitespace-nowrap">
            <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isZh ? '1v1 淘汰赛 · 无补码' : '1v1 Freezeout · No Rebuys'}</span>
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#1F1915] border border-[#D9B36C]/22 text-[11px] font-bold text-[#F5EFE6] whitespace-nowrap">
            {diffLabel}
          </span>
          <span className="text-xs font-semibold text-[#B8ABA0] font-mono tabular-nums whitespace-nowrap">
            {isZh
              ? `已完成 ${match.handsPlayed} 手 · 固定盲注`
              : `${match.handsPlayed} hands played · Fixed blinds`}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-[160px] sm:min-w-[200px]">
            <span className="text-xs font-bold text-[#6EE7B7] font-mono tabular-nums whitespace-nowrap">
              {isZh ? `你 ${safeHero} BB` : `You ${safeHero} BB`}
            </span>
            <progress
              className="match-progress flex-1 h-2 min-w-[68px]"
              value={safeHero}
              max={totalBb}
              aria-label={
                isZh
                  ? `你的筹码占比：${safeHero} BB 对比对手 ${safeOpp} BB`
                  : `Your chip share: ${safeHero} BB versus opponent ${safeOpp} BB`
              }
              style={
                {
                  '--progress-bar-fill': heroLeading ? '#2EB886' : '#D9B36C',
                  '--progress-bar-track': '#2A1217',
                } as React.CSSProperties
              }
            />
            <span className="text-xs font-bold text-[#FDA4AF] font-mono tabular-nums whitespace-nowrap">
              {safeOpp} BB
            </span>
          </div>

          {match.finished && onOpenSummary && (
            <button
              type="button"
              onClick={onOpenSummary}
              className="min-h-[34px] px-3 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isZh ? '赛果' : 'Result'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Rated Cash Challenge (50 or 100 hands)
  const target = match.targetHands ?? 50;
  const clampedDone = Math.min(target, match.handsPlayed);
  const bbPer100 =
    match.handsPlayed > 0 ? computeMatchBbPer100(match.netBb, match.handsPlayed) : null;
  const canSwitchLength = match.handsPlayed === 0 && !match.finished && Boolean(onSwitchRatedLength);

  return (
    <div
      data-testid="match-progress-banner"
      className="club-panel rounded-2xl border border-[#D9B36C]/28 px-3.5 sm:px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D9B36C]/15 border border-[#D9B36C]/40 text-xs font-bold text-[#E7C787] whitespace-nowrap">
          <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {isZh ? `${target} 手现金定级赛` : `${target}-Hand Rated Cash`}
          </span>
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#1F1915] border border-[#D9B36C]/22 text-[11px] font-bold text-[#F5EFE6] whitespace-nowrap">
          {diffLabel}
        </span>

        {canSwitchLength && onSwitchRatedLength && (
          <div
            role="group"
            aria-label={isZh ? '切换定级赛手数' : 'Choose rated challenge length'}
            className="inline-flex items-center rounded-lg bg-[#110D0B] border border-[#D9B36C]/22 p-0.5"
          >
            <button
              type="button"
              data-testid="switch-rated-50"
              aria-pressed={match.kind === 'rated_cash_50'}
              onClick={() => onSwitchRatedLength('rated_cash_50')}
              className={`min-h-[28px] px-2 rounded-md text-[11px] font-bold font-mono cursor-pointer transition-colors ${
                match.kind === 'rated_cash_50'
                  ? 'bg-[#D9B36C] text-[#14100C]'
                  : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
              }`}
            >
              {isZh ? '50手' : '50H'}
            </button>
            <button
              type="button"
              data-testid="switch-rated-100"
              aria-pressed={match.kind === 'rated_cash_100'}
              onClick={() => onSwitchRatedLength('rated_cash_100')}
              className={`min-h-[28px] px-2 rounded-md text-[11px] font-bold font-mono cursor-pointer transition-colors ${
                match.kind === 'rated_cash_100'
                  ? 'bg-[#D9B36C] text-[#14100C]'
                  : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
              }`}
            >
              {isZh ? '100手' : '100H'}
            </button>
          </div>
        )}
        {match.finished && onOpenSummary && (
          <button
            type="button"
            onClick={onOpenSummary}
            className="min-h-[30px] px-2.5 rounded-lg bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ml-auto md:hidden transition-colors"
          >
            <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isZh ? '查看赛果' : 'Report'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-[140px]">
          <span
            data-testid="match-hands-counter"
            className="text-xs font-bold text-[#F5EFE6] font-mono tabular-nums whitespace-nowrap"
          >
            {clampedDone} / {target}
          </span>
          <progress
            data-testid="match-progress-bar"
            className="match-progress w-24 sm:w-28 h-2"
            value={clampedDone}
            max={target}
            aria-label={
              isZh
                ? `定级赛进度：已完成 ${clampedDone} / ${target} 手`
                : `Rated challenge progress: ${clampedDone} of ${target} hands`
            }
            style={
              {
                '--progress-bar-fill': match.finished ? '#2EB886' : '#D9B36C',
                '--progress-bar-track': '#1F1915',
              } as React.CSSProperties
            }
          />
        </div>

        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-extrabold font-mono tabular-nums">
          <span
            data-testid="match-live-netbb"
            className={
              match.netBb > 0
                ? 'text-[#6EE7B7]'
                : match.netBb < 0
                  ? 'text-[#FDA4AF]'
                  : 'text-[#F5EFE6]'
            }
          >
            {formatSignedBb(match.netBb)}
          </span>
          <span className="text-[#7A6F67]">·</span>
          <span
            data-testid="match-live-bb100"
            className="text-[#B8ABA0] font-bold whitespace-nowrap"
          >
            {bbPer100 !== null
              ? `${bbPer100 > 0 ? '+' : ''}${bbPer100.toFixed(1)} BB/100`
              : '-- BB/100'}
          </span>
        </div>

        {match.finished && onOpenSummary && (
          <button
            type="button"
            onClick={onOpenSummary}
            className="hidden md:inline-flex min-h-[34px] px-3 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-bold items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isZh ? '查看赛果' : 'Report'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
