import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  Info,
  Maximize2,
  Minimize2,
  Move3d,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  Wine,
  X,
} from 'lucide-react';
import type { Card } from '../poker/types';
import { evaluateHand } from '../poker/evaluator';
import { BOT_ROSTER, type BotId } from '../data/botsAndVenues';
import {
  PokerScene3D,
  type CameraPresetId,
  type ClubVenue3DId,
  type LightingPresetId,
  type SeatAnchorProjection,
} from '../three/PokerScene3D';
import type { Seat3DSpec } from '../three/models';
import type { CardStyle, FeltThemeId } from '../three/textures';
import { useLocale } from '../i18n/LocaleContext';
import { translateKey, type TranslationKey } from '../i18n/translations';
import { playUiDetent } from '../utils/sound';
import { formatHandCategoryPlain, getLiveHandStrengthLabel } from '../utils/plainCoach';
import { BotAvatar } from './ui/BotAvatar';
import {
  deconflictSeatHudPositions,
  projectSeatNdcToViewport,
  resolveSeatHudSafeBounds,
  type ProjectedSeatHudPos,
  type ViewportBounds,
} from './table/tableHudProjection';
import type { PotDisplayItem } from './table/potDisplay';

const VENUE_3D_DEFAULTS: Record<
  ClubVenue3DId,
  { feltTheme: FeltThemeId; lighting: LightingPresetId }
> = {
  brooklyn: { feltTheme: 'emerald', lighting: 'studio' },
  tokyo: { feltTheme: 'navy', lighting: 'studio' },
  montecarlo: { feltTheme: 'crimson', lighting: 'lounge' },
};

export interface Studio3DTableProps {
  board: Card[];
  potBb: number;
  potText?: string;
  potPills?: PotDisplayItem[];
  streetLabel: string;
  seats: Seat3DSpec[];
  venueId?: ClubVenue3DId;
  fourColorDeck: boolean;
  onToggleFourColor?: () => void;
  cardStyle?: CardStyle;
  onToggleCardStyle?: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  showSoundToggle?: boolean;
  onDealSample?: () => void;
  fullViewport?: boolean;
  fillParent?: boolean;
  isTheater?: boolean;
  onToggleTheater?: () => void;
  onFallbackTo2D?: () => void;
  winnerBanner?: string | null;
  winnerBannerLines?: string[] | null;
  winningReasonLabel?: string | null;
  heroHandLabel?: string | null;
  phase?: 'IDLE' | 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN';
  onSelectBotSeat?: (seatIndex: number) => void;
  seatAvatars?: Record<number, BotId | 'hero' | 'friend'>;
  topSafeInsetPx?: number;
  bottomSafeInsetPx?: number;
}

interface StageLayoutMetrics {
  width: number;
  height: number;
  isCompact: boolean;
  isCompactPortrait: boolean;
  seatW: number;
  seatH: number;
  effectiveBottomInset: number;
  seatBounds: ViewportBounds;
  potCenterX: number;
  potCenterY: number;
  boardSplitY: number;
  potTopPx: number;
  potExclHalfW: number;
  potExclTopH: number;
  potExclBottomH: number;
  minGapX: number;
  minGapY: number;
}

function computeStageLayoutMetrics(
  width: number,
  height: number,
  topSafeInsetPx: number,
  bottomSafeInsetPx: number
): StageLayoutMetrics {
  const safeW = Math.max(320, width);
  const safeH = Math.max(260, height);
  const isCompact = safeW < 640;
  const isCompactPortrait = isCompact && safeH > safeW;
  const seatW = isCompact ? 142 : 162;
  const seatH = isCompact ? 66 : 70;
  const seatHalfW = seatW / 2;
  const seatHalfH = seatH / 2;

  const baseBounds = resolveSeatHudSafeBounds(safeW, safeH);
  const effectiveTopInset = Math.min(topSafeInsetPx, Math.round(safeH * 0.22));
  const effectiveBottomInset = Math.min(bottomSafeInsetPx, Math.round(safeH * 0.34));

  const safeX = Math.max(
    seatHalfW + 4,
    Math.min(baseBounds.safeX, isCompact ? 76 : 90)
  );
  let safeTop = Math.max(effectiveTopInset + seatHalfH + 10, baseBounds.safeTop);
  // On portrait phones, leave enough room for the Hero HUD + winner banner below, while allowing
  // lower-side opponent plates to rest cleanly below the 3D table rail instead of overlapping board cards.
  const portraitBottomFloor = effectiveBottomInset + 106 + seatHalfH;
  let safeBottom = isCompactPortrait
    ? Math.min(baseBounds.safeBottom, Math.max(portraitBottomFloor, Math.round(safeH * 0.2)))
    : Math.max(effectiveBottomInset + 56 + seatHalfH + 12, baseBounds.safeBottom);

  const maxAllowedVertical = Math.max(0, safeH - seatH - 20);
  if (safeTop + safeBottom > maxAllowedVertical && safeTop + safeBottom > 0) {
    const scale = maxAllowedVertical / (safeTop + safeBottom);
    safeTop = Math.floor(safeTop * scale);
    safeBottom = Math.floor(safeBottom * scale);
  }

  const bandTop = safeTop;
  const bandBottom = Math.max(bandTop, safeH - safeBottom);
  const potCenterX = safeW / 2;
  const isPortraitLike = safeH > safeW;
  const potCenterRatio = isCompactPortrait ? 0.36 : isPortraitLike ? 0.36 : 0.27;
  const potCenterY = Math.round(bandTop + (bandBottom - bandTop) * potCenterRatio);
  // On portrait phones, the 3D table midline (ndcY = 0) sits near 49% of stage height:
  // far-side opponents (UTG/BB/HJ) project above it, near-side opponents (SB/CO) project below it.
  const boardSplitY = isCompactPortrait ? Math.round(safeH * 0.49) : potCenterY;
  const potTopPx = Math.max(effectiveTopInset + 10, potCenterY - 18);

  const potExclHalfW = isCompactPortrait
    ? safeW
    : (isCompact ? 94 : 124) + seatHalfW + 10;
  const potExclTopH = 22 + seatHalfH + 12;
  const desiredPortraitBoardBottomH = Math.round(safeH * 0.24) + seatHalfH;
  const maxPortraitBottomH = Math.max(potExclTopH, bandBottom - potCenterY - 12);
  const potExclBottomH = isCompactPortrait
    ? Math.min(desiredPortraitBoardBottomH, maxPortraitBottomH)
    : potExclTopH;

  return {
    width: safeW,
    height: safeH,
    isCompact,
    isCompactPortrait,
    seatW,
    seatH,
    effectiveBottomInset,
    seatBounds: {
      width: safeW,
      height: safeH,
      safeTop,
      safeBottom,
      safeX,
    },
    potCenterX,
    potCenterY,
    boardSplitY,
    potTopPx,
    potExclHalfW,
    potExclTopH,
    potExclBottomH,
    minGapX: seatW + (isCompact ? 6 : 10),
    minGapY: seatH + (isCompact ? 8 : 10),
  };
}

function isInsidePotExclusion(pos: ProjectedSeatHudPos, m: StageLayoutMetrics): boolean {
  return (
    pos.visible &&
    Math.abs(pos.x - m.potCenterX) < m.potExclHalfW &&
    pos.y > m.potCenterY - m.potExclTopH &&
    pos.y < m.potCenterY + m.potExclBottomH
  );
}

function pushOutOfPotExclusion(
  positions: ProjectedSeatHudPos[],
  m: StageLayoutMetrics
): ProjectedSeatHudPos[] {
  const minX = m.seatBounds.safeX;
  const maxX = Math.max(minX, m.width - m.seatBounds.safeX);
  const minY = m.seatBounds.safeTop;
  const maxY = Math.max(minY, m.height - m.seatBounds.safeBottom);
  const topEdge = m.potCenterY - m.potExclTopH;
  const bottomEdge = m.potCenterY + m.potExclBottomH;
  const leftEdge = m.potCenterX - m.potExclHalfW;
  const rightEdge = m.potCenterX + m.potExclHalfW;

  return positions.map((pos) => {
    if (!isInsidePotExclusion(pos, m)) return { ...pos };
    // On compact portrait viewports, preserve natural far-side (UTG/BB/HJ) vs near-side (SB/CO) halves:
    // seats below boardSplitY always push cleanly below the 3D table rail so they never cover board or showdown cards.
    if (m.isCompactPortrait) {
      const targetY =
        pos.y > m.boardSplitY
          ? Math.min(maxY, bottomEdge)
          : Math.max(minY, topEdge);
      return { ...pos, y: targetY, clamped: true };
    }
    const candidates: Array<{ x: number; y: number; dist: number }> = [];
    if (topEdge >= minY) {
      candidates.push({ x: pos.x, y: topEdge, dist: Math.abs(pos.y - topEdge) });
    }
    if (bottomEdge <= maxY) {
      candidates.push({ x: pos.x, y: bottomEdge, dist: Math.abs(pos.y - bottomEdge) });
    }
    if (leftEdge >= minX) {
      candidates.push({ x: leftEdge, y: pos.y, dist: Math.abs(pos.x - leftEdge) });
    }
    if (rightEdge <= maxX) {
      candidates.push({ x: rightEdge, y: pos.y, dist: Math.abs(pos.x - rightEdge) });
    }

    if (candidates.length === 0) {
      const targetY = pos.y <= m.potCenterY ? minY : maxY;
      return { ...pos, y: targetY, clamped: true };
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const best = candidates[0];
    return { ...pos, x: best.x, y: best.y, clamped: true };
  });
}

function resolveOverlapFreeSeatLayout(
  rawPositions: ProjectedSeatHudPos[],
  m: StageLayoutMetrics
): ProjectedSeatHudPos[] {
  const pushed = pushOutOfPotExclusion(rawPositions, m);
  let resolved = deconflictSeatHudPositions(pushed, m.minGapX, m.minGapY, m.seatBounds);

  // Guarantee deconfliction never pushed any seat back into the center pot/board exclusion rect
  if (resolved.some((p) => isInsidePotExclusion(p, m))) {
    const upper: ProjectedSeatHudPos[] = [];
    const lower: ProjectedSeatHudPos[] = [];
    const hidden: ProjectedSeatHudPos[] = [];

    for (const p of resolved) {
      if (!p.visible) {
        hidden.push({ ...p });
      } else if (p.y <= m.boardSplitY) {
        upper.push({ ...p });
      } else {
        lower.push({ ...p });
      }
    }

    const upperMaxY = Math.max(m.seatBounds.safeTop, m.potCenterY - m.potExclTopH);
    const lowerMinY = Math.min(
      Math.max(m.seatBounds.safeTop, m.height - m.seatBounds.safeBottom),
      m.potCenterY + m.potExclBottomH
    );

    const upperBounds: ViewportBounds = {
      ...m.seatBounds,
      safeBottom: Math.max(m.seatBounds.safeBottom, m.height - upperMaxY),
    };
    const lowerBounds: ViewportBounds = {
      ...m.seatBounds,
      safeTop: Math.max(m.seatBounds.safeTop, lowerMinY),
    };

    const resolvedUpper = deconflictSeatHudPositions(upper, m.minGapX, m.minGapY, upperBounds);
    const resolvedLower = deconflictSeatHudPositions(lower, m.minGapX, m.minGapY, lowerBounds);

    const bySeat = new Map<number, ProjectedSeatHudPos>();
    for (const p of [...resolvedUpper, ...resolvedLower, ...hidden]) {
      bySeat.set(p.seatIndex, p);
    }
    resolved = rawPositions.map((orig) => bySeat.get(orig.seatIndex) ?? orig);
  }

  return resolved;
}

function buildFallbackOpponentPositions(
  opponents: Seat3DSpec[],
  m: StageLayoutMetrics
): ProjectedSeatHudPos[] {
  const count = opponents.length;
  const minX = m.seatBounds.safeX;
  const maxX = Math.max(minX, m.width - m.seatBounds.safeX);
  const minY = m.seatBounds.safeTop;
  const maxY = Math.max(minY, m.height - m.seatBounds.safeBottom);
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  let normSlots: Array<[number, number]>;
  if (count <= 1) {
    normSlots = [[0.5, 0.08]];
  } else if (count === 2) {
    normSlots = [
      [0.2, 0.14],
      [0.8, 0.14],
    ];
  } else if (count === 3) {
    normSlots = [
      [0.06, 0.82],
      [0.5, 0.08],
      [0.94, 0.82],
    ];
  } else if (count === 4) {
    normSlots = [
      [0.06, 0.82],
      [0.22, 0.12],
      [0.78, 0.12],
      [0.94, 0.82],
    ];
  } else {
    normSlots = [
      [0.04, 0.84],
      [0.08, 0.22],
      [0.5, 0.06],
      [0.92, 0.22],
      [0.96, 0.84],
    ];
  }

  const raw: ProjectedSeatHudPos[] = opponents.map((seat, idx) => {
    const [nx, ny] = normSlots[idx] ?? [0.5, 0.1];
    return {
      seatIndex: seat.seatIndex,
      x: minX + nx * spanX,
      y: minY + ny * spanY,
      visible: true,
      clamped: false,
    };
  });

  return resolveOverlapFreeSeatLayout(raw, m);
}

function getPositionBadgeMeta(
  position: string | undefined,
  isZh: boolean
): { short: string; title: string; tone: string } | null {
  switch (position) {
    case 'BTN':
      return {
        short: isZh ? '庄' : 'BTN',
        title: isZh ? '庄家位 (BTN)：翻牌后最后行动' : 'Button / Dealer (BTN): acts last after the flop',
        tone: 'bg-[#2C2314] text-[#F2D59B] border-[#D9B36C]/45',
      };
    case 'SB':
      return {
        short: isZh ? '小盲' : 'SB',
        title: isZh ? '小盲位 (SB)：先下小盲注' : 'Small Blind (SB): posts the small blind',
        tone: 'bg-[#142334] text-[#BAE6FD] border-[#38BDF8]/40',
      };
    case 'BB':
      return {
        short: isZh ? '大盲' : 'BB',
        title: isZh ? '大盲位 (BB)：先下大盲注' : 'Big Blind (BB): posts the big blind',
        tone: 'bg-[#0F2920] text-[#A7F3D0] border-[#2EB886]/40',
      };
    case 'UTG':
      return {
        short: isZh ? '枪口' : 'UTG',
        title: isZh ? '枪口位 (UTG)：翻牌前第一个行动' : 'Under the Gun (UTG): acts first before the flop',
        tone: 'bg-[#251E19] text-[#E6DDD2] border-[#D9B36C]/25',
      };
    case 'HJ':
      return {
        short: isZh ? '劫持' : 'HJ',
        title: isZh ? '劫持位 (HJ)：中后位' : 'Hijack (HJ): middle-late position',
        tone: 'bg-[#251E19] text-[#E6DDD2] border-[#D9B36C]/25',
      };
    case 'CO':
      return {
        short: isZh ? '关煞' : 'CO',
        title: isZh ? '关煞位 (CO)：庄家右侧的有利位置' : 'Cutoff (CO): late position right of the Button',
        tone: 'bg-[#251E19] text-[#E6DDD2] border-[#D9B36C]/25',
      };
    default:
      return null;
  }
}

function inferAvatarId(
  seat: Seat3DSpec,
  seatAvatars?: Record<number, BotId | 'hero' | 'friend'>
): BotId | 'hero' | 'friend' {
  if (seatAvatars && seatAvatars[seat.seatIndex]) {
    return seatAvatars[seat.seatIndex];
  }
  if (seat.isHero) return 'hero';
  const normalized = seat.label.trim().toLowerCase();
  const matched = BOT_ROSTER.find(
    (b) =>
      b.nameEn.toLowerCase() === normalized ||
      b.nameZh === seat.label.trim() ||
      b.id === normalized
  );
  return matched ? matched.id : 'friend';
}

function getActionBadgeStyle(seat: Seat3DSpec): { text: string; className: string } | null {
  const rawText = seat.isWinner
    ? seat.winnerLabel || 'WIN'
    : seat.actionText || (seat.streetBetBb && seat.streetBetBb > 0 ? seat.betText ?? `${seat.streetBetBb.toFixed(1)}bb` : '');
  if (!rawText) return null;

  if (seat.isWinner) {
    return {
      text: rawText,
      className: 'bg-[#D9B36C] text-[#14100C] border-[#E7C787]',
    };
  }
  if (seat.eliminated) {
    return {
      text: rawText || 'OUT',
      className: 'bg-[#2A1217] text-[#FDA4AF] border-[#D94254]/55',
    };
  }
  if (seat.folded) {
    return {
      text: rawText,
      className: 'bg-[#221A16] text-[#B8ABA0] border-[#D9B36C]/18',
    };
  }
  const isAllIn =
    Boolean(seat.isAllIn) ||
    seat.actionKind === 'all_in' ||
    /all-?in/i.test(rawText) ||
    rawText.includes('全下');
  if (isAllIn) {
    return {
      text: rawText,
      className: 'bg-[#3D141C] text-[#FDA4AF] border-[#D94254]/60',
    };
  }
  const isAgg =
    seat.actionKind === 'bet' ||
    seat.actionKind === 'raise' ||
    Boolean(seat.isAggressiveAction) ||
    /raise|bet|加注|下注/i.test(rawText);
  if (isAgg) {
    return {
      text: rawText,
      className: 'bg-[#2A1217] text-[#FDA4AF] border-[#D94254]/45',
    };
  }
  const isCheck =
    seat.actionKind === 'check' || /check|过牌/i.test(rawText);
  if (isCheck) {
    return {
      text: rawText,
      className: 'bg-[#2B2214] text-[#F2D59B] border-[#D9B36C]/45',
    };
  }
  return {
    text: rawText,
    className: 'bg-[#0F2920] text-[#A7F3D0] border-[#2EB886]/45',
  };
}

export function Studio3DTable({
  board,
  potBb,
  potText,
  potPills,
  streetLabel,
  seats,
  venueId = 'brooklyn',
  fourColorDeck,
  onToggleFourColor,
  cardStyle = 'jumbo',
  soundEnabled: soundEnabledProp,
  onToggleSound,
  showSoundToggle = true,
  onDealSample,
  fullViewport = false,
  fillParent = false,
  isTheater = false,
  onToggleTheater,
  onFallbackTo2D,
  winnerBanner,
  winnerBannerLines,
  winningReasonLabel,
  heroHandLabel,
  phase,
  onSelectBotSeat,
  seatAvatars,
  topSafeInsetPx = 68,
  bottomSafeInsetPx = 144,
}: Studio3DTableProps) {
  const { locale } = useLocale();
  const t = useCallback((key: TranslationKey) => translateKey(locale, key), [locale]);
  const isZh = locale === 'zh-CN';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PokerScene3D | null>(null);
  const popoverContainerRef = useRef<HTMLDivElement | null>(null);

  const seatElRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const latestProjectionsRef = useRef<SeatAnchorProjection[] | null>(null);

  const didMountHandRef = useRef(false);
  const didMountFeltRef = useRef(false);
  const didMountLightingRef = useRef(false);
  const didMountVenueRef = useRef(false);
  const didMountPropsRef = useRef(false);
  const didMountSoundRef = useRef(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [feltTheme, setFeltTheme] = useState<FeltThemeId>(
    () => VENUE_3D_DEFAULTS[venueId].feltTheme
  );
  const [lighting, setLighting] = useState<LightingPresetId>(
    () => VENUE_3D_DEFAULTS[venueId].lighting
  );
  const [showProps, setShowProps] = useState<boolean>(true);
  const [localSoundEnabled, setLocalSoundEnabled] = useState<boolean>(true);
  const [cameraPopoverOpen, setCameraPopoverOpen] = useState<boolean>(false);
  const [orbitEnabled, setOrbitEnabled] = useState<boolean>(
    () => !(typeof window !== 'undefined' && window.innerWidth < 640 && !fullViewport && !isTheater)
  );
  const [hasOrbited, setHasOrbited] = useState(false);
  const [hasWebglError, setHasWebglError] = useState(false);

  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const effectiveOrbit = orbitEnabled;

  const effectiveSoundEnabled =
    typeof soundEnabledProp === 'boolean' ? soundEnabledProp : localSoundEnabled;

  const toggleSound = () => {
    if (onToggleSound) {
      onToggleSound();
    } else {
      setLocalSoundEnabled((v) => !v);
    }
  };
  const toggleSoundRef = useRef(toggleSound);
  toggleSoundRef.current = toggleSound;

  const heroSeat = useMemo(() => seats.find((s) => s.isHero) ?? seats[0], [seats]);
  const opponentSeats = useMemo(() => {
    const heroIdx = heroSeat ? seats.indexOf(heroSeat) : -1;
    if (heroIdx < 0) return seats.filter((s) => !s.isHero);
    const ordered: Seat3DSpec[] = [];
    for (let offset = 1; offset < seats.length; offset++) {
      const s = seats[(heroIdx + offset) % seats.length];
      if (!s.isHero) ordered.push(s);
    }
    return ordered;
  }, [seats, heroSeat]);

  const activeSeat = seats.find((s) => s.isActiveTurn);

  const layoutMetrics = useMemo(
    () =>
      computeStageLayoutMetrics(
        stageSize.width,
        stageSize.height,
        topSafeInsetPx,
        bottomSafeInsetPx
      ),
    [stageSize.width, stageSize.height, topSafeInsetPx, bottomSafeInsetPx]
  );

  const layoutMetricsRef = useRef(layoutMetrics);
  layoutMetricsRef.current = layoutMetrics;
  const opponentSeatsRef = useRef(opponentSeats);
  opponentSeatsRef.current = opponentSeats;

  const fallbackPositions = useMemo(
    () => buildFallbackOpponentPositions(opponentSeats, layoutMetrics),
    [opponentSeats, layoutMetrics]
  );
  const fallbackPosBySeat = useMemo(() => {
    const map = new Map<number, ProjectedSeatHudPos>();
    for (const p of fallbackPositions) {
      map.set(p.seatIndex, p);
    }
    return map;
  }, [fallbackPositions]);

  // Zero-React-rerender DOM positioning callback invoked at 60fps from Three.js
  const applyProjectedPositions = useCallback((projections: SeatAnchorProjection[] | null) => {
    const m = layoutMetricsRef.current;
    const opponents = opponentSeatsRef.current;
    if (opponents.length === 0) return;

    let resolved: ProjectedSeatHudPos[];
    if (projections && projections.length > 0) {
      const oppProjs = projections.filter((p) => !p.isHero);
      if (oppProjs.length > 0) {
        const rawProjected = oppProjs.map((p) => projectSeatNdcToViewport(p, m.seatBounds));
        resolved = resolveOverlapFreeSeatLayout(rawProjected, m);
      } else {
        resolved = buildFallbackOpponentPositions(opponents, m);
      }
    } else {
      resolved = buildFallbackOpponentPositions(opponents, m);
    }

    for (let i = 0; i < resolved.length; i++) {
      const pos = resolved[i];
      const el = seatElRefs.current.get(pos.seatIndex);
      if (!el) continue;
      if (!pos.visible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
      } else {
        el.style.opacity = '';
        el.style.pointerEvents = '';
        el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }
  }, []);

  const handleSeatProjections = useCallback(
    (projections: SeatAnchorProjection[]) => {
      latestProjectionsRef.current = projections;
      applyProjectedPositions(projections);
    },
    [applyProjectedPositions]
  );

  const handleSeatProjectionsRef = useRef(handleSeatProjections);
  handleSeatProjectionsRef.current = handleSeatProjections;

  // Track stage container size for crisp projected HUD bounds across Desktop, Tablet, Mobile & Theater resizes
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w > 0 && h > 0) {
        setStageSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-apply latest projected (or fallback) positions synchronously whenever stage bounds or seat roster updates
  useLayoutEffect(() => {
    applyProjectedPositions(latestProjectionsRef.current);
  }, [applyProjectedPositions, layoutMetrics, opponentSeats]);

  // Mount Three.js controller once with Hybrid HTML Seat HUD enabled
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    try {
      const controller = new PokerScene3D(el, {
        board,
        potBb,
        potText,
        seats,
        fourColorDeck,
        cardStyle,
        feltTheme,
        lighting,
        venueId,
        showProps,
        soundEnabled: effectiveSoundEnabled,
        useHtmlSeatHud: true,
        onSeatProjections: (projections) => handleSeatProjectionsRef.current(projections),
        onOrbitStateChange: (orbited) => setHasOrbited(orbited),
      });
      sceneRef.current = controller;
      setHasWebglError(false);
    } catch {
      setHasWebglError(true);
    }

    return () => {
      didMountHandRef.current = false;
      didMountFeltRef.current = false;
      didMountLightingRef.current = false;
      didMountVenueRef.current = false;
      didMountPropsRef.current = false;
      didMountSoundRef.current = false;
      latestProjectionsRef.current = null;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount/dispose once per component lifecycle; updates flow through dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setOrbitEnabled(effectiveOrbit);
  }, [effectiveOrbit, hasWebglError]);

  // Rebuild dynamic hand layer ONLY when hand state / deck color / card style changes
  useEffect(() => {
    if (!didMountHandRef.current) {
      didMountHandRef.current = true;
      return;
    }
    sceneRef.current?.updateHandLayer({
      board,
      potBb,
      potText,
      seats,
      fourColorDeck,
      cardStyle,
    });
  }, [board, potBb, potText, seats, fourColorDeck, cardStyle]);

  // Automatically sync 3D felt, lighting, and room ambiance when the club venue changes
  useEffect(() => {
    if (!didMountVenueRef.current) {
      didMountVenueRef.current = true;
      return;
    }
    const defaults = VENUE_3D_DEFAULTS[venueId];
    setFeltTheme(defaults.feltTheme);
    setLighting(defaults.lighting);
    sceneRef.current?.setVenueId(venueId);
  }, [venueId]);

  useEffect(() => {
    if (!didMountFeltRef.current) {
      didMountFeltRef.current = true;
      return;
    }
    sceneRef.current?.setFeltTheme(feltTheme);
  }, [feltTheme]);

  useEffect(() => {
    if (!didMountLightingRef.current) {
      didMountLightingRef.current = true;
      return;
    }
    sceneRef.current?.applyLighting(lighting);
  }, [lighting]);

  useEffect(() => {
    if (!didMountPropsRef.current) {
      didMountPropsRef.current = true;
      return;
    }
    sceneRef.current?.setShowProps(showProps);
  }, [showProps]);

  useEffect(() => {
    if (!didMountSoundRef.current) {
      didMountSoundRef.current = true;
      return;
    }
    sceneRef.current?.setSoundEnabled(effectiveSoundEnabled);
  }, [effectiveSoundEnabled]);

  // Close camera popover on outside click
  useEffect(() => {
    if (!cameraPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(e.target as Node)
      ) {
        setCameraPopoverOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [cameraPopoverOpen]);

  // Keyboard shortcuts: 1-5 camera presets, P toggle ambient props, M toggle SFX, Esc closes popover
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'Escape' && cameraPopoverOpen) {
        e.preventDefault();
        setCameraPopoverOpen(false);
        return;
      }
      if (e.key === '1') {
        setCameraPreset('hero');
        sceneRef.current?.setCameraPreset('hero');
      } else if (e.key === '2') {
        setCameraPreset('broadcast');
        sceneRef.current?.setCameraPreset('broadcast');
      } else if (e.key === '3') {
        setCameraPreset('topdown');
        sceneRef.current?.setCameraPreset('topdown');
      } else if (e.key === '4') {
        setCameraPreset('closeup');
        sceneRef.current?.setCameraPreset('closeup');
      } else if (e.key === '5') {
        setCameraPreset('rail');
        sceneRef.current?.setCameraPreset('rail');
      } else if (e.key === '0') {
        sceneRef.current?.setCameraPreset(cameraPreset);
        setHasOrbited(false);
      } else if (e.key.toLowerCase() === 'p') {
        setShowProps((v) => !v);
      } else if (e.key.toLowerCase() === 'm') {
        toggleSoundRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cameraPopoverOpen, cameraPreset]);

  const handleSelectCamera = (preset: CameraPresetId) => {
    playUiDetent(effectiveSoundEnabled);
    setCameraPreset(preset);
    setHasOrbited(false);
    sceneRef.current?.setCameraPreset(preset);
  };

  const handleResetCamera = () => {
    playUiDetent(effectiveSoundEnabled);
    setHasOrbited(false);
    sceneRef.current?.setCameraPreset(cameraPreset);
  };

  const resolvedHeroHandLabel = useMemo(() => {
    if (heroHandLabel) return heroHandLabel;
    if (heroSeat?.cards && !heroSeat.folded) {
      return getLiveHandStrengthLabel(heroSeat.cards, board, locale);
    }
    return null;
  }, [heroHandLabel, heroSeat, board, locale]);

  const resolvedWinningReason = useMemo(() => {
    if (winnerBannerLines && winnerBannerLines.length > 0) return null;
    if (winningReasonLabel) return winningReasonLabel;
    if (phase !== 'SHOWDOWN' || !winnerBanner) return null;
    if (seats.filter((s) => !s.folded).length <= 1) {
      return isZh ? '所有人弃牌' : 'Everyone folded';
    }
    if (board.length < 3) return null;
    const firstWinner = seats.find((s) => s.isWinner && s.cards && (s.isHero || s.revealCards));
    if (!firstWinner?.cards) return null;
    const evaluated = evaluateHand([...firstWinner.cards, ...board]);
    return formatHandCategoryPlain(evaluated.category, locale);
  }, [winnerBannerLines, winningReasonLabel, phase, winnerBanner, seats, board, locale, isZh]);

  const showWinnerBanner = Boolean(
    ((winnerBannerLines && winnerBannerLines.length > 0) || winnerBanner) &&
      (phase === 'SHOWDOWN' || phase === undefined)
  );

  const containerHeightClass = fillParent
    ? 'h-full min-h-0'
    : fullViewport
      ? 'h-[calc(100vh-116px)] min-h-[520px]'
      : 'h-[360px] sm:h-[clamp(440px,calc(100vh-385px),680px)]';

  const frameClass = fillParent
    ? 'relative w-full h-full min-h-0 flex flex-col bg-[#0D0B0A] select-none overflow-hidden'
    : `relative w-full ${containerHeightClass} flex flex-col rounded-2xl overflow-hidden border border-[#D9B36C]/22 bg-[#0D0B0A] shadow-2xl select-none`;

  const formatSpokenCard = (card: Card): string => {
    const rankDisplay = card.rank === 'T' ? '10' : card.rank;
    const suitLabel =
      card.suit === 's'
        ? t('common.suit.s')
        : card.suit === 'h'
          ? t('common.suit.h')
          : card.suit === 'd'
            ? t('common.suit.d')
            : t('common.suit.c');
    return isZh ? `${suitLabel}${rankDisplay}` : `${rankDisplay} of ${suitLabel}`;
  };
  const emptyLabel = isZh ? '无' : 'none';
  const cardSep = isZh ? '、' : ', ';
  const boardText = board.length > 0 ? board.map(formatSpokenCard).join(cardSep) : emptyLabel;
  const heroCardsText =
    heroSeat?.cards && heroSeat.cards.length > 0
      ? heroSeat.cards.map(formatSpokenCard).join(cardSep)
      : emptyLabel;
  const srTableSummary = isZh
    ? `3D 牌桌状态：${streetLabel}，底池 ${potText || `${potBb}bb`}，公共牌 ${boardText}，我方手牌 ${heroCardsText}${activeSeat ? `，当前行动 ${activeSeat.position}` : ''}。`
    : `3D Poker Table: ${streetLabel}, Pot ${potText || `${potBb}bb`}, Board ${boardText}, Hero cards ${heroCardsText}${activeSeat ? `, Active seat ${activeSeat.position}` : ''}.`;

  const heroPosMeta =
    heroSeat && !heroSeat.hidePosition ? getPositionBadgeMeta(heroSeat.position, isZh) : null;
  const heroAvatarId = heroSeat ? inferAvatarId(heroSeat, seatAvatars) : 'hero';
  const heroActionBadge = heroSeat ? getActionBadgeStyle(heroSeat) : null;

  const cameraOptions: Array<{ id: CameraPresetId; label: string; keyHint: string }> = [
    { id: 'hero', label: isZh ? '主视角' : 'Hero', keyHint: '1' },
    { id: 'broadcast', label: isZh ? '转播' : 'Broadcast', keyHint: '2' },
    { id: 'topdown', label: isZh ? '俯视' : 'Overhead', keyHint: '3' },
    { id: 'closeup', label: isZh ? '特写' : 'Close-Up', keyHint: '4' },
    { id: 'rail', label: isZh ? '桌边' : 'Rail', keyHint: '5' },
  ];

  const feltOptions: Array<{ id: FeltThemeId; label: string; swatch: string }> = [
    { id: 'emerald', label: isZh ? '翡翠绒布' : 'Emerald', swatch: '#16664D' },
    { id: 'navy', label: isZh ? '靛蓝石板' : 'Slate', swatch: '#1A4B78' },
    { id: 'crimson', label: isZh ? '勃艮第红' : 'Oxblood', swatch: '#781E36' },
  ];

  const lightingOptions: Array<{ id: LightingPresetId; label: string }> = [
    { id: 'studio', label: isZh ? '演播厅' : 'Studio' },
    { id: 'daylight', label: isZh ? '日光' : 'Daylight' },
    { id: 'lounge', label: isZh ? '夜色酒廊' : 'Lounge' },
  ];

  return (
    <div ref={stageRef} className={frameClass}>
      {/* Screen-reader summary for the 3D WebGL poker stage */}
      <div className="sr-only" role="region" aria-label={t('table.view3D')}>
        {srTableSummary}
      </div>

      {/* Full-bleed Three.js WebGL Stage */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div
          ref={mountRef}
          data-testid="threejs-poker-canvas"
          aria-hidden="true"
          className={`w-full h-full ${effectiveOrbit ? 'cursor-grab active:cursor-grabbing' : ''}`}
        />

        {/* Soft Savile Salon obsidian vignette so the 3D stage blends seamlessly into the club frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(13,11,10,0.58)_100%)]"
        />

        {/* WebGL Fallback Overlay */}
        {hasWebglError && (
          <div
            data-testid="studio3d-webgl-error"
            role="alert"
            className="absolute inset-0 z-50 flex items-center justify-center bg-[#0D0B0A] p-6 text-center"
          >
            <div className="max-w-md space-y-3 rounded-2xl border border-[#D9B36C]/25 bg-[#161210] p-6 shadow-2xl">
              <p className="text-sm font-semibold text-[#FDA4AF]">{t('studio3d.webglErrorTitle')}</p>
              <p className="text-xs text-[#B8ABA0] leading-relaxed">
                {t('studio3d.webglErrorFallback')}
              </p>
              {onFallbackTo2D && (
                <button
                  type="button"
                  data-testid="webgl-fallback-2d-btn"
                  onClick={onFallbackTo2D}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-xs font-bold text-[#14100C] transition-colors cursor-pointer"
                >
                  {isZh ? '切换到 2D 经典视图' : 'Switch to 2D Classic'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Center Pot Telemetry (anchored strictly inside the pot exclusion zone, clear of 3D board cards) */}
        <div
          style={{ top: `${layoutMetrics.potTopPx}px` }}
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[calc(100%-24px)]"
        >
          <div
            data-testid="table-pot-pill"
            className={`inline-flex items-center justify-center bg-[#161210]/96 border border-[#D9B36C]/45 shadow-[0_8px_24px_rgba(4,3,2,0.68)] ${
              potPills && potPills.length > 1
                ? 'flex-nowrap sm:flex-wrap gap-1 sm:gap-2 rounded-full px-2.5 py-1 sm:px-4 sm:py-1.5'
                : 'gap-1.5 sm:gap-2 rounded-full px-3 py-1 sm:px-4 sm:py-1.5'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full bg-[#D9B36C] shadow-[0_0_8px_#D9B36C] shrink-0"
              aria-hidden="true"
            />
            <span
              className={`text-[11px] sm:text-xs font-semibold text-[#B8ABA0] whitespace-nowrap ${
                potPills && potPills.length > 1 ? 'hidden sm:inline' : ''
              }`}
            >
              {streetLabel}
            </span>
            {potPills && potPills.length > 1 ? (
              potPills.map((pot, idx) => (
                <span
                  key={`${pot.kind}-${pot.potIndex}`}
                  data-testid={idx === 0 ? 'table-pot-main' : `table-pot-side-${idx}`}
                  className="inline-flex items-center gap-0.5 sm:gap-1 whitespace-nowrap"
                >
                  <span
                    className={`text-[#D9B36C]/40 shrink-0 ${idx === 0 ? 'hidden sm:inline' : ''}`}
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-[#F5EFE6] whitespace-nowrap">
                    {pot.label}:
                  </span>
                  <span className="text-[11px] sm:text-sm font-bold font-mono tabular-nums text-[#D9B36C] whitespace-nowrap">
                    {pot.amountChips.toLocaleString()}
                  </span>
                </span>
              ))
            ) : (
              <>
                <span className="text-[#D9B36C]/40 shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-[#F5EFE6] whitespace-nowrap">
                  {t('studio3d.potLabel')}
                </span>
                <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#D9B36C] whitespace-nowrap">
                  {potText ?? `${potBb.toFixed(1)} bb`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Projected HTML Opponent Seat Plates (60fps DOM transform updates via refs, zero React rerenders) */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
          {opponentSeats.map((seat) => {
            const avatarId = inferAvatarId(seat, seatAvatars);
            const explicitFriend = seatAvatars?.[seat.seatIndex] === 'friend';
            const clickable = Boolean(onSelectBotSeat && !explicitFriend);
            const posMeta = seat.hidePosition
              ? null
              : getPositionBadgeMeta(seat.position, isZh);
            const actionBadge = getActionBadgeStyle(seat);
            const revealedCards =
              seat.revealCards && !seat.folded && seat.cards && seat.cards.length === 2
                ? seat.cards
                : null;
            const revealedAriaText = revealedCards
              ? ` · ${revealedCards.map(formatSpokenCard).join(' ')}`
              : '';
            const initPos = fallbackPosBySeat.get(seat.seatIndex);
            const initTransform = initPos
              ? `translate3d(${initPos.x.toFixed(1)}px, ${initPos.y.toFixed(1)}px, 0) translate(-50%, -50%)`
              : 'translate3d(50%, 120px, 0) translate(-50%, -50%)';

            const renderMiniCardChip = (card: Card, idx: number) => {
              const suitGlyph =
                card.suit === 's' ? '♠' : card.suit === 'h' ? '♥' : card.suit === 'd' ? '♦' : '♣';
              const suitInk = fourColorDeck
                ? card.suit === 'h'
                  ? 'text-[#B81D30]'
                  : card.suit === 'd'
                    ? 'text-[#184EA8]'
                    : card.suit === 'c'
                      ? 'text-[#0C663D]'
                      : 'text-[#181514]'
                : card.suit === 'h' || card.suit === 'd'
                  ? 'text-[#B81D30]'
                  : 'text-[#181514]';
              return (
                <span
                  key={`${card.rank}${card.suit}-${idx}`}
                  data-testid={`projected-seat-card-${seat.seatIndex}-${idx}`}
                  className={`inline-flex items-center justify-center rounded bg-[#F9F5EC] border border-[#D9B36C]/70 px-1 py-px text-[10px] sm:text-[11px] font-black font-mono leading-none tracking-tight shadow-sm ${suitInk}`}
                >
                  {card.rank === 'T' ? '10' : card.rank}
                  {suitGlyph}
                </span>
              );
            };

            return (
              <div
                key={seat.seatIndex}
                ref={(node) => {
                  if (node) {
                    seatElRefs.current.set(seat.seatIndex, node);
                  } else {
                    seatElRefs.current.delete(seat.seatIndex);
                  }
                }}
                data-testid={`projected-seat-${seat.seatIndex}`}
                data-eliminated={seat.eliminated ? 'true' : undefined}
                style={{ transform: initTransform }}
                className="pointer-events-auto absolute top-0 left-0 will-change-transform"
              >
                <button
                  type="button"
                  disabled={!clickable}
                  aria-haspopup={clickable ? 'dialog' : undefined}
                  title={
                    clickable
                      ? isZh
                        ? `查看 ${seat.label} 的牌友档案`
                        : `View ${seat.label}'s club profile`
                      : undefined
                  }
                  onClick={() => clickable && onSelectBotSeat?.(seat.seatIndex)}
                  aria-label={
                    (seat.eliminated
                      ? `${seat.label} · ${isZh ? '已淘汰' : 'Eliminated'}${revealedAriaText}`
                      : `${seat.label} · ${seat.position} · ${seat.stackText ?? `${seat.stackBb.toFixed(1)} bb`}${revealedAriaText}`) +
                    (clickable ? ` · ${isZh ? '查看牌友档案' : 'Inspect profile'}` : '')
                  }
                  className={`group relative w-[142px] sm:w-[162px] rounded-xl border px-1.5 sm:px-2 py-1.5 text-left transition-[border-color,box-shadow,background-color,transform] duration-150 shadow-[0_10px_24px_rgba(4,3,2,0.62)] ${
                    clickable
                      ? 'cursor-pointer hover:border-[#D9B36C]/70 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#D9B36C] focus-visible:outline-offset-2'
                      : 'cursor-default'
                  } ${
                    seat.isWinner
                      ? 'bg-[#241B10] border-[#E7C787] ring-2 ring-[#D9B36C]/50'
                      : seat.isActiveTurn
                        ? 'bg-[#1F1915] border-[#D9B36C] ring-2 ring-[#D9B36C]/45 shadow-[0_0_20px_rgba(217,179,108,0.34)]'
                        : seat.eliminated
                          ? 'bg-[#140D0E] border-[#D94254]/40 border-dashed'
                          : seat.folded
                            ? 'bg-[#110D0B] border-[#D9B36C]/15'
                            : 'bg-[#161210] border-[#D9B36C]/30'
                  }`}
                >
                  {/* Top Row: Avatar + Dealer D + Name + Position */}
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className="relative shrink-0">
                      <BotAvatar
                        id={avatarId}
                        name={seat.label}
                        size="xs"
                        active={seat.isActiveTurn}
                        folded={seat.folded}
                        eliminated={seat.eliminated}
                        accentColor={seat.accentColor}
                        className="w-5 h-5 sm:w-7 sm:h-7"
                      />
                      {seat.isDealer && (
                        <span
                          data-testid={`dealer-badge-${seat.seatIndex}`}
                          title={
                            isZh
                              ? '庄家位 (D)：翻牌后最后行动'
                              : 'Dealer Button (D): acts last after the flop'
                          }
                          className="absolute -left-1 -bottom-0.5 z-10 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#D9B36C] text-[#14100C] text-[8px] sm:text-[9px] font-black flex items-center justify-center border border-[#0D0B0A] shadow"
                        >
                          D
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-0.5 sm:gap-1">
                        <span
                          className={`text-[11px] sm:text-xs font-bold leading-tight truncate ${
                            seat.eliminated
                              ? 'text-[#B8ABA0] line-through decoration-[#FDA4AF]/60'
                              : seat.folded
                                ? 'text-[#B8ABA0]'
                                : 'text-[#F5EFE6]'
                          }`}
                        >
                          {seat.label}
                        </span>
                        {posMeta && (
                          <span
                            data-testid={`seat-position-${seat.seatIndex}`}
                            title={posMeta.title}
                            className={`px-1 py-px rounded border text-[9px] font-extrabold leading-none tracking-tight shrink-0 ${posMeta.tone}`}
                          >
                            {posMeta.short}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {clickable && (
                    <span
                      data-testid={`seat-inspect-cue-${seat.seatIndex}`}
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 z-20 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#2B2214] border border-[#D9B36C]/70 text-[#E7C787] shadow-[0_2px_6px_rgba(4,3,2,0.7)] group-hover:bg-[#D9B36C] group-hover:text-[#14100C] transition-colors"
                    >
                      <Info className="w-2.5 h-2.5 stroke-[2.5]" />
                    </span>
                  )}

                  {/* Bottom Row: Tabular Stack + Live Action/Bet Pill */}
                  <div className="mt-1 flex items-center justify-between gap-1 min-w-0">
                    <span
                      className={`text-[11px] sm:text-xs font-bold font-mono tabular-nums leading-none truncate ${
                        seat.eliminated || seat.folded ? 'text-[#B8ABA0]' : 'text-[#D9B36C]'
                      }`}
                    >
                      {seat.stackText ?? `${seat.stackBb.toFixed(1)} bb`}
                    </span>
                    {revealedCards ? (
                      <span
                        data-testid={`projected-seat-cards-${seat.seatIndex}`}
                        className="inline-flex items-center gap-0.5 sm:gap-1 shrink-0"
                      >
                        {revealedCards.map(renderMiniCardChip)}
                        {seat.eliminated && (
                          <span
                            data-testid={`eliminated-badge-${seat.seatIndex}`}
                            className="px-1 py-px rounded border text-[9px] font-extrabold leading-none bg-[#2A1217] text-[#FDA4AF] border-[#D94254]/55"
                          >
                            {isZh ? '淘汰' : 'OUT'}
                          </span>
                        )}
                      </span>
                    ) : (
                      actionBadge && (
                        <span
                          data-testid={
                            seat.isWinner
                              ? `winner-badge-${seat.seatIndex}`
                              : seat.eliminated
                                ? `eliminated-badge-${seat.seatIndex}`
                                : undefined
                          }
                          className={`px-1.5 py-0.5 rounded-md border text-[9px] sm:text-[10px] font-bold leading-none shrink-0 ${
                            seat.isWinner
                              ? 'font-mono tabular-nums whitespace-nowrap'
                              : 'truncate max-w-[76px] sm:max-w-[84px]'
                          } ${actionBadge.className}`}
                        >
                          {actionBadge.text}
                        </span>
                      )
                    )}
                  </div>
                  {revealedCards && seat.isWinner && (
                    <span
                      data-testid={`winner-badge-${seat.seatIndex}`}
                      className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full border text-[9px] sm:text-[10px] font-extrabold font-mono tabular-nums leading-none whitespace-nowrap shadow-md bg-[#D9B36C] text-[#14100C] border-[#E7C787]"
                    >
                      {seat.winnerLabel || 'WIN'}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom HUD Row: Hero HUD Strip + Floating Camera & Scene Popover (strictly above Action Dock safe zone) */}
        <div
          style={{ bottom: `${layoutMetrics.effectiveBottomInset}px` }}
          className="pointer-events-none absolute inset-x-3 sm:inset-x-4 z-40 flex items-end justify-between gap-2"
        >
          {/* Left Spacer on wider viewports so Hero HUD stays nicely centered */}
          <div className="hidden sm:block w-[42px] shrink-0" aria-hidden="true" />

          {/* Center Column: Showdown Winner Banner (above Hero HUD, keeping all 5 board cards unobstructed) + Hero HUD Strip */}
          {heroSeat || showWinnerBanner ? (
            <div className="pointer-events-none flex flex-col items-center gap-1.5 min-w-0 max-w-[calc(100%-56px)] sm:max-w-[520px]">
              {showWinnerBanner && (
                <div
                  data-testid="table-winner-banner"
                  className="pointer-events-auto animate-winner-pop inline-flex items-center gap-1.5 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-xl bg-gradient-to-r from-[#D9B36C] to-[#E7C787] text-[#14100C] text-[11px] sm:text-xs font-extrabold shadow-[0_8px_24px_rgba(217,179,108,0.42)] max-w-full"
                >
                  <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                  {winnerBannerLines && winnerBannerLines.length > 0 ? (
                    <div className="flex flex-col items-center gap-0.5 text-center leading-snug">
                      {winnerBannerLines.map((line, idx) => (
                        <span key={idx}>{line}</span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-center leading-snug truncate">
                      {resolvedWinningReason ? `${resolvedWinningReason} · ${winnerBanner}` : winnerBanner}
                    </span>
                  )}
                </div>
              )}

              {heroSeat && (
                <div
                  data-testid="hero-seat-zone"
                  className={`pointer-events-auto flex items-center gap-2 sm:gap-2.5 rounded-2xl border px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-[0_10px_28px_rgba(4,3,2,0.68)] max-w-full ${
                    heroSeat.isWinner
                      ? 'bg-[#241B10] border-[#E7C787] ring-2 ring-[#D9B36C]/45'
                      : heroSeat.isActiveTurn
                        ? 'bg-[#1F1915] border-[#D9B36C] ring-2 ring-[#D9B36C]/40'
                        : heroSeat.eliminated
                          ? 'bg-[#180E10] border-[#D94254]/55'
                          : 'bg-[#161210] border-[#D9B36C]/32'
                  }`}
                >
                  <div className="relative shrink-0">
                    <BotAvatar
                      id={heroAvatarId}
                      name={heroSeat.label}
                      size="xs"
                      active={heroSeat.isActiveTurn}
                      folded={heroSeat.folded}
                      eliminated={heroSeat.eliminated}
                      accentColor={heroSeat.accentColor}
                      className="w-7 h-7 sm:w-8 sm:h-8"
                    />
                    {heroSeat.isDealer && (
                      <span
                        data-testid={`dealer-badge-${heroSeat.seatIndex}`}
                        className="absolute -left-1 -bottom-0.5 z-10 w-4 h-4 rounded-full bg-[#D9B36C] text-[#14100C] text-[9px] font-black flex items-center justify-center border border-[#0D0B0A] shadow"
                      >
                        D
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex flex-col">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[#F5EFE6] truncate">
                        {heroSeat.label}
                      </span>
                      {heroPosMeta && (
                        <span
                          data-testid={`seat-position-${heroSeat.seatIndex}`}
                          title={heroPosMeta.title}
                          className={`px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-extrabold leading-none tracking-tight shrink-0 ${heroPosMeta.tone}`}
                        >
                          {heroPosMeta.short}
                        </span>
                      )}
                      <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-[#D9B36C] whitespace-nowrap">
                        {heroSeat.stackText ?? `${heroSeat.stackBb.toFixed(1)} bb`}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                      <span
                        data-testid="hero-hand-strength"
                        className="inline-flex items-center rounded-md bg-[#261E16] border border-[#D9B36C]/35 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#F5EFE6] truncate"
                      >
                        {resolvedHeroHandLabel || streetLabel}
                      </span>
                      {heroActionBadge && (
                        <span
                          data-testid={
                            heroSeat.isWinner
                              ? `winner-badge-${heroSeat.seatIndex}`
                              : heroSeat.eliminated
                                ? 'eliminated-badge-0'
                                : undefined
                          }
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none whitespace-nowrap shrink-0 ${
                            heroSeat.isWinner ? 'font-mono tabular-nums' : ''
                          } ${heroActionBadge.className}`}
                        >
                          {heroActionBadge.text}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div />
          )}

          {/* Floating Camera & Scene Popover */}
          <div ref={popoverContainerRef} className="pointer-events-auto relative shrink-0">
            {cameraPopoverOpen && (
              <div
                data-testid="studio3d-camera-popover"
                role="region"
                aria-label={isZh ? '3D 视角与牌桌场景设置' : '3D Camera & Scene Controls'}
                className="club-panel absolute bottom-full right-0 mb-2 z-50 w-[min(340px,calc(100vw-24px))] rounded-2xl p-3.5 text-[#F5EFE6] space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#D9B36C]/18 pb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D9B36C]">
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isZh ? '3D 视角与氛围' : '3D Camera & Scene'}</span>
                  </span>
                  <span className="hidden sm:inline text-[10px] font-mono text-[#B8ABA0]">
                    1–5 · P · M
                  </span>
                </div>

                {/* Camera Presets (1-5) */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#B8ABA0] inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                    <span>{isZh ? '机位视角 (1–5)' : 'Camera Angle (1–5)'}</span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {cameraOptions.map((cam) => {
                      const active = cameraPreset === cam.id;
                      return (
                        <button
                          key={cam.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectCamera(cam.id)}
                          className={`min-h-[36px] px-2 py-1 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#D9B36C] text-[#14100C] border-[#E7C787] font-bold'
                              : 'bg-[#1F1915] text-[#F5EFE6] border-[#D9B36C]/20 hover:border-[#D9B36C]/50'
                          }`}
                        >
                          <span>{cam.label}</span>
                          <span
                            className={`hidden sm:inline text-[9px] font-mono ${
                              active ? 'text-[#14100C]/75' : 'text-[#B8ABA0]'
                            }`}
                          >
                            {cam.keyHint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Felt Theme */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#B8ABA0] inline-flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                    <span>{isZh ? '台呢色调' : 'Felt Finish'}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {feltOptions.map((item) => {
                      const active = feltTheme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playUiDetent(effectiveSoundEnabled);
                            setFeltTheme(item.id);
                          }}
                          className={`min-h-[36px] px-1.5 sm:px-2 py-1 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#2B2214] text-[#E7C787] border-[#D9B36C]'
                              : 'bg-[#1F1915] text-[#F5EFE6] border-[#D9B36C]/20 hover:border-[#D9B36C]/50'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-[#F5EFE6]/40 shrink-0"
                            style={{ backgroundColor: item.swatch }}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lighting */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#B8ABA0] inline-flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                    <span>{isZh ? '灯光氛围' : 'Lighting'}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {lightingOptions.map((item) => {
                      const active = lighting === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playUiDetent(effectiveSoundEnabled);
                            setLighting(item.id);
                          }}
                          className={`min-h-[36px] px-1.5 sm:px-2 py-1 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#2B2214] text-[#E7C787] border-[#D9B36C]'
                              : 'bg-[#1F1915] text-[#F5EFE6] border-[#D9B36C]/20 hover:border-[#D9B36C]/50'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ambient Props & Orbit Lock Toggles */}
                <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#D9B36C]/15">
                  <button
                    type="button"
                    data-testid="toggle-table-props"
                    aria-pressed={showProps}
                    onClick={() => {
                      playUiDetent(effectiveSoundEnabled);
                      setShowProps((v) => !v);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      showProps
                        ? 'bg-[#2B2214] text-[#E7C787] border-[#D9B36C]/60'
                        : 'bg-[#1F1915] text-[#B8ABA0] border-[#D9B36C]/20 hover:text-[#F5EFE6]'
                    }`}
                  >
                    <Wine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {showProps ? t('studio3d.propsOn') : t('studio3d.propsOff')}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="studio3d-orbit-toggle"
                    aria-pressed={effectiveOrbit}
                    onClick={() => {
                      playUiDetent(effectiveSoundEnabled);
                      setOrbitEnabled((v) => !v);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      effectiveOrbit
                        ? 'bg-[#2B2214] text-[#E7C787] border-[#D9B36C]/60'
                        : 'bg-[#1F1915] text-[#B8ABA0] border-[#D9B36C]/20 hover:text-[#F5EFE6]'
                    }`}
                  >
                    <Move3d className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {isZh
                        ? effectiveOrbit
                          ? '旋转开启'
                          : '旋转锁定'
                        : effectiveOrbit
                          ? 'Orbit On'
                          : 'Orbit Locked'}
                    </span>
                  </button>

                  {showSoundToggle && (
                    <button
                      type="button"
                      data-testid="toggle-table-sfx"
                      aria-pressed={effectiveSoundEnabled}
                      onClick={toggleSound}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        effectiveSoundEnabled
                          ? 'bg-[#0F2920] text-[#A7F3D0] border-[#2EB886]/45'
                          : 'bg-[#1F1915] text-[#B8ABA0] border-[#D9B36C]/20 hover:text-[#F5EFE6]'
                      }`}
                    >
                      {effectiveSoundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {effectiveSoundEnabled ? t('studio3d.soundOn') : t('studio3d.soundOff')}
                      </span>
                    </button>
                  )}

                  {onToggleFourColor && (
                    <button
                      type="button"
                      aria-pressed={fourColorDeck}
                      onClick={onToggleFourColor}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        fourColorDeck
                          ? 'bg-[#0F2920] text-[#A7F3D0] border-[#2EB886]/45'
                          : 'bg-[#1F1915] text-[#B8ABA0] border-[#D9B36C]/20 hover:text-[#F5EFE6]'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {fourColorDeck ? t('common.fourColorShort') : t('common.twoColorShort')}
                      </span>
                    </button>
                  )}

                  {onToggleTheater && (
                    <button
                      type="button"
                      data-testid="studio3d-theater-toggle"
                      aria-pressed={isTheater}
                      onClick={onToggleTheater}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border bg-[#1F1915] text-[#E7C787] border-[#D9B36C]/30 hover:border-[#D9B36C] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {isTheater ? (
                        <Minimize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {isTheater ? t('studio3d.exitTheater') : t('studio3d.theater')}
                      </span>
                    </button>
                  )}

                  {onDealSample && (
                    <button
                      type="button"
                      onClick={onDealSample}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors col-span-2"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t('studio3d.dealNew')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCameraPopoverOpen(false)}
                    className="min-h-[36px] px-2.5 py-1 rounded-xl text-[11px] font-semibold border bg-[#161210] hover:bg-[#1F1915] border-[#D9B36C]/20 text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors col-span-2"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('common.close')}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {hasOrbited && (
                <button
                  type="button"
                  data-testid="studio3d-reset-camera"
                  onClick={handleResetCamera}
                  aria-label={isZh ? '重置视角 (0)' : 'Reset camera view (0)'}
                  title={isZh ? '重置视角 · 快捷键 0 或双击牌桌' : 'Reset view · Key 0 or double-click felt'}
                  className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border bg-[#261D11]/95 hover:bg-[#332717] text-[#E7C787] border-[#D9B36C]/55 inline-flex items-center justify-center gap-1.5 text-xs font-semibold shadow-[0_8px_22px_rgba(4,3,2,0.6)] cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{isZh ? '复位' : 'Reset'}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="studio3d-camera-trigger"
                aria-expanded={cameraPopoverOpen}
                aria-label={isZh ? '3D 视角与牌桌场景设置' : '3D Camera & Scene'}
                onClick={() => {
                  playUiDetent(effectiveSoundEnabled);
                  setCameraPopoverOpen((v) => !v);
                }}
                className={`min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold shadow-[0_8px_22px_rgba(4,3,2,0.6)] cursor-pointer transition-colors ${
                  cameraPopoverOpen
                    ? 'bg-[#D9B36C] text-[#14100C] border-[#E7C787] font-bold'
                    : 'bg-[#161210] text-[#F5EFE6] border-[#D9B36C]/35 hover:border-[#D9B36C]/70'
                }`}
              >
                <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{isZh ? '视角' : 'Camera'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
