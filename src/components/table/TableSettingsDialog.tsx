import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, Palette, RotateCcw, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import type {
  ArenaSize,
  HeroPositionLock,
} from '../../poker/tableEngine';
import { BOT_ROSTER, type BotId } from '../../data/botsAndVenues';
import type { PlayArenaSettings } from '../../store/useClubStore';
import { useLocale } from '../../i18n/LocaleContext';
import { normalizeAiDifficulty } from '../../ai/types';
import { BotAvatar } from '../ui/BotAvatar';

export type { PlayArenaSettings };

export interface TableSettingsDialogProps {
  open: boolean;
  settings: PlayArenaSettings;
  isCupFormat: boolean;
  isFreezeoutFormat?: boolean;
  bigBlindChips: number;
  fourColorDeck?: boolean;
  onToggleFourColor?: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  nickname?: string;
  onUpdateNickname?: (nickname: string) => void;
  onOpenTerms?: () => void;
  onApply: (next: PlayArenaSettings, requiresReset: boolean) => void;
  onResetDefaults: () => PlayArenaSettings;
  onClose: () => void;
}

function normalizeAnte(ante?: number): 0 | 0.1 | 0.25 {
  if (ante === 0.25) return 0.25;
  if (ante === 0.1) return 0.1;
  return 0;
}

function resizeBotIds(current: BotId[], seatCount: ArenaSize): BotId[] {
  const needed = Math.max(1, seatCount - 1);
  const next = current.slice(0, needed);
  const pool = BOT_ROSTER.map((b) => b.id);
  for (const id of pool) {
    if (next.length >= needed) break;
    if (!next.includes(id)) next.push(id);
  }
  while (next.length < needed) {
    next.push(pool[next.length % pool.length]);
  }
  return next;
}

function needsHandReset(prev: PlayArenaSettings, next: PlayArenaSettings): boolean {
  if (prev.tableSize !== next.tableSize) return true;
  if (prev.startingStackBb !== next.startingStackBb) return true;
  if (prev.anteBb !== next.anteBb) return true;
  if (prev.straddleEnabled !== next.straddleEnabled) return true;
  if (prev.heroPositionLock !== next.heroPositionLock) return true;
  if (prev.botIds.length !== next.botIds.length) return true;
  return prev.botIds.some((id, idx) => next.botIds[idx] !== id);
}

export function TableSettingsDialog({
  open,
  settings,
  isCupFormat,
  isFreezeoutFormat = false,
  bigBlindChips,
  fourColorDeck = false,
  onToggleFourColor,
  soundEnabled = true,
  onToggleSound,
  nickname = '',
  onUpdateNickname,
  onOpenTerms,
  onApply,
  onResetDefaults,
  onClose,
}: TableSettingsDialogProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  const [draft, setDraft] = useState<PlayArenaSettings>(settings);
  const [draftNickname, setDraftNickname] = useState(nickname);

  useEffect(() => {
    if (open) {
      setDraft({
        ...settings,
        anteBb: normalizeAnte(settings.anteBb),
        botIds: resizeBotIds(settings.botIds, settings.tableSize),
      });
      setDraftNickname(nickname);
    }
  }, [open, settings, nickname]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleSeatCountChange = (size: ArenaSize) => {
    setDraft((prev) => {
      const nextLock: HeroPositionLock =
        prev.heroPositionLock === 'CO' && size < 4 ? 'ROTATE' : prev.heroPositionLock;
      return {
        ...prev,
        tableSize: size,
        heroPositionLock: nextLock,
        straddleEnabled: size < 4 ? false : prev.straddleEnabled,
        botIds: resizeBotIds(prev.botIds, size),
      };
    });
  };

  const handleSeatBotChange = (slotIdx: number, botId: BotId) => {
    setDraft((prev) => {
      const nextIds = [...prev.botIds];
      nextIds[slotIdx] = botId;
      return { ...prev, botIds: nextIds };
    });
  };

  const willReset = needsHandReset(settings, draft);

  const handleConfirm = () => {
    if (onUpdateNickname && draftNickname.trim() !== nickname.trim()) {
      onUpdateNickname(draftNickname);
    }
    onApply(draft, willReset);
    onClose();
  };

  const handleReset = () => {
    const defaults = onResetDefaults();
    setDraft(defaults);
  };

  const pillClass = (active: boolean, disabled = false) =>
    `min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 inline-flex flex-col items-center justify-center leading-tight ${
      disabled
        ? 'bg-[#110D0B] border-[#D9B36C]/10 text-[#7A6F67] cursor-not-allowed opacity-60'
        : active
          ? 'bg-[#D9B36C] border-[#D9B36C] text-[#14100C] font-bold cursor-pointer shadow-sm'
          : 'bg-[#1F1915] border-[#D9B36C]/22 text-[#F5EFE6] hover:bg-[#2B231D] hover:border-[#D9B36C]/48 cursor-pointer'
    }`;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="table-settings-dialog"
      onCancel={onClose}
      onClose={onClose}
      onPointerDown={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        pressedOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
          return;
        }
        if (pressedOutsideRef.current && isOutsideDialog(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="w-[min(620px,calc(100vw-1.5rem))] rounded-2xl p-0 bg-[#161210] text-[#F5EFE6] border border-[#D9B36C]/30 shadow-[0_24px_64px_rgba(4,2,2,0.82)] overflow-hidden"
    >
      {open && (
        <div className="flex flex-col max-h-[calc(100dvh-2rem)]">
          {/* Sticky Header */}
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D9B36C]/18 bg-[#110D0B] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#D9B36C]/15 border border-[#D9B36C]/38 text-[#D9B36C] inline-flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 id={titleId} className="text-lg font-bold text-[#F5EFE6] leading-tight">
                  {isZh ? '牌桌与电脑设置' : 'Table & Bot Settings'}
                </h1>
                <p className="text-xs text-[#B8ABA0] leading-snug">
                  {isZh
                    ? '自定义电脑强度、出牌速度、筹码深度、规则与对手阵容'
                    : 'Customize bot skill, pace, stack depth, house rules & lineup'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? '关闭设置' : 'Close settings'}
              className="min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Settings Body */}
          <div className="p-5 space-y-5 overflow-y-auto">
            {onUpdateNickname && (
              <section className="space-y-2">
                <label
                  htmlFor={`${titleId}-nickname`}
                  className="block font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]"
                >
                  {isZh ? '玩家昵称' : 'Display Name'}
                </label>
                <input
                  id={`${titleId}-nickname`}
                  data-testid="setting-nickname-input"
                  name="nickname"
                  type="text"
                  maxLength={18}
                  enterKeyHint="done"
                  autoComplete="nickname"
                  value={draftNickname}
                  onChange={(e) => setDraftNickname(e.target.value)}
                  placeholder={isZh ? '留空显示为“你”' : 'Leave blank to show "You"'}
                  className="min-h-[40px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-sm text-[#F5EFE6] placeholder:text-[#7A6F67]"
                />
              </section>
            )}

            {/* Quick Display & Audio Controls (always accessible on mobile where header hides secondary tools) */}
            {(onToggleFourColor || onToggleSound || onOpenTerms) && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                    {isZh ? '牌面与音效' : 'Display & Audio'}
                  </h2>
                  <span className="text-xs text-[#6EE7B7] font-medium">
                    {isZh ? '即时生效' : 'Applies immediately'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {onToggleFourColor && (
                    <button
                      type="button"
                      data-testid="setting-four-color"
                      aria-pressed={fourColorDeck}
                      onClick={onToggleFourColor}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        fourColorDeck
                          ? 'bg-[#0F4D3A]/85 border-[#2EB886]/55 text-[#A7F3D0]'
                          : 'bg-[#1F1915] border-[#D9B36C]/22 text-[#F5EFE6] hover:bg-[#2B231D]'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{isZh ? '四色牌面' : '4-Color Deck'}</span>
                    </button>
                  )}
                  {onToggleSound && (
                    <button
                      type="button"
                      data-testid="setting-sound"
                      aria-pressed={soundEnabled}
                      onClick={onToggleSound}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        soundEnabled
                          ? 'bg-[#0F4D3A]/85 border-[#2EB886]/55 text-[#A7F3D0]'
                          : 'bg-[#1F1915] border-[#D9B36C]/22 text-[#B8ABA0] hover:text-[#F5EFE6]'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {soundEnabled
                          ? isZh
                            ? '音效已开'
                            : 'Sound On'
                          : isZh
                            ? '已静音'
                            : 'Sound Off'}
                      </span>
                    </button>
                  )}
                  {onOpenTerms && (
                    <button
                      type="button"
                      data-testid="setting-open-terms"
                      onClick={() => {
                        onClose();
                        onOpenTerms();
                      }}
                      className="col-span-2 sm:col-span-1 min-h-[42px] px-3 py-2 rounded-xl border bg-[#1F1915] hover:bg-[#2B231D] border-[#D9B36C]/26 text-xs font-semibold text-[#E7C787] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{isZh ? '术语速查' : 'Poker Words'}</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Section 1: Bot Skill & Pace (Applies live) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                  {isZh ? '节奏与电脑强度' : 'Bot Skill & Pace'}
                </h2>
                <span className="text-[11px] text-[#6EE7B7] font-medium">
                  {isZh ? '即时生效' : 'Applies immediately'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] gap-3">
                <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '电脑难度' : 'Bot Skill'}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label={isZh ? '电脑难度' : 'Bot Skill'}>
                    {(
                      [
                        { id: 'relaxed', en: 'Relaxed', zh: '休闲' },
                        { id: 'balanced', en: 'Balanced', zh: '标准' },
                        { id: 'sharp', en: 'Sharp', zh: '进阶' },
                        { id: 'expert', en: 'Expert', zh: '大师' },
                      ] as const
                    ).map((opt) => {
                      const active = normalizeAiDifficulty(draft.botDifficulty) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`setting-difficulty-${opt.id}`}
                          aria-pressed={active}
                          onClick={() => setDraft((p) => ({ ...p, botDifficulty: opt.id }))}
                          className={pillClass(active)}
                        >
                          {isZh ? opt.zh : opt.en}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#B8ABA0]">
                    {(() => {
                      const d = normalizeAiDifficulty(draft.botDifficulty);
                      if (d === 'relaxed') {
                        return isZh
                          ? '轻松上手，减少高压加注与诈唬'
                          : 'Friendly pace with lighter pressure and fewer bluffs';
                      }
                      if (d === 'balanced') {
                        return isZh
                          ? '经典俱乐部常客风格，保留各自鲜明性格'
                          : 'Classic club regulars with distinct table personalities';
                      }
                      if (d === 'sharp') {
                        return isZh
                          ? '根据牌面与你的下注线索推算范围，攻守更有纪律'
                          : 'Tracks hand ranges across streets for tougher value and bluff calls';
                      }
                      return isZh
                        ? '俱乐部最高强度，采用均衡策略对抗，不再手下留情'
                        : 'Top club strength playing disciplined, hard-to-exploit poker';
                    })()}
                  </p>
                </div>

                <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '出牌速度' : 'Bot Pace'}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={isZh ? '出牌速度' : 'Bot Pace'}>
                    {(
                      [
                        { id: 'normal', en: 'Natural', zh: '自然' },
                        { id: 'fast', en: 'Fast', zh: '快速' },
                        { id: 'instant', en: 'Instant', zh: '极速' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`setting-speed-${opt.id}`}
                        aria-pressed={draft.speed === opt.id}
                        onClick={() => setDraft((p) => ({ ...p, speed: opt.id }))}
                        className={pillClass(draft.speed === opt.id)}
                      >
                        {isZh ? opt.zh : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Fast-Fold Toggle */}
              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '弃牌后秒开下一手 (Fast-Fold)' : 'Fast-Fold'}
                  </p>
                  <p className="text-[11px] text-[#B8ABA0]">
                    {isZh
                      ? '你弃牌后不等待电脑打完残局，直接发下一手牌'
                      : 'Deal the next hand immediately whenever you fold'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isFreezeoutFormat}
                  data-testid="setting-fast-fold"
                  aria-pressed={draft.fastFold && !isFreezeoutFormat}
                  onClick={() => setDraft((p) => ({ ...p, fastFold: !p.fastFold }))}
                  className={`${pillClass(draft.fastFold && !isFreezeoutFormat, isFreezeoutFormat)} min-w-[68px]`}
                >
                  {draft.fastFold && !isFreezeoutFormat ? (isZh ? '已开启' : 'On') : isZh ? '关闭' : 'Off'}
                </button>
              </div>
            </section>

            {/* Section 2: Seats, Starting Stack & Position Rotation */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                  {isZh ? '牌桌结构' : 'Table Setup'}
                </h2>
                {isCupFormat && (
                  <span className="text-[11px] text-[#E7C787]">
                    {isFreezeoutFormat
                      ? isZh
                        ? '1v1 淘汰赛固定 2 人与 100 BB 无补码'
                        : '1v1 Freezeout locks 2 seats & 100 BB'
                      : isZh
                        ? '杯赛模式固定人数与盲注结构'
                        : 'Cup mode fixes seat count & blinds'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] gap-3">
                <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '牌桌人数' : 'Table Size'}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={isZh ? '牌桌人数' : 'Table Size'}>
                    {([2, 3, 4, 6] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        disabled={isCupFormat}
                        data-testid={`setting-seats-${sz}`}
                        aria-pressed={draft.tableSize === sz}
                        onClick={() => handleSeatCountChange(sz)}
                        className={pillClass(draft.tableSize === sz, isCupFormat)}
                      >
                        {isZh ? `${sz}人` : `${sz}-Max`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '初始筹码深度' : 'Starting Stack'}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={isZh ? '初始筹码深度' : 'Starting Stack'}>
                    {([50, 100, 200] as const).map((bb) => (
                      <button
                        key={bb}
                        type="button"
                        disabled={isFreezeoutFormat}
                        data-testid={`setting-stack-${bb}`}
                        aria-pressed={draft.startingStackBb === bb}
                        onClick={() => setDraft((p) => ({ ...p, startingStackBb: bb }))}
                        className={pillClass(draft.startingStackBb === bb, isFreezeoutFormat)}
                      >
                        <span className="block font-mono leading-tight">{bb} BB</span>
                        <span className="block font-mono text-[10px] opacity-80 tabular-nums">
                          {(bb * bigBlindChips).toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Seat Position Lock */}
              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    {isZh ? '你的座位位置' : 'Your Seat Rotation'}
                  </p>
                  <span className="text-[11px] text-[#B8ABA0]">
                    {isZh ? '可锁定某个位置专项练习' : 'Lock one seat to practice it repeatedly'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label={isZh ? '你的座位位置' : 'Your Seat Rotation'}>
                  {(
                    [
                      { id: 'ROTATE', en: 'Rotate', zh: '正常轮转', minSeats: 2 },
                      { id: 'BTN', en: 'Dealer', zh: '锁定庄位', minSeats: 2 },
                      { id: 'BB', en: 'Big Blind', zh: '锁定大盲', minSeats: 2 },
                      { id: 'CO', en: 'Cutoff', zh: '锁定关煞位', minSeats: 4 },
                    ] as const
                  ).map((opt) => {
                    const disabled = isCupFormat || draft.tableSize < opt.minSeats;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        data-testid={`setting-pos-${opt.id}`}
                        aria-pressed={draft.heroPositionLock === opt.id}
                        onClick={() => setDraft((p) => ({ ...p, heroPositionLock: opt.id }))}
                        className={pillClass(draft.heroPositionLock === opt.id, disabled)}
                      >
                        {isZh ? opt.zh : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Section 3: House Rules (Cash Games) */}
            <section className="space-y-3">
              <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                {isZh ? '牌桌特色规则' : 'House Rules'}
              </h2>

              <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 p-3 space-y-3">
                {/* Antes */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#F5EFE6]">
                      {isZh ? '前注 (Ante)' : 'Table Ante'}
                    </p>
                    <p className="text-[11px] text-[#B8ABA0]">
                      {isZh ? '每人每手先投入少量底池，让牌局更活跃' : 'Every player posts a small chip upfront for livelier pots'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 shrink-0" role="group" aria-label={isZh ? '前注' : 'Table Ante'}>
                    {(
                      [
                        { val: 0, en: 'Off', zh: '关闭' },
                        { val: 0.1, en: '0.1 BB', zh: '0.1 BB' },
                        { val: 0.25, en: '0.25 BB', zh: '0.25 BB' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        disabled={isCupFormat}
                        data-testid={`setting-ante-${opt.val}`}
                        aria-pressed={draft.anteBb === opt.val}
                        onClick={() => setDraft((p) => ({ ...p, anteBb: opt.val }))}
                        className={pillClass(draft.anteBb === opt.val, isCupFormat)}
                      >
                        {isZh ? opt.zh : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[#D9B36C]/12 pt-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5EFE6]">
                      {isZh ? '强抓盲注 (Straddle 2 BB)' : 'Live Straddle (2 BB)'}
                    </p>
                    <p className="text-[11px] text-[#B8ABA0]">
                      {isZh
                        ? '4人及以上常规桌可选，翻牌前多一层 2 倍大盲注'
                        : 'Optional 2x big blind posted before cards on 4+ seat cash tables'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isCupFormat || draft.tableSize < 4}
                    data-testid="setting-straddle"
                    aria-pressed={draft.straddleEnabled}
                    onClick={() => setDraft((p) => ({ ...p, straddleEnabled: !p.straddleEnabled }))}
                    className={`${pillClass(draft.straddleEnabled, isCupFormat || draft.tableSize < 4)} min-w-[68px]`}
                  >
                    {draft.straddleEnabled ? (isZh ? '已开启' : 'On') : isZh ? '关闭' : 'Off'}
                  </button>
                </div>

                <div className="border-t border-[#D9B36C]/12 pt-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5EFE6]">
                      {isZh ? '全下发两次 (Run It Twice)' : 'Run It Twice'}
                    </p>
                    <p className="text-[11px] text-[#B8ABA0]">
                      {isZh
                        ? '全下摊牌前可选择把剩余公共牌发两套，平分底池降低波动'
                        : 'When all-in before the river, choose to deal two boards for half the pot each'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="setting-rit"
                    aria-pressed={draft.runItTwiceEnabled}
                    onClick={() => setDraft((p) => ({ ...p, runItTwiceEnabled: !p.runItTwiceEnabled }))}
                    className={`${pillClass(draft.runItTwiceEnabled)} min-w-[68px]`}
                  >
                    {draft.runItTwiceEnabled ? (isZh ? '已开启' : 'On') : isZh ? '关闭' : 'Off'}
                  </button>
                </div>
              </div>
            </section>

            {/* Section 4: Opponent Lineup */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#D9B36C]">
                  {isZh ? '电脑对手阵容' : 'Opponent Lineup'}
                </h2>
                <span className="text-[11px] text-[#B8ABA0]">
                  {isZh ? `共 ${draft.botIds.length} 位对手` : `${draft.botIds.length} opponents`}
                </span>
              </div>

              <div className="space-y-2">
                {draft.botIds.map((botId, idx) => {
                  const selectedBot = BOT_ROSTER.find((b) => b.id === botId) ?? BOT_ROSTER[0];
                  return (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/16 px-3 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BotAvatar
                          id={selectedBot.id}
                          name={isZh ? selectedBot.nameZh : selectedBot.nameEn}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F5EFE6] truncate">
                            {isZh ? `座位 ${idx + 2}` : `Seat ${idx + 2}`}
                          </p>
                          <p className="text-[11px] truncate" style={{ color: selectedBot.accentColor }}>
                            {isZh ? selectedBot.styleTagZh : selectedBot.styleTagEn}
                          </p>
                        </div>
                      </div>
                      <label className="sr-only" htmlFor={`bot-seat-select-${idx}`}>
                        {isZh ? `选择座位 ${idx + 2} 的电脑` : `Choose bot for Seat ${idx + 2}`}
                      </label>
                      <select
                        id={`bot-seat-select-${idx}`}
                        value={botId}
                        onChange={(e) => handleSeatBotChange(idx, e.target.value as BotId)}
                        className="club-select h-9 max-w-[205px] rounded-xl bg-[#1F1915] border border-[#D9B36C]/24 px-2.5 py-0 text-xs leading-normal font-semibold text-[#F5EFE6] cursor-pointer"
                      >
                        {BOT_ROSTER.map((bot) => (
                          <option key={bot.id} value={bot.id}>
                            {isZh
                              ? `${bot.nameZh} · ${bot.styleTagZh}`
                              : `${bot.nameEn} · ${bot.styleTagEn}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[#D9B36C]/18 bg-[#110D0B] shadow-[0_-10px_24px_rgba(4,2,2,0.55)] shrink-0">
            <button
              type="button"
              data-testid="table-settings-reset"
              onClick={handleReset}
              className="min-h-[40px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
              <span>{isZh ? '恢复默认' : 'Reset defaults'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
              >
                {isZh ? '取消' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="table-settings-apply"
                onClick={handleConfirm}
                className="min-h-[40px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-xs font-bold text-[#14100C] cursor-pointer shadow-sm transition-colors"
              >
                {willReset
                  ? isZh
                    ? '应用并重新发牌'
                    : 'Apply & Deal'
                  : isZh
                    ? '保存设置'
                    : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
