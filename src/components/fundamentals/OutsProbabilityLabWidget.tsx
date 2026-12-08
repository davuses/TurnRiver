import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Cpu, Eye, EyeOff, Grid3X3, Sparkles, X } from 'lucide-react';
import {
  RANK_CHARS,
  SUIT_CHARS,
  SUIT_SYMBOLS,
  analyzeNextCardOuts,
  cardAccessibleName,
  cardCodeToCard,
  computeDrawOdds,
  encodeCard,
  parseCardCodes,
  type CardCode,
  type EquityResult,
} from '../../domain';
import { EquityWorkerClient, StaleJobError } from '../../workers/equityClient';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface OutsLabPreset {
  id: string;
  titleEn: string;
  titleZh: string;
  hero: [string, string];
  villain?: [string, string];
  board: string[];
  noteEn: string;
  noteZh: string;
}

const PRESETS: readonly OutsLabPreset[] = [
  {
    id: 'dirty_oesd',
    titleEn: 'Dirty Outs: 9♦8♦ vs A♠7♠ (Flop)',
    titleZh: '脏补牌：9♦8♦ 对 A♠7♠（翻牌）',
    hero: ['9d', '8d'],
    villain: ['As', '7s'],
    board: ['7c', '6s', '2s'],
    noteEn: '5♠ and T♠ complete Hero’s straight but give Villain the Ace-high flush!',
    noteZh: '5♠ 和 T♠ 虽然让 Hero 成顺子，却同时帮对手做成 A 高同花！',
  },
  {
    id: 'flush_draw_flop',
    titleEn: 'Flush Draw (Unknown Villain, U=47)',
    titleZh: '同花听牌（未知对手，U=47）',
    hero: ['Ah', 'Kh'],
    board: ['9h', '4h', '2c'],
    noteEn: 'Hero+Flop only → U = 47 unseen cards. Compare 1-card vs. 2-card all-in odds.',
    noteZh: '仅知己方手牌+翻牌 → 未知牌 U = 47。对比单张与双张全下概率。',
  },
  {
    id: 'ak_vs_qq_turn',
    titleEn: '15 Clean Outs on Turn: A♥K♥ vs Q♠Q♦',
    titleZh: '转牌 15 张干净补牌：A♥K♥ 对 Q♠Q♦',
    hero: ['Ah', 'Kh'],
    villain: ['Qs', 'Qd'],
    board: ['9h', '4h', '2c', '6d'],
    noteEn: 'Known Villain on Turn → U = 44 unseen cards. Exact equity = 15/44 = 34.09%.',
    noteZh: '转牌已知对手手牌 → U = 44 张未知牌，精确胜率 15/44 = 34.09%。',
  },
];

const SUIT_BADGE_CLASSES = [
  'text-slate-100', // s
  'text-rose-400',  // h
  'text-sky-400',   // d
  'text-emerald-400', // c
];

interface OutsProbabilityLabWidgetProps {
  initialPresetId?: string;
  fourColor?: boolean;
}

export function OutsProbabilityLabWidget({
  initialPresetId,
  fourColor = true,
}: OutsProbabilityLabWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const initial = PRESETS.find((p) => p.id === initialPresetId) ?? PRESETS[0];
  const [presetId, setPresetId] = useState(initial.id);
  const [tappedCards, setTappedCards] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [showTwoCard, setShowTwoCard] = useState(true);
  const [equityResult, setEquityResult] = useState<EquityResult | null>(null);
  const [equityLoading, setEquityLoading] = useState(false);

  const workerClientRef = useRef<EquityWorkerClient | null>(null);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  const heroCodes = useMemo(
    () => parseCardCodes(preset.hero) as [CardCode, CardCode],
    [preset.hero]
  );
  const villainCodes = useMemo(
    () => (preset.villain ? (parseCardCodes(preset.villain) as [CardCode, CardCode]) : undefined),
    [preset.villain]
  );
  const boardCodes = useMemo(() => parseCardCodes(preset.board), [preset.board]);

  const analysis = useMemo(
    () => analyzeNextCardOuts(heroCodes, boardCodes, villainCodes),
    [heroCodes, boardCodes, villainCodes]
  );

  const cardInfoByCode = useMemo(() => {
    const map = new Map<CardCode, (typeof analysis.cards)[number]>();
    for (const entry of analysis.cards) map.set(entry.card, entry);
    return map;
  }, [analysis]);

  const drawOdds = useMemo(
    () => computeDrawOdds(analysis.cleanOuts.length, analysis.unseenCount),
    [analysis.cleanOuts.length, analysis.unseenCount]
  );

  // Dispatch exact / MC equity via Web Worker (with monotonic jobId cancellation)
  useEffect(() => {
    if (!villainCodes) {
      setEquityResult(null);
      return;
    }
    if (!workerClientRef.current) {
      workerClientRef.current = new EquityWorkerClient();
    }
    const ac = new AbortController();
    setEquityLoading(true);
    workerClientRef.current
      .computeLatest(
        {
          players: [
            { id: 'Hero', kind: 'hand', cards: heroCodes },
            { id: 'Villain', kind: 'hand', cards: villainCodes },
          ],
          board: boardCodes,
          seed: `outs-lab-${preset.id}`,
        },
        ac.signal
      )
      .then((res) => {
        setEquityResult(res);
        setEquityLoading(false);
      })
      .catch((err) => {
        if (!(err instanceof StaleJobError)) {
          setEquityLoading(false);
        }
      });

    return () => {
      ac.abort();
    };
  }, [heroCodes, villainCodes, boardCodes, preset.id]);

  useEffect(() => {
    return () => {
      workerClientRef.current?.dispose();
    };
  }, []);

  const toggleTap = (code: CardCode) => {
    const info = cardInfoByCode.get(code);
    if (!info || info.classification === 'dead') return;
    setTappedCards((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const selectPreset = (id: string) => {
    setPresetId(id);
    setTappedCards([]);
    setRevealed(false);
  };

  const tappedCleanCount = tappedCards.filter((c) => analysis.cleanOuts.includes(c)).length;
  const tappedDirtyCount = tappedCards.filter((c) => analysis.dirtyOuts.includes(c)).length;
  const isFlop = boardCodes.length === 3;

  return (
    <section
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
      aria-label={isZh ? '52 张补牌与概率实验室' : '52-Card Outs & Probability Lab'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Grid3X3 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {isZh ? '交互实验：52 张牌补牌网格与概率实验室' : 'Interactive Lab: 52-Card Outs & Probability Lab'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setRevealed((r) => !r)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
        >
          {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {revealed
            ? isZh
              ? '隐藏 X 光答案'
              : 'Hide X-Ray'
            : isZh
            ? '揭示干净/脏补牌 X 光'
            : 'Reveal Clean/Dirty X-Ray'}
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectPreset(p.id)}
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

      {/* Cards Strip */}
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[#1F2D28] bg-[#111A17] p-3">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-emerald-300">Hero</div>
          <div className="flex gap-1.5">
            {heroCodes.map((c) => (
              <PlayingCard key={c} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-300">
            {isZh ? '公共牌' : 'Board'}
          </div>
          <div className="flex gap-1.5">
            {boardCodes.map((c) => (
              <PlayingCard key={c} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
            ))}
          </div>
        </div>
        {villainCodes && (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-rose-300">Villain</div>
            <div className="flex gap-1.5">
              {villainCodes.map((c) => (
                <PlayingCard key={c} card={cardCodeToCard(c)} fourColor={fourColor} size="sm" />
              ))}
            </div>
          </div>
        )}
        <div className="flex-1 min-w-[200px] text-xs text-slate-300">
          {isZh ? preset.noteZh : preset.noteEn}
        </div>
      </div>

      {/* 52-Card Interactive Grid (4 Suit Rows x 13 Ranks, wraps gracefully on 320px) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {isZh
              ? '点击下方牌面标记你认为的干净补牌，再点击“揭示 X 光”核对：'
              : 'Tap cards you believe are clean outs, then reveal X-Ray to check:'}
          </span>
          <span className="font-mono text-slate-200 tabular-nums">
            {isZh ? '已选' : 'Selected'}: {tappedCards.length}
            {revealed && (
              <>
                {' '}
                · <span className="text-emerald-300">{tappedCleanCount}/{analysis.cleanOuts.length} {isZh ? '干净' : 'clean'}</span>
                {tappedDirtyCount > 0 && (
                  <span className="text-rose-300"> · {tappedDirtyCount} {isZh ? '误选脏牌' : 'dirty'}</span>
                )}
              </>
            )}
          </span>
        </div>

        <div className="space-y-1.5">
          {SUIT_CHARS.map((suit, sIdx) => (
            <div key={suit} className="grid grid-cols-7 sm:grid-cols-13 gap-1">
              {[...RANK_CHARS].reverse().map((rank, revIdx) => {
                const rIdx = 12 - revIdx;
                const code = encodeCard(rIdx, sIdx);
                const info = cardInfoByCode.get(code)!;
                const isDead = info.classification === 'dead';
                const isTapped = tappedCards.includes(code);

                let style = 'bg-[#121C19] border-[#243630] hover:border-slate-400';
                let badge: React.ReactNode = null;

                if (isDead) {
                  style = 'bg-[#090F0D] border-[#18231F] opacity-35 cursor-not-allowed';
                } else if (revealed) {
                  if (info.classification === 'clean_out') {
                    style = 'bg-emerald-500/20 border-emerald-400 text-emerald-200';
                    badge = <Check className="w-3 h-3 text-emerald-300" aria-hidden="true" />;
                  } else if (info.classification === 'dirty_out') {
                    style = 'bg-rose-500/20 border-rose-400 text-rose-200';
                    badge = <X className="w-3 h-3 text-rose-300" aria-hidden="true" />;
                  } else if (info.classification === 'tie_out') {
                    style = 'bg-amber-500/20 border-amber-400 text-amber-200';
                  } else if (isTapped) {
                    style = 'bg-slate-800/80 border-slate-500 text-slate-300';
                  }
                } else if (isTapped) {
                  style = 'bg-sky-500/25 border-sky-400 text-sky-100';
                }

                return (
                  <button
                    key={code}
                    type="button"
                    disabled={isDead}
                    onClick={() => toggleTap(code)}
                    title={revealed ? (isZh ? info.reasonZh : info.reasonEn) : cardAccessibleName(code, locale)}
                    aria-label={`${cardAccessibleName(code, locale)}${
                      revealed ? ` (${info.classification})` : ''
                    }`}
                    aria-pressed={isTapped}
                    className={`min-h-[34px] rounded border flex flex-col items-center justify-center px-1 py-0.5 text-[11px] font-mono font-semibold transition-colors ${style}`}
                  >
                    <span className={isDead ? 'text-slate-600' : SUIT_BADGE_CLASSES[sIdx]}>
                      {rank}
                      {SUIT_SYMBOLS[suit]}
                    </span>
                    {badge}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Exact Probability & Shortcut Comparison + Live Web Worker Equity */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-live="polite">
        <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">
              {isZh ? '精确命中率 vs 二四法则' : 'Exact Hit Odds vs. Rule of 2/4'}
            </span>
            {isFlop && (
              <button
                type="button"
                onClick={() => setShowTwoCard((v) => !v)}
                className="min-h-[30px] px-2.5 py-0.5 rounded border border-[#2A3F38] bg-[#16231F] text-[11px] text-emerald-200"
              >
                {showTwoCard
                  ? isZh
                    ? '当前：双张全下'
                    : 'Mode: 2-Card All-In'
                  : isZh
                  ? '当前：单张转牌'
                  : 'Mode: 1-Card Next'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded bg-[#0A100E] p-2">
              <div className="text-[11px] text-slate-400">
                {isZh ? '未知牌分母 U' : 'Unseen Cards (U)'}
              </div>
              <div className="font-mono font-bold text-white tabular-nums">{analysis.unseenCount}</div>
            </div>
            <div className="rounded bg-[#0A100E] p-2">
              <div className="text-[11px] text-slate-400">
                {isZh ? '干净 / 脏补牌' : 'Clean / Dirty Outs'}
              </div>
              <div className="font-mono font-bold tabular-nums">
                <span className="text-emerald-300">{analysis.cleanOuts.length}</span>
                {' / '}
                <span className="text-rose-300">{analysis.dirtyOuts.length}</span>
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-200 space-y-1 tabular-nums">
            {isFlop && showTwoCard && drawOdds.twoCardProb !== null ? (
              <>
                <div>
                  {isZh ? '精确双张命中率：' : 'Exact 2-Card Hit: '}
                  <strong className="text-emerald-300">{(drawOdds.twoCardProb * 100).toFixed(2)}%</strong>
                </div>
                <div className="text-slate-300">
                  {isZh ? '修正四法则：' : 'Adjusted Rule of 4: '}
                  <strong>{drawOdds.ruleOf4AdjustedPct}%</strong>{' '}
                  <span className="text-slate-400">
                    ({drawOdds.ruleOf4AdjustedErrorPp! >= 0 ? '+' : ''}
                    {drawOdds.ruleOf4AdjustedErrorPp!.toFixed(2)} pp)
                  </span>
                </div>
              </>
            ) : (
              <>
                <div>
                  {isZh ? '精确单张命中率：' : 'Exact Next-Card Hit: '}
                  <strong className="text-emerald-300">
                    {(drawOdds.nextCardProb * 100).toFixed(2)}% ({analysis.cleanOuts.length}/{analysis.unseenCount})
                  </strong>
                </div>
                <div className="text-slate-300">
                  {isZh ? '二法则估算：' : 'Rule of 2: '}
                  <strong>{drawOdds.ruleOf2Pct}%</strong>{' '}
                  <span className="text-slate-400">
                    ({drawOdds.ruleOf2ErrorPp >= 0 ? '+' : ''}
                    {drawOdds.ruleOf2ErrorPp.toFixed(2)} pp)
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Worker-Computed Equity Panel */}
        <div className="rounded-lg border border-[#1F2D28] bg-[#101815] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Cpu className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              {isZh ? '引擎实时底池份额胜率' : 'Live Engine Pot-Share Equity'}
            </span>
            {equityResult && (
              <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-[10px] font-medium text-sky-200">
                {equityResult.method === 'exact'
                  ? isZh
                    ? `精确穷举 (${equityResult.samples})`
                    : `Exact (${equityResult.samples})`
                  : `MC (N=${equityResult.samples})`}
              </span>
            )}
          </div>

          {!villainCodes ? (
            <p className="text-xs text-slate-400">
              {isZh
                ? '当前为“未知对手手牌”模式（U=47），仅计算结构性补牌命中率。切换至已知对手预设可查看精确摊牌胜率。'
                : 'Unknown-villain mode (U=47): showing structural draw hit odds only. Switch to a known-villain preset to inspect exact showdown equity.'}
            </p>
          ) : equityLoading || !equityResult ? (
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
              {isZh ? '计算中...' : 'Computing...'}
            </div>
          ) : (
            <div className="space-y-1.5 text-xs tabular-nums">
              {equityResult.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded bg-[#0A100E] px-2.5 py-1.5"
                >
                  <span className="font-medium text-slate-200">{p.id}</span>
                  <div className="text-right">
                    <span className="font-mono font-bold text-emerald-300">
                      {(p.equity * 100).toFixed(2)}%
                    </span>
                    {p.ci95HalfWidth > 0 && (
                      <span className="text-[11px] text-slate-400 ml-1">
                        ±{(p.ci95HalfWidth * 100).toFixed(2)}%
                      </span>
                    )}
                    <div className="text-[10px] text-slate-400">
                      {isZh ? '净胜' : 'Win'} {(p.winRate * 100).toFixed(1)}% ·{' '}
                      {isZh ? '平局份额' : 'Tie'} {(p.tieShare * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
