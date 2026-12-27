import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  Bot,
  CheckCircle2,
  Coins,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AiDifficulty } from '../../ai/types';
import { VENUES, type VenueId } from '../../data/botsAndVenues';
import { useLocale } from '../../i18n/LocaleContext';
import {
  MAX_FRIEND_STACK_BB,
  type FriendAnteBb,
  type FriendRoomSettings,
  type FriendStartingStackBb,
  type FriendTurnTimerSec,
  type KickedPeerRecord,
  type NormalizedFriendRoomSettings,
  type PublicRoomSnapshot,
  type RebuyMode,
} from '../../multiplayer/friendsEngine';
import type { ArenaSize } from '../../poker/tableEngine';

export type RoomControlsTab = 'seats' | 'rules';

export interface RoomControlsDialogProps {
  open: boolean;
  initialTab?: RoomControlsTab;
  role: 'host' | 'guest';
  snapshot: PublicRoomSnapshot | null;
  mySeatIndex: number;
  kickedPeers: KickedPeerRecord[];
  onClose: () => void;
  onRequestRebuy: (seatIndex: number, mode: RebuyMode) => void;
  onApplySettings: (patch: Partial<FriendRoomSettings>, allowLateJoin: boolean) => void;
  onKickSeat: (seatIndex: number, banRejoin: boolean) => void;
  onAllowRejoin: (clientToken: string) => void;
  onSwapBot: (seatIndex: number) => void;
  onAddLobbyBot: () => void;
  onRemoveLobbyBot: (seatIndex: number) => void;
  onMoveLobbySeat: (seatIndex: number, direction: 'up' | 'down') => void;
  onResetAllStacks: () => void;
  archiveEnabled?: boolean;
  archivedHandsCount?: number;
  onToggleArchive?: (enabled: boolean) => void;
}

const BOT_TIERS: { id: AiDifficulty; en: string; zh: string }[] = [
  { id: 'relaxed', en: 'Relaxed', zh: '休闲' },
  { id: 'balanced', en: 'Balanced', zh: '标准' },
  { id: 'sharp', en: 'Sharp', zh: '进阶' },
  { id: 'expert', en: 'Expert', zh: '大师' },
];

const STACK_OPTIONS: FriendStartingStackBb[] = [50, 100, 200];
const BLIND_OPTIONS: (20 | 50 | 100)[] = [20, 50, 100];
const ANTE_OPTIONS: { value: FriendAnteBb; en: string; zh: string }[] = [
  { value: 0, en: 'Off', zh: '无' },
  { value: 0.1, en: '0.1 BB', zh: '0.1 BB' },
  { value: 0.25, en: '0.25 BB', zh: '0.25 BB' },
];
const TIMER_OPTIONS: { value: FriendTurnTimerSec; en: string; zh: string }[] = [
  { value: 0, en: 'Off', zh: '不限时' },
  { value: 15, en: '15s', zh: '15秒' },
  { value: 30, en: '30s', zh: '30秒' },
  { value: 45, en: '45s', zh: '45秒' },
];

function formatBb(bb: number): string {
  const rounded = Math.round(bb * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

function summarizePendingDiff(
  active: NormalizedFriendRoomSettings,
  pending: NormalizedFriendRoomSettings,
  isZh: boolean
): string[] {
  const items: string[] = [];
  if (pending.bigBlindChips !== active.bigBlindChips) {
    items.push(
      isZh
        ? `盲注 ${pending.bigBlindChips / 2}/${pending.bigBlindChips}`
        : `Blinds ${pending.bigBlindChips / 2}/${pending.bigBlindChips}`
    );
  }
  if (pending.startingStackBb !== active.startingStackBb) {
    items.push(
      isZh ? `起始筹码 ${pending.startingStackBb} BB` : `Starting ${pending.startingStackBb} BB`
    );
  }
  if (pending.anteBb !== active.anteBb) {
    items.push(
      pending.anteBb === 0
        ? isZh
          ? '前注 关闭'
          : 'Ante Off'
        : isZh
          ? `前注 ${pending.anteBb} BB`
          : `Ante ${pending.anteBb} BB`
    );
  }
  if (pending.straddleEnabled !== active.straddleEnabled) {
    items.push(
      pending.straddleEnabled
        ? isZh
          ? '抓头 2× 开启'
          : 'Straddle 2× On'
        : isZh
          ? '抓头 关闭'
          : 'Straddle Off'
    );
  }
  return items;
}

export function RoomControlsDialog({
  open,
  initialTab = 'seats',
  role,
  snapshot,
  mySeatIndex,
  kickedPeers,
  onClose,
  onRequestRebuy,
  onApplySettings,
  onKickSeat,
  onAllowRejoin,
  onSwapBot,
  onAddLobbyBot,
  onRemoveLobbyBot,
  onMoveLobbySeat,
  onResetAllStacks,
  archiveEnabled = true,
  archivedHandsCount = 0,
  onToggleArchive,
}: RoomControlsDialogProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const isHost = role === 'host';
  const isPlaying = snapshot?.status === 'playing';
  const isBetweenHands = !isPlaying || snapshot?.phase === 'SHOWDOWN' || snapshot?.phase === 'IDLE';

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const seatsTabRef = useRef<HTMLButtonElement | null>(null);
  const rulesTabRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const seatsTabId = useId();
  const rulesTabId = useId();

  const [activeTab, setActiveTab] = useState<RoomControlsTab>(initialTab);
  const [confirmKickSeat, setConfirmKickSeat] = useState<number | null>(null);
  const [confirmResetStacks, setConfirmResetStacks] = useState(false);
  const [rulesSavedFeedback, setRulesSavedFeedback] = useState<string | null>(null);

  // Editable form draft (synced from snapshot whenever modal opens)
  const effectiveRules = snapshot?.pendingSettings ?? snapshot?.settings ?? null;
  const [draftRoomName, setDraftRoomName] = useState<string>(snapshot?.settings.roomName ?? '');
  const [draftVenue, setDraftVenue] = useState<VenueId>(effectiveRules?.venueId ?? 'brooklyn');
  const [draftMaxSeats, setDraftMaxSeats] = useState<ArenaSize>(effectiveRules?.maxSeats ?? 6);
  const [draftBigBlind, setDraftBigBlind] = useState<20 | 50 | 100>(
    effectiveRules?.bigBlindChips ?? 20
  );
  const [draftStartingStackBb, setDraftStartingStackBb] = useState<FriendStartingStackBb>(
    effectiveRules?.startingStackBb ?? 100
  );
  const [draftAnteBb, setDraftAnteBb] = useState<FriendAnteBb>(effectiveRules?.anteBb ?? 0);
  const [draftStraddleEnabled, setDraftStraddleEnabled] = useState<boolean>(
    effectiveRules?.straddleEnabled ?? false
  );
  const [draftTurnTimerSec, setDraftTurnTimerSec] = useState<FriendTurnTimerSec>(
    snapshot?.settings.turnTimerSec ?? 0
  );
  const [draftFillWithBots, setDraftFillWithBots] = useState<boolean>(
    snapshot?.settings.fillWithBots ?? true
  );
  const [draftBotDifficulty, setDraftBotDifficulty] = useState<AiDifficulty>(
    snapshot?.settings.botDifficulty ?? 'balanced'
  );
  const [draftAllowLateJoin, setDraftAllowLateJoin] = useState<boolean>(
    Boolean(snapshot?.allowLateJoin)
  );
  const [draftRebuyEnabled, setDraftRebuyEnabled] = useState<boolean>(
    snapshot?.settings.rebuyEnabled !== false
  );

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setActiveTab(initialTab);
      setConfirmKickSeat(null);
      setConfirmResetStacks(false);
      setRulesSavedFeedback(null);
      if (snapshot) {
        const src = snapshot.pendingSettings ?? snapshot.settings;
        setDraftRoomName(snapshot.settings.roomName ?? '');
        setDraftVenue(snapshot.settings.venueId);
        setDraftMaxSeats(snapshot.settings.maxSeats);
        setDraftBigBlind(src.bigBlindChips);
        setDraftStartingStackBb(src.startingStackBb);
        setDraftAnteBb(src.anteBb);
        setDraftStraddleEnabled(src.straddleEnabled);
        setDraftTurnTimerSec(snapshot.settings.turnTimerSec);
        setDraftFillWithBots(snapshot.settings.fillWithBots);
        setDraftBotDifficulty(snapshot.settings.botDifficulty);
        setDraftAllowLateJoin(Boolean(snapshot.allowLateJoin));
        setDraftRebuyEnabled(snapshot.settings.rebuyEnabled !== false);
      }
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open, initialTab, snapshot]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next: RoomControlsTab =
        e.key === 'Home'
          ? 'seats'
          : e.key === 'End'
            ? 'rules'
            : activeTab === 'seats'
              ? 'rules'
              : 'seats';
      setActiveTab(next);
      (next === 'seats' ? seatsTabRef.current : rulesTabRef.current)?.focus();
    }
  };

  const activeSettings = snapshot?.settings;
  const rebuyEnabled = activeSettings?.rebuyEnabled !== false;
  const pendingSettings = snapshot?.pendingSettings ?? null;
  const bbChips = activeSettings?.bigBlindChips ?? 20;
  const targetStartBb = (pendingSettings ?? activeSettings)?.startingStackBb ?? 100;
  const mySeat = snapshot?.seats[mySeatIndex] ?? null;
  const seats = snapshot?.seats ?? [];
  const tableSeatCount = isPlaying ? seats.length : draftMaxSeats;
  const straddleAllowed = tableSeatCount >= 4;

  const myEffectiveBb = mySeat ? mySeat.stackBb + (mySeat.pendingRebuyBb ?? 0) : 0;
  const canMyTopUp = Boolean(isPlaying && mySeat && myEffectiveBb < targetStartBb - 0.01);
  const canMyAdd50 = Boolean(isPlaying && mySeat && myEffectiveBb < MAX_FRIEND_STACK_BB - 0.01);
  const canMyAdd100 = Boolean(isPlaying && mySeat && myEffectiveBb < MAX_FRIEND_STACK_BB - 0.01);

  const pendingDiffItems =
    activeSettings && pendingSettings
      ? summarizePendingDiff(activeSettings, pendingSettings, isZh)
      : [];

  const handleSaveRules = () => {
    if (!isHost || !activeSettings) return;
    onApplySettings(
      {
        roomName: draftRoomName,
        venueId: draftVenue,
        maxSeats: draftMaxSeats,
        bigBlindChips: draftBigBlind,
        startingStackBb: draftStartingStackBb,
        anteBb: draftAnteBb,
        straddleEnabled: straddleAllowed ? draftStraddleEnabled : false,
        turnTimerSec: draftTurnTimerSec,
        fillWithBots: draftFillWithBots,
        botDifficulty: draftBotDifficulty,
        rebuyEnabled: draftRebuyEnabled,
      },
      draftAllowLateJoin
    );

    const hasNextHandChanges =
      isPlaying &&
      (draftBigBlind !== activeSettings.bigBlindChips ||
        draftStartingStackBb !== activeSettings.startingStackBb ||
        draftAnteBb !== activeSettings.anteBb ||
        (straddleAllowed ? draftStraddleEnabled : false) !== activeSettings.straddleEnabled);

    setRulesSavedFeedback(
      hasNextHandChanges
        ? isZh
          ? '已保存：场馆/电脑/限时立即生效，盲注与结构改动将在下一手生效。'
          : 'Saved: lounge, bot skill & timer applied now; blind/rule changes apply next hand.'
        : isZh
          ? '牌桌规则已立即更新！'
          : 'Room rules updated immediately!'
    );
  };

  const pillClass = (active: boolean, disabled = false) =>
    `min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap inline-flex items-center justify-center ${
      disabled
        ? 'bg-[#110D0B] border-[#D9B36C]/10 text-[#7A6F67] cursor-not-allowed opacity-55'
        : active
          ? 'bg-[#D9B36C] border-[#D9B36C] text-[#14100C] cursor-pointer shadow-sm'
          : 'bg-[#1F1915] border-[#D9B36C]/22 text-[#F5EFE6] hover:border-[#D9B36C]/50 hover:bg-[#2B231D] cursor-pointer'
    }`;

  return (
    <dialog
      ref={dialogRef}
      data-testid="friends-room-controls-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
      onPointerDown={(e) => {
        if (!('closedBy' in HTMLDialogElement.prototype)) {
          pressedOutsideRef.current = isOutsideDialog(e);
        }
      }}
      onPointerUp={(e) => {
        if (!('closedBy' in HTMLDialogElement.prototype)) {
          if (pressedOutsideRef.current && isOutsideDialog(e)) {
            dialogRef.current?.close();
          }
          pressedOutsideRef.current = false;
        }
      }}
      className="p-0 bg-transparent text-[#F5EFE6] w-[min(600px,calc(100vw-1.5rem))] rounded-2xl overflow-visible"
    >
      {open && (
        <div className="club-panel rounded-2xl border border-[#D9B36C]/30 overflow-hidden shadow-[0_24px_64px_rgba(4,2,2,0.82)] flex flex-col max-h-[calc(100dvh-2rem)]">
          {/* Header */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#D9B36C]/18 flex items-center justify-between gap-3 bg-[#110D0B] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#D9B36C]/14 border border-[#D9B36C]/32 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 id={titleId} className="text-base sm:text-lg font-extrabold text-[#F5EFE6] leading-tight truncate">
                  {isHost
                    ? rebuyEnabled
                      ? isZh
                        ? '房间管理与补码'
                        : 'Room Controls & Rebuys'
                      : isZh
                        ? '房间管理与座位'
                        : 'Room Controls & Seats'
                    : rebuyEnabled
                      ? isZh
                        ? '补充筹码与牌桌信息'
                        : 'Rebuys & Table Info'
                      : isZh
                        ? '座位与牌桌信息'
                        : 'Seats & Table Info'}
                </h1>
                <p className="text-xs font-mono text-[#B8ABA0] truncate tabular-nums">
                  {activeSettings?.roomCode}
                  {' · '}
                  {isPlaying
                    ? isZh
                      ? `第 ${snapshot?.handNumber ?? 1} 手进行中`
                      : `Hand #${snapshot?.handNumber ?? 1}`
                    : isZh
                      ? '等待开局大厅'
                      : 'Waiting Lobby'}
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="room-controls-close"
              onClick={() => dialogRef.current?.close()}
              aria-label={isZh ? '关闭房间管理弹窗' : 'Close room controls dialog'}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Single-row accessible Tablist (shape underline + color, never color alone) */}
          <div
            role="tablist"
            aria-label={isZh ? '房间管理分区' : 'Room control sections'}
            onKeyDown={handleTabKeyDown}
            className="grid grid-cols-2 bg-[#110D0B] border-b border-[#D9B36C]/18 px-2 sm:px-4 shrink-0"
          >
            <button
              ref={seatsTabRef}
              id={seatsTabId}
              type="button"
              role="tab"
              data-testid="room-controls-tab-seats"
              aria-selected={activeTab === 'seats'}
              tabIndex={activeTab === 'seats' ? 0 : -1}
              onClick={() => setActiveTab('seats')}
              className={`relative min-h-[44px] px-3 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'seats' ? 'text-[#D9B36C]' : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {rebuyEnabled
                  ? isZh
                    ? '座位与补码'
                    : 'Seats & Rebuys'
                  : isZh
                    ? '座位与筹码'
                    : 'Seats & Stacks'}
              </span>
              {activeTab === 'seats' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#D9B36C]"
                />
              )}
            </button>

            <button
              ref={rulesTabRef}
              id={rulesTabId}
              type="button"
              role="tab"
              data-testid="room-controls-tab-rules"
              aria-selected={activeTab === 'rules'}
              tabIndex={activeTab === 'rules' ? 0 : -1}
              onClick={() => setActiveTab('rules')}
              className={`relative min-h-[44px] px-3 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'rules' ? 'text-[#D9B36C]' : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isZh ? '牌桌规则' : 'Table Rules'}</span>
              {pendingDiffItems.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#D9B36C] shrink-0" aria-hidden="true" />
              )}
              {activeTab === 'rules' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[#D9B36C]"
                />
              )}
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-5 overflow-y-auto bg-[#161210] flex-1 min-h-0">
            {onToggleArchive && (
              <label
                htmlFor="rc-archive-toggle"
                className="mb-4 min-h-[44px] rounded-xl bg-[#110D0B] border border-[#D9B36C]/20 px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BookmarkCheck
                    className={`w-4 h-4 shrink-0 ${
                      archiveEnabled ? 'text-[#2EB886]' : 'text-[#B8ABA0]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="text-xs sm:text-sm font-semibold text-[#F5EFE6] block leading-snug">
                      {isZh
                        ? `将打完的手牌保存到“我的战绩”${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
                        : `Save finished hands to My Game${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`}
                    </span>
                    <span className="text-[11px] text-[#B8ABA0] block leading-snug">
                      {isZh ? '仅本机生效' : 'On this device'}
                    </span>
                  </span>
                </span>
                <input
                  id="rc-archive-toggle"
                  data-testid="friends-controls-archive-toggle"
                  type="checkbox"
                  checked={Boolean(archiveEnabled)}
                  onChange={(e) => onToggleArchive(e.target.checked)}
                  className="w-6 h-6 accent-[#D9B36C] shrink-0 cursor-pointer"
                />
              </label>
            )}

            {/* TAB 1: SEATS & REBUYS */}
            <div
              role="tabpanel"
              aria-labelledby={seatsTabId}
              hidden={activeTab !== 'seats'}
            >
              <div className="space-y-4">
                {/* Quick Self Rebuy Card (Live Game) */}
                {isPlaying && mySeat && (
                  rebuyEnabled ? (
                    <section
                      data-testid="friends-self-rebuy-card"
                      aria-label={isZh ? '我的筹码与补码' : 'Your stack and rebuy'}
                      className="rounded-2xl bg-[#110D0B] border border-[#D9B36C]/28 p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Coins className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                          <h2 className="font-sans text-sm font-extrabold text-[#F5EFE6]">
                            {isZh ? '补充筹码（免费娱乐筹码）' : 'Rebuy / Top Up Stack'}
                          </h2>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#E7C787] tabular-nums">
                          {formatBb(mySeat.stackBb)} BB ({Math.round(mySeat.stackBb * bbChips).toLocaleString()})
                        </span>
                      </div>

                      <p className="text-xs text-[#B8ABA0]">
                        {isBetweenHands
                          ? isZh
                            ? '当前处于两手之间，补码会立即加到你的桌上筹码中。'
                            : 'Between hands — chips are added to your stack right away.'
                          : isZh
                            ? '当前牌局进行中，补码会安全排队并在下一手开始前自动加码。'
                            : 'Mid-hand — rebuy queues safely and adds automatically before the next hand.'}
                      </p>

                      {(mySeat.pendingRebuyBb ?? 0) > 0 && (
                        <div
                          data-testid="friends-my-pending-rebuy"
                          className="rounded-xl bg-[#D9B36C]/14 border border-[#D9B36C]/40 px-3 py-2 text-xs font-bold text-[#E7C787] font-mono tabular-nums"
                        >
                          {isZh
                            ? `已预约下局自动补码：+${formatBb(mySeat.pendingRebuyBb ?? 0)} BB`
                            : `Queued for next hand: +${formatBb(mySeat.pendingRebuyBb ?? 0)} BB`}
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          data-testid="friends-rebuy-topup"
                          disabled={!canMyTopUp}
                          onClick={() => onRequestRebuy(mySeatIndex, 'top_up')}
                          className={pillClass(canMyTopUp, !canMyTopUp)}
                        >
                          {isZh ? `补满 ${targetStartBb} BB` : `Top up ${targetStartBb} BB`}
                        </button>
                        <button
                          type="button"
                          data-testid="friends-rebuy-add50"
                          disabled={!canMyAdd50}
                          onClick={() => onRequestRebuy(mySeatIndex, 'add_50')}
                          className={pillClass(false, !canMyAdd50)}
                        >
                          +50 BB
                        </button>
                        <button
                          type="button"
                          data-testid="friends-rebuy-add100"
                          disabled={!canMyAdd100}
                          onClick={() => onRequestRebuy(mySeatIndex, 'add_100')}
                          className={pillClass(false, !canMyAdd100)}
                        >
                          +100 BB
                        </button>
                      </div>
                    </section>
                  ) : (
                    <section
                      data-testid="friends-rebuy-disabled-notice"
                      aria-label={isZh ? '补码已关闭' : 'Rebuys disabled'}
                      className="rounded-2xl bg-[#110D0B] border border-[#D9B36C]/22 p-3.5 sm:p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Coins className="w-4 h-4 text-[#B8ABA0] shrink-0" aria-hidden="true" />
                          <h2 className="font-sans text-sm font-extrabold text-[#F5EFE6]">
                            {isZh ? '禁止补码（淘汰模式）' : 'Rebuys Off (No Top-Up)'}
                          </h2>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#E7C787] tabular-nums">
                          {formatBb(mySeat.stackBb)} BB ({Math.round(mySeat.stackBb * bbChips).toLocaleString()})
                        </span>
                      </div>
                      <p className="text-xs text-[#B8ABA0]">
                        {isZh
                          ? '本桌已关闭手动补码与自动补满。筹码归零的玩家将被淘汰，直到只剩最后一位赢家。'
                          : 'Manual rebuys and auto top-ups are turned off. Players reaching 0 chips are eliminated until one winner remains.'}
                      </p>
                    </section>
                  )
                )}

                {/* Seats Roster */}
                <section className="space-y-2.5" aria-label={isZh ? '牌桌座位管理' : 'Table seats'}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="font-sans text-sm font-extrabold text-[#F5EFE6]">
                        {isZh ? '座位与筹码总览' : 'Table Seats & Stacks'}
                      </h2>
                      <span className="text-xs font-mono font-bold text-[#B8ABA0] tabular-nums">
                        ({seats.length} / {activeSettings?.maxSeats ?? 6})
                      </span>
                    </div>

                    {isHost && !isPlaying && seats.length < (activeSettings?.maxSeats ?? 6) && (
                      <button
                        type="button"
                        data-testid="friends-add-lobby-bot"
                        onClick={onAddLobbyBot}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/28 text-xs font-bold text-[#E7C787] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isZh ? '添加电脑' : 'Add Bot'}</span>
                      </button>
                    )}

                    {isHost && isPlaying && isBetweenHands && (
                      <div className="flex items-center gap-1.5">
                        {confirmResetStacks ? (
                          <>
                            <button
                              type="button"
                              data-testid="friends-confirm-reset-stacks"
                              onClick={() => {
                                onResetAllStacks();
                                setConfirmResetStacks(false);
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-extrabold cursor-pointer transition-colors"
                            >
                              {isZh ? '确认重置全桌' : 'Confirm Reset'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetStacks(false)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                            >
                              {isZh ? '取消' : 'Cancel'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            data-testid="friends-reset-stacks"
                            onClick={() => setConfirmResetStacks(true)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                            <span>{isZh ? '重置全桌筹码' : 'Reset All Stacks'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {seats.map((seat) => {
                      const isMe = seat.seatIndex === mySeatIndex;
                      const seatEffectiveBb = seat.stackBb + (seat.pendingRebuyBb ?? 0);
                      const canTopUpSeat = seatEffectiveBb < targetStartBb - 0.01;
                      const canAddSeat50 = seatEffectiveBb < MAX_FRIEND_STACK_BB - 0.01;
                      const isConfirmingKick = confirmKickSeat === seat.seatIndex;

                      return (
                        <div
                          key={seat.seatIndex}
                          data-testid={`room-seat-row-${seat.seatIndex}`}
                          className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3 flex flex-col gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                  seat.kind === 'bot'
                                    ? 'bg-[#D9B36C]'
                                    : seat.connected
                                      ? 'bg-[#2EB886]'
                                      : 'bg-[#D94254]'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-extrabold text-[#F5EFE6] truncate">
                                    {seat.name}
                                  </span>
                                  {!(
                                    seat.kind === 'host' &&
                                    (seat.name === '房主' || seat.name === 'Host')
                                  ) && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#1F1915] border border-[#D9B36C]/18 text-[#B8ABA0]">
                                      {seat.kind === 'host'
                                        ? isZh
                                          ? '房主'
                                          : 'Host'
                                        : seat.kind === 'bot'
                                          ? isZh
                                            ? '电脑'
                                            : 'Bot'
                                          : isMe
                                            ? isZh
                                              ? '你'
                                              : 'You'
                                            : seat.connected
                                              ? isZh
                                                ? '牌友'
                                                : 'Friend'
                                              : isZh
                                                ? '离线'
                                                : 'Offline'}
                                    </span>
                                  )}
                                  {seat.eliminated && (
                                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-[#2A1217] border border-[#D94254]/45 text-[#FDA4AF]">
                                      {isZh ? '已淘汰' : 'Eliminated'}
                                    </span>
                                  )}
                                  {seat.position && !seat.eliminated && (
                                    <span className="text-[11px] font-bold text-[#E7C787]">
                                      {seat.position}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-[#B8ABA0] mt-0.5 tabular-nums">
                                  <span>
                                    {formatBb(seat.stackBb)} BB ({Math.round(seat.stackBb * bbChips).toLocaleString()})
                                  </span>
                                  {(seat.totalRebuyBb ?? 0) > 0 && (
                                    <span className="text-[#6EE7B7] font-semibold">
                                      {isZh
                                        ? `累计补码 +${formatBb(seat.totalRebuyBb ?? 0)} BB`
                                        : `Rebought +${formatBb(seat.totalRebuyBb ?? 0)} BB`}
                                    </span>
                                  )}
                                  {(seat.pendingRebuyBb ?? 0) > 0 && (
                                    <span
                                      data-testid={`seat-pending-rebuy-${seat.seatIndex}`}
                                      className="text-[#E7C787] font-semibold"
                                    >
                                      {isZh
                                        ? `下局 +${formatBb(seat.pendingRebuyBb ?? 0)} BB`
                                        : `+${formatBb(seat.pendingRebuyBb ?? 0)} BB next hand`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Lobby Reorder Controls for non-host seats */}
                            {isHost && !isPlaying && seat.seatIndex >= 1 && seats.length > 2 && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={seat.seatIndex <= 1}
                                  onClick={() => onMoveLobbySeat(seat.seatIndex, 'up')}
                                  aria-label={
                                    isZh
                                      ? `将 ${seat.name} 往前调一位`
                                      : `Move ${seat.name} earlier in seat order`
                                  }
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-35 border border-[#D9B36C]/20 text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={seat.seatIndex >= seats.length - 1}
                                  onClick={() => onMoveLobbySeat(seat.seatIndex, 'down')}
                                  aria-label={
                                    isZh
                                      ? `将 ${seat.name} 往后调一位`
                                      : `Move ${seat.name} later in seat order`
                                  }
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-35 border border-[#D9B36C]/20 text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed transition-colors"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Host Per-Seat Actions */}
                          {isHost && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {isPlaying && rebuyEnabled && (
                                <button
                                  type="button"
                                  data-testid={`seat-rebuy-${seat.seatIndex}`}
                                  disabled={!canTopUpSeat && !canAddSeat50}
                                  onClick={() =>
                                    onRequestRebuy(seat.seatIndex, canTopUpSeat ? 'top_up' : 'add_50')
                                  }
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] disabled:opacity-40 border border-[#D9B36C]/28 text-xs font-bold text-[#E7C787] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {canTopUpSeat
                                      ? isZh
                                        ? `补满 ${targetStartBb} BB`
                                        : `Top up ${targetStartBb} BB`
                                      : '50 BB'}
                                  </span>
                                </button>
                              )}

                              {seat.kind === 'bot' && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`seat-swap-bot-${seat.seatIndex}`}
                                    onClick={() => onSwapBot(seat.seatIndex)}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                                    <span>{isZh ? '更换电脑风格' : 'Swap Bot'}</span>
                                  </button>

                                  {!isPlaying && (
                                    <button
                                      type="button"
                                      data-testid={`seat-remove-bot-${seat.seatIndex}`}
                                      onClick={() => onRemoveLobbyBot(seat.seatIndex)}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-[#2A1217] hover:bg-[#3A1921] border border-[#D94254]/45 text-xs font-semibold text-[#FDA4AF] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>{isZh ? '移除电脑' : 'Remove Bot'}</span>
                                    </button>
                                  )}
                                </>
                              )}

                              {seat.kind === 'peer' && (
                                <>
                                  {isPlaying && (
                                    <button
                                      type="button"
                                      data-testid={`seat-replace-bot-${seat.seatIndex}`}
                                      onClick={() => {
                                        setConfirmKickSeat(null);
                                        onKickSeat(seat.seatIndex, false);
                                      }}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/28 text-xs font-semibold text-[#E7C787] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>{isZh ? '换为电脑接管' : 'Replace w/ Bot'}</span>
                                    </button>
                                  )}

                                  {isConfirmingKick ? (
                                    <>
                                      <button
                                        type="button"
                                        data-testid={`seat-confirm-kick-${seat.seatIndex}`}
                                        onClick={() => {
                                          onKickSeat(seat.seatIndex, true);
                                          setConfirmKickSeat(null);
                                        }}
                                        className="min-h-[34px] px-2.5 rounded-lg bg-[#A61E31] hover:bg-[#BE243A] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                      >
                                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>{isZh ? '确认移出' : 'Confirm Kick'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmKickSeat(null)}
                                        className="min-h-[34px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                                      >
                                        {isZh ? '取消' : 'Cancel'}
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      data-testid={`seat-kick-${seat.seatIndex}`}
                                      onClick={() => setConfirmKickSeat(seat.seatIndex)}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-[#2A1217] hover:bg-[#3A1921] border border-[#D94254]/45 text-xs font-bold text-[#FDA4AF] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>
                                        {isPlaying
                                          ? isZh
                                            ? '移出并补电脑'
                                            : 'Kick Seat'
                                          : isZh
                                            ? '移出房间'
                                            : 'Kick'}
                                      </span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Removed / Kicked Players List (Host only) */}
                {isHost && kickedPeers.length > 0 && (
                  <section
                    data-testid="friends-kicked-list"
                    className="rounded-xl bg-[#2A1217]/75 border border-[#D94254]/35 p-3.5 space-y-2"
                  >
                    <h2 className="font-sans text-xs font-extrabold text-[#FDA4AF]">
                      {isZh ? '已移出的玩家（禁止自动重连）' : 'Removed Players (Blocked from auto-rejoin)'}
                    </h2>
                    <div className="space-y-1.5">
                      {kickedPeers.map((kp) => (
                        <div
                          key={kp.clientToken}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-bold text-[#F5EFE6] truncate">{kp.name}</span>
                          <button
                            type="button"
                            data-testid={`allow-rejoin-${kp.clientToken}`}
                            onClick={() => onAllowRejoin(kp.clientToken)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-[#0F261E] hover:bg-[#14352A] border border-[#2EB886]/45 text-xs font-bold text-[#A7F3D0] inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                          >
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isZh ? '允许重新加入' : 'Allow Rejoin'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* TAB 2: TABLE RULES */}
            <div
              role="tabpanel"
              aria-labelledby={rulesTabId}
              hidden={activeTab !== 'rules'}
            >
              <div className="space-y-4">
                {!isHost && (
                  <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5 text-xs text-[#B8ABA0]">
                    {isZh
                      ? '仅房主可修改房间规则。以下为当前牌桌生效中的全部规则。'
                      : 'Only the host can edit room rules. Here are the active settings for this table.'}
                  </div>
                )}

                {pendingDiffItems.length > 0 && (
                  <div
                    data-testid="room-pending-rules-banner"
                    className="rounded-xl bg-[#D9B36C]/14 border border-[#D9B36C]/40 px-3.5 py-2.5 text-xs text-[#E7C787] space-y-1"
                  >
                    <p className="font-extrabold">
                      {isZh ? '已预约下一手生效的改动：' : 'Queued for the next hand:'}
                    </p>
                    <p className="text-[#F5EFE6]">{pendingDiffItems.join(' · ')}</p>
                  </div>
                )}

                {/* Immediate Live Settings Group */}
                <div className="rounded-2xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 sm:p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-sans text-sm font-extrabold text-[#F5EFE6]">
                      {isZh ? '实时体验设置' : 'Live Table Settings'}
                    </h2>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0F261E] border border-[#2EB886]/40 text-[#A7F3D0]">
                      {isZh ? '立即生效' : 'Applies now'}
                    </span>
                  </div>

                  {/* Optional Table Title */}
                  <div className="space-y-1.5">
                    <label htmlFor="rc-room-name" className="text-xs font-bold text-[#D9B36C]">
                      {isZh ? '桌面名称（可选）' : 'Table name (optional)'}
                    </label>
                    <input
                      id="rc-room-name"
                      data-testid="rc-room-name-input"
                      type="text"
                      maxLength={28}
                      disabled={!isHost}
                      value={draftRoomName}
                      onChange={(e) => {
                        setDraftRoomName(e.target.value);
                        setRulesSavedFeedback(null);
                      }}
                      placeholder={isZh ? '留空默认显示场馆名' : 'Leave blank to use lounge name'}
                      className="min-h-[42px] w-full rounded-xl bg-[#1F1915] border border-[#D9B36C]/24 px-3 text-sm text-[#F5EFE6] placeholder:text-[#7A6F67] disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>

                  {/* Venue */}
                  <div className="space-y-1.5">
                    <label htmlFor="rc-venue" className="text-xs font-bold text-[#D9B36C]">
                      {isZh ? '场馆风格' : 'Lounge venue'}
                    </label>
                    <select
                      id="rc-venue"
                      data-testid="rc-venue-select"
                      disabled={!isHost}
                      value={draftVenue}
                      onChange={(e) => {
                        setDraftVenue(e.target.value as VenueId);
                        setRulesSavedFeedback(null);
                      }}
                      className="club-select min-h-[42px] w-full rounded-xl bg-[#1F1915] border border-[#D9B36C]/24 px-3 text-sm text-[#F5EFE6] font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {VENUES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {isZh ? v.nameZh : v.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Turn Timer */}
                  <fieldset className="space-y-1.5" disabled={!isHost}>
                    <legend className="text-xs font-bold text-[#D9B36C]">
                      {isZh ? '单步出牌限时' : 'Turn timer'}
                    </legend>
                    <div className="grid grid-cols-4 gap-1.5">
                      {TIMER_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          data-testid={`rc-timer-${opt.value}`}
                          disabled={!isHost}
                          aria-pressed={draftTurnTimerSec === opt.value}
                          onClick={() => {
                            setDraftTurnTimerSec(opt.value);
                            setRulesSavedFeedback(null);
                          }}
                          className={pillClass(draftTurnTimerSec === opt.value, !isHost)}
                        >
                          {isZh ? opt.zh : opt.en}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {/* Bot Skill Tier */}
                  <fieldset className="space-y-1.5" disabled={!isHost}>
                    <legend className="text-xs font-bold text-[#D9B36C]">
                      {isZh ? '电脑牌友强度' : 'Bot skill tier'}
                    </legend>
                    <div className="grid grid-cols-4 gap-1.5">
                      {BOT_TIERS.map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          data-testid={`rc-bot-tier-${tier.id}`}
                          disabled={!isHost}
                          aria-pressed={draftBotDifficulty === tier.id}
                          onClick={() => {
                            setDraftBotDifficulty(tier.id);
                            setRulesSavedFeedback(null);
                          }}
                          className={pillClass(draftBotDifficulty === tier.id, !isHost)}
                        >
                          {isZh ? tier.zh : tier.en}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {/* Allow Late Join into Bot Seat */}
                  <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="rc-late-join"
                        className={`text-xs sm:text-sm font-semibold block ${
                          isHost ? 'text-[#F5EFE6] cursor-pointer' : 'text-[#B8ABA0]'
                        }`}
                      >
                        {isZh ? '允许中途加入的朋友接管电脑座位' : 'Allow late-joining friends to take a bot seat'}
                      </label>
                      <p className="text-[11px] text-[#B8ABA0]">
                        {isZh
                          ? '开局后朋友点开链接时，可自动顶替一位电脑牌友入座。'
                          : 'Friends opening your invite link mid-game seamlessly replace an open bot.'}
                      </p>
                    </div>
                    <input
                      id="rc-late-join"
                      data-testid="rc-late-join-toggle"
                      type="checkbox"
                      disabled={!isHost}
                      checked={draftAllowLateJoin}
                      onChange={(e) => {
                        setDraftAllowLateJoin(e.target.checked);
                        setRulesSavedFeedback(null);
                      }}
                      className="w-5 h-5 accent-[#D9B36C] shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </div>

                  {/* Allow Rebuys & Auto Top-Up */}
                  <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="rc-rebuy-toggle"
                        className={`text-xs sm:text-sm font-semibold block ${
                          isHost ? 'text-[#F5EFE6] cursor-pointer' : 'text-[#B8ABA0]'
                        }`}
                      >
                        {isZh ? '允许补码与自动补满' : 'Rebuys & auto top-up'}
                      </label>
                      <p id="rc-rebuy-help" className="text-[11px] text-[#B8ABA0]">
                        {isZh
                          ? '关闭后禁止手动补码与自动补满，筹码归零的玩家将被淘汰（盲注保持不变）。'
                          : 'When off, manual rebuys and auto top-ups stop and 0-chip players are eliminated (fixed blinds).'}
                      </p>
                    </div>
                    <input
                      id="rc-rebuy-toggle"
                      name="rebuyEnabled"
                      data-testid="rc-rebuy-toggle"
                      type="checkbox"
                      aria-describedby="rc-rebuy-help"
                      disabled={!isHost}
                      checked={draftRebuyEnabled}
                      onChange={(e) => {
                        setDraftRebuyEnabled(e.target.checked);
                        setRulesSavedFeedback(null);
                      }}
                      className="w-5 h-5 accent-[#D9B36C] shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9B36C]"
                    />
                  </div>
                </div>

                {/* Structural Rules Group (Immediate in Lobby, Next Hand during Live Game) */}
                <div className="rounded-2xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 sm:p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-sans text-sm font-extrabold text-[#F5EFE6]">
                      {isZh ? '盲注与筹码结构' : 'Stakes & Table Structure'}
                    </h2>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                        isPlaying
                          ? 'bg-[#D9B36C]/15 border-[#D9B36C]/40 text-[#E7C787]'
                          : 'bg-[#0F261E] border-[#2EB886]/40 text-[#A7F3D0]'
                      }`}
                    >
                      {isPlaying
                        ? isZh
                          ? '下一手生效'
                          : 'Applies next hand'
                        : isZh
                          ? '立即生效'
                          : 'Applies now'}
                    </span>
                  </div>

                  {/* Lobby-only Table Size & Fill Bots */}
                  {!isPlaying && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="rc-seats" className="text-xs font-bold text-[#D9B36C]">
                          {isZh ? '座位数' : 'Table size'}
                        </label>
                        <select
                          id="rc-seats"
                          data-testid="rc-max-seats-select"
                          disabled={!isHost}
                          value={draftMaxSeats}
                          onChange={(e) => {
                            const nextSize = Number(e.target.value) as ArenaSize;
                            setDraftMaxSeats(nextSize);
                            if (nextSize < 4) setDraftStraddleEnabled(false);
                            setRulesSavedFeedback(null);
                          }}
                          className="club-select min-h-[42px] w-full rounded-xl bg-[#1F1915] border border-[#D9B36C]/24 px-3 text-sm text-[#F5EFE6] font-semibold cursor-pointer disabled:opacity-60"
                        >
                          <option value={2} disabled={seats.length > 2}>
                            {isZh ? '2 人单挑' : '2 Players'}
                          </option>
                          <option value={4} disabled={seats.length > 4}>
                            {isZh ? '4 人桌' : '4 Players'}
                          </option>
                          <option value={6}>{isZh ? '6 人桌' : '6 Players'}</option>
                        </select>
                      </div>

                      <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/18 px-3 py-2 flex items-center justify-between gap-2 self-end min-h-[42px]">
                        <label htmlFor="rc-fill-bots" className="text-xs font-semibold text-[#F5EFE6] cursor-pointer">
                          {isZh ? '空位补齐电脑' : 'Fill empty seats w/ bots'}
                        </label>
                        <input
                          id="rc-fill-bots"
                          type="checkbox"
                          disabled={!isHost}
                          checked={draftFillWithBots}
                          onChange={(e) => {
                            setDraftFillWithBots(e.target.checked);
                            setRulesSavedFeedback(null);
                          }}
                          className="w-4 h-4 accent-[#D9B36C] shrink-0 cursor-pointer disabled:opacity-50"
                        />
                      </div>
                    </div>
                  )}

                  {/* Blinds */}
                  <fieldset className="space-y-1.5" disabled={!isHost}>
                    <legend className="text-xs font-bold text-[#D9B36C]">
                      {isZh ? '盲注级别' : 'Blinds'}
                    </legend>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BLIND_OPTIONS.map((bb) => (
                        <button
                          key={bb}
                          type="button"
                          data-testid={`rc-blinds-${bb}`}
                          disabled={!isHost}
                          aria-pressed={draftBigBlind === bb}
                          onClick={() => {
                            setDraftBigBlind(bb);
                            setRulesSavedFeedback(null);
                          }}
                          className={pillClass(draftBigBlind === bb, !isHost)}
                        >
                          {bb / 2} / {bb}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {/* Starting Stack & Ante */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <fieldset className="space-y-1.5" disabled={!isHost}>
                      <legend className="text-xs font-bold text-[#D9B36C]">
                        {isZh ? '默认起始 / 补满深度' : 'Starting / top-up stack'}
                      </legend>
                      <div className="grid grid-cols-3 gap-1.5">
                        {STACK_OPTIONS.map((bb) => (
                          <button
                            key={bb}
                            type="button"
                            data-testid={`rc-stack-${bb}`}
                            disabled={!isHost}
                            aria-pressed={draftStartingStackBb === bb}
                            onClick={() => {
                              setDraftStartingStackBb(bb);
                              setRulesSavedFeedback(null);
                            }}
                            className={pillClass(draftStartingStackBb === bb, !isHost)}
                          >
                            {bb} BB
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset className="space-y-1.5" disabled={!isHost}>
                      <legend className="text-xs font-bold text-[#D9B36C]">
                        {isZh ? '每手前注' : 'Table ante'}
                      </legend>
                      <div className="grid grid-cols-3 gap-1.5">
                        {ANTE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`rc-ante-${opt.value}`}
                            disabled={!isHost}
                            aria-pressed={draftAnteBb === opt.value}
                            onClick={() => {
                              setDraftAnteBb(opt.value);
                              setRulesSavedFeedback(null);
                            }}
                            className={pillClass(draftAnteBb === opt.value, !isHost)}
                          >
                            {isZh ? opt.zh : opt.en}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>

                  {/* Straddle Toggle */}
                  <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="rc-straddle-toggle"
                        className={`text-xs sm:text-sm font-semibold block ${
                          !isHost || !straddleAllowed
                            ? 'text-[#7A6F67]'
                            : 'text-[#F5EFE6] cursor-pointer'
                        }`}
                      >
                        {isZh ? 'UTG 抓头（2× 大盲）' : 'UTG Straddle (2× BB)'}
                      </label>
                      <p className="text-[11px] text-[#B8ABA0]">
                        {!straddleAllowed
                          ? isZh
                            ? '仅 4 人桌或 6 人桌可用'
                            : 'Available on 4- or 6-player tables'
                          : isZh
                            ? '枪口位翻前自动加倍盲注并保留行动权'
                            : 'First to act posts a live 2× blind with last preflop option'}
                      </p>
                    </div>
                    <input
                      id="rc-straddle-toggle"
                      data-testid="rc-straddle-toggle"
                      type="checkbox"
                      disabled={!isHost || !straddleAllowed}
                      checked={straddleAllowed && draftStraddleEnabled}
                      onChange={(e) => {
                        setDraftStraddleEnabled(e.target.checked);
                        setRulesSavedFeedback(null);
                      }}
                      className="w-5 h-5 accent-[#D9B36C] shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </div>
                </div>

                {rulesSavedFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="room-rules-saved-feedback"
                    className="rounded-xl bg-[#0F261E] border border-[#2EB886]/45 px-3.5 py-2.5 text-xs font-bold text-[#A7F3D0] flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" aria-hidden="true" />
                    <span>{rulesSavedFeedback}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Pinned Footer for Table Rules Save Action (always above the fold on desktop & mobile) */}
          {activeTab === 'rules' && isHost && (
            <div className="px-4 sm:px-5 py-3 border-t border-[#D9B36C]/18 bg-[#110D0B] flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[42px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
              >
                {isZh ? '关闭' : 'Close'}
              </button>
              <button
                type="button"
                data-testid="room-rules-apply-btn"
                onClick={handleSaveRules}
                className="min-h-[42px] px-5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-sm font-extrabold cursor-pointer transition-colors shadow-sm"
              >
                {isZh ? '保存规则改动' : 'Apply Rules'}
              </button>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
