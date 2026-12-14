import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Move3d,
  Palette,
  RefreshCw,
  Sun,
  Volume2,
  VolumeX,
  Wine,
} from 'lucide-react';
import type { Card } from '../poker/types';
import {
  PokerScene3D,
  type CameraPresetId,
  type ClubVenue3DId,
  type LightingPresetId,
} from '../three/PokerScene3D';
import type { Seat3DSpec } from '../three/models';
import type { CardStyle, FeltThemeId } from '../three/textures';
import { useLocale } from '../i18n/LocaleContext';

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
}

export function Studio3DTable({
  board,
  potBb,
  potText,
  streetLabel,
  seats,
  venueId = 'brooklyn',
  fourColorDeck,
  onToggleFourColor,
  cardStyle = 'classic',
  onToggleCardStyle,
  soundEnabled: soundEnabledProp,
  onToggleSound,
  showSoundToggle = true,
  onDealSample,
  fullViewport = false,
  fillParent = false,
  isTheater = false,
  onToggleTheater,
  onFallbackTo2D,
}: Studio3DTableProps) {
  const { locale, t } = useLocale();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PokerScene3D | null>(null);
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
  const [isShortViewport, setIsShortViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerHeight < 480
  );
  // Auto-collapse the 3D bottom dock on short landscape viewports (<480px height) so the 3D table stays unobstructed
  const [dockVisible, setDockVisible] = useState<boolean>(
    () => !(typeof window !== 'undefined' && window.innerHeight < 480)
  );
  const [isNarrow, setIsNarrow] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  // Embedded mobile tables default to orbit-locked so one-finger vertical swipes keep scrolling the page
  const [orbitEnabled, setOrbitEnabled] = useState<boolean>(
    () => !(typeof window !== 'undefined' && window.innerWidth < 640 && !fullViewport && !isTheater)
  );
  const orbitLockable = isNarrow && !fullViewport && !isTheater;
  const effectiveOrbit = !orbitLockable || orbitEnabled;
  const [hasWebglError, setHasWebglError] = useState(false);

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

  // Mount Three.js controller once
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
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount/dispose once per component lifecycle; updates flow through dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onResize = () => {
      setIsNarrow(window.innerWidth < 640);
      const short = window.innerHeight < 480;
      setIsShortViewport((prev) => {
        if (short && !prev) {
          setDockVisible(false);
        }
        return short;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    sceneRef.current?.setOrbitEnabled(effectiveOrbit);
  }, [effectiveOrbit, hasWebglError]);

  // Rebuild dynamic hand layer ONLY when hand state / deck color / card style changes (skip redundant initial mount!)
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

  // Lightweight setters: never rebuild cards/chips/plaques when toggling felt, light, props, or audio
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

  // Keyboard shortcuts: 1-5 camera presets, H toggle dock, P toggle ambient props, M toggle SFX
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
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
      } else if (e.key.toLowerCase() === 'h') {
        setDockVisible((v) => !v);
      } else if (e.key.toLowerCase() === 'p') {
        setShowProps((v) => !v);
      } else if (e.key.toLowerCase() === 'm') {
        toggleSoundRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectCamera = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  };

  const containerHeightClass = fillParent
    ? 'h-full min-h-0'
    : fullViewport
      ? 'h-[calc(100vh-116px)] min-h-[520px]'
      : 'h-[320px] sm:h-[clamp(440px,calc(100vh-385px),680px)]';

  const frameClass = fillParent
    ? 'relative w-full h-full min-h-0 flex flex-col bg-[#0A111D] select-none overflow-hidden'
    : `relative w-full ${containerHeightClass} flex flex-col rounded-2xl overflow-hidden border border-white/12 bg-[#0A111D] shadow-2xl select-none`;

  const heroSeat = seats.find((s) => s.isHero);
  const activeSeat = seats.find((s) => s.isActiveTurn);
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
    return locale === 'zh-CN' ? `${suitLabel}${rankDisplay}` : `${rankDisplay} of ${suitLabel}`;
  };
  const emptyLabel = locale === 'zh-CN' ? '无' : 'none';
  const cardSep = locale === 'zh-CN' ? '、' : ', ';
  const boardText = board.length > 0 ? board.map(formatSpokenCard).join(cardSep) : emptyLabel;
  const heroCardsText =
    heroSeat?.cards && heroSeat.cards.length > 0
      ? heroSeat.cards.map(formatSpokenCard).join(cardSep)
      : emptyLabel;
  const srTableSummary =
    locale === 'zh-CN'
      ? `3D 牌桌状态：${streetLabel}，底池 ${potText || `${potBb}bb`}，公共牌 ${boardText}，我方手牌 ${heroCardsText}${activeSeat ? `，当前行动 ${activeSeat.position}` : ''}。`
      : `3D Poker Table: ${streetLabel}, Pot ${potText || `${potBb}bb`}, Board ${boardText}, Hero cards ${heroCardsText}${activeSeat ? `, Active seat ${activeSeat.position}` : ''}.`;

  return (
    <div className={frameClass}>
      {/* Screen-reader summary for the 3D WebGL poker stage (readable on demand without live-region tick spam) */}
      <div className="sr-only" role="region" aria-label={t('table.view3D')}>
        {srTableSummary}
      </div>
      {/* Unobstructed Three.js WebGL Stage (bottom controls sit cleanly below, never covering Hero cards or plates) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {/* Full-bleed Three.js WebGL Canvas Mount */}
        <div
          ref={mountRef}
          data-testid="threejs-poker-canvas"
          aria-hidden="true"
          className={`w-full h-full ${effectiveOrbit ? 'cursor-grab active:cursor-grabbing' : ''}`}
        />

        {/* Soft club edge vignette so the 3D stage blends seamlessly into the midnight-navy frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(10,17,29,0.55)_100%)]"
        />

      {hasWebglError && (
        <div
          data-testid="studio3d-webgl-error"
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[#0A111D] p-6 text-center"
        >
          <div className="max-w-md space-y-3">
            <p className="text-sm font-semibold text-rose-300">{t('studio3d.webglErrorTitle')}</p>
            <p className="text-xs text-[#9BAEC8] leading-relaxed">
              {t('studio3d.webglErrorFallback')}
            </p>
            {onFallbackTo2D && (
              <button
                type="button"
                data-testid="webgl-fallback-2d-btn"
                onClick={onFallbackTo2D}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F2C45A] hover:bg-[#f6d27a] text-xs font-bold text-[#111622] transition-colors cursor-pointer"
              >
                {locale === 'zh-CN' ? '切换到 2D 经典视图' : 'Switch to 2D Classic'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Responsive Top Header Overlay: Club Telemetry + Controls (solid opaque backing, NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3.5 sm:right-3.5 flex items-center justify-between gap-1.5">
        {/* Top-Left Pot & Street Pill matching 2D Table2DStage pot badge */}
        <div className="min-w-0 flex items-center gap-2 bg-[#0B1220]/92 border border-white/15 rounded-full px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs shadow-lg overflow-hidden">
          <span className="w-2 h-2 rounded-full bg-[#F2C45A] shrink-0" aria-hidden="true" />
          <span className="text-[#D6E3F4] font-semibold truncate">{streetLabel}</span>
          <span className="text-white/25 shrink-0">·</span>
          <span className="text-[#F2C45A] font-bold font-mono tabular-nums whitespace-nowrap shrink-0">
            <span className="hidden sm:inline text-[#9BAEC8] font-sans font-semibold mr-1">
              {t('studio3d.potLabel')}
            </span>
            {potText ?? `${potBb.toFixed(1)} bb`}
          </span>
        </div>

        {/* Top-Right Compact Orbit + Theater + Hide/Show Dock Toggles */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {orbitLockable && (
            <button
              type="button"
              data-testid="studio3d-orbit-toggle"
              aria-pressed={orbitEnabled}
              onClick={() => setOrbitEnabled((v) => !v)}
              aria-label={
                orbitEnabled
                  ? locale === 'zh-CN' ? '锁定旋转，恢复页面滚动' : 'Lock orbit and scroll page'
                  : locale === 'zh-CN' ? '解锁旋转视角' : 'Unlock 3D orbit'
              }
              className={`px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                orbitEnabled
                  ? 'bg-[#F2C45A]/18 border-[#F2C45A]/50 text-[#F2C45A]'
                  : 'bg-[#0B1220]/92 border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30'
              }`}
            >
              <Move3d className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{locale === 'zh-CN' ? (orbitEnabled ? '旋转' : '已锁定') : orbitEnabled ? 'Orbit' : 'Locked'}</span>
            </button>
          )}
          {onToggleTheater && (
            <button
              type="button"
              data-testid="studio3d-theater-toggle"
              aria-pressed={isTheater}
              onClick={onToggleTheater}
              aria-label={isTheater ? t('studio3d.exitTheater') : t('studio3d.theater')}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-[#0B1220]/92 border border-white/15 text-[#F2C45A] hover:text-white hover:border-[#F2C45A]/50 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {isTheater ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('studio3d.exitTheater')}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('studio3d.theater')}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            aria-pressed={dockVisible}
            onClick={() => setDockVisible((v) => !v)}
            aria-label={dockVisible ? t('studio3d.hideDock') : t('studio3d.showDock')}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-[#0B1220]/92 border border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {dockVisible ? (
              <>
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t('studio3d.hideDock')}</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t('studio3d.showDock')}</span>
              </>
            )}
          </button>
        </div>
      </div>
      </div>

      {/* Collapsible Bottom 3D Controls Bar (TurnRiver Club midnight-navy + champagne-gold styling) */}
      {dockVisible && (
        <div className="relative shrink-0 border-t border-white/10 bg-[#0D1626] overflow-hidden">
          <div
            className={`${
              isShortViewport
                ? 'no-scrollbar flex flex-nowrap overflow-x-auto pr-8'
                : 'no-scrollbar flex flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible'
            } items-center justify-between gap-1.5 sm:gap-2 px-2.5 py-2 sm:px-3.5 sm:py-2.5`}
          >
            {/* Camera Angle Selector */}
            <div
              className={`flex ${
                isShortViewport ? 'flex-nowrap shrink-0' : 'flex-nowrap shrink-0 sm:flex-wrap'
              } items-center gap-1 sm:gap-1.5`}
            >
              <span className="text-[11px] font-semibold text-[#9BAEC8] inline-flex items-center gap-1 mr-0.5 sm:mr-1 shrink-0">
                <Camera className="w-3.5 h-3.5 text-[#F2C45A]" aria-hidden="true" />
                <span className="hidden md:inline">{t('studio3d.cameraLabel')}</span>
              </span>
              {(
                [
                  { id: 'hero', label: t('studio3d.camHero') },
                  { id: 'broadcast', label: t('studio3d.camBroadcast') },
                  { id: 'topdown', label: t('studio3d.camTopDown') },
                  { id: 'closeup', label: t('studio3d.camCloseUp') },
                  { id: 'rail', label: t('studio3d.camRail') },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  aria-pressed={cameraPreset === cam.id}
                  onClick={() => handleSelectCamera(cam.id)}
                  className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-[#F2C45A] text-[#111622] font-bold shadow-sm'
                      : 'bg-[#131E30] text-[#C7D5E8] hover:text-white border border-white/12 hover:border-white/25'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            {/* Right Controls: Felt Finish, Lighting, Props (+ optional SFX/Deck/Deal when standalone) */}
            <div
              className={`flex ${
                isShortViewport ? 'flex-nowrap shrink-0' : 'flex-nowrap shrink-0 sm:flex-wrap'
              } items-center gap-1.5 sm:gap-2`}
            >
            <select
              aria-label={t('studio3d.feltLabel')}
              value={feltTheme}
              onChange={(e) => setFeltTheme(e.target.value as FeltThemeId)}
              className="club-select bg-[#131E30] border border-white/15 hover:border-white/25 rounded-lg px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#D6E3F4] cursor-pointer shrink-0 transition-colors"
            >
              <option value="emerald">{t('studio3d.feltEmerald')}</option>
              <option value="navy">{t('studio3d.feltNavy')}</option>
              <option value="crimson">{t('studio3d.feltCrimson')}</option>
            </select>

            <div className="inline-flex items-center gap-1 shrink-0">
              <Sun className="w-3.5 h-3.5 text-[#F2C45A] hidden sm:inline" aria-hidden="true" />
              <select
                aria-label={t('studio3d.lightingLabel')}
                value={lighting}
                onChange={(e) => setLighting(e.target.value as LightingPresetId)}
                className="club-select bg-[#131E30] border border-white/15 hover:border-white/25 rounded-lg px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-[#D6E3F4] cursor-pointer transition-colors"
              >
                <option value="studio">{t('studio3d.lightStudio')}</option>
                <option value="daylight">{t('studio3d.lightDaylight')}</option>
                <option value="lounge">{t('studio3d.lightLounge')}</option>
              </select>
            </div>

            <button
              type="button"
              data-testid="toggle-table-props"
              aria-pressed={showProps}
              onClick={() => setShowProps((v) => !v)}
              className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                showProps
                  ? 'bg-[#F2C45A]/15 border-[#F2C45A]/45 text-[#F2C45A]'
                  : 'bg-[#131E30] border-white/12 text-[#9BAEC8] hover:text-white'
              }`}
            >
              <Wine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showProps ? t('studio3d.propsOn') : t('studio3d.propsOff')}</span>
            </button>

            {showSoundToggle && (
              <button
                type="button"
                data-testid="toggle-table-sfx"
                aria-pressed={effectiveSoundEnabled}
                onClick={toggleSound}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  effectiveSoundEnabled
                    ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                    : 'bg-[#131E30] border-white/12 text-[#9BAEC8] hover:text-white'
                }`}
              >
                {effectiveSoundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{effectiveSoundEnabled ? t('studio3d.soundOn') : t('studio3d.soundOff')}</span>
              </button>
            )}

            {onToggleFourColor && (
              <button
                type="button"
                aria-pressed={fourColorDeck}
                onClick={onToggleFourColor}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  fourColorDeck
                    ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                    : 'bg-[#131E30] border-white/12 text-[#9BAEC8] hover:text-white'
                }`}
              >
                <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{fourColorDeck ? t('common.fourColorShort') : t('common.twoColorShort')}</span>
              </button>
            )}

            {onDealSample && (
              <button
                type="button"
                onClick={onDealSample}
                className="px-3 py-1 text-[11px] sm:text-xs font-bold rounded-lg bg-[#F2C45A] hover:bg-[#f6d27a] text-[#111622] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('studio3d.dealNew')}</span>
              </button>
            )}
            </div>
          </div>
          {/* Right-edge gradient fade cue only when short landscape viewport uses horizontal scroll */}
          {isShortViewport && (
            <div
              aria-hidden="true"
              data-testid="studio3d-dock-scroll-cue"
              className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-gradient-to-l from-[#0D1626] via-[#0D1626]/85 to-transparent"
            />
          )}
        </div>
      )}
    </div>
  );
}
