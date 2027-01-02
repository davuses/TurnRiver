import { useMemo } from 'react';
import { Award, HelpCircle, Info } from 'lucide-react';
import type { Card } from '../../poker/types';
import { cardKey, evaluateHand } from '../../poker/evaluator';
import type { BotId, VenueSpec } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import { formatHandCategoryPlain, getLiveHandStrengthLabel } from '../../utils/plainCoach';
import { PokerCard } from '../ui/PokerCard';
import { BotAvatar } from '../ui/BotAvatar';
import type { PotDisplayItem } from './potDisplay';

export interface Table2DSeatView {
  seatIndex: number;
  name: string;
  avatarId: BotId | 'hero' | 'friend';
  accentColor?: string;
  isHero: boolean;
  isDealer: boolean;
  isActiveTurn: boolean;
  isWinner: boolean;
  winnerLabel?: string; // e.g., "WIN +14,100"
  folded: boolean;
  eliminated?: boolean;
  sittingOut?: boolean;
  allIn: boolean;
  stackChips: number;
  streetBetChips: number;
  cards: [Card, Card] | null;
  revealCards: boolean;
  statusTag?: string; // e.g., "Check", "Call 40", "Raise 120", "Folded"
  subtitleTag?: string; // e.g., "Small Blind", "Big Blind"
  position?: string; // e.g., "BTN", "SB", "BB", "UTG", "HJ", "CO"
}

function getPositionBadgeMeta(
  position: string | undefined,
  isZh: boolean
): { short: string; title: string; tone: string } | null {
  switch (position) {
    case 'BTN':
      return {
        short: isZh ? '庄' : 'BTN',
        title: isZh
          ? '庄家位 (BTN)：翻牌后最后行动'
          : 'Button / Dealer (BTN): acts last after the flop',
        tone: 'bg-[#2B2214] text-[#F0D395] border-[#D9B36C]/45',
      };
    case 'SB':
      return {
        short: isZh ? '小盲' : 'SB',
        title: isZh ? '小盲位 (SB)：先下小盲注' : 'Small Blind (SB): posts the small blind',
        tone: 'bg-[#17232A] text-[#B8E6F8] border-[#7DD3FC]/35',
      };
    case 'BB':
      return {
        short: isZh ? '大盲' : 'BB',
        title: isZh ? '大盲位 (BB)：先下大盲注' : 'Big Blind (BB): posts the big blind',
        tone: 'bg-[#0F261E] text-[#6EE7B7] border-[#2EB886]/45',
      };
    case 'UTG':
      return {
        short: isZh ? '枪口' : 'UTG',
        title: isZh
          ? '枪口位 (UTG)：翻牌前第一个行动'
          : 'Under the Gun (UTG): acts first before the flop',
        tone: 'bg-[#231D19] text-[#DDD2C6] border-[#D9B36C]/22',
      };
    case 'HJ':
      return {
        short: isZh ? '劫持' : 'HJ',
        title: isZh ? '劫持位 (HJ)：中后位' : 'Hijack (HJ): middle-late position',
        tone: 'bg-[#231D19] text-[#DDD2C6] border-[#D9B36C]/22',
      };
    case 'CO':
      return {
        short: isZh ? '关煞' : 'CO',
        title: isZh
          ? '关煞位 (CO)：庄家右侧的有利位置'
          : 'Cutoff (CO): late position right of the Button',
        tone: 'bg-[#231D19] text-[#DDD2C6] border-[#D9B36C]/22',
      };
    default:
      return null;
  }
}

export interface Table2DStageProps {
  venue: VenueSpec;
  seats: Table2DSeatView[];
  board: Card[];
  potChips: number;
  potPills?: PotDisplayItem[];
  phase: 'IDLE' | 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN';
  fourColorDeck: boolean;
  winnerBanner?: string | null;
  winnerBannerLines?: string[] | null;
  winningReasonLabel?: string | null;
  handNumber: number;
  fillParent?: boolean;
  topSafeInsetPx?: number;
  onSelectBotSeat?: (seatIndex: number) => void;
  onOpenTerms?: () => void;
}

/**
 * Clean perimeter slot positions for opponent seats (never colliding with floating top header,
 * center pot/board, showdown banner, Hero zone, or each other across 390px–1440px).
 * Coordinates are percentages inside the oval table canvas container.
 */
function getOpponentSlotPositions(opponentCount: number): { left: string; top: string; betPos: 'below' | 'right' | 'left' }[] {
  if (opponentCount <= 1) {
    return [{ left: '50%', top: '0%', betPos: 'below' }];
  }
  if (opponentCount === 2) {
    return [
      { left: '24%', top: '2%', betPos: 'below' },
      { left: '76%', top: '2%', betPos: 'below' },
    ];
  }
  if (opponentCount === 3) {
    return [
      { left: '14%', top: '66%', betPos: 'right' },
      { left: '50%', top: '0%', betPos: 'below' },
      { left: '86%', top: '66%', betPos: 'left' },
    ];
  }
  if (opponentCount === 4) {
    return [
      { left: '14%', top: '66%', betPos: 'right' },
      { left: '25%', top: '0%', betPos: 'below' },
      { left: '75%', top: '0%', betPos: 'below' },
      { left: '86%', top: '66%', betPos: 'left' },
    ];
  }
  // 5 opponents (6-max classic ring) — strictly clear of center pot + board on 390px, 768px, 1280px, and 1440px
  return [
    { left: '14%', top: '66%', betPos: 'right' },
    { left: '15%', top: '0%', betPos: 'below' },
    { left: '50%', top: '0%', betPos: 'below' },
    { left: '85%', top: '0%', betPos: 'below' },
    { left: '86%', top: '66%', betPos: 'left' },
  ];
}

export function Table2DStage({
  venue,
  seats,
  board,
  potChips,
  potPills,
  phase,
  fourColorDeck,
  winnerBanner,
  winnerBannerLines,
  winningReasonLabel: winningReasonLabelProp,
  handNumber,
  fillParent = false,
  topSafeInsetPx,
  onSelectBotSeat,
  onOpenTerms,
}: Table2DStageProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const resolvedTopSafeInsetPx = topSafeInsetPx ?? (fillParent ? 56 : 0);

  const heroSeat = seats.find((s) => s.isHero) ?? seats[0];
  const heroIdx = heroSeat ? seats.indexOf(heroSeat) : 0;

  // Arrange opponents clockwise starting after hero
  const opponents = useMemo(() => {
    const ordered: Table2DSeatView[] = [];
    for (let offset = 1; offset < seats.length; offset++) {
      ordered.push(seats[(heroIdx + offset) % seats.length]);
    }
    return ordered;
  }, [seats, heroIdx]);

  const slots = getOpponentSlotPositions(opponents.length);

  const wonByFold = useMemo(() => {
    if (phase !== 'SHOWDOWN') return false;
    return seats.filter((s) => !s.folded).length <= 1;
  }, [phase, seats]);

  // Highlight exact winning 5 cards at a contested showdown only
  const winningCardKeys = useMemo(() => {
    const keys = new Set<string>();
    if (phase !== 'SHOWDOWN' || wonByFold || board.length < 3) return keys;
    const winners = seats.filter((s) => s.isWinner && s.cards && s.revealCards);
    for (const w of winners) {
      if (!w.cards) continue;
      const evaluated = evaluateHand([...w.cards, ...board]);
      for (const c of evaluated.bestFive) {
        keys.add(cardKey(c));
      }
    }
    return keys;
  }, [phase, wonByFold, board, seats]);

  const winningReasonLabel = useMemo(() => {
    if (phase !== 'SHOWDOWN') return null;
    if (winnerBannerLines && winnerBannerLines.length > 0) return null;
    if (winningReasonLabelProp) return winningReasonLabelProp;
    if (wonByFold) {
      return isZh ? '所有人弃牌' : 'Everyone folded';
    }
    if (board.length < 3) return null;
    const firstWinner = seats.find((s) => s.isWinner && s.cards && s.revealCards);
    if (!firstWinner?.cards) return null;
    const evaluated = evaluateHand([...firstWinner.cards, ...board]);
    return formatHandCategoryPlain(evaluated.category, locale);
  }, [phase, winnerBannerLines, winningReasonLabelProp, wonByFold, board, seats, locale, isZh]);

  const heroHandLabel = useMemo(
    () => (heroSeat ? getLiveHandStrengthLabel(heroSeat.cards, board, locale) : null),
    [heroSeat, board, locale]
  );

  const emptyBoardSlots = Math.max(0, 5 - board.length);

  return (
    <div
      data-testid="table-2d-stage"
      className={
        fillParent
          ? 'relative w-full h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-[#0D0B0A] select-none'
          : 'relative w-full rounded-2xl overflow-hidden border border-[#D9B36C]/22 bg-[#0D0B0A] shadow-[0_24px_64px_rgba(4,3,2,0.72)] select-none'
      }
    >
      {/* Atmospheric Venue Backdrop */}
      {venue.backdropUrl ? (
        <img
          src={venue.backdropUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-40 scale-[1.03] saturate-[0.86] contrast-[1.04] pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 42% at 50% 8%, rgba(217, 179, 108, 0.2) 0%, rgba(120, 30, 54, 0.28) 38%, rgba(22, 18, 16, 0.94) 72%, #0D0B0A 100%), repeating-linear-gradient(90deg, rgba(217, 179, 108, 0.025) 0px, rgba(217, 179, 108, 0.025) 2px, transparent 2px, transparent 56px)',
          }}
        />
      )}

      {/* Warm Obsidian Salon Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 74% 62% at 50% 45%, rgba(13, 11, 10, 0.14) 0%, rgba(13, 11, 10, 0.58) 64%, rgba(13, 11, 10, 0.92) 100%)',
        }}
      />

      {/* Overhead Salon Chandelier Warm Light Pool */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 56% 40% at 50% 24%, rgba(217, 179, 108, 0.14) 0%, rgba(217, 179, 108, 0.04) 48%, transparent 76%)',
        }}
      />

      {/* Subtle top scrim in full-viewport mode so floating corner pills read crisply */}
      {fillParent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24"
          style={{
            background:
              'linear-gradient(180deg, rgba(13, 11, 10, 0.72) 0%, rgba(13, 11, 10, 0.22) 55%, transparent 100%)',
          }}
        />
      )}

      {/* Responsive Poker Table Arena */}
      <div
        style={resolvedTopSafeInsetPx > 0 ? { paddingTop: `${resolvedTopSafeInsetPx}px` } : undefined}
        className={
          fillParent
            ? `relative z-10 w-full flex-1 min-h-0 flex flex-col justify-between px-2 sm:px-6 ${
                resolvedTopSafeInsetPx > 0 ? '' : 'pt-1.5 sm:pt-2'
              } pb-1.5 sm:pb-2 overflow-hidden [@media(max-height:500px)]:[zoom:0.49]`
            : `relative z-10 w-full min-h-[468px] sm:min-h-[494px] lg:min-h-[512px] flex flex-col justify-between px-2 sm:px-6 ${
                resolvedTopSafeInsetPx > 0 ? '' : 'pt-2.5'
              } pb-2.5`
        }
      >
        {/* Oval Rail + Felt Canvas (strictly inset so perimeter seats never clip) */}
        <div
          className={
            fillParent
              ? 'relative flex-1 min-h-0 [@media(max-height:500px)]:min-h-[356px] w-full max-w-[1140px] max-h-[620px] mx-auto my-auto'
              : 'relative flex-1 w-full max-w-[920px] mx-auto my-auto min-h-[376px] sm:min-h-[396px] lg:min-h-[410px]'
          }
        >
          {/* Outer Espresso Walnut / Smoked Graphite / Dark Mahogany Rail */}
          <div
            className={`absolute inset-x-[4%] sm:inset-x-[10%] inset-y-[14%] sm:inset-y-[15%] rounded-[999px] p-[9px] sm:p-[14px] ring-1 ring-[#D9B36C]/24 ${venue.railClass}`}
          >
            {/* Inner Velvet Felt Surface */}
            <div
              className={`w-full h-full rounded-[999px] relative overflow-hidden ${venue.feltClass}`}
            >
              {/* Soft Overhead Chandelier Specular Pool on Felt */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 60% 50% at 50% 42%, rgba(245, 239, 230, 0.065) 0%, transparent 72%)',
                }}
              />

              {/* Champagne-Brass Inner Racetrack Hairline + Fine Inner Stitch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[8px] sm:inset-[14px] rounded-[999px] border border-[#D9B36C]/30"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[12px] sm:inset-[19px] rounded-[999px] border border-[#F5EFE6]/[0.07]"
              />

              {/* Subtle Embossed TURNRIVER CLUB Felt Watermark */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-[11%] sm:bottom-[13%] flex items-center justify-center gap-2 text-[#D9B36C]/[0.16] [text-shadow:0_1px_0_rgba(0,0,0,0.45)]"
              >
                <span className="text-[7px] sm:text-[9px] leading-none">♦</span>
                <span className="font-display text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.3em] whitespace-nowrap">
                  TURNRIVER CLUB
                </span>
                <span className="text-[7px] sm:text-[9px] leading-none">♦</span>
              </div>
            </div>
          </div>

          {/* CENTER ZONE: Top-anchored Pot Pill + 5 Community Cards + Showdown Callout
              Top-anchoring prevents the Showdown winner banner from pushing the Pot pill up into top-center seat badges. */}
          <div
            data-testid="table-center-zone"
            className="absolute left-1/2 top-[36%] sm:top-[35%] -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 sm:gap-2 w-[74%] max-w-[440px]"
          >
            {/* Pot Display (splits cleanly into Main Pot / Side Pot when side pots exist) */}
            <div
              data-testid="table-pot-pill"
              className={`club-pill inline-flex items-center justify-center min-w-[122px] bg-[#110D0B]/92 border border-[#D9B36C]/40 ${
                potPills && potPills.length > 1
                  ? 'gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 rounded-full max-w-[calc(100vw-24px)]'
                  : 'gap-1.5 px-3.5 py-1 rounded-full'
              }`}
            >
              <span
                className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-gradient-to-br from-[#F3DEB4] via-[#D9B36C] to-[#9E7735] ring-1 ring-[#0D0B0A]/60 shadow-[0_0_8px_rgba(217,179,108,0.55)] shrink-0"
                aria-hidden="true"
              />
              {potPills && potPills.length > 1 ? (
                <span className="flex flex-nowrap items-center justify-center gap-x-1.5 leading-tight">
                  {potPills.map((pot, idx) => (
                    <span
                      key={`${pot.kind}-${pot.potIndex}`}
                      data-testid={idx === 0 ? 'table-pot-main' : `table-pot-side-${idx}`}
                      className="inline-flex items-center gap-0.5 sm:gap-1 whitespace-nowrap"
                    >
                      {idx > 0 && (
                        <span className="text-[#D9B36C]/45 mr-0.5 sm:mr-1" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <span className="text-[10px] sm:text-[12px] font-semibold text-[#B8ABA0]">
                        {pot.label}:
                      </span>
                      <span className="font-mono text-[11px] sm:text-[14px] font-bold text-[#E7C787] tabular-nums">
                        {pot.amountChips.toLocaleString()}
                      </span>
                    </span>
                  ))}
                </span>
              ) : (
                <>
                  <span className="text-[11px] sm:text-[12px] font-semibold uppercase tracking-[0.06em] text-[#B8ABA0]">
                    {isZh ? '底池' : 'Pot'}
                  </span>
                  <span className="font-mono text-[14px] sm:text-[15px] font-bold text-[#E7C787] tabular-nums">
                    {potChips.toLocaleString()}
                  </span>
                </>
              )}
              {onOpenTerms && (
                <button
                  type="button"
                  onClick={onOpenTerms}
                  aria-label={isZh ? '查看牌桌术语解释' : 'Quick poker words guide'}
                  className="shrink-0 min-w-[44px] min-h-[44px] -my-3 -mr-2.5 inline-flex items-center justify-center rounded-full text-[#B8ABA0] hover:text-[#E7C787] transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* 5 Community Cards (with brass-dashed placeholders for upcoming Turn/River) */}
            <div
              data-testid="table-board-cards"
              className="flex items-center justify-center gap-1 sm:gap-2"
            >
              {board.map((card, i) => (
                <PokerCard
                  key={`${handNumber}-board-${cardKey(card)}`}
                  card={card}
                  fourColor={fourColorDeck}
                  size="sm"
                  winner={winningCardKeys.has(cardKey(card))}
                  animateDeal
                  dealDelayMs={i < 3 ? i * 55 : 0}
                />
              ))}
              {Array.from({ length: emptyBoardSlots }).map((_, idx) => (
                <PokerCard key={`empty-${idx}`} emptySlot size="sm" />
              ))}
            </div>

            {/* Winner / Showdown Callout */}
            {phase === 'SHOWDOWN' &&
              ((winnerBannerLines && winnerBannerLines.length > 0) || winnerBanner) && (
                <div
                  data-testid="table-winner-banner"
                  className="animate-winner-pop inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-xl bg-gradient-to-r from-[#D9B36C] via-[#E7C787] to-[#D9B36C] border border-[#F5EFE6]/40 text-[#14100C] text-[10px] sm:text-xs font-extrabold shadow-[0_10px_28px_rgba(217,179,108,0.38)] max-w-[calc(100vw-24px)]"
                >
                  <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                  {winnerBannerLines && winnerBannerLines.length > 0 ? (
                    <div className="flex flex-col items-center gap-0.5 text-center leading-tight">
                      {winnerBannerLines.map((line, idx) => (
                        <span key={idx} className="whitespace-nowrap sm:whitespace-normal">
                          {line}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-center leading-snug">
                      {winningReasonLabel ? `${winningReasonLabel} · ${winnerBanner}` : winnerBanner}
                    </span>
                  )}
                </div>
              )}
          </div>

          {/* OPPONENT SEATS around the perimeter */}
          {opponents.map((seat, idx) => {
            const slot = slots[idx] ?? slots[0];
            const clickable = Boolean(onSelectBotSeat && seat.avatarId !== 'friend');
            const posMeta = getPositionBadgeMeta(seat.position, isZh);

            return (
              <div
                key={seat.seatIndex}
                data-testid={`opponent-seat-${seat.seatIndex}`}
                data-eliminated={seat.eliminated ? 'true' : undefined}
                style={{ left: slot.left, top: slot.top }}
                className="absolute -translate-x-1/2 z-30 flex flex-col items-center"
              >
                <button
                  type="button"
                  disabled={!clickable}
                  aria-haspopup={clickable ? 'dialog' : undefined}
                  title={
                    clickable
                      ? isZh
                        ? `查看 ${seat.name} 的牌友档案`
                        : `View ${seat.name}'s club profile`
                      : undefined
                  }
                  onClick={() => clickable && onSelectBotSeat?.(seat.seatIndex)}
                  className={`group flex flex-col items-center gap-0.5 sm:gap-1 rounded-xl p-0.5 sm:p-1 transition-[filter,transform] duration-200 ${
                    clickable
                      ? 'cursor-pointer hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#D9B36C] focus-visible:outline-offset-2'
                      : 'cursor-default'
                  }`}
                >
                  <div className="relative flex items-center">
                    <div className="relative shrink-0">
                      <BotAvatar
                        id={seat.avatarId}
                        name={seat.name}
                        size="sm"
                        active={seat.isActiveTurn}
                        folded={seat.folded}
                        eliminated={seat.eliminated}
                        accentColor={seat.accentColor}
                      />
                      {seat.isDealer && (
                        <span
                          data-testid={`dealer-badge-${seat.seatIndex}`}
                          title={isZh ? '庄家位 (D)：翻牌后最后行动' : 'Dealer Button (D): acts last after the flop'}
                          className="absolute -left-1.5 -bottom-1 z-20 w-5 h-5 rounded-full bg-gradient-to-br from-[#F3DEB4] via-[#D9B36C] to-[#B88F45] text-[#14100C] text-[11px] font-black flex items-center justify-center border-2 border-[#0D0B0A] shadow-md"
                        >
                          D
                        </span>
                      )}
                    </div>
                    {/* Opponent Hole Cards (fixed footprint prevents avatar shift when folding) */}
                    <div
                      className="flex items-center -ml-1 sm:ml-0.5 z-10 w-[60px] h-[52px] shrink-0"
                      aria-hidden={!seat.cards || seat.folded}
                    >
                      {seat.cards && !seat.folded && (
                        <>
                          <PokerCard
                            key={seat.revealCards ? `${handNumber}-opp-${seat.seatIndex}-0-up` : `${handNumber}-opp-${seat.seatIndex}-0-dn`}
                            card={seat.cards[0]}
                            faceDown={!seat.revealCards}
                            fourColor={fourColorDeck}
                            size="xs"
                            winner={seat.revealCards && winningCardKeys.has(cardKey(seat.cards[0]))}
                            animateFlip={seat.revealCards}
                            className="-rotate-6"
                          />
                          <PokerCard
                            key={seat.revealCards ? `${handNumber}-opp-${seat.seatIndex}-1-up` : `${handNumber}-opp-${seat.seatIndex}-1-dn`}
                            card={seat.cards[1]}
                            faceDown={!seat.revealCards}
                            fourColor={fourColorDeck}
                            size="xs"
                            winner={seat.revealCards && winningCardKeys.has(cardKey(seat.cards[1]))}
                            animateFlip={seat.revealCards}
                            dealDelayMs={seat.revealCards ? 75 : 0}
                            className="-ml-3 rotate-6"
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {/* Refined Obsidian / Espresso Seat Plate */}
                  <div
                    className={`min-w-[84px] sm:min-w-[104px] px-2 py-1 rounded-lg border text-center backdrop-blur-md transition-[border-color,box-shadow,background-color] duration-200 ${
                      seat.isWinner
                        ? 'bg-[#261D11]/96 border-[#D9B36C] text-[#F5EFE6] shadow-[0_0_20px_rgba(217,179,108,0.34)]'
                        : seat.isActiveTurn
                        ? 'bg-[#1F1915]/96 border-[#D9B36C]/90 text-[#F5EFE6] shadow-[0_0_0_1px_rgba(217,179,108,0.4),0_0_22px_rgba(217,179,108,0.32)]'
                        : seat.eliminated
                        ? 'bg-[#110D0B]/88 border-[#D94254]/35 border-dashed text-[#B8ABA0] shadow-md'
                        : seat.sittingOut
                        ? 'bg-[#110D0B]/88 border-[#D9B36C]/35 border-dashed text-[#B8ABA0] shadow-md'
                        : seat.folded
                        ? 'bg-[#110D0B]/92 border-[#D9B36C]/14 text-[#B8ABA0] shadow-md'
                        : 'bg-[#161210]/94 border-[#D9B36C]/26 text-[#F5EFE6] shadow-[inset_0_1px_0_rgba(245,239,230,0.08),0_8px_18px_rgba(4,3,2,0.5)]'
                    } ${
                      clickable && !seat.isWinner && !seat.isActiveTurn
                        ? 'group-hover:border-[#D9B36C]/70 group-hover:bg-[#1F1915]/96'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1 max-w-[102px] sm:max-w-[122px] mx-auto">
                      <span
                        className={`text-[11px] sm:text-xs font-bold leading-tight truncate ${
                          seat.eliminated
                            ? 'text-[#B8ABA0] line-through decoration-[#FDA4AF]/60'
                            : seat.folded
                              ? 'text-[#B8ABA0]'
                              : 'text-[#F5EFE6]'
                        }`}
                      >
                        {seat.name}
                      </span>
                      {clickable && (
                        <span
                          data-testid={`seat-inspect-cue-${seat.seatIndex}`}
                          aria-hidden="true"
                          className="inline-flex items-center justify-center w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#2B2214] border border-[#D9B36C]/60 text-[#E7C787] group-hover:bg-[#D9B36C] group-hover:text-[#14100C] transition-colors shrink-0"
                        >
                          <Info className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.5]" />
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-1 mt-0.5 whitespace-nowrap">
                      {posMeta && (
                        <span
                          data-testid={`seat-position-${seat.seatIndex}`}
                          title={posMeta.title}
                          className={`px-1 py-px rounded border text-[9px] sm:text-[10px] font-extrabold leading-none tracking-tight shrink-0 ${posMeta.tone}`}
                        >
                          {posMeta.short}
                        </span>
                      )}
                      <p
                        className={`font-mono text-[11px] sm:text-xs font-semibold tabular-nums leading-tight ${
                          seat.eliminated || seat.folded ? 'text-[#B8ABA0]' : 'text-[#E7C787]'
                        }`}
                      >
                        {seat.stackChips.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  {clickable && (
                    <span className="sr-only">
                      {isZh ? ' — 查看牌友档案与打法技巧' : ' — Inspect player profile and style tips'}
                    </span>
                  )}
                </button>

                {/* Winner Payout / Status / Current Street Bet Pill */}
                {seat.isWinner && seat.winnerLabel ? (
                  <div
                    data-testid={`winner-badge-${seat.seatIndex}`}
                    className="animate-chip-glide mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-extrabold font-mono tabular-nums whitespace-nowrap shadow-md bg-[#D9B36C] text-[#14100C] border border-[#E7C787]"
                  >
                    {seat.winnerLabel}
                  </div>
                ) : (
                  (seat.streetBetChips > 0 || seat.statusTag) && (
                    <div
                      data-testid={
                        seat.eliminated
                          ? `eliminated-badge-${seat.seatIndex}`
                          : seat.sittingOut
                            ? `sitting-out-badge-${seat.seatIndex}`
                            : undefined
                      }
                      className={`animate-chip-glide mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap shadow-md ${
                        seat.eliminated
                          ? 'bg-[#2A1217]/96 text-[#FDA4AF] border border-[#D94254]/55'
                          : seat.sittingOut
                          ? 'bg-[#1F1915]/96 text-[#E7C787] border border-[#D9B36C]/45'
                          : seat.folded
                          ? 'bg-[#161210]/94 text-[#B8ABA0] border border-[#D9B36C]/18'
                          : seat.allIn
                          ? 'bg-[#B41F35] text-[#F5EFE6] border border-[#FDA4AF]/45'
                          : seat.streetBetChips > 0
                          ? 'bg-[#161210]/96 text-[#E7C787] border border-[#D9B36C]/42 font-mono tabular-nums'
                          : 'bg-[#161210]/94 text-[#F5EFE6] border border-[#F5EFE6]/18'
                      }`}
                    >
                      {seat.statusTag
                        ? seat.statusTag
                        : seat.streetBetChips > 0
                        ? seat.streetBetChips.toLocaleString()
                        : ''}
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>

        {/* HERO ZONE (Bottom-Center, fixed height & plate width so table/avatars never shift) */}
        {heroSeat && (
          <div
            data-testid="hero-seat-zone"
            className={`relative z-30 shrink-0 flex justify-center gap-3 sm:gap-5 ${
              fillParent
                ? 'h-[92px] sm:h-[104px] items-center pt-1 [@media(max-height:520px)]:h-[86px] [@media(max-height:520px)]:scale-90 [@media(max-height:520px)]:origin-bottom'
                : 'items-end pt-4 sm:pt-2'
            }`}
          >
            {/* Fanned Warm Linen-Ivory Hero Hole Cards (pixel-locked across turn/showdown transitions) */}
            <div className="flex items-center shrink-0">
              {heroSeat.cards && heroSeat.revealCards ? (
                <>
                  <PokerCard
                    key={`${handNumber}-hero-0-${cardKey(heroSeat.cards[0])}`}
                    card={heroSeat.cards[0]}
                    fourColor={fourColorDeck}
                    size="md"
                    dimmed={heroSeat.folded || heroSeat.eliminated || heroSeat.sittingOut}
                    winner={winningCardKeys.has(cardKey(heroSeat.cards[0]))}
                    animateDeal
                    className="-rotate-3"
                  />
                  <PokerCard
                    key={`${handNumber}-hero-1-${cardKey(heroSeat.cards[1])}`}
                    card={heroSeat.cards[1]}
                    fourColor={fourColorDeck}
                    size="md"
                    dimmed={heroSeat.folded || heroSeat.eliminated || heroSeat.sittingOut}
                    winner={winningCardKeys.has(cardKey(heroSeat.cards[1]))}
                    animateDeal
                    dealDelayMs={70}
                    className="-ml-2.5 rotate-3"
                  />
                </>
              ) : (
                <>
                  <PokerCard faceDown size="md" className="-rotate-3" />
                  <PokerCard faceDown size="md" className="-ml-2.5 rotate-3" />
                </>
              )}
            </div>

            {/* Hero Stack, Avatar, Position & Live Hand Strength Plate */}
            <div
              className={`w-[214px] sm:w-[248px] h-[74px] sm:h-[80px] shrink-0 flex items-center gap-2.5 club-panel rounded-2xl px-3 sm:px-3.5 py-2 transition-[border-color,box-shadow] duration-200 ${
                heroSeat.isWinner
                  ? '!border-[#D9B36C] shadow-[0_0_24px_rgba(217,179,108,0.34)]'
                  : heroSeat.isActiveTurn
                  ? '!border-[#D9B36C]/80 shadow-[0_0_0_1px_rgba(217,179,108,0.32),0_0_22px_rgba(217,179,108,0.24)]'
                  : heroSeat.eliminated
                  ? '!border-[#D94254]/55'
                  : heroSeat.sittingOut
                  ? '!border-[#D9B36C]/50'
                  : '!border-[#D9B36C]/26'
              }`}
            >
              <div className="relative shrink-0">
                <BotAvatar
                  id="hero"
                  name={heroSeat.name}
                  size="sm"
                  active={heroSeat.isActiveTurn}
                  folded={heroSeat.folded}
                  eliminated={heroSeat.eliminated}
                />
                {heroSeat.isDealer && (
                  <span
                    data-testid={`dealer-badge-${heroSeat.seatIndex}`}
                    title={isZh ? '庄家位 (D)' : 'Dealer Button (D)'}
                    className="absolute -right-1 -bottom-1 z-20 w-5 h-5 rounded-full bg-gradient-to-br from-[#F3DEB4] via-[#D9B36C] to-[#B88F45] text-[#14100C] text-[11px] font-black flex items-center justify-center border-2 border-[#0D0B0A] shadow-md"
                  >
                    D
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 h-5">
                  <span
                    className={`text-xs sm:text-sm font-bold truncate max-w-[116px] ${
                      heroSeat.eliminated
                        ? 'text-[#B8ABA0] line-through decoration-[#FDA4AF]/60'
                        : 'text-[#F5EFE6]'
                    }`}
                  >
                    {heroSeat.name}
                  </span>
                  {(() => {
                    const heroPosMeta = getPositionBadgeMeta(heroSeat.position, isZh);
                    if (heroPosMeta) {
                      return (
                        <span
                          data-testid={`seat-position-${heroSeat.seatIndex}`}
                          title={heroPosMeta.title}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold leading-none tracking-tight shrink-0 ${heroPosMeta.tone}`}
                        >
                          {heroPosMeta.short}
                        </span>
                      );
                    }
                    return heroSeat.subtitleTag ? (
                      <span className="text-[11px] font-semibold text-[#E7C787] shrink-0">
                        {heroSeat.subtitleTag}
                      </span>
                    ) : null;
                  })()}
                </div>
                <p className="font-mono text-sm sm:text-[15px] font-bold text-[#E7C787] tabular-nums leading-5 h-5 whitespace-nowrap truncate">
                  {heroSeat.stackChips.toLocaleString()}
                  {heroSeat.streetBetChips > 0 && (
                    <span className="ml-1.5 font-sans text-[11px] sm:text-xs font-semibold text-[#5CE0B0]">
                      {isZh ? `已投 ${heroSeat.streetBetChips}` : `In pot ${heroSeat.streetBetChips}`}
                    </span>
                  )}
                </p>
                <div className="mt-0.5 h-[18px] flex items-center gap-1 min-w-0">
                  {heroSeat.eliminated ? (
                    <span
                      data-testid="eliminated-badge-0"
                      className="inline-flex items-center max-w-full px-1.5 py-px rounded-md bg-[#2A1217] border border-[#D94254]/55 text-[11px] font-bold text-[#FDA4AF] leading-4 truncate"
                    >
                      {isZh ? '已淘汰' : 'Eliminated'}
                    </span>
                  ) : heroSeat.sittingOut ? (
                    <span
                      data-testid="sitting-out-badge-0"
                      className="inline-flex items-center max-w-full px-1.5 py-px rounded-md bg-[#1F1915] border border-[#D9B36C]/45 text-[11px] font-bold text-[#E7C787] leading-4 truncate"
                    >
                      {isZh ? '暂离' : 'Sitting Out'}
                    </span>
                  ) : (
                    <>
                      {heroHandLabel && !heroSeat.folded ? (
                        <span
                          data-testid="hero-hand-strength"
                          className="inline-flex items-center min-w-0 px-1.5 py-px rounded-md bg-[#0F261E] border border-[#2EB886]/35 text-[11px] font-semibold text-[#5CE0B0] leading-4 truncate"
                        >
                          {heroHandLabel}
                        </span>
                      ) : (
                        <span
                          data-testid="hero-hand-strength"
                          aria-hidden="true"
                          className="text-[11px] leading-4 select-none"
                        >
                          {'\u00A0'}
                        </span>
                      )}
                      {heroSeat.isWinner && heroSeat.winnerLabel && (
                        <span
                          data-testid={`winner-badge-${heroSeat.seatIndex}`}
                          className="inline-flex items-center shrink-0 px-1.5 py-px rounded-md bg-[#D9B36C] border border-[#E7C787] text-[10px] font-extrabold font-mono tabular-nums text-[#14100C] leading-4 whitespace-nowrap"
                        >
                          {heroSeat.winnerLabel}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
