import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  Flame,
  Lightbulb,
  Play,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Upload,
} from 'lucide-react';
import type { AiDifficulty } from '../ai/types';
import {
  analyzePlayerIntelligence,
  PREFLOP_MIN_SAMPLE,
  STYLE_MIN_SAMPLE,
  type CoachingInsight,
  type HandFilterOptions,
  type RegularizedMetric,
  type TrendPoint,
} from '../analytics/playerIntelligence';
import type { CloudSyncController } from '../cloud/useCloudSync';
import { CloudSyncPanel } from '../components/cloud/CloudSyncPanel';
import { PLAY_PRESET_BY_ID, VENUE_BY_ID, type PlayPresetId } from '../data/botsAndVenues';
import { useLocale } from '../i18n/LocaleContext';
import type { Position, Street } from '../poker/types';
import {
  HAND_ARCHIVE_CHANGED_EVENT,
  sharedHandArchiveStore,
  type ArchivedHandRecord,
  type HandArchiveStore,
} from '../storage/handArchiveDb';
import { computeMatchLedgerSummary } from '../storage/matchRecords';
import type { ClubProfileState } from '../store/useClubStore';
import { formatHandCategoryPlain } from '../utils/plainCoach';
import {
  encodeFullBackupCode,
  exportFullBackupJson,
  restoreFullProgressBackup,
} from '../utils/progressBackup';
import { PokerCard } from '../components/ui/PokerCard';

export interface MyGameViewProps {
  profile: ClubProfileState;
  archiveStore?: HandArchiveStore;
  cloud?: CloudSyncController;
  onOpenAccountDialog?: () => void;
  onPlaySolo: (opts?: { preset?: PlayPresetId; guided?: boolean }) => void;
  onOpenPuzzle: (puzzleId?: string) => void;
  onOpenLearn: () => void;
  onReloadProfile: () => void;
}

type HandListFilter = 'recent' | 'wins' | 'big_pots' | 'review';

const POSITION_LABELS: Record<Position, { en: string; zh: string }> = {
  BTN: { en: 'Button (BTN)', zh: '庄位 (BTN)' },
  CO: { en: 'Cutoff (CO)', zh: '关煞位 (CO)' },
  HJ: { en: 'Hijack (HJ)', zh: '劫持位 (HJ)' },
  UTG: { en: 'First to Act (UTG)', zh: '枪口位 (UTG)' },
  SB: { en: 'Small Blind (SB)', zh: '小盲位 (SB)' },
  BB: { en: 'Big Blind (BB)', zh: '大盲位 (BB)' },
};

const DIFFICULTY_LABELS: Record<AiDifficulty, { en: string; zh: string }> = {
  relaxed: { en: 'Relaxed', zh: '休闲' },
  balanced: { en: 'Balanced', zh: '标准' },
  sharp: { en: 'Sharp', zh: '进阶' },
  expert: { en: 'Expert', zh: '大师' },
};

const STREET_LABELS: Record<Street, { en: string; zh: string }> = {
  preflop: { en: 'Preflop', zh: '翻前' },
  flop: { en: 'Flop', zh: '翻牌' },
  turn: { en: 'Turn', zh: '转牌' },
  river: { en: 'River', zh: '河牌' },
};

function formatSignedBb(val: number): string {
  if (val > 0) return `+${val.toFixed(1)} BB`;
  if (val < 0) return `${val.toFixed(1)} BB`;
  return '0.0 BB';
}

function formatMetricValue(metric: RegularizedMetric): string {
  if (metric.format === 'ratio') {
    return `${metric.regularizedValue.toFixed(1)}×`;
  }
  return `${Math.round(metric.regularizedValue * 100)}%`;
}

function formatMetricRange(metric: RegularizedMetric): string {
  if (metric.format === 'ratio') {
    return `${metric.targetLow.toFixed(1)}–${metric.targetHigh.toFixed(1)}×`;
  }
  return `${Math.round(metric.targetLow * 100)}–${Math.round(metric.targetHigh * 100)}%`;
}

function TrendCurveCard({
  points,
  isZh,
}: {
  points: TrendPoint[];
  isZh: boolean;
}) {
  const gradientId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    if (points.length < 2) return null;
    const W = 640;
    const H = 168;
    const padX = 16;
    const padY = 16;

    const series = [
      { index: 0, handNumber: 0, deltaBb: 0, cumNetBb: 0 },
      ...points,
    ];
    const vals = series.map((s) => s.cumNetBb);
    const minVal = Math.min(0, ...vals);
    const maxVal = Math.max(0, ...vals);
    const rawSpan = maxVal - minVal;
    const span = rawSpan < 4 ? 6 : rawSpan * 1.15;
    const mid = (maxVal + minVal) / 2;
    const domMin = Math.min(minVal, mid - span / 2);
    const domMax = Math.max(maxVal, mid + span / 2);
    const safeSpan = Math.max(1, domMax - domMin);

    const innerW = W - padX * 2;
    const innerH = H - padY * 2;
    const toX = (i: number) => padX + (i / (series.length - 1)) * innerW;
    const toY = (v: number) => padY + ((domMax - v) / safeSpan) * innerH;

    const coords = series.map((pt, i) => ({
      ...pt,
      x: toX(i),
      y: toY(pt.cumNetBb),
    }));
    const zeroY = toY(0);
    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${zeroY.toFixed(1)} L ${first.x.toFixed(1)} ${zeroY.toFixed(1)} Z`;

    return {
      W,
      H,
      padX,
      padY,
      coords,
      zeroY,
      linePath,
      areaPath,
      isPositive: points[points.length - 1].cumNetBb >= 0,
      lastCoord: last,
    };
  }, [points]);

  if (!chart) return null;

  const activePoint =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < points.length
      ? points[hoveredIdx]
      : points[points.length - 1];
  const activeCoord =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < points.length
      ? chart.coords[hoveredIdx + 1]
      : chart.lastCoord;

  const strokeColor = chart.isPositive ? '#2EB886' : '#E05A6B';
  const fillColor = chart.isPositive ? '#2EB886' : '#D94254';

  return (
    <section
      aria-labelledby="trend-heading"
      className="club-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 id="trend-heading" className="font-display text-lg font-bold text-[#F5EFE6]">
            {isZh ? '牌局盈亏曲线' : 'Results Over Time'}
          </h2>
          <p className="text-xs text-[#B8ABA0]">
            {isZh
              ? `按已记录顺序累计 ${points.length} 手牌的净大盲变化`
              : `Cumulative net big blinds across ${points.length} logged hands`}
          </p>
        </div>
        <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#F5EFE6]">
          <span>
            {isZh ? `第 ${activePoint.index} 手` : `Hand #${activePoint.index}`}
          </span>
          <span className="text-[#D9B36C]/50 mx-1.5">·</span>
          <span className={activePoint.cumNetBb >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
            {formatSignedBb(activePoint.cumNetBb)}
          </span>
          <span className="text-[#B8ABA0] ml-1.5">
            ({formatSignedBb(activePoint.deltaBb)})
          </span>
        </div>
      </div>

      <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/20 p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${chart.W} ${chart.H}`}
          role="img"
          aria-label={
            isZh
              ? `共 ${points.length} 手牌的净盈亏趋势图，当前累计 ${formatSignedBb(points[points.length - 1].cumNetBb)}`
              : `Cumulative results chart across ${points.length} hands, currently ${formatSignedBb(points[points.length - 1].cumNetBb)}`
          }
          className="w-full h-[148px] sm:h-[172px] block select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillColor} stopOpacity={0.32} />
              <stop offset="100%" stopColor={fillColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <line
            x1={chart.padX}
            y1={chart.zeroY}
            x2={chart.W - chart.padX}
            y2={chart.zeroY}
            stroke="rgba(217, 179, 108, 0.28)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <path d={chart.areaPath} fill={`url(#${gradientId})`} />
          <path
            d={chart.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={activeCoord.x}
            y1={chart.padY}
            x2={activeCoord.x}
            y2={chart.H - chart.padY}
            stroke={strokeColor}
            strokeOpacity={0.32}
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <circle cx={activeCoord.x} cy={activeCoord.y} r="6.5" fill={strokeColor} fillOpacity={0.22} />
          <circle
            cx={activeCoord.x}
            cy={activeCoord.y}
            r="3.2"
            fill={strokeColor}
            stroke="#110D0B"
            strokeWidth="1.4"
          />

          {chart.coords.slice(1).map((pt, i) => {
            const prevX = i === 0 ? chart.padX : (chart.coords[i].x + pt.x) / 2;
            const nextX =
              i === points.length - 1
                ? chart.W - chart.padX
                : (pt.x + chart.coords[i + 2].x) / 2;
            return (
              <rect
                key={`${pt.index}-${i}`}
                x={prevX}
                y={0}
                width={Math.max(4, nextX - prevX)}
                height={chart.H}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIdx(i)}
              >
                <title>
                  {`#${pt.index}: ${formatSignedBb(pt.deltaBb)} (${formatSignedBb(pt.cumNetBb)})`}
                </title>
              </rect>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

function InsightCard({
  insight,
  isZh,
  onAction,
}: {
  insight: CoachingInsight;
  isZh: boolean;
  onAction: (insight: CoachingInsight) => void;
}) {
  const accentBorder =
    insight.severity === 'strength'
      ? 'border-l-[#2EB886]'
      : insight.severity === 'focus'
        ? 'border-l-[#D9B36C]'
        : 'border-l-[#B8ABA0]';

  const badgeStyle =
    insight.severity === 'strength'
      ? 'bg-[#0E4D3A]/45 text-emerald-200 border-[#2EB886]/45'
      : insight.severity === 'focus'
        ? 'bg-[#D9B36C]/16 text-[#E7C787] border-[#D9B36C]/40'
        : 'bg-[#1F1915] text-[#F5EFE6] border-[#D9B36C]/28';

  const badgeText =
    insight.severity === 'strength'
      ? isZh
        ? '做得很好'
        : 'Strength'
      : insight.severity === 'focus'
        ? isZh
          ? '重点打磨'
          : 'Focus Area'
        : isZh
          ? '值得留意'
          : 'Worth Watching';

  const confText =
    insight.confidence === 'confident'
      ? isZh
        ? '稳定样本'
        : 'Reliable read'
      : isZh
        ? '初步趋势'
        : 'Early trend';

  return (
    <article
      data-testid={`insight-card-${insight.id}`}
      className={`club-panel rounded-2xl p-5 border-l-4 ${accentBorder} flex flex-col justify-between gap-4`}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border ${badgeStyle}`}
          >
            {insight.severity === 'strength' ? (
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{badgeText}</span>
          </span>
          <span className="text-xs font-medium text-[#B8ABA0]">{confText}</span>
        </div>

        <h3 className="font-display text-lg font-bold text-[#F5EFE6] leading-snug">
          {isZh ? insight.titleZh : insight.titleEn}
        </h3>
        <p className="text-sm text-[#DDD3C6] leading-relaxed">
          {isZh ? insight.summaryZh : insight.summaryEn}
        </p>
        <p className="text-sm text-[#F5EFE6] bg-[#110D0B] border border-[#D9B36C]/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
          <span className="font-bold text-[#D9B36C] mr-1.5">
            {isZh ? '下局试试：' : 'Next session:'}
          </span>
          {isZh ? insight.tipZh : insight.tipEn}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#D9B36C]/12">
        <span className="text-xs text-[#B8ABA0]">
          {isZh ? insight.evidenceZh : insight.evidenceEn}
        </span>
        <button
          type="button"
          data-testid={`insight-action-${insight.id}`}
          onClick={() => onAction(insight)}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/40 hover:border-[#D9B36C]/70 text-sm font-bold text-[#E7C787] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>{isZh ? insight.actionLink.labelZh : insight.actionLink.labelEn}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function MetricCard({ metric, isZh }: { metric: RegularizedMetric; isZh: boolean }) {
  const locked = metric.status === 'locked';
  const remaining = Math.max(0, metric.minSample - metric.sampleSize);
  const progressPct = Math.min(100, Math.round((metric.sampleSize / metric.minSample) * 100));

  const statusTone =
    metric.status === 'balanced'
      ? 'text-emerald-200 bg-[#0E4D3A]/45 border-[#2EB886]/45'
      : metric.status === 'locked'
        ? 'text-[#B8ABA0] bg-[#1F1915] border-[#D9B36C]/18'
        : 'text-[#E7C787] bg-[#D9B36C]/15 border-[#D9B36C]/35';

  const statusLabel =
    metric.status === 'balanced'
      ? isZh
        ? '均衡区间'
        : 'In range'
      : metric.status === 'high'
        ? isZh
          ? '偏高'
          : 'A bit high'
        : metric.status === 'low'
          ? isZh
            ? '偏低'
            : 'A bit low'
          : isZh
            ? `还差 ${remaining} 次`
            : `${remaining} more needed`;

  // Compute normalized 0..100 gauge position
  const maxScale = metric.format === 'ratio' ? 4.5 : 1.0;
  const lowPct = Math.max(0, Math.min(100, (metric.targetLow / maxScale) * 100));
  const highPct = Math.max(lowPct + 4, Math.min(100, (metric.targetHigh / maxScale) * 100));
  const valPct = Math.max(2, Math.min(98, (metric.regularizedValue / maxScale) * 100));

  return (
    <div
      data-testid={`metric-card-${metric.id}`}
      className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-4 flex flex-col justify-between gap-3"
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-bold text-[#F5EFE6] leading-snug">
            {isZh ? metric.labelZh : metric.labelEn}
          </p>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${statusTone}`}>
            {statusLabel}
          </span>
        </div>
        <p className="text-xs text-[#B8ABA0] leading-snug">
          {isZh ? metric.hintZh : metric.hintEn}
        </p>
      </div>

      {locked ? (
        <div className="space-y-1.5">
          <div className="h-2 rounded-full bg-[#1F1915] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#D9B36C]/75 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
            {isZh
              ? `已采集 ${metric.sampleSize} / ${metric.minSample} 个样本`
              : `${metric.sampleSize} / ${metric.minSample} spots logged`}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-extrabold text-[#F5EFE6] tabular-nums">
              {formatMetricValue(metric)}
            </span>
            <span className="font-mono text-xs text-[#B8ABA0] tabular-nums">
              {isZh ? '参考 ' : 'Zone '}
              {formatMetricRange(metric)}
            </span>
          </div>

          {/* Target comfort zone visual bar */}
          <div className="relative h-2 rounded-full bg-[#1F1915]" aria-hidden="true">
            <div
              className="absolute top-0 bottom-0 rounded-full bg-[#2EB886]/35 border border-[#2EB886]/55"
              style={{ left: `${lowPct}%`, width: `${highPct - lowPct}%` }}
            />
            <div
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-[#110D0B] ${
                metric.status === 'balanced' ? 'bg-[#2EB886]' : 'bg-[#D9B36C]'
              }`}
              style={{ left: `${valPct}%` }}
            />
          </div>

          <p className="font-mono text-[11px] text-[#B8ABA0] tabular-nums">
            {metric.format === 'percent'
              ? isZh
                ? `原始 ${metric.rawCount}/${metric.sampleSize} · ${metric.confidence === 'confident' ? '稳定样本' : '初步趋势'}`
                : `Raw ${metric.rawCount}/${metric.sampleSize} · ${metric.confidence === 'confident' ? 'Reliable' : 'Early trend'}`
              : isZh
                ? `${metric.sampleSize} 次翻后动作 · ${metric.confidence === 'confident' ? '稳定样本' : '初步趋势'}`
                : `${metric.sampleSize} postflop acts · ${metric.confidence === 'confident' ? 'Reliable' : 'Early trend'}`}
          </p>
        </div>
      )}
    </div>
  );
}

export function MyGameView({
  profile,
  archiveStore = sharedHandArchiveStore,
  cloud,
  onOpenAccountDialog,
  onPlaySolo,
  onOpenPuzzle,
  onOpenLearn,
  onReloadProfile,
}: MyGameViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [hands, setHands] = useState<ArchivedHandRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDetailedStats, setShowDetailedStats] = useState(false);
  const [formatFilter, setFormatFilter] = useState<NonNullable<HandFilterOptions['format']>>('all');
  const [difficultyFilter, setDifficultyFilter] =
    useState<NonNullable<HandFilterOptions['difficulty']>>('all');
  const [handListFilter, setHandListFilter] = useState<HandListFilter>('recent');
  const [expandedHandId, setExpandedHandId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(15);

  // Backup UI state
  const [restoreText, setRestoreText] = useState('');
  const [backupNotice, setBackupNotice] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmClearArmed, setConfirmClearArmed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const records = await archiveStore.getAllHands();
      setHands(records);
    } finally {
      setLoading(false);
    }
  }, [archiveStore]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onChanged = () => {
      void loadArchive();
    };
    window.addEventListener(HAND_ARCHIVE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(HAND_ARCHIVE_CHANGED_EVENT, onChanged);
  }, [loadArchive]);

  const report = useMemo(
    () =>
      analyzePlayerIntelligence(hands, {
        format: formatFilter,
        difficulty: difficultyFilter,
      }),
    [hands, formatFilter, difficultyFilter]
  );

  const matchLedger = useMemo(
    () => computeMatchLedgerSummary(profile.matchHistory),
    [profile.matchHistory]
  );

  const filteredRecentHands = useMemo(() => {
    const base = hands
      .filter((h) => {
        if (formatFilter === 'cash' && h.arenaFormat !== 'cash') return false;
        if (formatFilter === 'cups' && h.arenaFormat !== 'sng_turbo_3' && h.arenaFormat !== 'sng_6max') {
          return false;
        }
        if (formatFilter === 'matches' && !h.matchKind && h.arenaFormat !== 'hu_freezeout') {
          return false;
        }
        if (formatFilter === 'friends' && h.source !== 'friends') {
          return false;
        }
        if (difficultyFilter !== 'all' && h.botDifficulty !== difficultyFilter) return false;
        if (handListFilter === 'wins') return h.heroWon;
        if (handListFilter === 'big_pots') return h.potBb >= 15 || Math.abs(h.deltaBb) >= 10;
        if (handListFilter === 'review') {
          return h.audits.some(
            (a) =>
              !a.ungraded &&
              (a.grade === 'Mistake' || a.grade === 'Blunder' || a.grade === 'Inaccuracy')
          );
        }
        return true;
      })
      .sort((a, b) => b.playedAt - a.playedAt);
    return base;
  }, [hands, formatFilter, difficultyFilter, handListFilter]);

  const handleInsightAction = (insight: CoachingInsight) => {
    const link = insight.actionLink;
    if (link.type === 'puzzle') {
      onOpenPuzzle(link.puzzleId);
    } else if (link.type === 'play') {
      onPlaySolo({ preset: link.preset, guided: link.guided });
    } else {
      onOpenLearn();
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const json = await exportFullBackupJson(window.localStorage, archiveStore);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `turnriver-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupNotice({
        tone: 'ok',
        text: isZh
          ? `已导出备份文件（含 ${hands.length} 手牌局记录）。`
          : `Backup file downloaded (${hands.length} hands included).`,
      });
    } catch {
      setBackupNotice({
        tone: 'err',
        text: isZh ? '导出备份失败，请重试。' : 'Could not export backup file. Please try again.',
      });
    }
  };

  const handleCopyBackupCode = async () => {
    try {
      const code = await encodeFullBackupCode(window.localStorage, archiveStore);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        setBackupNotice({
          tone: 'ok',
          text: isZh
            ? '完整备份码已复制到剪贴板！'
            : 'Full backup code copied to your clipboard.',
        });
      } else {
        setRestoreText(code);
        setBackupNotice({
          tone: 'ok',
          text: isZh
            ? '已生成备份码并填入下方文本框，可手动复制保存。'
            : 'Backup code generated in the box below so you can copy it.',
        });
      }
    } catch {
      setBackupNotice({
        tone: 'err',
        text: isZh ? '生成备份码失败。' : 'Could not generate backup code.',
      });
    }
  };

  const runRestore = async (raw: string) => {
    try {
      const res = await restoreFullProgressBackup(raw, window.localStorage, archiveStore, {
        replaceHands: false,
      });
      onReloadProfile();
      await loadArchive();
      setRestoreText('');
      setBackupNotice({
        tone: 'ok',
        text: isZh
          ? `恢复成功：导入 ${res.importedHands} 手牌局（共 ${res.totalHands} 手），并同步 ${res.restoredKeys.length} 项个人进度。`
          : `Restored ${res.importedHands} hands (${res.totalHands} total) and ${res.restoredKeys.length} profile items.`,
      });
    } catch {
      setBackupNotice({
        tone: 'err',
        text: isZh
          ? '备份格式无效，请检查是否粘贴完整或选择 TurnRiver 导出的 JSON 文件。'
          : 'Invalid backup format. Check your backup code or choose a TurnRiver JSON file.',
      });
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      await runRestore(text);
    } catch {
      setBackupNotice({
        tone: 'err',
        text: isZh ? '读取备份文件失败。' : 'Could not read that file.',
      });
    }
  };

  const handleConfirmClearArchive = async () => {
    await archiveStore.clearAll();
    setConfirmClearArmed(false);
    setExpandedHandId(null);
    await loadArchive();
    setBackupNotice({
      tone: 'ok',
      text: isZh ? '本地牌局记录已清空。' : 'Local hand archive cleared.',
    });
  };

  const coachingProgressPct = Math.min(
    100,
    Math.round((report.totalHands / PREFLOP_MIN_SAMPLE) * 100)
  );
  const styleProgressPct = Math.min(
    100,
    Math.round((report.totalHands / STYLE_MIN_SAMPLE) * 100)
  );

  return (
    <div
      data-testid="mygame-view"
      className="max-w-[1160px] mx-auto px-3 sm:px-6 pt-5 pb-24 lg:pb-14 space-y-6"
    >
      {/* Top Header & Plain-Coaching / Detailed-Stats Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-[#D9B36C]/18">
        <div className="space-y-1.5">
          {cloud?.session ? (
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Cloud className="w-4 h-4" aria-hidden="true" />
              <span>
                {isZh
                  ? `已开启云同步 · ${cloud.session.email}`
                  : `Cloud sync active · ${cloud.session.email}`}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#D9B36C]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{isZh ? '仅保存在本机 · 无需账号' : 'On-device only · No account needed'}</span>
            </div>
          )}
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5EFE6] tracking-[-0.02em]">
            {isZh ? '我的牌局与打法复盘' : 'My Game'}
          </h1>
          <p className="text-sm text-[#B8ABA0] max-w-[58ch] leading-relaxed">
            {isZh
              ? '自动记录每一手单人牌局，用大白话帮你发现习惯与进步空间；随时可切换查看详细数据。'
              : 'Your private poker notebook. Every solo hand is saved locally for plain-English coaching, with deeper numbers one click away.'}
          </p>
        </div>

        {/* Plain Coaching vs Detailed Numbers Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={showDetailedStats}
          data-testid="mygame-stats-toggle"
          onClick={() => setShowDetailedStats((prev) => !prev)}
          className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-bold inline-flex items-center justify-between gap-3 transition-colors cursor-pointer shrink-0 ${
            showDetailedStats
              ? 'bg-[#D9B36C]/16 border-[#D9B36C]/65 text-[#F5EFE6]'
              : 'bg-[#161210] border-[#D9B36C]/22 hover:border-[#D9B36C]/45 hover:bg-[#1F1915] text-[#DDD3C6]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
            <span>{isZh ? '显示详细数据' : 'Detailed Numbers'}</span>
          </span>
          <span
            aria-hidden="true"
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
              showDetailedStats ? 'bg-[#D9B36C] justify-end' : 'bg-[#2C231D] justify-start'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-[#0D0B0A] shadow-sm" />
          </span>
        </button>
      </div>

      {/* Compact Single-Row Filter Strip */}
      {hands.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={isZh ? '按牌桌类型筛选' : 'Filter by table format'}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full"
          >
            {(
              [
                { id: 'all', en: 'All Tables', zh: '全部牌桌' },
                { id: 'cash', en: 'Cash Games', zh: '常规桌' },
                { id: 'cups', en: 'Cups', zh: '冠军杯' },
                { id: 'matches', en: 'Rated & Duels', zh: '定级与淘汰赛' },
                { id: 'friends', en: 'Friends', zh: '好友局' },
              ] as const
            ).map((opt) => {
              const active = formatFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`mygame-filter-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setFormatFilter(opt.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D9B36C] text-[#14100C]'
                      : 'bg-[#161210] text-[#B8ABA0] border border-[#D9B36C]/20 hover:text-[#F5EFE6] hover:border-[#D9B36C]/45 hover:bg-[#1F1915]'
                  }`}
                >
                  {isZh ? opt.zh : opt.en}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={isZh ? '按牌友难度筛选' : 'Filter by bot difficulty'}
            className="flex flex-wrap items-center gap-1.5 max-w-full"
          >
            {(
              [
                { id: 'all', en: 'All', zh: '全部难度' },
                { id: 'relaxed', en: 'Relaxed', zh: '休闲' },
                { id: 'balanced', en: 'Balanced', zh: '标准' },
                { id: 'sharp', en: 'Sharp', zh: '进阶' },
                { id: 'expert', en: 'Expert', zh: '大师' },
              ] as const
            ).map((opt) => {
              const active = difficultyFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDifficultyFilter(opt.id)}
                  className={`min-h-[36px] px-2.5 sm:px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1F1915] text-[#E7C787] border border-[#D9B36C]/55'
                      : 'bg-[#110D0B] text-[#B8ABA0] border border-[#D9B36C]/15 hover:text-[#F5EFE6] hover:border-[#D9B36C]/35'
                  }`}
                >
                  {isZh ? opt.zh : opt.en}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Loading or Empty State */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="club-panel rounded-2xl p-10 text-center text-sm text-[#B8ABA0]"
        >
          {isZh ? '正在读取本地牌局记录…' : 'Loading your local hand archive…'}
        </div>
      ) : hands.length === 0 ? (
        <section
          data-testid="mygame-empty-state"
          className="club-panel rounded-2xl p-6 sm:p-10 border-t-2 border-t-[#D9B36C] space-y-6"
        >
          <div className="max-w-2xl space-y-2.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6]">
              {isZh ? '打完第一手牌，这里就会开始为你记录。' : 'Play your first hand to start your notebook.'}
            </h2>
            <p className="text-sm sm:text-base text-[#DDD3C6] leading-relaxed">
              {isZh
                ? '你在单人牌桌打完的每一手牌都会自动存入本机浏览器。累计 10 手后解锁你的打法风格，12 手后开启个性化大白话教练建议。'
                : 'Every solo hand you finish is automatically saved right here on your device. Unlock your Playing Style at 10 hands and personal coaching takeaways at 12 hands.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-4 space-y-1.5">
              <p className="text-xs font-bold text-[#D9B36C]">
                {isZh ? '① 每手自动归档' : '1. Automatic Hand Log'}
              </p>
              <p className="text-xs text-[#B8ABA0] leading-relaxed">
                {isZh
                  ? '随时翻看任意一手牌的手牌、公共牌与每条街的行动。'
                  : 'Revisit your hole cards, board, and street-by-street action anytime.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-4 space-y-1.5">
              <p className="text-xs font-bold text-emerald-300">
                {isZh ? '② 样本充足才下结论' : '2. Smart Sample Thresholds'}
              </p>
              <p className="text-xs text-[#B8ABA0] leading-relaxed">
                {isZh
                  ? '采用统计平滑与最小样本门槛，绝不因一两手牌误导你。'
                  : 'Uses smoothed estimates and sample minimums so one lucky hand never skews advice.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-4 space-y-1.5">
              <p className="text-xs font-bold text-[#E7C787]">
                {isZh ? '③ 一键联动谜题练习' : '3. Linked to Quick Puzzles'}
              </p>
              <p className="text-xs text-[#B8ABA0] leading-relaxed">
                {isZh
                  ? '发现薄弱环节后，一键直达对应的 30 秒实战小谜题。'
                  : 'Every focus area links straight to a 30-second puzzle to practice that exact spot.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="mygame-start-playing"
              onClick={() => onPlaySolo({ preset: 'welcome_6max' })}
              className="min-h-[48px] px-6 py-3 rounded-xl font-bold text-sm sm:text-[15px] bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center gap-2 transition-colors cursor-pointer shadow-[0_10px_24px_rgba(217,179,108,0.26)]"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{isZh ? '去打一手牌' : 'Deal Me In'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPuzzle()}
              className="min-h-[48px] px-5 py-3 rounded-xl font-bold text-sm bg-[#1F1915] hover:bg-[#2A221C] text-[#F5EFE6] border border-[#D9B36C]/28 inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              <span>{isZh ? '先玩 30 秒小谜题' : 'Try 30s Puzzles'}</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* 4-Card KPI Overview Strip */}
          <section
            aria-label={isZh ? '战绩总览' : 'Performance summary'}
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            {/* Hands Logged */}
            <div className="club-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '已记录手数' : 'Hands Logged'}
              </p>
              <p
                data-testid="mygame-total-hands"
                className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F5EFE6] tabular-nums"
              >
                {report.totalHands.toLocaleString()}
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {report.winPct !== null
                  ? isZh
                    ? `赢下 ${report.handsWon} 手 (${report.winPct}%)`
                    : `Won ${report.handsWon} (${report.winPct}%)`
                  : isZh
                    ? '当前筛选暂无记录'
                    : 'No hands in this filter'}
              </p>
            </div>

            {/* Net Results */}
            <div className="club-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '净盈亏' : 'Net Results'}
              </p>
              <p
                data-testid="mygame-net-bb"
                className={`font-mono text-2xl sm:text-3xl font-extrabold tabular-nums inline-flex items-center gap-1.5 ${
                  report.netBb > 0
                    ? 'text-emerald-300'
                    : report.netBb < 0
                      ? 'text-rose-300'
                      : 'text-[#F5EFE6]'
                }`}
              >
                {report.netBb > 0 ? (
                  <TrendingUp className="w-5 h-5 shrink-0" aria-hidden="true" />
                ) : report.netBb < 0 ? (
                  <TrendingDown className="w-5 h-5 shrink-0" aria-hidden="true" />
                ) : null}
                <span>{formatSignedBb(report.netBb)}</span>
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {report.totalHands >= 10 && report.bbPer100 !== null
                  ? `${report.bbPer100 > 0 ? '+' : ''}${report.bbPer100.toFixed(1)} BB/100`
                  : isZh
                    ? `${report.netChips >= 0 ? '+' : ''}${report.netChips.toLocaleString()} 筹码`
                    : `${report.netChips >= 0 ? '+' : ''}${report.netChips.toLocaleString()} chips`}
              </p>
            </div>

            {/* Decision Rating */}
            <div className="club-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '决策评分' : 'Decision Rating'}
              </p>
              <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F5EFE6] tabular-nums">
                {report.avgDecisionAccuracy !== null ? `${report.avgDecisionAccuracy}%` : '--'}
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {report.gradedDecisionsCount > 0
                  ? isZh
                    ? `基于 ${report.gradedDecisionsCount} 个关键回合`
                    : `Across ${report.gradedDecisionsCount} key spots`
                  : isZh
                    ? '继续对局以生成评分'
                    : 'Play more hands to rate'}
              </p>
            </div>

            {/* Playing Style */}
            <div className="club-panel rounded-2xl p-4 sm:p-5 space-y-1.5">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '打法风格' : 'Playing Style'}
              </p>
              {report.style ? (
                <>
                  <p
                    data-testid="mygame-style-badge"
                    className="font-display text-lg sm:text-xl font-bold text-[#D9B36C] leading-tight"
                  >
                    {isZh ? report.style.titleZh : report.style.titleEn}
                  </p>
                  <p className="text-xs text-[#DDD3C6] leading-snug">
                    {isZh ? report.style.taglineZh : report.style.taglineEn}
                  </p>
                </>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-sm font-bold text-[#F5EFE6]">
                    {isZh
                      ? `再打 ${report.handsUntilStyleUnlock} 手解锁`
                      : `${report.handsUntilStyleUnlock} more to unlock`}
                  </p>
                  <div className="h-2 rounded-full bg-[#1F1915] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D9B36C]"
                      style={{ width: `${styleProgressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Plain Coaching & Focus Areas */}
          <section aria-labelledby="coaching-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="space-y-0.5">
                <h2 id="coaching-heading" className="font-display text-xl font-bold text-[#F5EFE6]">
                  {isZh ? '大白话教练建议' : 'Plain Coaching Takeaways'}
                </h2>
                <p className="text-xs sm:text-sm text-[#B8ABA0]">
                  {isZh
                    ? '基于平滑统计与最小样本门槛，只呈现有把握的习惯提醒与亮点。'
                    : 'Smoothed for sample size so you only see grounded strengths and habits worth tuning.'}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#B8ABA0] tabular-nums">
                {isZh
                  ? `已解开 ${profile.solvedPuzzleIds.length} 道谜题 · ${profile.cupsWon} 座冠军杯`
                  : `${profile.solvedPuzzleIds.length} puzzles solved · ${profile.cupsWon} cups won`}
              </span>
            </div>

            {report.totalHands < PREFLOP_MIN_SAMPLE ? (
              <div
                data-testid="mygame-coaching-warmup"
                className="club-panel rounded-2xl p-5 sm:p-6 border-l-4 border-l-[#D9B36C] flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-[#D9B36C]">
                    <Flame className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isZh
                        ? `样本积累中 (${report.totalHands} / ${PREFLOP_MIN_SAMPLE} 手)`
                        : `Warming up (${report.totalHands} / ${PREFLOP_MIN_SAMPLE} hands)`}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#F5EFE6]">
                    {isZh
                      ? `再打 ${report.handsUntilCoachingUnlock} 手牌，开启你的个人习惯诊断`
                      : `Play ${report.handsUntilCoachingUnlock} more hands to unlock personal coaching`}
                  </h3>
                  <p className="text-sm text-[#DDD3C6] leading-relaxed">
                    {isZh
                      ? '扑克有短期运气波动，所以我们至少收集 12 手牌后才给出习惯建议。现在你已经可以查看下方每手牌的详细回放。'
                      : 'Short-term card luck swings wildly in poker, so TurnRiver waits for 12 hands before calling out patterns. Meanwhile, you can inspect any hand below.'}
                  </p>
                  <div className="h-2 max-w-sm rounded-full bg-[#1F1915] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#D9B36C] transition-all"
                      style={{ width: `${coachingProgressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlaySolo({ preset: 'welcome_6max' })}
                    className="min-h-[44px] px-5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-bold text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>{isZh ? '继续打牌' : 'Back to Table'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPuzzle()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/28 text-[#F5EFE6] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    {isZh ? '刷几道小谜题' : 'Play Puzzles'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.insights.map((insight) => (
                  <InsightCard
                    key={insight.id}
                    insight={insight}
                    isZh={isZh}
                    onAction={handleInsightAction}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Optional Detailed Stats Section */}
          {showDetailedStats && (
            <section
              data-testid="mygame-detailed-stats"
              aria-labelledby="detailed-stats-heading"
              className="space-y-6"
            >
              <div className="club-panel rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <h2 id="detailed-stats-heading" className="font-display text-xl font-bold text-[#F5EFE6]">
                    {isZh ? '平滑习惯指标' : 'Smoothed Playing Numbers'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#B8ABA0]">
                    {isZh
                      ? '每项指标都会根据你打的桌型人数自动调整参考区间，并在样本较少时向稳健均值平滑。'
                      : 'Target zones adjust automatically for the table sizes you played, and small samples are smoothly stabilized.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {report.metrics.map((metric) => (
                    <MetricCard key={metric.id} metric={metric} isZh={isZh} />
                  ))}
                </div>
              </div>

              {/* By Position Responsive Table (Modern Web Guidance responsive-table pattern) */}
              <div className="club-panel rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="space-y-0.5">
                  <h3 id="position-table-caption" className="font-display text-lg font-bold text-[#F5EFE6]">
                    {isZh ? '按座位表现一览' : 'Results by Seat Position'}
                  </h3>
                  <p className="text-xs text-[#B8ABA0]">
                    {isZh
                      ? '后位（庄位、关煞位）通常更容易盈利，盲注位因强制下注天然更难守住。'
                      : 'Late seats (Button, Cutoff) usually earn the most; blinds start at a natural disadvantage.'}
                  </p>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="position-table-caption"
                  className="mygame-table-wrapper rounded-xl border border-[#D9B36C]/20 bg-[#110D0B]"
                >
                  <table
                    className="mygame-responsive-table w-full text-left border-collapse text-sm"
                    style={
                      {
                        '--col-1': `"${isZh ? '座位' : 'Seat'}"`,
                        '--col-2': `"${isZh ? '手数' : 'Hands'}"`,
                        '--col-3': `"${isZh ? '入池率' : 'Entered'}"`,
                        '--col-4': `"${isZh ? '加注率' : 'Raised'}"`,
                        '--col-5': `"${isZh ? '净盈亏' : 'Net BB'}"`,
                        '--col-6': `"${isZh ? '每百手' : 'BB/100'}"`,
                      } as React.CSSProperties
                    }
                  >
                    <caption className="sr-only">
                      {isZh ? '按牌桌座位统计的战绩明细' : 'Poker results broken down by table position'}
                    </caption>
                    <thead>
                      <tr className="border-b border-[#D9B36C]/20 bg-[#1F1915] text-xs font-bold text-[#B8ABA0]">
                        <th scope="col" className="py-3 px-4">
                          {isZh ? '座位' : 'Seat'}
                        </th>
                        <th scope="col" className="py-3 px-3 text-right">
                          {isZh ? '手数' : 'Hands'}
                        </th>
                        <th scope="col" className="py-3 px-3 text-right">
                          {isZh ? '入池率' : 'Entered'}
                        </th>
                        <th scope="col" className="py-3 px-3 text-right">
                          {isZh ? '加注率' : 'Raised'}
                        </th>
                        <th scope="col" className="py-3 px-3 text-right">
                          {isZh ? '净盈亏' : 'Net BB'}
                        </th>
                        <th scope="col" className="py-3 px-4 text-right">
                          BB/100
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9B36C]/12">
                      {report.byPosition.map((row) => (
                        <tr key={row.position} className="hover:bg-[#D9B36C]/[0.04]">
                          <th scope="row" className="py-3 px-4 font-bold text-[#F5EFE6] whitespace-nowrap">
                            {isZh ? POSITION_LABELS[row.position].zh : POSITION_LABELS[row.position].en}
                          </th>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#DDD3C6]">
                            {row.hands}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#DDD3C6]">
                            {row.entryPct !== null ? `${row.entryPct}%` : '--'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#DDD3C6]">
                            {row.raisePct !== null ? `${row.raisePct}%` : '--'}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${
                              row.netBb > 0
                                ? 'text-emerald-300'
                                : row.netBb < 0
                                  ? 'text-rose-300'
                                  : 'text-[#B8ABA0]'
                            }`}
                          >
                            {row.hands > 0 ? formatSignedBb(row.netBb) : '--'}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                              row.bbPer100 !== null && row.bbPer100 > 0
                                ? 'text-emerald-300'
                                : row.bbPer100 !== null && row.bbPer100 < 0
                                  ? 'text-rose-300'
                                  : 'text-[#B8ABA0]'
                            }`}
                          >
                            {row.bbPer100 !== null
                              ? `${row.bbPer100 > 0 ? '+' : ''}${row.bbPer100.toFixed(1)}`
                              : '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* By Bot Difficulty Tier */}
              <div className="club-panel rounded-2xl p-5 sm:p-6 space-y-3">
                <h3 className="font-display text-lg font-bold text-[#F5EFE6]">
                  {isZh ? '各难度战绩对照' : 'Results by Bot Tier'}
                </h3>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {report.byDifficulty.map((row) => (
                    <div
                      key={row.difficulty}
                      className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#F5EFE6] whitespace-nowrap">
                          {isZh
                            ? DIFFICULTY_LABELS[row.difficulty].zh
                            : DIFFICULTY_LABELS[row.difficulty].en}
                        </span>
                        <span className="font-mono text-xs text-[#B8ABA0] tabular-nums whitespace-nowrap">
                          {row.hands} {isZh ? '手' : 'hands'}
                        </span>
                      </div>
                      <p
                        className={`font-mono text-lg font-extrabold tabular-nums ${
                          row.hands === 0
                            ? 'text-[#B8ABA0]'
                            : row.netBb >= 0
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                        }`}
                      >
                        {row.hands > 0 ? formatSignedBb(row.netBb) : '--'}
                      </p>
                      <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                        {row.hands > 0
                          ? isZh
                            ? `赢 ${row.wins} 手 (${Math.round((row.wins / row.hands) * 100)}%)`
                            : `${row.wins} won (${Math.round((row.wins / row.hands) * 100)}%)`
                          : isZh
                            ? '暂未挑战该难度'
                            : 'Not played yet'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Results Trend Curve */}
          <TrendCurveCard points={report.trendPoints} isZh={isZh} />

          {/* Recent Hands Notebook */}
          <section aria-labelledby="recent-hands-heading" className="club-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 id="recent-hands-heading" className="font-display text-xl font-bold text-[#F5EFE6]">
                  {isZh ? '近期牌局记录' : 'Recent Hands'}
                </h2>
                <p className="text-xs text-[#B8ABA0]">
                  {isZh
                    ? '点击任意一手牌，展开完整行动回放与关键回合点评。'
                    : 'Tap any hand to inspect the full street-by-street replay and key decisions.'}
                </p>
              </div>

              <div
                role="group"
                aria-label={isZh ? '筛选近期牌局' : 'Filter recent hands'}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full"
              >
                {(
                  [
                    { id: 'recent', en: 'Recent', zh: '最近' },
                    { id: 'wins', en: 'Wins', zh: '赢池' },
                    { id: 'big_pots', en: 'Big Pots', zh: '大底池' },
                    { id: 'review', en: 'Review Spots', zh: '重点复盘' },
                  ] as const
                ).map((tab) => {
                  const active = handListFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setHandListFilter(tab.id);
                        setVisibleCount(15);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#D9B36C] text-[#14100C]'
                          : 'bg-[#110D0B] text-[#B8ABA0] border border-[#D9B36C]/18 hover:text-[#F5EFE6] hover:border-[#D9B36C]/40'
                      }`}
                    >
                      {isZh ? tab.zh : tab.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRecentHands.length === 0 ? (
              <p className="text-sm text-[#B8ABA0] py-6 text-center">
                {isZh ? '这个分类下还没有符合条件的牌局。' : 'No hands match this filter yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredRecentHands.slice(0, visibleCount).map((hand) => {
                  const expanded = expandedHandId === hand.id;
                  const preset = PLAY_PRESET_BY_ID[hand.presetId];
                  const venue = VENUE_BY_ID[hand.venueId];
                  const handRankLabel =
                    hand.heroHandCategory !== undefined
                      ? formatHandCategoryPlain(hand.heroHandCategory, locale)
                      : hand.uncontested
                        ? isZh
                          ? '无人跟注'
                          : 'Uncontested'
                        : isZh
                          ? '翻前结束'
                          : 'Preflop';
                  const gradedAudits = hand.audits.filter((a) => !a.ungraded);

                  return (
                    <div
                      key={hand.id}
                      data-testid={`archived-hand-${hand.id}`}
                      className="rounded-xl border border-[#D9B36C]/18 bg-[#110D0B] overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedHandId(expanded ? null : hand.id)}
                        className="w-full text-left px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#1F1915]/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Hero Hole Cards */}
                          <div className="flex items-center gap-1 shrink-0">
                            {hand.heroCards ? (
                              hand.heroCards.map((c, idx) => (
                                <PokerCard
                                  key={`${hand.id}-h-${idx}`}
                                  card={c}
                                  fourColor={profile.fourColorDeck}
                                  size="xs"
                                />
                              ))
                            ) : (
                              <span className="font-mono text-xs text-[#B8ABA0] px-2">--</span>
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#1F1915] border border-[#D9B36C]/30 text-[#E7C787]">
                                {hand.heroPosition}
                              </span>
                              <span className="text-xs font-semibold text-[#F5EFE6] truncate">
                                {handRankLabel}
                              </span>
                              <span className="text-xs text-[#B8ABA0]">
                                · {isZh ? DIFFICULTY_LABELS[hand.botDifficulty].zh : DIFFICULTY_LABELS[hand.botDifficulty].en}
                              </span>
                              {hand.source === 'friends' && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0E4D3A]/45 border border-[#2EB886]/45 text-emerald-200 whitespace-nowrap">
                                  {isZh ? '好友局' : 'Friends'}
                                </span>
                              )}
                              {hand.matchKind && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#D9B36C]/15 border border-[#D9B36C]/40 text-[#E7C787] whitespace-nowrap">
                                  {hand.matchKind === 'hu_freezeout'
                                    ? isZh
                                      ? '淘汰赛'
                                      : 'Freezeout'
                                    : isZh
                                      ? '定级赛'
                                      : 'Rated'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#B8ABA0] truncate">
                              {isZh ? venue.nameZh : venue.nameEn} ·{' '}
                              {hand.source === 'friends'
                                ? isZh
                                  ? '好友私局'
                                  : 'Private Table'
                                : isZh
                                  ? preset.titleZh
                                  : preset.titleEn}{' '}
                              · {isZh ? `底池 ${hand.potBb.toFixed(1)} BB` : `Pot ${hand.potBb.toFixed(1)} BB`}
                            </p>
                          </div>
                        </div>

                        {/* Compact Board preview on wider screens + Result */}
                        <div className="flex items-center gap-3 ml-auto shrink-0">
                          {hand.board.length > 0 && (
                            <div className="hidden md:flex items-center gap-1">
                              {hand.board.map((c, idx) => (
                                <PokerCard
                                  key={`${hand.id}-b-${idx}`}
                                  card={c}
                                  fourColor={profile.fourColorDeck}
                                  size="xs"
                                />
                              ))}
                            </div>
                          )}

                          <div className="text-right font-mono tabular-nums">
                            <p
                              className={`text-sm sm:text-base font-extrabold ${
                                hand.deltaBb > 0
                                  ? 'text-emerald-300'
                                  : hand.deltaBb < 0
                                    ? 'text-rose-300'
                                    : 'text-[#DDD3C6]'
                              }`}
                            >
                              {formatSignedBb(hand.deltaBb)}
                            </p>
                            <p className="text-[11px] text-[#B8ABA0]">
                              {isZh ? `第 ${hand.handNumber} 手` : `Hand #${hand.handNumber}`}
                            </p>
                          </div>

                          {expanded ? (
                            <ChevronUp className="w-4 h-4 text-[#B8ABA0]" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#B8ABA0]" aria-hidden="true" />
                          )}
                        </div>
                      </button>

                      {/* Expanded Hand Inspector */}
                      {expanded && (
                        <div className="border-t border-[#D9B36C]/18 bg-[#0D0B0A] px-4 py-4 space-y-4">
                          {hand.board.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-bold text-[#B8ABA0]">
                                {isZh ? '桌面公共牌' : 'Shared Board'}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {hand.board.map((c, idx) => (
                                  <PokerCard
                                    key={`${hand.id}-exp-b-${idx}`}
                                    card={c}
                                    fourColor={profile.fourColorDeck}
                                    size="xs"
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          {gradedAudits.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-xs font-bold text-[#D9B36C]">
                                {isZh ? '关键回合复盘' : 'Key Decision Review'}
                              </p>
                              <div className="space-y-1.5">
                                {gradedAudits.map((a, idx) => (
                                  <div
                                    key={idx}
                                    className="rounded-lg bg-[#161210] border border-[#D9B36C]/18 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <span className="font-semibold text-[#F5EFE6]">
                                      {isZh ? STREET_LABELS[a.street].zh : STREET_LABELS[a.street].en} ·{' '}
                                      {isZh ? `你的选择：${a.chosenAction}` : `You chose ${a.chosenAction}`}
                                    </span>
                                    <span className="text-[#B8ABA0]">
                                      {isZh ? `推荐：${a.recommendedAction}` : `Suggested: ${a.recommendedAction}`} ·{' '}
                                      <strong className="font-mono text-[#E7C787] tabular-nums">{a.accuracyScore}%</strong>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {hand.actionLog.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-xs font-bold text-[#B8ABA0]">
                                {isZh ? '行动时间线' : 'Action Timeline'}
                              </p>
                              <ol className="space-y-1 text-xs text-[#DDD3C6]">
                                {hand.actionLog.map((entry, idx) => (
                                  <li key={idx} className="flex items-baseline gap-2">
                                    <span className="font-mono text-[11px] font-bold text-[#B8ABA0] w-14 whitespace-nowrap shrink-0">
                                      {isZh
                                        ? STREET_LABELS[entry.street].zh
                                        : STREET_LABELS[entry.street].en}
                                    </span>
                                    <span
                                      className={
                                        entry.isHero ? 'font-bold text-[#E7C787]' : 'text-[#F5EFE6]'
                                      }
                                    >
                                      {entry.seatName} ({entry.position})
                                    </span>
                                    <span className="text-[#B8ABA0]">{entry.text}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredRecentHands.length > visibleCount && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 20)}
                    className="w-full min-h-[42px] rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-xs sm:text-sm font-bold text-[#F5EFE6] transition-colors cursor-pointer"
                  >
                    {isZh
                      ? `加载更多（剩余 ${filteredRecentHands.length - visibleCount} 手）`
                      : `Show more (${filteredRecentHands.length - visibleCount} remaining)`}
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Rated Matches & Freezeout Ledger */}
      {profile.matchHistory.length > 0 && (
        <section
          data-testid="mygame-match-ledger"
          aria-labelledby="match-ledger-heading"
          className="club-panel rounded-2xl p-5 sm:p-6 space-y-4 border-t-2 border-t-[#D9B36C]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9B36C]">
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '大师级赛果档案' : 'Stakes & Match Ledger'}</span>
              </div>
              <h2 id="match-ledger-heading" className="font-display text-xl font-bold text-[#F5EFE6]">
                {isZh ? '定级挑战与 1v1 淘汰赛战绩' : 'Rated Challenges & Freezeout Duels'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onPlaySolo({ preset: 'hu_freezeout' })}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? '1v1 淘汰赛' : '1v1 Freezeout'}</span>
              </button>
              <button
                type="button"
                onClick={() => onPlaySolo({ preset: 'rated_cash_50' })}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/28 text-[#F5EFE6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5 text-[#2EB886]" aria-hidden="true" />
                <span>{isZh ? '50 手定级赛' : '50-Hand Rated'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '1v1 淘汰赛战绩' : '1v1 Freezeout Record'}
              </p>
              <p
                data-testid="mygame-freezeout-record"
                className="font-mono text-xl font-extrabold text-[#F5EFE6] tabular-nums"
              >
                {matchLedger.freezeoutWins}W – {matchLedger.freezeoutLosses}L
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {isZh
                  ? `大师胜场 ${matchLedger.freezeoutExpertWins} · 最长连胜 ${matchLedger.freezeoutWinStreak}`
                  : `${matchLedger.freezeoutExpertWins} vs Expert · Best streak ${matchLedger.freezeoutWinStreak}`}
              </p>
            </div>

            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '定级挑战总盈亏' : 'Rated Cash Overall'}
              </p>
              <p
                data-testid="mygame-rated-overall"
                className={`font-mono text-xl font-extrabold tabular-nums ${
                  matchLedger.ratedNetBbTotal > 0
                    ? 'text-emerald-300'
                    : matchLedger.ratedNetBbTotal < 0
                      ? 'text-rose-300'
                      : 'text-[#F5EFE6]'
                }`}
              >
                {matchLedger.ratedCompleted > 0
                  ? formatSignedBb(matchLedger.ratedNetBbTotal)
                  : '--'}
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {matchLedger.ratedAvgBbPer100 !== null
                  ? `${matchLedger.ratedAvgBbPer100 > 0 ? '+' : ''}${matchLedger.ratedAvgBbPer100.toFixed(1)} BB/100 (${matchLedger.ratedHandsTotal} ${isZh ? '手' : 'hands'})`
                  : isZh
                    ? '暂未完成定级赛'
                    : 'No rated sessions yet'}
              </p>
            </div>

            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-[#B8ABA0]">
                {isZh ? '单场最佳 BB/100' : 'Best Rated Pace'}
              </p>
              <p className="font-mono text-xl font-extrabold text-[#E7C787] tabular-nums">
                {matchLedger.bestRatedBbPer100 !== null
                  ? `${matchLedger.bestRatedBbPer100 > 0 ? '+' : ''}${matchLedger.bestRatedBbPer100.toFixed(1)}`
                  : '--'}
              </p>
              <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                {isZh
                  ? `共完赛 ${matchLedger.ratedCompleted} 场定级赛`
                  : `${matchLedger.ratedCompleted} rated ${matchLedger.ratedCompleted === 1 ? 'run' : 'runs'} completed`}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {profile.matchHistory.slice(0, 10).map((m) => {
              const kindLabel =
                m.kind === 'hu_freezeout'
                  ? isZh
                    ? '1v1 淘汰赛'
                    : '1v1 Freezeout'
                  : m.kind === 'rated_cash_100'
                    ? isZh
                      ? '100 手定级赛'
                      : '100-Hand Rated'
                    : isZh
                      ? '50 手定级赛'
                      : '50-Hand Rated';
              return (
                <div
                  key={m.id}
                  data-testid={`match-ledger-row-${m.id}`}
                  className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 border ${
                        m.won
                          ? 'bg-[#0E4D3A]/40 border-[#2EB886]/45 text-emerald-300'
                          : 'bg-[#D94254]/14 border-[#D94254]/40 text-rose-300'
                      }`}
                    >
                      {m.kind === 'hu_freezeout' ? (
                        m.won ? (
                          <Trophy className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Swords className="w-4 h-4" aria-hidden="true" />
                        )
                      ) : (
                        <Flame className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#F5EFE6] whitespace-nowrap">
                          {kindLabel}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#1F1915] border border-[#D9B36C]/28 text-[#E7C787] whitespace-nowrap">
                          {isZh
                            ? DIFFICULTY_LABELS[m.botDifficulty].zh
                            : DIFFICULTY_LABELS[m.botDifficulty].en}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                            m.won
                              ? 'bg-[#0E4D3A]/45 border-[#2EB886]/35 text-emerald-200'
                              : 'bg-[#1F1915] border-[#D9B36C]/18 text-[#DDD3C6]'
                          }`}
                        >
                          {m.kind === 'hu_freezeout'
                            ? m.won
                              ? isZh
                                ? '夺冠'
                                : 'Won'
                              : isZh
                                ? '惜败'
                                : 'Lost'
                            : m.won
                              ? isZh
                                ? '盈利'
                                : 'Winning'
                              : isZh
                                ? '完赛'
                                : 'Finished'}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                        {m.dateKey} · {m.handsPlayed} {isZh ? '手' : 'hands'} ·{' '}
                        {isZh
                          ? `赢 ${m.handsWon} 手`
                          : `${m.handsWon} won`}
                        {m.avgDecisionAccuracy !== null
                          ? ` · ${isZh ? '评分' : 'Rating'} ${m.avgDecisionAccuracy}%`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums ml-auto shrink-0">
                    <p
                      className={`text-sm sm:text-base font-extrabold ${
                        m.netBb > 0
                          ? 'text-emerald-300'
                          : m.netBb < 0
                            ? 'text-rose-300'
                            : 'text-[#DDD3C6]'
                      }`}
                    >
                      {formatSignedBb(m.netBb)}
                    </p>
                    <p className="text-xs text-[#B8ABA0]">
                      {m.bbPer100 > 0 ? '+' : ''}
                      {m.bbPer100.toFixed(1)} BB/100
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Optional Cross-Device Cloud Sync Panel */}
      {cloud && onOpenAccountDialog && (
        <CloudSyncPanel
          cloud={cloud}
          localHandsCount={hands.length}
          onOpenAccountDialog={onOpenAccountDialog}
        />
      )}

      {/* Collapsible Local Backup & Storage Controls (<details> per Modern Web Guidance) */}
      <details
        data-testid="mygame-backup-panel"
        className="club-panel rounded-2xl overflow-hidden group"
      >
        <summary className="px-5 py-4 flex items-center justify-between gap-3 cursor-pointer list-none select-none font-bold text-sm sm:text-base text-[#F5EFE6] hover:bg-[#1F1915]/60 transition-colors">
          <span className="inline-flex items-center gap-2.5">
            <Download className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
            <span>{isZh ? '本地数据备份与迁移' : 'Local Backup & Transfer'}</span>
          </span>
          <span className="font-mono text-xs font-medium text-[#B8ABA0] tabular-nums">
            {isZh ? `已保存 ${hands.length} 手牌` : `${hands.length} hands stored`}
          </span>
        </summary>

        <div className="border-t border-[#D9B36C]/18 p-5 space-y-4 bg-[#110D0B]">
          <p className="text-xs sm:text-sm text-[#B8ABA0] leading-relaxed">
            {isZh
              ? '你的筹码、谜题奖章与所有牌局记录均保存在本机浏览器中。换设备或清理浏览器前，可一键导出 JSON 备份文件或复制备份码。'
              : 'Your bankroll, puzzle medals, and hand archive live privately on this device. Export a JSON backup file or backup code anytime to move devices safely.'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="mygame-export-json"
              onClick={handleDownloadBackup}
              className="min-h-[42px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/35 text-sm font-bold text-[#F5EFE6] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              <span>{isZh ? '下载备份 (.json)' : 'Download Backup (.json)'}</span>
            </button>

            <button
              type="button"
              data-testid="mygame-copy-code"
              onClick={handleCopyBackupCode}
              className="min-h-[42px] px-4 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              <span>{isZh ? '复制备份码' : 'Copy Backup Code'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleFileImport}
              aria-label={isZh ? '选择备份文件导入' : 'Choose backup JSON file to restore'}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#2EB886]" aria-hidden="true" />
              <span>{isZh ? '从文件恢复' : 'Restore from File'}</span>
            </button>

            {hands.length > 0 && !confirmClearArmed && (
              <button
                type="button"
                data-testid="mygame-clear-btn"
                onClick={() => setConfirmClearArmed(true)}
                className="min-h-[42px] px-4 rounded-xl bg-[#D94254]/14 hover:bg-[#D94254]/24 border border-[#D94254]/40 text-sm font-semibold text-rose-200 inline-flex items-center gap-2 transition-colors cursor-pointer ml-auto"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '清空牌局记录' : 'Clear Hand Archive'}</span>
              </button>
            )}

            {confirmClearArmed && (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  data-testid="mygame-clear-confirm"
                  onClick={handleConfirmClearArchive}
                  className="min-h-[42px] px-4 rounded-xl bg-[#B82E40] hover:bg-[#C9374A] text-sm font-bold text-[#F5EFE6] transition-colors cursor-pointer"
                >
                  {isZh ? '确认清空' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearArmed(false)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/22 text-sm font-semibold text-[#DDD3C6] transition-colors cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
              </div>
            )}
          </div>

          {/* Paste backup code / JSON */}
          <div className="space-y-2 pt-1">
            <label htmlFor="mygame-restore-textarea" className="block text-xs font-semibold text-[#DDD3C6]">
              {isZh ? '或粘贴备份码（TR1 / TR2）或 JSON 内容：' : 'Or paste a backup code (TR1 / TR2) or JSON:'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                id="mygame-restore-textarea"
                data-testid="mygame-restore-input"
                rows={2}
                value={restoreText}
                onChange={(e) => setRestoreText(e.target.value)}
                placeholder={isZh ? '在此粘贴 TR2:... 备份码' : 'Paste TR2:... backup code or JSON here'}
                className="flex-1 rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/22 px-3 py-2 font-mono text-xs text-[#F5EFE6] placeholder:text-[#8F8277] focus:border-[#D9B36C] focus:outline-none"
              />
              <button
                type="button"
                data-testid="mygame-restore-btn"
                disabled={!restoreText.trim()}
                onClick={() => void runRestore(restoreText)}
                className="min-h-[44px] px-5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] disabled:opacity-45 disabled:cursor-not-allowed text-[#14100C] text-sm font-bold shrink-0 transition-colors cursor-pointer"
              >
                {isZh ? '立即恢复' : 'Restore'}
              </button>
            </div>
          </div>

          {backupNotice && (
            <p
              role="status"
              aria-live="polite"
              data-testid="mygame-backup-notice"
              className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                backupNotice.tone === 'ok'
                  ? 'bg-[#0E4D3A]/40 border-[#2EB886]/45 text-emerald-200'
                  : 'bg-[#D94254]/16 border-[#D94254]/45 text-rose-200'
              }`}
            >
              {backupNotice.text}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
