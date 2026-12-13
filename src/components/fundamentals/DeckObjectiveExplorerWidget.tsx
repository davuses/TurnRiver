import { useState } from 'react';
import { Eye, EyeOff, Layers, Trophy } from 'lucide-react';
import { cardCodeToCard, parseCardCodes } from '../../domain';
import { PlayingCard } from '../PlayingCard';
import { useLocale } from '../../i18n/LocaleContext';

interface DeckObjectiveExplorerWidgetProps {
  fourColor: boolean;
}

const SUIT_DEMO_CARDS = parseCardCodes(['As', 'Ah', 'Ad', 'Ac']);

export function DeckObjectiveExplorerWidget({ fourColor }: DeckObjectiveExplorerWidgetProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [tab, setTab] = useState<'deck' | 'info' | 'win'>('deck');
  const [winPath, setWinPath] = useState<'fold' | 'showdown'>('fold');

  return (
    <section
      data-testid="deck-objective-explorer"
      aria-label={isZh ? '交互实验：52 张牌与获胜途径探索' : 'Interactive Lab: Deck & Winning Paths Explorer'}
      className="rounded-xl border border-[#243630] bg-[#0B1210] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-white">
            {isZh
              ? '交互实验：52 张牌、公开信息与两种获胜方式'
              : 'Interactive Lab: 52-Card Deck, Visibility & Two Ways to Win'}
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'deck', en: '52-Card Deck', zh: '52 张牌与花色' },
              { id: 'info', en: 'Public vs. Hidden', zh: '公开 vs. 隐藏' },
              { id: 'win', en: 'Two Ways to Win', zh: '两种赢池方式' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#121C19] border-[#243630] text-slate-300 hover:text-white'
              }`}
            >
              {isZh ? item.zh : item.en}
            </button>
          ))}
        </div>
      </div>

      {tab === 'deck' && (
        <div className="rounded-lg bg-[#0E1614] border border-[#1E2E28] p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
            <div className="rounded-lg bg-[#0A100E] border border-[#1F2D28] p-2.5">
              <div className="text-slate-400">{isZh ? '点数种类' : 'Ranks'}</div>
              <div className="text-lg font-bold text-white">13</div>
              <div className="text-[11px] text-slate-400">2 → A</div>
            </div>
            <div className="rounded-lg bg-[#0A100E] border border-[#1F2D28] p-2.5">
              <div className="text-slate-400">{isZh ? '花色数量' : 'Suits'}</div>
              <div className="text-lg font-bold text-emerald-300">4</div>
              <div className="text-[11px] text-slate-400">♠ ♥ ♦ ♣</div>
            </div>
            <div className="rounded-lg bg-[#0A100E] border border-[#1F2D28] p-2.5">
              <div className="text-slate-400">{isZh ? '总牌数' : 'Total Cards'}</div>
              <div className="text-lg font-bold text-[#E5B95C]">52</div>
              <div className="text-[11px] text-slate-400">13 × 4</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {SUIT_DEMO_CARDS.map((code) => (
                <PlayingCard key={code} card={cardCodeToCard(code)} fourColor={fourColor} size="sm" />
              ))}
            </div>
            <p className="text-xs text-slate-200 max-w-[44ch] leading-relaxed">
              {isZh
                ? '四种花色完全平等：黑桃 A 与梅花 A 一样大。如果两人的最佳 5 张牌点数完全相同，即使花色不同也平分底池。'
                : 'All 4 suits have identical value: Ace of Spades equals Ace of Clubs. Identical ranks in different suits always split the pot.'}
            </p>
          </div>
        </div>
      )}

      {tab === 'info' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg bg-[#0E1614] border border-emerald-500/35 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '公开信息（所有人可见）' : 'Public Info (Everyone Sees)'}</span>
            </div>
            <ul className="space-y-1 text-xs text-slate-200 leading-relaxed">
              <li>• {isZh ? '最多 5 张公共牌（翻牌 3 + 转牌 1 + 河牌 1）' : 'Up to 5 community cards (Flop 3 + Turn 1 + River 1)'}</li>
              <li>• {isZh ? '当前底池大小与每位玩家的剩余筹码' : 'Current pot size and every player’s chip stack'}</li>
              <li>• {isZh ? '谁在按钮位，以及已经发生的所有行动' : 'Dealer Button seat and all actions taken so far'}</li>
            </ul>
          </div>
          <div className="rounded-lg bg-[#0E1614] border border-amber-500/35 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '隐藏信息（不可见）' : 'Hidden Info (Unknown)'}</span>
            </div>
            <ul className="space-y-1 text-xs text-slate-200 leading-relaxed">
              <li>• {isZh ? '其他玩家手中的 2 张私人底牌' : 'Opponents’ 2 private hole cards'}</li>
              <li>• {isZh ? '牌堆中尚未发出的下一张公共牌' : 'Undealt cards still in the deck'}</li>
              <li>• {isZh ? '你的 2 张底牌只对你自己可见' : 'Your own 2 hole cards are private to you'}</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'win' && (
        <div className="rounded-lg bg-[#0E1614] border border-[#1E2E28] p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWinPath('fold')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                winPath === 'fold'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#0A100E] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? '途径 1：所有对手弃牌' : 'Path 1: Everyone Else Folds'}
            </button>
            <button
              type="button"
              onClick={() => setWinPath('showdown')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                winPath === 'showdown'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                  : 'bg-[#0A100E] border-[#243630] text-slate-300'
              }`}
            >
              {isZh ? '途径 2：摊牌最强 5 张牌' : 'Path 2: Best 5-Card Hand at Showdown'}
            </button>
          </div>

          <div className="rounded-lg bg-[#0A100E] border border-[#1F2D28] p-3 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
            <Trophy className="w-4 h-4 text-[#E5B95C] shrink-0 mt-0.5" aria-hidden="true" />
            {winPath === 'fold' ? (
              <p>
                {isZh
                  ? '如果其他所有玩家都弃牌，你是最后留在牌局中的人，直接赢走全部底池——不需要亮牌，也不用再发剩余公共牌。'
                  : 'If every other player folds, you are the last player left and win the entire pot immediately — no need to show your cards or deal the remaining board.'}
              </p>
            ) : (
              <p>
                {isZh
                  ? '如果最后下注结束后仍有 2 人及以上留在牌局中，则进入摊牌：每人用自己的 2 张底牌 + 5 张公共牌组合出最强 5 张牌，牌力最高者赢得底池（点数完全相同则平分）。'
                  : 'If 2 or more players remain after the final betting round, hands are revealed at Showdown: each player makes the strongest 5-card hand from their 2 hole cards + 5 community cards (ties split the pot).'}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
