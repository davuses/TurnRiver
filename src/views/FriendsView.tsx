import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  BookmarkCheck,
  Check,
  Clock,
  Coins,
  Copy,
  LogOut,
  MessageSquare,
  Pause,
  Play,
  ReceiptText,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { normalizeAiDifficulty, type AiDifficulty } from '../ai/types';
import {
  applyPlayerAction,
  type ArenaSize,
  type PokerTableState,
} from '../poker/tableEngine';
import { sharedBotAiClient } from '../workers/botAiClient';
import type { Card, Position } from '../poker/types';
import {
  addLobbyBotSeatOnHost,
  allowKickedPeerRejoin,
  applyHostSettingsUpdate,
  applySeatRebuyOnHost,
  applyTimeoutOrHostRecoveryAction,
  buildFriendsGuestArchivedHandRecord,
  buildFriendsHostArchivedHandRecord,
  buildPublicRoomSnapshot,
  clearFriendsSession,
  connectFriendsRoom,
  createHostTableForSeats,
  dealNextHostHand,
  generateRoomCode,
  getOrCreateClientToken,
  isPeerKicked,
  kickOrReplaceSeatOnHost,
  loadFriendsArchivePreference,
  loadFriendsSession,
  moveLobbySeatOnHost,
  normalizeFriendRoomSettings,
  normalizeRoomCode,
  removeLobbyBotSeatOnHost,
  resetTableStacksOnHost,
  saveFriendsArchivePreference,
  saveFriendsSession,
  setSeatSitOutOnHost,
  swapBotPersonaOnHost,
  syncEliminationRecordsAfterHand,
  upsertPeerSeatOnHost,
  validateAndApplyPeerAction,
  countNextHandEligibleSeats,
  type ChatMessageItem,
  type DepartedLedgerEntry,
  type EliminationRecord,
  type FriendAnteBb,
  type FriendBlindEscalationHands,
  type FriendPayoutStructure,
  type FriendRoomSettings,
  type FriendsP2PChannel,
  type FriendsSessionSnapshot,
  type FriendStartingStackBb,
  type FriendTurnTimerSec,
  type KickedPeerRecord,
  type NormalizedFriendRoomSettings,
  type PublicRoomSnapshot,
  type RebuyMode,
  type RoomSeatMeta,
} from '../multiplayer/friendsEngine';
import { sharedHandArchiveStore } from '../storage/handArchiveDb';
import { BOT_BY_ID, VENUE_BY_ID, VENUES, type BotId, type VenueId } from '../data/botsAndVenues';
import { isDefaultOrFallbackNickname, type ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { getLiveHandStrengthLabel } from '../utils/plainCoach';
import { playPokerSound, playTableEventSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { resolveTablePotDisplay } from '../components/table/potDisplay';
import { TableActionDock } from '../components/table/TableActionDock';
import { TableFloatingHeader } from '../components/table/TableFloatingHeader';
import type { RoomControlsTab } from '../components/friends/RoomControlsDialog';
import type { Seat3DSpec } from '../three/models';

const Studio3DTable = lazy(() =>
  import('../components/Studio3DTable').then((m) => ({ default: m.Studio3DTable }))
);
const RoomControlsDialog = lazy(() =>
  import('../components/friends/RoomControlsDialog').then((m) => ({
    default: m.RoomControlsDialog,
  }))
);

const QUICK_TABLE_REACTIONS: { id: string; en: string; zh: string }[] = [
  { id: 'nice', en: '👏 Nice hand', zh: '👏 好牌' },
  { id: 'bigpot', en: '🔥 Big pot', zh: '🔥 大底池' },
  { id: 'tough', en: '😅 Tough beat', zh: '😅 扎心了' },
  { id: 'gg', en: '👍 GG', zh: '👍 漂亮' },
  { id: 'watch', en: '👀 Watching', zh: '👀 看戏' },
];

export interface FriendsViewProps {
  profile: ClubProfileState;
  initialRoomCode?: string;
  onUpdateNickname: (name: string) => void;
  onSyncRoomUrl: (roomCode?: string) => void;
  onOpenTerms: () => void;
  onTableActiveChange?: (active: boolean) => void;
  onBackToLobby?: () => void;
}

const BOT_TIERS: { id: AiDifficulty; en: string; zh: string }[] = [
  { id: 'relaxed', en: 'Relaxed', zh: '休闲' },
  { id: 'balanced', en: 'Balanced', zh: '标准' },
  { id: 'sharp', en: 'Sharp', zh: '进阶' },
  { id: 'expert', en: 'Expert', zh: '大师' },
];

const STACK_OPTIONS: FriendStartingStackBb[] = [50, 100, 200];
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

const SNG_PACE_OPTIONS: {
  value: FriendBlindEscalationHands;
  en: string;
  zh: string;
  badgeEn: string;
  badgeZh: string;
}[] = [
  { value: 0, en: 'Fixed', zh: '固定', badgeEn: 'No Rebuy', badgeZh: '禁止补码' },
  { value: 10, en: 'Deep · 10h', zh: '深筹 · 10手', badgeEn: 'SNG · Deep (10h)', badgeZh: 'SNG · 深筹(10手)' },
  { value: 6, en: 'Std · 6h', zh: '标准 · 6手', badgeEn: 'SNG · Std (6h)', badgeZh: 'SNG · 标准(6手)' },
  { value: 3, en: 'Turbo · 3h', zh: '极速 · 3手', badgeEn: 'SNG · Turbo (3h)', badgeZh: 'SNG · 极速(3手)' },
];

function getTierLabel(tier: AiDifficulty, isZh: boolean): string {
  const found = BOT_TIERS.find((t) => t.id === tier);
  if (!found) return isZh ? '标准' : 'Balanced';
  return isZh ? found.zh : found.en;
}

export function FriendsView({
  profile,
  initialRoomCode,
  onUpdateNickname,
  onSyncRoomUrl,
  onOpenTerms,
  onTableActiveChange,
}: FriendsViewProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  // Lobby form state
  const [nickname, setNickname] = useState(
    !isDefaultOrFallbackNickname(profile.nickname) ? profile.nickname : ''
  );
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode ?? '');
  const [lobbyTab, setLobbyTab] = useState<'host' | 'join'>(() =>
    normalizeRoomCode(initialRoomCode ?? '') ? 'join' : 'host'
  );
  const hostTabRef = useRef<HTMLButtonElement | null>(null);
  const joinTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (normalizeRoomCode(initialRoomCode ?? '')) {
      setLobbyTab('join');
    }
  }, [initialRoomCode]);

  const selectLobbyTab = useCallback((next: 'host' | 'join', focusTab = false) => {
    setLobbyTab(next);
    if (focusTab) {
      if (next === 'host') hostTabRef.current?.focus();
      else joinTabRef.current?.focus();
    }
  }, []);

  const handleLobbyTabKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        selectLobbyTab(lobbyTab === 'host' ? 'join' : 'host', true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectLobbyTab('host', true);
      } else if (e.key === 'End') {
        e.preventDefault();
        selectLobbyTab('join', true);
      }
    },
    [lobbyTab, selectLobbyTab]
  );
  const [hostRoomName, setHostRoomName] = useState<string>('');
  const [hostVenue, setHostVenue] = useState<VenueId>('brooklyn');
  const [hostMaxSeats, setHostMaxSeats] = useState<ArenaSize>(6);
  const [hostBigBlind, setHostBigBlind] = useState<20 | 50 | 100>(20);
  const [hostStartingStackBb, setHostStartingStackBb] = useState<FriendStartingStackBb>(100);
  const [hostAnteBb, setHostAnteBb] = useState<FriendAnteBb>(0);
  const [hostStraddleEnabled, setHostStraddleEnabled] = useState<boolean>(false);
  const [hostRebuyEnabled, setHostRebuyEnabled] = useState<boolean>(true);
  const [hostBlindEscalationHands, setHostBlindEscalationHands] =
    useState<FriendBlindEscalationHands>(0);
  const [hostPayoutStructure, setHostPayoutStructure] = useState<FriendPayoutStructure>('auto');
  const [hostTurnTimerSec, setHostTurnTimerSec] = useState<FriendTurnTimerSec>(0);
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);
  const [hostBotDifficulty, setHostBotDifficulty] = useState<AiDifficulty>('balanced');
  const [archiveEnabled, setArchiveEnabled] = useState<boolean>(() =>
    loadFriendsArchivePreference()
  );
  const [archivedHandsCount, setArchivedHandsCount] = useState<number>(0);

  // Active room state
  const [role, setRole] = useState<'none' | 'host' | 'guest'>('none');
  const [activeRoomCode, setActiveRoomCode] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [connectionNote, setConnectionNote] = useState<string>('');
  const [guestConnectFailed, setGuestConnectFailed] = useState(false);
  const [publicSnap, setPublicSnap] = useState<PublicRoomSnapshot | null>(null);
  const [mySeatIndex, setMySeatIndex] = useState<number>(0);
  const mySeatIndexRef = useRef<number>(0);
  mySeatIndexRef.current = mySeatIndex;
  const [myPrivateCards, setMyPrivateCards] = useState<[Card, Card] | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [liveChatToast, setLiveChatToast] = useState<ChatMessageItem | null>(null);
  const chatToastTimerRef = useRef<number | null>(null);
  const [tableViewMode, setTableViewMode] = useState<'2d' | '3d'>(profile.tableViewMode);
  const tableViewModeRef = useRef(tableViewMode);
  tableViewModeRef.current = tableViewMode;
  const [turnRemainingMsUi, setTurnRemainingMsUi] = useState<number | null>(null);
  const [resumableSession, setResumableSession] = useState<FriendsSessionSnapshot | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [controlsInitialTab, setControlsInitialTab] = useState<RoomControlsTab>('seats');
  const [kickedPeersUi, setKickedPeersUi] = useState<KickedPeerRecord[]>([]);
  const [kickedBanner, setKickedBanner] = useState<string>('');

  // Authoritative & session refs
  const channelRef = useRef<FriendsP2PChannel | null>(null);

  const handleIncomingChat = useCallback((msg: ChatMessageItem) => {
    setMessages((prev) => [...prev.slice(-30), msg]);
    if (!chatOpenRef.current) {
      setUnreadChatCount((n) => Math.min(99, n + 1));
      setLiveChatToast(msg);
      if (chatToastTimerRef.current !== null) {
        window.clearTimeout(chatToastTimerRef.current);
      }
      chatToastTimerRef.current = window.setTimeout(() => {
        setLiveChatToast(null);
        chatToastTimerRef.current = null;
      }, 3600);
    }
  }, []);

  const toggleChatDrawer = useCallback(() => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadChatCount(0);
        setLiveChatToast(null);
      }
      return next;
    });
  }, []);

  const isLiveFriendsTable = role !== 'none' && publicSnap?.status === 'playing';
  useEffect(() => {
    onTableActiveChange?.(isLiveFriendsTable);
  }, [isLiveFriendsTable, onTableActiveChange]);

  useEffect(() => {
    return () => {
      onTableActiveChange?.(false);
    };
  }, [onTableActiveChange]);
  const hostSettingsRef = useRef<NormalizedFriendRoomSettings | null>(null);
  const hostPendingSettingsRef = useRef<NormalizedFriendRoomSettings | null>(null);
  const hostKickedPeersRef = useRef<KickedPeerRecord[]>([]);
  const hostAllowLateJoinRef = useRef<boolean>(true);
  const hostSeatMetaRef = useRef<RoomSeatMeta[]>([]);
  const hostDepartedLedgerRef = useRef<DepartedLedgerEntry[]>([]);
  const hostEliminationsRef = useRef<EliminationRecord[]>([]);
  const hostTournamentStartHandRef = useRef<number>(1);
  const hostTableRef = useRef<PokerTableState | null>(null);
  const hostHandStartStacksRef = useRef<number[]>([]);
  const hostPausedRef = useRef<boolean>(false);
  const hostPausedTurnRemainingMsRef = useRef<number | null>(null);
  const hostTurnDeadlineRef = useRef<number | null>(null);
  const hostTurnKeyRef = useRef<string>('');
  const hostPeerIdRef = useRef<string | null>(null);
  const guestHelloTimerRef = useRef<number | null>(null);
  const guestConnectTimeoutRef = useRef<number | null>(null);
  const guestCardResyncTimerRef = useRef<number | null>(null);
  const guestActionLockTimerRef = useRef<number | null>(null);
  const guestSeatLockedRef = useRef<boolean>(false);
  const guestConfirmedThisChannelRef = useRef<boolean>(false);
  const guestLastResyncHelloAtRef = useRef<number>(0);
  const guestCardResyncAttemptsRef = useRef<number>(0);
  const guestPendingActionKeyRef = useRef<string>('');
  const myPrivateCardsHandRef = useRef<number>(0);
  const publicSnapRef = useRef<PublicRoomSnapshot | null>(null);
  publicSnapRef.current = publicSnap;
  const guestHandStartBbRef = useRef<number | undefined>(undefined);
  const guestTrackedHandNumRef = useRef<number>(0);
  const localTurnDeadlineRef = useRef<number | null>(null);
  const archivedHandNumberRef = useRef<number>(0);
  const archiveEnabledRef = useRef<boolean>(archiveEnabled);
  archiveEnabledRef.current = archiveEnabled;
  const nicknameRef = useRef<string>(nickname);
  nicknameRef.current = nickname;
  const soundEnabledRef = useRef<boolean>(profile.soundEnabled);
  soundEnabledRef.current = profile.soundEnabled;
  const isZhRef = useRef<boolean>(isZh);
  isZhRef.current = isZh;
  const didBootstrapRecoveryRef = useRef<boolean>(false);

  const clientToken = useMemo(() => getOrCreateClientToken(), []);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCodeInput(normalizeRoomCode(initialRoomCode));
    }
  }, [initialRoomCode]);

  // Enforce 4-max+ invariant for straddle in the form
  const handleHostSeatsChange = (nextSize: ArenaSize) => {
    setHostMaxSeats(nextSize);
    if (nextSize < 4) {
      setHostStraddleEnabled(false);
    }
  };

  const persistHostSession = useCallback(() => {
    const settings = hostSettingsRef.current;
    if (!settings) return;
    saveFriendsSession({
      version: 1,
      role: 'host',
      roomCode: settings.roomCode,
      nickname: hostSeatMetaRef.current[0]?.name || nicknameRef.current.trim() || 'Host',
      settings,
      pendingSettings: hostPendingSettingsRef.current,
      kickedPeers: hostKickedPeersRef.current,
      allowLateJoin: hostAllowLateJoinRef.current,
      seatMeta: hostSeatMetaRef.current,
      departedLedger: hostDepartedLedgerRef.current,
      eliminations: hostEliminationsRef.current,
      tournamentStartHandNumber: hostTournamentStartHandRef.current,
      table: hostTableRef.current,
      handStartStacksBb: hostHandStartStacksRef.current,
      archivedHandNumber: archivedHandNumberRef.current,
      archiveEnabled: archiveEnabledRef.current,
      paused: hostPausedRef.current,
      pausedTurnRemainingMs: hostPausedTurnRemainingMsRef.current,
      turnDeadlineEpochMs: hostTurnDeadlineRef.current,
      updatedAt: Date.now(),
    });
  }, []);

  const persistGuestSession = useCallback((roomCode: string, seatIdx: number, name: string) => {
    saveFriendsSession({
      version: 1,
      role: 'guest',
      roomCode,
      nickname: name,
      mySeatIndex: seatIdx,
      archiveEnabled: archiveEnabledRef.current,
      updatedAt: Date.now(),
    });
  }, []);

  const handleToggleArchiveEnabled = useCallback(
    (next: boolean) => {
      setArchiveEnabled(next);
      archiveEnabledRef.current = next;
      saveFriendsArchivePreference(next);
      if (role === 'host') {
        persistHostSession();
      } else if (role === 'guest' && activeRoomCode && mySeatIndexRef.current >= 0) {
        const cleanName =
          nicknameRef.current.trim() || (isZhRef.current ? '牌友' : 'Guest');
        persistGuestSession(activeRoomCode, mySeatIndexRef.current, cleanName);
      }
    },
    [activeRoomCode, persistGuestSession, persistHostSession, role]
  );

  const syncHostTurnClock = useCallback(
    (table: PokerTableState | null, settings: NormalizedFriendRoomSettings, preserveExistingDeadline = false) => {
      if (
        !table ||
        settings.turnTimerSec <= 0 ||
        table.phase === 'SHOWDOWN' ||
        table.phase === 'IDLE' ||
        table.actingSeatIndex === null
      ) {
        hostTurnDeadlineRef.current = null;
        hostTurnKeyRef.current = '';
        return null;
      }
      const actingMeta = hostSeatMetaRef.current[table.actingSeatIndex];
      if (!actingMeta || actingMeta.kind === 'bot') {
        hostTurnDeadlineRef.current = null;
        hostTurnKeyRef.current = '';
        return null;
      }
      const key = `${table.handNumber}:${table.actionLog.length}:${table.actingSeatIndex}`;
      if (hostPausedRef.current) {
        return hostPausedTurnRemainingMsRef.current !== null
          ? Math.max(0, hostPausedTurnRemainingMsRef.current)
          : null;
      }
      if (hostTurnKeyRef.current !== key || hostTurnDeadlineRef.current === null) {
        hostTurnKeyRef.current = key;
        if (!preserveExistingDeadline || hostTurnDeadlineRef.current === null) {
          hostTurnDeadlineRef.current = Date.now() + settings.turnTimerSec * 1000;
        }
      }
      return Math.max(0, hostTurnDeadlineRef.current - Date.now());
    },
    []
  );

  const broadcastHostState = useCallback(
    (opts?: { preserveExistingDeadline?: boolean }) => {
      const ch = channelRef.current;
      const settings = hostSettingsRef.current;
      if (!ch || !settings) return;
      const table = hostTableRef.current;
      const meta = hostSeatMetaRef.current;
      const turnRemainingMs = syncHostTurnClock(table, settings, Boolean(opts?.preserveExistingDeadline));

      if (table && table.phase === 'SHOWDOWN') {
        hostEliminationsRef.current = syncEliminationRecordsAfterHand({
          table,
          seatMeta: meta,
          handStartStacksBb: hostHandStartStacksRef.current,
          existingEliminations: hostEliminationsRef.current,
        });
      }

      const snap = buildPublicRoomSnapshot(
        settings,
        table ? 'playing' : 'lobby',
        table,
        meta,
        {
          paused: hostPausedRef.current,
          turnRemainingMs,
          handStartStacksBb: hostHandStartStacksRef.current,
          pendingSettings: hostPendingSettingsRef.current,
          allowLateJoin: hostAllowLateJoinRef.current,
          departedLedger: hostDepartedLedgerRef.current,
          eliminations: hostEliminationsRef.current,
          tournamentStartHandNumber: hostTournamentStartHandRef.current,
        }
      );

      if (turnRemainingMs !== null) {
        localTurnDeadlineRef.current = hostPausedRef.current ? null : Date.now() + turnRemainingMs;
        setTurnRemainingMsUi(turnRemainingMs);
      } else {
        localTurnDeadlineRef.current = null;
        setTurnRemainingMsUi(null);
      }

      setPublicSnap(snap);
      ch.sendState(snap);

      if (table) {
        // Host keeps seat 0's cards locally; send each peer ONLY their own cards.
        // Always target every seated peerId even if Presence briefly flagged them offline,
        // so a Presence blip can never freeze a live guest on last hand's hole cards.
        setMySeatIndex(0);
        myPrivateCardsHandRef.current = table.handNumber;
        setMyPrivateCards(table.seats[0]?.cards ?? null);
        for (const m of meta) {
          if (m.kind === 'peer' && m.peerId) {
            ch.sendPrivateCards(
              {
                handNumber: table.handNumber,
                seatIndex: m.seatIndex,
                cards: table.seats[m.seatIndex]?.cards ?? null,
              },
              m.peerId
            );
          }
        }
      } else {
        // In lobby, confirm each connected peer's assigned seatIndex unambiguously
        myPrivateCardsHandRef.current = 0;
        for (const m of meta) {
          if (m.kind === 'peer' && m.peerId) {
            ch.sendPrivateCards(
              {
                handNumber: 0,
                seatIndex: m.seatIndex,
                cards: null,
              },
              m.peerId
            );
          }
        }
      }

      persistHostSession();
    },
    [persistHostSession, syncHostTurnClock]
  );

  const wireHostChannel = useCallback(
    (ch: FriendsP2PChannel, settings: NormalizedFriendRoomSettings) => {
      const markPeerAlive = (peerId: string): boolean => {
        const target = hostSeatMetaRef.current.find(
          (m) => m.kind === 'peer' && m.peerId === peerId
        );
        if (target && !target.connected) {
          target.connected = true;
          return true;
        }
        return false;
      };

      let hadHostConnError = false;

      ch.room.onPeerJoin(({ peerId }) => {
        if (markPeerAlive(peerId)) {
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });

      ch.onJoin((payload, peerId) => {
        const curSettings = hostSettingsRef.current ?? settings;
        if (isPeerKicked(hostKickedPeersRef.current, payload.clientToken)) {
          ch.sendControl({ type: 'kicked', roomCode: curSettings.roomCode }, peerId);
          return;
        }
        const seated = upsertPeerSeatOnHost(
          hostSeatMetaRef.current,
          peerId,
          payload,
          curSettings.maxSeats,
          Boolean(hostTableRef.current),
          isZhRef.current ? '牌友' : 'Friend',
          {
            kickedPeers: hostKickedPeersRef.current,
            allowLateJoin: hostAllowLateJoinRef.current,
            table: hostTableRef.current,
            departedLedger: hostDepartedLedgerRef.current,
          }
        );
        if (seated) {
          broadcastHostState({ preserveExistingDeadline: true });
        } else {
          const reason: 'full' | 'late_join_closed' =
            hostTableRef.current && !hostAllowLateJoinRef.current ? 'late_join_closed' : 'full';
          ch.sendControl({ type: 'join_rejected', roomCode: curSettings.roomCode, reason }, peerId);
        }
      });

      ch.onAction((payload, peerId) => {
        const restored = markPeerAlive(peerId);
        const cur = hostTableRef.current;
        if (!cur || hostPausedRef.current) {
          if (restored) {
            broadcastHostState({ preserveExistingDeadline: true });
          }
          return;
        }
        const next = validateAndApplyPeerAction(cur, hostSeatMetaRef.current, peerId, payload, {
          paused: hostPausedRef.current,
        });
        if (next) {
          hostTableRef.current = next;
          playTableEventSound(
            payload.action === 'fold'
              ? 'fold'
              : payload.action === 'check'
                ? 'check'
                : 'chip',
            {
              enabled: soundEnabledRef.current,
              is3DManaged: tableViewModeRef.current === '3d',
            }
          );
          broadcastHostState();
        } else if (restored) {
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });

      ch.onControl((msg, peerId) => {
        markPeerAlive(peerId);
        if (msg.type === 'rebuy_request') {
          const curSettings = hostSettingsRef.current;
          if (!curSettings || !curSettings.rebuyEnabled || !hostTableRef.current) return;
          const peerMeta = hostSeatMetaRef.current.find(
            (m) => m.kind === 'peer' && m.peerId === peerId
          );
          if (!peerMeta) return;
          const res = applySeatRebuyOnHost({
            table: hostTableRef.current,
            seatMeta: hostSeatMetaRef.current,
            settings: curSettings,
            pendingSettings: hostPendingSettingsRef.current,
            seatIndex: peerMeta.seatIndex,
            mode: msg.mode,
          });
          if (!res) return;
          hostTableRef.current = res.table;
          hostSeatMetaRef.current = res.seatMeta;
          playPokerSound('chip', soundEnabledRef.current);
          const textEn = res.appliedImmediately
            ? `${res.seatName} rebought +${res.addedBb} BB.`
            : `${res.seatName} queued +${res.addedBb} BB for the next hand.`;
          const textZh = res.appliedImmediately
            ? `${res.seatName} 已补充 +${res.addedBb} BB 筹码。`
            : `${res.seatName} 已预约下局自动补码 +${res.addedBb} BB。`;
          setConnectionNote(isZhRef.current ? textZh : textEn);
          ch.sendControl({ type: 'room_notice', textEn, textZh });
          broadcastHostState({ preserveExistingDeadline: true });
        } else if (msg.type === 'sit_out_request') {
          if (!hostTableRef.current) return;
          const peerMeta = hostSeatMetaRef.current.find(
            (m) => m.kind === 'peer' && m.peerId === peerId
          );
          if (!peerMeta) return;
          const res = setSeatSitOutOnHost({
            table: hostTableRef.current,
            seatMeta: hostSeatMetaRef.current,
            seatIndex: peerMeta.seatIndex,
            sittingOut: Boolean(msg.sittingOut),
          });
          if (!res) return;
          hostTableRef.current = res.table;
          hostSeatMetaRef.current = res.seatMeta;
          const textEn = !msg.sittingOut
            ? `${res.seatName} is back at the table.`
            : res.queuedNextHand
              ? `${res.seatName} will sit out starting next hand.`
              : `${res.seatName} is now sitting out.`;
          const textZh = !msg.sittingOut
            ? `${res.seatName} 已回到牌桌。`
            : res.queuedNextHand
              ? `${res.seatName} 将在下一手开始暂离。`
              : `${res.seatName} 已暂离牌桌。`;
          setConnectionNote(isZhRef.current ? textZh : textEn);
          ch.sendControl({ type: 'room_notice', textEn, textZh });
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });

      ch.onChat((msg) => {
        handleIncomingChat(msg);
      });

      ch.onStatus?.((status) => {
        if (channelRef.current !== ch) return;
        if (status === 'error' || status === 'timeout') {
          hadHostConnError = true;
          setConnectionNote(
            isZhRef.current
              ? '房间连接不稳定或已超时，请检查网络或刷新重试。'
              : 'Room connection failed or timed out. Check your network and try refreshing.'
          );
        } else if (status === 'connected' && hadHostConnError) {
          hadHostConnError = false;
          setConnectionNote('');
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });

      ch.room.onPeerLeave(({ peerId }) => {
        const target = hostSeatMetaRef.current.find(
          (m) => m.kind === 'peer' && m.peerId === peerId
        );
        if (target) {
          target.connected = false;
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });
    },
    [broadcastHostState, handleIncomingChat]
  );

  const leaveRoom = useCallback(() => {
    if (guestHelloTimerRef.current !== null) {
      window.clearInterval(guestHelloTimerRef.current);
      guestHelloTimerRef.current = null;
    }
    if (guestConnectTimeoutRef.current !== null) {
      window.clearTimeout(guestConnectTimeoutRef.current);
      guestConnectTimeoutRef.current = null;
    }
    if (guestCardResyncTimerRef.current !== null) {
      window.clearTimeout(guestCardResyncTimerRef.current);
      guestCardResyncTimerRef.current = null;
    }
    if (guestActionLockTimerRef.current !== null) {
      window.clearTimeout(guestActionLockTimerRef.current);
      guestActionLockTimerRef.current = null;
    }
    guestConfirmedThisChannelRef.current = false;
    guestLastResyncHelloAtRef.current = 0;
    guestCardResyncAttemptsRef.current = 0;
    guestPendingActionKeyRef.current = '';
    mySeatIndexRef.current = -1;
    myPrivateCardsHandRef.current = 0;
    setGuestConnectFailed(false);
    channelRef.current?.leave();
    channelRef.current = null;
    hostSettingsRef.current = null;
    hostPendingSettingsRef.current = null;
    hostKickedPeersRef.current = [];
    hostAllowLateJoinRef.current = true;
    hostSeatMetaRef.current = [];
    hostDepartedLedgerRef.current = [];
    hostEliminationsRef.current = [];
    hostTournamentStartHandRef.current = 1;
    hostTableRef.current = null;
    hostHandStartStacksRef.current = [];
    hostPausedRef.current = false;
    hostPausedTurnRemainingMsRef.current = null;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    hostPeerIdRef.current = null;
    guestSeatLockedRef.current = false;
    guestHandStartBbRef.current = undefined;
    guestTrackedHandNumRef.current = 0;
    localTurnDeadlineRef.current = null;
    archivedHandNumberRef.current = 0;
    clearFriendsSession();
    setResumableSession(null);
    setControlsOpen(false);
    setKickedPeersUi([]);
    setRole('none');
    setActiveRoomCode('');
    setPublicSnap(null);
    setMyPrivateCards(null);
    setMessages([]);
    setUnreadChatCount(0);
    setLiveChatToast(null);
    if (chatToastTimerRef.current !== null) {
      window.clearTimeout(chatToastTimerRef.current);
      chatToastTimerRef.current = null;
    }
    setConnectionNote('');
    setTurnRemainingMsUi(null);
    onSyncRoomUrl(undefined);
  }, [onSyncRoomUrl]);

  const joinExistingRoom = useCallback(
    (codeOverride?: string, opts?: { nicknameOverride?: string; restored?: boolean; savedSeatIndex?: number }) => {
      const code = normalizeRoomCode(codeOverride ?? joinCodeInput);
      if (!code) return;
      const rawName = (opts?.nicknameOverride ?? nicknameRef.current).trim().slice(0, 18);
      const hasCustomName = !isDefaultOrFallbackNickname(rawName);
      const cleanName = hasCustomName ? rawName : isZhRef.current ? '牌友' : 'Guest';
      if (hasCustomName) {
        setNickname(rawName);
        if (!opts?.restored) {
          onUpdateNickname(rawName);
        }
      }

      if (guestHelloTimerRef.current !== null) {
        window.clearInterval(guestHelloTimerRef.current);
        guestHelloTimerRef.current = null;
      }
      if (guestConnectTimeoutRef.current !== null) {
        window.clearTimeout(guestConnectTimeoutRef.current);
        guestConnectTimeoutRef.current = null;
      }
      if (guestCardResyncTimerRef.current !== null) {
        window.clearTimeout(guestCardResyncTimerRef.current);
        guestCardResyncTimerRef.current = null;
      }
      if (guestActionLockTimerRef.current !== null) {
        window.clearTimeout(guestActionLockTimerRef.current);
        guestActionLockTimerRef.current = null;
      }
      guestConfirmedThisChannelRef.current = false;
      guestLastResyncHelloAtRef.current = 0;
      guestCardResyncAttemptsRef.current = 0;
      guestPendingActionKeyRef.current = '';
      myPrivateCardsHandRef.current = 0;
      setMyPrivateCards(null);
      setGuestConnectFailed(false);

      channelRef.current?.leave();
      const ch = connectFriendsRoom(code);
      channelRef.current = ch;
      guestSeatLockedRef.current = typeof opts?.savedSeatIndex === 'number';
      const initialSeat = typeof opts?.savedSeatIndex === 'number' ? opts.savedSeatIndex : -1;
      mySeatIndexRef.current = initialSeat;
      setMySeatIndex(initialSeat);

      const clearGuestConnectTimers = () => {
        if (guestHelloTimerRef.current !== null) {
          window.clearInterval(guestHelloTimerRef.current);
          guestHelloTimerRef.current = null;
        }
        if (guestConnectTimeoutRef.current !== null) {
          window.clearTimeout(guestConnectTimeoutRef.current);
          guestConnectTimeoutRef.current = null;
        }
      };

      const sendHello = (targetPeer?: string) => {
        ch.sendJoin({ name: cleanName, clientToken }, targetPeer);
      };

      const sendResyncHelloThrottled = (targetPeer?: string) => {
        const now = Date.now();
        if (now - guestLastResyncHelloAtRef.current < 1200) return;
        guestLastResyncHelloAtRef.current = now;
        sendHello(targetPeer);
      };

      const scheduleCardResync = (expectedHand: number, hostPeerId: string) => {
        if (guestCardResyncTimerRef.current !== null) {
          window.clearTimeout(guestCardResyncTimerRef.current);
          guestCardResyncTimerRef.current = null;
        }
        if (guestCardResyncAttemptsRef.current >= 6) return;
        guestCardResyncTimerRef.current = window.setTimeout(() => {
          guestCardResyncTimerRef.current = null;
          if (
            channelRef.current !== ch ||
            publicSnapRef.current?.status !== 'playing' ||
            publicSnapRef.current.handNumber !== expectedHand ||
            myPrivateCardsHandRef.current === expectedHand
          ) {
            return;
          }
          guestCardResyncAttemptsRef.current += 1;
          sendResyncHelloThrottled(hostPeerId);
          scheduleCardResync(expectedHand, hostPeerId);
        }, 900);
      };

      ch.onStatus?.((status) => {
        if (channelRef.current !== ch) return;
        if (status === 'connected') {
          sendHello();
        } else if (status === 'error' || status === 'timeout') {
          clearGuestConnectTimers();
          setGuestConnectFailed(true);
          setConnectionNote(
            isZhRef.current
              ? `暂时无法连接到房间 ${code}。请检查网络后点击重试。`
              : `Could not connect to room ${code}. Check your connection and retry.`
          );
        }
      });

      ch.room.onPeerJoin(({ peerId }) => {
        sendHello(peerId);
      });

      ch.onState((snap, fromPeerId) => {
        const prevHostPeerId = hostPeerIdRef.current;
        hostPeerIdRef.current = fromPeerId;

        if (guestConnectTimeoutRef.current !== null) {
          window.clearTimeout(guestConnectTimeoutRef.current);
          guestConnectTimeoutRef.current = null;
        }
        if (guestConfirmedThisChannelRef.current && guestHelloTimerRef.current !== null) {
          window.clearInterval(guestHelloTimerRef.current);
          guestHelloTimerRef.current = null;
        }

        // Release duplicate-action lock once authoritative state advances
        if (guestActionLockTimerRef.current !== null) {
          window.clearTimeout(guestActionLockTimerRef.current);
          guestActionLockTimerRef.current = null;
        }
        guestPendingActionKeyRef.current = '';

        setGuestConnectFailed(false);
        publicSnapRef.current = snap;
        setPublicSnap(snap);
        setConnectionNote('');

        // Self-heal immediately if Host reloaded (new peerId) or flagged our seat offline
        const myCurSeatIdx = mySeatIndexRef.current;
        const hostReloaded = Boolean(prevHostPeerId && prevHostPeerId !== fromPeerId);
        const flaggedOffline = Boolean(
          guestConfirmedThisChannelRef.current &&
            myCurSeatIdx >= 0 &&
            snap.seats[myCurSeatIdx]?.kind === 'peer' &&
            !snap.seats[myCurSeatIdx]?.connected
        );
        if (hostReloaded || flaggedOffline) {
          sendResyncHelloThrottled(fromPeerId);
        }

        // Never display hole cards left over from a previous hand.
        if (snap.status !== 'playing' || snap.handNumber <= 0) {
          if (guestCardResyncTimerRef.current !== null) {
            window.clearTimeout(guestCardResyncTimerRef.current);
            guestCardResyncTimerRef.current = null;
          }
          guestCardResyncAttemptsRef.current = 0;
          myPrivateCardsHandRef.current = 0;
          setMyPrivateCards(null);
        } else if (myPrivateCardsHandRef.current !== snap.handNumber) {
          setMyPrivateCards(null);
          scheduleCardResync(snap.handNumber, fromPeerId);
        } else {
          guestCardResyncAttemptsRef.current = 0;
        }

        if (snap.turnRemainingMs !== null) {
          localTurnDeadlineRef.current = Date.now() + snap.turnRemainingMs;
          setTurnRemainingMsUi(snap.turnRemainingMs);
        } else {
          localTurnDeadlineRef.current = null;
          setTurnRemainingMsUi(null);
        }

        if (!guestSeatLockedRef.current) {
          const matches = snap.seats.filter((s) => s.name === cleanName && s.kind === 'peer');
          if (matches.length === 1) {
            mySeatIndexRef.current = matches[0].seatIndex;
            setMySeatIndex(matches[0].seatIndex);
            persistGuestSession(code, matches[0].seatIndex, cleanName);
          }
        }
      });

      ch.onPrivateCards((payload) => {
        const curSnap = publicSnapRef.current;
        if (
          curSnap &&
          curSnap.status === 'playing' &&
          payload.handNumber > 0 &&
          payload.handNumber < curSnap.handNumber
        ) {
          return;
        }
        clearGuestConnectTimers();
        if (guestCardResyncTimerRef.current !== null) {
          window.clearTimeout(guestCardResyncTimerRef.current);
          guestCardResyncTimerRef.current = null;
        }
        guestConfirmedThisChannelRef.current = true;
        guestCardResyncAttemptsRef.current = 0;
        guestSeatLockedRef.current = true;
        myPrivateCardsHandRef.current = payload.handNumber;
        mySeatIndexRef.current = payload.seatIndex;
        setMySeatIndex(payload.seatIndex);
        setMyPrivateCards(payload.cards);
        persistGuestSession(code, payload.seatIndex, cleanName);
      });

      ch.onChat((msg) => {
        handleIncomingChat(msg);
      });

      ch.onControl((msg) => {
        if (msg.type === 'kicked') {
          leaveRoom();
          setKickedBanner(
            isZhRef.current
              ? `房主已将你移出房间 ${msg.roomCode || code}。`
              : `You were removed from room ${msg.roomCode || code} by the host.`
          );
        } else if (msg.type === 'seat_replaced') {
          leaveRoom();
          setKickedBanner(
            isZhRef.current
              ? `你在房间 ${msg.roomCode || code} 的座位已由电脑接管。`
              : `Your seat in room ${msg.roomCode || code} was handed over to a bot.`
          );
        } else if (msg.type === 'join_rejected') {
          leaveRoom();
          const roomLabel = msg.roomCode || code;
          setKickedBanner(
            msg.reason === 'late_join_closed'
              ? isZhRef.current
                ? `房间 ${roomLabel} 已开始且关闭了中途加入，请等待下一局或联系房主。`
                : `Room ${roomLabel} is already playing and late joining is closed.`
              : isZhRef.current
                ? `房间 ${roomLabel} 已满员，无法再加入新座位。`
                : `Room ${roomLabel} is full right now.`
          );
        } else if (msg.type === 'room_notice') {
          setConnectionNote(isZhRef.current ? msg.textZh : msg.textEn);
        }
      });

      ch.room.onPeerLeave(({ peerId }) => {
        if (hostPeerIdRef.current === peerId) {
          setConnectionNote(
            isZhRef.current
              ? '房主暂时离线，正在等待重新连接…'
              : 'Host disconnected. Waiting for reconnection…'
          );
        }
      });

      setRole('guest');
      setActiveRoomCode(code);
      setResumableSession(null);
      setKickedBanner('');
      setConnectionNote(
        opts?.restored
          ? isZhRef.current
            ? `正在重新连接房间 ${code}，恢复你的座位与手牌…`
            : `Reconnecting to room ${code} to restore your seat and hand…`
          : isZhRef.current
            ? `正在连接房间 ${code}…`
            : `Connecting to room ${code}…`
      );
      if (typeof opts?.savedSeatIndex === 'number') {
        persistGuestSession(code, opts.savedSeatIndex, cleanName);
      }
      onSyncRoomUrl(code);
      window.setTimeout(() => sendHello(), 350);
      guestHelloTimerRef.current = window.setInterval(() => {
        if (channelRef.current === ch) {
          sendHello();
        }
      }, 2000);
      guestConnectTimeoutRef.current = window.setTimeout(() => {
        if (channelRef.current !== ch) return;
        clearGuestConnectTimers();
        setGuestConnectFailed(true);
        setConnectionNote(
          isZhRef.current
            ? `暂时无法连接到房间 ${code}。请确认房主仍在线、房间号无误，或检查网络后重试。`
            : `Could not reach room ${code}. Make sure the host is still online and the code is correct, then retry.`
        );
      }, 10_000);
    },
    [clientToken, handleIncomingChat, joinCodeInput, leaveRoom, onSyncRoomUrl, onUpdateNickname, persistGuestSession]
  );

  const resumeSavedSession = useCallback(
    (saved: FriendsSessionSnapshot) => {
      setArchiveEnabled(saved.archiveEnabled);
      archiveEnabledRef.current = saved.archiveEnabled;

      if (saved.role === 'guest') {
        joinExistingRoom(saved.roomCode, {
          nicknameOverride: saved.nickname,
          restored: true,
          savedSeatIndex: saved.mySeatIndex,
        });
        return;
      }

      // Restore Host room & exact mid-hand table state
      channelRef.current?.leave();
      const ch = connectFriendsRoom(saved.roomCode);
      channelRef.current = ch;
      hostSettingsRef.current = saved.settings;
      hostPendingSettingsRef.current = saved.pendingSettings ?? null;
      hostKickedPeersRef.current = saved.kickedPeers ?? [];
      hostAllowLateJoinRef.current = saved.allowLateJoin ?? true;
      setKickedPeersUi(hostKickedPeersRef.current);
      hostSeatMetaRef.current = saved.seatMeta.map((m) =>
        m.kind === 'host' ? { ...m, peerId: ch.selfPeerId, clientToken, connected: true } : { ...m }
      );
      hostDepartedLedgerRef.current = saved.departedLedger ? saved.departedLedger.map((d) => ({ ...d })) : [];
      hostEliminationsRef.current = saved.eliminations
        ? saved.eliminations.map((e) => ({ ...e, eliminatedByNames: [...e.eliminatedByNames] }))
        : [];
      hostTournamentStartHandRef.current = saved.tournamentStartHandNumber ?? 1;
      hostTableRef.current = saved.table;
      hostHandStartStacksRef.current = saved.handStartStacksBb;
      archivedHandNumberRef.current = saved.archivedHandNumber;
      hostPausedRef.current = Boolean(saved.paused);
      hostPausedTurnRemainingMsRef.current =
        saved.paused && typeof saved.pausedTurnRemainingMs === 'number'
          ? Math.max(0, saved.pausedTurnRemainingMs)
          : null;
      hostTurnDeadlineRef.current =
        !saved.paused && saved.turnDeadlineEpochMs && saved.turnDeadlineEpochMs > Date.now() + 1500
          ? saved.turnDeadlineEpochMs
          : null;
      hostTurnKeyRef.current = '';

      setNickname(!isDefaultOrFallbackNickname(saved.nickname) ? saved.nickname : '');
      setHostRoomName(saved.settings.roomName ?? '');
      setHostVenue(saved.settings.venueId);
      setHostMaxSeats(saved.settings.maxSeats);
      setHostBigBlind(saved.settings.bigBlindChips);
      setHostStartingStackBb(saved.settings.startingStackBb);
      setHostAnteBb(saved.settings.anteBb);
      setHostStraddleEnabled(saved.settings.straddleEnabled);
      setHostRebuyEnabled(saved.settings.rebuyEnabled);
      setHostBlindEscalationHands(saved.settings.blindEscalationHands);
      setHostPayoutStructure(saved.settings.payoutStructure);
      setHostTurnTimerSec(saved.settings.turnTimerSec);
      setFillWithBots(saved.settings.fillWithBots);
      setHostBotDifficulty(saved.settings.botDifficulty);

      wireHostChannel(ch, saved.settings);

      setRole('host');
      setActiveRoomCode(saved.roomCode);
      setMySeatIndex(0);
      setResumableSession(null);
      setConnectionNote(
        saved.table
          ? isZhRef.current
            ? `已恢复房间 ${saved.roomCode}（第 ${saved.table.handNumber} 手）。若牌友掉线，重新打开链接即可自动回到原座位。`
            : `Restored room ${saved.roomCode} (Hand #${saved.table.handNumber}). Friends reconnect automatically to their seats.`
          : isZhRef.current
            ? `已恢复大厅房间 ${saved.roomCode}。`
            : `Restored lobby room ${saved.roomCode}.`
      );
      onSyncRoomUrl(saved.roomCode);
      broadcastHostState({ preserveExistingDeadline: Boolean(hostTurnDeadlineRef.current) });
    },
    [broadcastHostState, clientToken, joinExistingRoom, onSyncRoomUrl, wireHostChannel]
  );

  // Automatic mid-hand reload recovery when URL matches saved tab session
  useEffect(() => {
    if (didBootstrapRecoveryRef.current) return;
    didBootstrapRecoveryRef.current = true;
    const saved = loadFriendsSession();
    if (!saved) return;
    const normalizedInitial = normalizeRoomCode(initialRoomCode ?? '');
    if (normalizedInitial && normalizedInitial === saved.roomCode) {
      resumeSavedSession(saved);
    } else if (!normalizedInitial) {
      setResumableSession(saved);
    }
  }, [initialRoomCode, resumeSavedSession]);

  // Keep saved session archiveEnabled in sync when toggled mid-room
  useEffect(() => {
    if (role === 'host') {
      persistHostSession();
    } else if (role === 'guest' && activeRoomCode && mySeatIndex >= 0 && guestSeatLockedRef.current) {
      persistGuestSession(
        activeRoomCode,
        mySeatIndex,
        nicknameRef.current.trim() || (isZhRef.current ? '牌友' : 'Guest')
      );
    }
  }, [archiveEnabled, role, activeRoomCode, mySeatIndex, persistHostSession, persistGuestSession]);

  // Lock document scroll only while the full-viewport live Friends table is active
  useEffect(() => {
    if (!isLiveFriendsTable || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isLiveFriendsTable]);

  useEffect(() => {
    return () => {
      if (guestHelloTimerRef.current !== null) {
        window.clearInterval(guestHelloTimerRef.current);
        guestHelloTimerRef.current = null;
      }
      if (guestConnectTimeoutRef.current !== null) {
        window.clearTimeout(guestConnectTimeoutRef.current);
        guestConnectTimeoutRef.current = null;
      }
      if (guestCardResyncTimerRef.current !== null) {
        window.clearTimeout(guestCardResyncTimerRef.current);
        guestCardResyncTimerRef.current = null;
      }
      if (guestActionLockTimerRef.current !== null) {
        window.clearTimeout(guestActionLockTimerRef.current);
        guestActionLockTimerRef.current = null;
      }
      if (chatToastTimerRef.current !== null) {
        window.clearTimeout(chatToastTimerRef.current);
        chatToastTimerRef.current = null;
      }
      channelRef.current?.leave();
    };
  }, []);

  // Live countdown ticker for both Host and Guest UI (clock-skew free via local deadline)
  useEffect(() => {
    if (
      !publicSnap ||
      publicSnap.status !== 'playing' ||
      publicSnap.turnTimerSec <= 0 ||
      publicSnap.phase === 'SHOWDOWN' ||
      publicSnap.actingSeatIndex === null
    ) {
      setTurnRemainingMsUi(null);
      return;
    }
    const actingSeat = publicSnap.seats[publicSnap.actingSeatIndex];
    if (!actingSeat || actingSeat.kind === 'bot') {
      setTurnRemainingMsUi(null);
      return;
    }
    if (publicSnap.paused) {
      localTurnDeadlineRef.current = null;
      setTurnRemainingMsUi(publicSnap.turnRemainingMs);
      return;
    }

    const tick = () => {
      if (localTurnDeadlineRef.current === null) {
        setTurnRemainingMsUi(null);
        return;
      }
      setTurnRemainingMsUi(Math.max(0, localTurnDeadlineRef.current - Date.now()));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [publicSnap]);

  // Host authoritative Turn Timer timeout enforcement (auto-check if free, else auto-fold)
  useEffect(() => {
    if (role !== 'host' || !publicSnap || publicSnap.status !== 'playing') return;
    if (publicSnap.paused || hostPausedRef.current) return;
    const settings = hostSettingsRef.current;
    const table = hostTableRef.current;
    if (
      !settings ||
      settings.turnTimerSec <= 0 ||
      !table ||
      table.phase === 'SHOWDOWN' ||
      table.phase === 'IDLE' ||
      table.actingSeatIndex === null
    ) {
      return;
    }

    const actingIdx = table.actingSeatIndex;
    const actingMeta = hostSeatMetaRef.current[actingIdx];
    if (!actingMeta || actingMeta.kind === 'bot') return;

    const snapHand = table.handNumber;
    const snapLogLen = table.actionLog.length;
    const snapPhase = table.phase;
    const deadline = hostTurnDeadlineRef.current ?? Date.now() + settings.turnTimerSec * 1000;
    const waitMs = Math.max(50, deadline - Date.now());

    const timerId = window.setTimeout(() => {
      const cur = hostTableRef.current;
      if (
        !cur ||
        cur.phase !== snapPhase ||
        cur.handNumber !== snapHand ||
        cur.actionLog.length !== snapLogLen ||
        cur.actingSeatIndex !== actingIdx
      ) {
        return;
      }
      const res = applyTimeoutOrHostRecoveryAction(cur, hostSeatMetaRef.current, actingIdx);
      if (!res) return;
      hostTableRef.current = res.nextTable;
      playTableEventSound(res.action === 'check' ? 'check' : 'fold', {
        enabled: soundEnabledRef.current,
        is3DManaged: tableViewModeRef.current === '3d',
      });
      setConnectionNote(
        isZhRef.current
          ? `${res.seatName} 行动超时，已自动${res.action === 'check' ? '过牌' : '弃牌'}。`
          : `${res.seatName} timed out — auto-${res.action === 'check' ? 'checked' : 'folded'}.`
      );
      broadcastHostState();
    }, waitMs);

    return () => window.clearTimeout(timerId);
  }, [role, publicSnap, broadcastHostState]);

  // Host Bot Turn Automation (off-main-thread Web Worker + 4-tier difficulty + stale-state guard)
  useEffect(() => {
    if (role !== 'host' || !publicSnap || publicSnap.status !== 'playing') return;
    if (publicSnap.paused || hostPausedRef.current) return;
    const table = hostTableRef.current;
    if (!table || table.phase === 'SHOWDOWN' || table.phase === 'IDLE') return;
    const actingIdx = table.actingSeatIndex;
    if (actingIdx === null) return;
    const meta = hostSeatMetaRef.current[actingIdx];
    if (!meta || meta.kind !== 'bot') return;

    const snapHand = table.handNumber;
    const snapLogLen = table.actionLog.length;
    const snapPhase = table.phase;
    const difficulty = normalizeAiDifficulty(
      hostSettingsRef.current?.botDifficulty ?? table.config.botDifficulty
    );
    const token = `friends:${publicSnap.settings.roomCode}:${snapHand}:${snapLogLen}:${actingIdx}`;

    let cancelled = false;
    let timerId: number | null = null;
    const delayPromise = new Promise<void>((resolve) => {
      timerId = window.setTimeout(resolve, 420);
    });
    const decisionPromise = sharedBotAiClient.decide(table, actingIdx, {
      token,
      difficulty,
      speed: 'fast',
    });

    void Promise.all([delayPromise, decisionPromise]).then(([, policyDecision]) => {
      if (cancelled || !policyDecision || hostPausedRef.current) return;
      const cur = hostTableRef.current;
      if (
        !cur ||
        cur.phase !== snapPhase ||
        cur.handNumber !== snapHand ||
        cur.actionLog.length !== snapLogLen ||
        cur.actingSeatIndex !== actingIdx
      ) {
        return;
      }
      const decision = policyDecision.action;
      hostTableRef.current = applyPlayerAction(cur, actingIdx, decision.type, decision.raiseToBb);
      playTableEventSound(
        decision.type === 'raise' || decision.type === 'call'
          ? 'chip'
          : decision.type === 'check'
            ? 'check'
            : 'fold',
        {
          enabled: soundEnabledRef.current,
          is3DManaged: tableViewModeRef.current === '3d',
          chipCount: decision.type === 'raise' ? 3 : 2,
        }
      );
      broadcastHostState();
    });

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      sharedBotAiClient.cancelPending();
    };
  }, [role, publicSnap, broadcastHostState]);

  // Track Guest hand-start stack for accurate deltaBb archiving
  useEffect(() => {
    if (role !== 'guest' || !publicSnap || publicSnap.status !== 'playing') return;
    if (mySeatIndex < 0 || !guestSeatLockedRef.current) return;
    if (publicSnap.handNumber !== guestTrackedHandNumRef.current) {
      guestTrackedHandNumRef.current = publicSnap.handNumber;
      const seat = publicSnap.seats[mySeatIndex];
      guestHandStartBbRef.current =
        seat?.handStartStackBb ?? seat?.stackBb ?? publicSnap.settings.startingStackBb;
    }
  }, [role, publicSnap, mySeatIndex]);

  // Optional Hand Archiving (`source: 'friends'`) into local TurnRiverHandArchiveDB
  useEffect(() => {
    if (!archiveEnabled || !publicSnap || publicSnap.status !== 'playing') return;
    if (publicSnap.phase !== 'SHOWDOWN') return;
    if (archivedHandNumberRef.current === publicSnap.handNumber) return;

    if (role === 'host') {
      const table = hostTableRef.current;
      const settings = hostSettingsRef.current;
      if (!table || !settings || table.phase !== 'SHOWDOWN') return;
      if (table.seats[0]?.sittingOut || !table.seats[0]?.cards) return;
      const record = buildFriendsHostArchivedHandRecord({
        table,
        settings,
        handStartHeroBb: hostHandStartStacksRef.current[0] ?? settings.startingStackBb,
      });
      if (record) {
        archivedHandNumberRef.current = table.handNumber;
        setArchivedHandsCount((c) => c + 1);
        void sharedHandArchiveStore.saveHand(record);
        persistHostSession();
      }
    } else if (role === 'guest') {
      if (publicSnap.seats[mySeatIndex]?.sittingOut || !myPrivateCards) return;
      const record = buildFriendsGuestArchivedHandRecord({
        snapshot: publicSnap,
        mySeatIndex,
        myCards: myPrivateCards,
        handStartMyBb: guestHandStartBbRef.current,
      });
      if (record) {
        archivedHandNumberRef.current = publicSnap.handNumber;
        setArchivedHandsCount((c) => c + 1);
        void sharedHandArchiveStore.saveHand(record);
      }
    }
  }, [archiveEnabled, role, publicSnap, mySeatIndex, myPrivateCards, persistHostSession]);

  const startHosting = () => {
    const rawName = nickname.trim().slice(0, 18);
    const hasCustomName = !isDefaultOrFallbackNickname(rawName);
    const cleanName = hasCustomName ? rawName : isZh ? '房主' : 'Host';
    if (hasCustomName) {
      onUpdateNickname(rawName);
    }
    const code = generateRoomCode();
    const settings = normalizeFriendRoomSettings({
      roomCode: code,
      roomName: hostRoomName,
      venueId: hostVenue,
      maxSeats: hostMaxSeats,
      bigBlindChips: hostBigBlind,
      fillWithBots,
      botDifficulty: hostBotDifficulty,
      startingStackBb: hostStartingStackBb,
      anteBb: hostAnteBb,
      straddleEnabled:
        hostMaxSeats >= 4 && hostBlindEscalationHands === 0 ? hostStraddleEnabled : false,
      rebuyEnabled: hostRebuyEnabled,
      blindEscalationHands: hostRebuyEnabled ? 0 : hostBlindEscalationHands,
      payoutStructure: hostPayoutStructure,
      turnTimerSec: hostTurnTimerSec,
    });

    channelRef.current?.leave();
    const ch = connectFriendsRoom(code);
    channelRef.current = ch;
    hostSettingsRef.current = settings;
    hostPendingSettingsRef.current = null;
    hostKickedPeersRef.current = [];
    hostAllowLateJoinRef.current = true;
    setKickedPeersUi([]);
    setKickedBanner('');
    hostSeatMetaRef.current = [
      {
        seatIndex: 0,
        kind: 'host',
        peerId: ch.selfPeerId,
        clientToken,
        name: cleanName,
        connected: true,
      },
    ];
    hostTableRef.current = null;
    hostEliminationsRef.current = [];
    hostTournamentStartHandRef.current = 1;
    hostHandStartStacksRef.current = [];
    hostPausedRef.current = false;
    hostPausedTurnRemainingMsRef.current = null;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    archivedHandNumberRef.current = 0;

    wireHostChannel(ch, settings);

    setRole('host');
    setActiveRoomCode(code);
    setMySeatIndex(0);
    setArchivedHandsCount(0);
    setResumableSession(null);
    setConnectionNote(
      isZh
        ? '房间已就绪！复制链接发给朋友，或直接点击“开始发牌”。'
        : 'Room live! Share the invite link with friends, or click Start Dealing anytime.'
    );
    onSyncRoomUrl(code);
    broadcastHostState();
  };

  const handleHostDealFirstHand = () => {
    if (role !== 'host' || !hostSettingsRef.current) return;
    const { table, finalMeta, handStartStacksBb } = createHostTableForSeats(
      hostSettingsRef.current,
      hostSeatMetaRef.current
    );
    hostSeatMetaRef.current = finalMeta;
    hostDepartedLedgerRef.current = [];
    hostEliminationsRef.current = [];
    hostTournamentStartHandRef.current = 1;
    hostTableRef.current = table;
    hostHandStartStacksRef.current = handStartStacksBb;
    hostPausedRef.current = false;
    hostPausedTurnRemainingMsRef.current = null;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    setConnectionNote('');
    playTableEventSound('card', {
      enabled: profile.soundEnabled,
      is3DManaged: tableViewMode === '3d',
    });
    broadcastHostState();
  };

  const handleHostNextHand = () => {
    if (role !== 'host' || !hostTableRef.current || hostPausedRef.current) return;
    const settings = hostSettingsRef.current;
    if (
      settings &&
      countNextHandEligibleSeats(
        hostTableRef.current,
        hostSeatMetaRef.current,
        settings,
        hostPendingSettingsRef.current
      ) < 2
    ) {
      setConnectionNote(
        isZh
          ? '至少需要 2 位未暂离的玩家才能发下一手牌。'
          : 'Need at least 2 active players seated to deal the next hand.'
      );
      return;
    }
    const {
      table: next,
      handStartStacksBb,
      seatMeta: nextSeatMeta,
      settings: nextSettings,
      appliedPendingSettings,
      dealt,
      blindLevelAfter,
      blindLevelIncreased,
      nextBlindMultiplier,
    } = dealNextHostHand(hostTableRef.current, hostSeatMetaRef.current, {
      settings: hostSettingsRef.current ?? undefined,
      pendingSettings: hostPendingSettingsRef.current,
    });
    hostTableRef.current = next;
    hostSeatMetaRef.current = nextSeatMeta;
    if (!dealt) {
      setConnectionNote(
        isZh
          ? '至少需要 2 位未暂离的玩家才能发下一手牌。'
          : 'Need at least 2 active players seated to deal the next hand.'
      );
      broadcastHostState({ preserveExistingDeadline: true });
      return;
    }
    if (nextSettings) {
      hostSettingsRef.current = nextSettings;
    }
    if (appliedPendingSettings) {
      hostPendingSettingsRef.current = null;
      if (nextSettings) {
        setHostBigBlind(nextSettings.bigBlindChips);
        setHostStartingStackBb(nextSettings.startingStackBb);
        setHostAnteBb(nextSettings.anteBb);
        setHostStraddleEnabled(nextSettings.straddleEnabled);
        setHostRebuyEnabled(nextSettings.rebuyEnabled);
        setHostBlindEscalationHands(nextSettings.blindEscalationHands);
        setHostPayoutStructure(nextSettings.payoutStructure);
      }
    }
    hostHandStartStacksRef.current = handStartStacksBb;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    if (blindLevelIncreased && hostSettingsRef.current) {
      const mult = nextBlindMultiplier ?? 1;
      const baseBb = hostSettingsRef.current.bigBlindChips;
      const nextSbChips = Math.max(1, Math.round(0.5 * mult * baseBb));
      const nextBbChips = Math.max(1, Math.round(mult * baseBb));
      const textEn = `Blinds up! Level ${blindLevelAfter}: ${nextSbChips}/${nextBbChips}`;
      const textZh = `盲注升级！第 ${blindLevelAfter} 级：${nextSbChips}/${nextBbChips}`;
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    } else if (appliedPendingSettings) {
      const textEn = 'New room rules are now live for this hand.';
      const textZh = '新牌桌规则已在本手生效。';
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    } else {
      setConnectionNote('');
    }
    playTableEventSound('card', {
      enabled: profile.soundEnabled,
      is3DManaged: tableViewMode === '3d',
    });
    broadcastHostState();
  };

  const handleOpenRoomControls = (tab: RoomControlsTab) => {
    setControlsInitialTab(tab);
    setControlsOpen(true);
  };

  const handleRequestRebuy = (seatIndex: number, mode: RebuyMode) => {
    if (role === 'host') {
      const settings = hostSettingsRef.current;
      if (!settings || !settings.rebuyEnabled || !hostTableRef.current) return;
      const res = applySeatRebuyOnHost({
        table: hostTableRef.current,
        seatMeta: hostSeatMetaRef.current,
        settings,
        pendingSettings: hostPendingSettingsRef.current,
        seatIndex,
        mode,
      });
      if (!res) return;
      hostTableRef.current = res.table;
      hostSeatMetaRef.current = res.seatMeta;
      playPokerSound('chip', profile.soundEnabled);
      const textEn = res.appliedImmediately
        ? `${res.seatName} rebought +${res.addedBb} BB.`
        : `${res.seatName} queued +${res.addedBb} BB for the next hand.`;
      const textZh = res.appliedImmediately
        ? `${res.seatName} 已补充 +${res.addedBb} BB 筹码。`
        : `${res.seatName} 已预约下局自动补码 +${res.addedBb} BB。`;
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
      broadcastHostState({ preserveExistingDeadline: true });
    } else if (role === 'guest' && channelRef.current) {
      channelRef.current.sendControl(
        { type: 'rebuy_request', mode },
        hostPeerIdRef.current ?? undefined
      );
      playPokerSound('chip', profile.soundEnabled);
      setConnectionNote(
        isZh ? '已向房主发送补码请求…' : 'Rebuy request sent to the host…'
      );
    }
  };

  const handleApplyRoomSettings = (patch: Partial<FriendRoomSettings>, allowLateJoin: boolean) => {
    if (role !== 'host' || !hostSettingsRef.current) return;
    const prevTimer = hostSettingsRef.current.turnTimerSec;
    const result = applyHostSettingsUpdate({
      currentSettings: hostSettingsRef.current,
      pendingSettings: hostPendingSettingsRef.current,
      patch,
      table: hostTableRef.current,
      seatMeta: hostSeatMetaRef.current,
    });
    hostSettingsRef.current = result.settings;
    hostPendingSettingsRef.current = result.pendingSettings;
    hostTableRef.current = result.table;
    hostSeatMetaRef.current = result.seatMeta;
    hostAllowLateJoinRef.current = allowLateJoin;

    setHostVenue(result.settings.venueId);
    setHostMaxSeats(result.settings.maxSeats);
    setHostBigBlind(result.settings.bigBlindChips);
    setHostStartingStackBb(result.settings.startingStackBb);
    setHostAnteBb(result.settings.anteBb);
    setHostStraddleEnabled(result.settings.straddleEnabled);
    setHostRebuyEnabled(result.settings.rebuyEnabled);
    setHostBlindEscalationHands(result.settings.blindEscalationHands);
    setHostPayoutStructure(result.settings.payoutStructure);
    setHostTurnTimerSec(result.settings.turnTimerSec);
    setFillWithBots(result.settings.fillWithBots);
    setHostBotDifficulty(result.settings.botDifficulty);

    if (prevTimer !== result.settings.turnTimerSec) {
      hostTurnDeadlineRef.current = null;
      hostPausedTurnRemainingMsRef.current = null;
      hostTurnKeyRef.current = '';
    }

    const textEn = result.queuedNextHand
      ? 'Host updated room rules (blind & stack changes apply next hand).'
      : 'Host updated room settings.';
    const textZh = result.queuedNextHand
      ? '房主已更新房间规则（盲注与结构改动将在下一手生效）。'
      : '房主已更新房间设置。';
    setConnectionNote(isZh ? textZh : textEn);
    channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    broadcastHostState({ preserveExistingDeadline: prevTimer === result.settings.turnTimerSec });
  };

  const handleKickOrReplaceSeat = (seatIndex: number, banRejoin: boolean) => {
    if (role !== 'host' || !hostSettingsRef.current) return;
    const res = kickOrReplaceSeatOnHost({
      seatMeta: hostSeatMetaRef.current,
      table: hostTableRef.current,
      kickedPeers: hostKickedPeersRef.current,
      departedLedger: hostDepartedLedgerRef.current,
      seatIndex,
      banRejoin,
    });
    if (!res) return;
    hostSeatMetaRef.current = res.seatMeta;
    hostDepartedLedgerRef.current = res.departedLedger;
    hostTableRef.current = res.table;
    hostKickedPeersRef.current = res.kickedPeers;
    setKickedPeersUi(res.kickedPeers);

    if (res.kickedPeerId && banRejoin) {
      channelRef.current?.sendControl(
        { type: 'kicked', roomCode: hostSettingsRef.current.roomCode },
        res.kickedPeerId
      );
    } else if (res.kickedPeerId && !banRejoin) {
      channelRef.current?.sendControl(
        { type: 'seat_replaced', roomCode: hostSettingsRef.current.roomCode },
        res.kickedPeerId
      );
    }

    const textEn = res.replacedWithBotName
      ? banRejoin
        ? `${res.kickedName} was removed and replaced by ${res.replacedWithBotName}.`
        : `${res.kickedName}'s seat was handed over to ${res.replacedWithBotName}.`
      : `${res.kickedName} was removed from the lobby.`;
    const textZh = res.replacedWithBotName
      ? banRejoin
        ? `已将 ${res.kickedName} 移出房间，并由电脑 ${res.replacedWithBotName} 接管座位。`
        : `已将 ${res.kickedName} 的座位交给电脑 ${res.replacedWithBotName} 接管。`
      : `已将 ${res.kickedName} 移出等待大厅。`;
    setConnectionNote(isZh ? textZh : textEn);
    channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    broadcastHostState({ preserveExistingDeadline: true });
  };

  const handleAllowRejoin = (targetClientToken: string) => {
    if (role !== 'host') return;
    const next = allowKickedPeerRejoin(hostKickedPeersRef.current, targetClientToken);
    hostKickedPeersRef.current = next;
    setKickedPeersUi(next);
    persistHostSession();
  };

  const handleSwapBot = (seatIndex: number) => {
    if (role !== 'host') return;
    const res = swapBotPersonaOnHost({
      seatMeta: hostSeatMetaRef.current,
      table: hostTableRef.current,
      seatIndex,
    });
    if (!res) return;
    hostSeatMetaRef.current = res.seatMeta;
    hostTableRef.current = res.table;
    broadcastHostState({ preserveExistingDeadline: true });
  };

  const handleAddLobbyBot = () => {
    if (role !== 'host' || !hostSettingsRef.current || hostTableRef.current) return;
    const next = addLobbyBotSeatOnHost(hostSeatMetaRef.current, hostSettingsRef.current.maxSeats);
    if (!next) return;
    hostSeatMetaRef.current = next;
    broadcastHostState();
  };

  const handleRemoveLobbyBot = (seatIndex: number) => {
    if (role !== 'host' || hostTableRef.current) return;
    const next = removeLobbyBotSeatOnHost(hostSeatMetaRef.current, seatIndex);
    if (!next) return;
    hostSeatMetaRef.current = next;
    broadcastHostState();
  };

  const handleMoveLobbySeat = (seatIndex: number, direction: 'up' | 'down') => {
    if (role !== 'host' || hostTableRef.current) return;
    const next = moveLobbySeatOnHost(hostSeatMetaRef.current, seatIndex, direction);
    if (!next) return;
    hostSeatMetaRef.current = next;
    broadcastHostState();
  };

  const handleResetAllStacks = () => {
    if (role !== 'host' || !hostSettingsRef.current || !hostTableRef.current) return;
    const res = resetTableStacksOnHost(
      hostTableRef.current,
      hostSeatMetaRef.current,
      hostSettingsRef.current,
      hostPendingSettingsRef.current
    );
    if (!res) return;
    hostTableRef.current = res.table;
    hostSeatMetaRef.current = res.seatMeta;
    hostDepartedLedgerRef.current = res.departedLedger;
    hostEliminationsRef.current = res.eliminations;
    hostTournamentStartHandRef.current = res.tournamentStartHandNumber;
    hostHandStartStacksRef.current = res.table.seats.map((s) => s.stackBb);
    playPokerSound('chip', profile.soundEnabled);
    const textEn = 'Host reset all table stacks to starting depth.';
    const textZh = '房主已将全桌筹码重置为起始深度。';
    setConnectionNote(isZh ? textZh : textEn);
    channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    broadcastHostState({ preserveExistingDeadline: true });
  };

  const handleHostRematch = () => {
    if (role !== 'host' || !hostSettingsRef.current || !hostTableRef.current) return;
    const reset = resetTableStacksOnHost(
      hostTableRef.current,
      hostSeatMetaRef.current,
      hostSettingsRef.current,
      hostPendingSettingsRef.current
    );
    if (!reset) return;
    const dealt = dealNextHostHand(reset.table, reset.seatMeta, {
      settings: hostSettingsRef.current,
      pendingSettings: hostPendingSettingsRef.current,
    });
    hostTableRef.current = dealt.table;
    hostSeatMetaRef.current = dealt.seatMeta;
    hostDepartedLedgerRef.current = [];
    hostEliminationsRef.current = [];
    hostTournamentStartHandRef.current = reset.tournamentStartHandNumber;
    if (dealt.settings) {
      hostSettingsRef.current = dealt.settings;
    }
    if (dealt.appliedPendingSettings) {
      hostPendingSettingsRef.current = null;
      if (dealt.settings) {
        setHostBigBlind(dealt.settings.bigBlindChips);
        setHostStartingStackBb(dealt.settings.startingStackBb);
        setHostAnteBb(dealt.settings.anteBb);
        setHostStraddleEnabled(dealt.settings.straddleEnabled);
        setHostRebuyEnabled(dealt.settings.rebuyEnabled);
        setHostBlindEscalationHands(dealt.settings.blindEscalationHands);
        setHostPayoutStructure(dealt.settings.payoutStructure);
      }
    }
    hostHandStartStacksRef.current = dealt.handStartStacksBb;
    hostPausedRef.current = false;
    hostPausedTurnRemainingMsRef.current = null;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    playTableEventSound('card', {
      enabled: profile.soundEnabled,
      is3DManaged: tableViewMode === '3d',
    });
    const textEn = 'Host reset all stacks for a new game.';
    const textZh = '房主已重置全桌筹码，开始新一局。';
    setConnectionNote(isZh ? textZh : textEn);
    channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    broadcastHostState();
  };

  const handleHostRecoverOfflineSeat = () => {
    if (role !== 'host' || !hostTableRef.current) return;
    const actingIdx = hostTableRef.current.actingSeatIndex;
    if (actingIdx === null) return;
    const actingMeta = hostSeatMetaRef.current[actingIdx];
    if (!actingMeta || actingMeta.kind !== 'peer' || actingMeta.connected) return;
    const res = applyTimeoutOrHostRecoveryAction(
      hostTableRef.current,
      hostSeatMetaRef.current,
      actingIdx
    );
    if (!res) return;
    hostTableRef.current = res.nextTable;
    playPokerSound('card', profile.soundEnabled);
    setConnectionNote(
      isZh
        ? `已为离线牌友 ${res.seatName} 自动${res.action === 'check' ? '过牌' : '弃牌'}，牌局继续。`
        : `Auto-${res.action === 'check' ? 'checked' : 'folded'} for offline player ${res.seatName}.`
    );
    broadcastHostState();
  };

  const handleTogglePause = () => {
    if (role !== 'host' || !hostTableRef.current || !hostSettingsRef.current) return;
    const nextPaused = !hostPausedRef.current;
    if (nextPaused) {
      hostPausedTurnRemainingMsRef.current =
        hostTurnDeadlineRef.current !== null
          ? Math.max(1000, hostTurnDeadlineRef.current - Date.now())
          : null;
      hostTurnDeadlineRef.current = null;
      hostPausedRef.current = true;
      const textEn = 'Host paused the table.';
      const textZh = '房主已暂停牌桌。';
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
      broadcastHostState({ preserveExistingDeadline: true });
    } else {
      hostPausedRef.current = false;
      if (
        hostSettingsRef.current.turnTimerSec > 0 &&
        hostPausedTurnRemainingMsRef.current !== null &&
        hostTableRef.current.phase !== 'SHOWDOWN' &&
        hostTableRef.current.phase !== 'IDLE' &&
        hostTableRef.current.actingSeatIndex !== null
      ) {
        const actingMeta = hostSeatMetaRef.current[hostTableRef.current.actingSeatIndex];
        if (actingMeta && actingMeta.kind !== 'bot') {
          hostTurnDeadlineRef.current = Date.now() + hostPausedTurnRemainingMsRef.current;
        }
      }
      hostPausedTurnRemainingMsRef.current = null;
      const textEn = 'Host resumed the table.';
      const textZh = '房主已恢复牌桌。';
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
      broadcastHostState({ preserveExistingDeadline: true });
    }
  };

  const handleToggleSitOut = (seatIndex: number, sittingOut: boolean) => {
    if (role === 'host') {
      if (!hostTableRef.current) return;
      const res = setSeatSitOutOnHost({
        table: hostTableRef.current,
        seatMeta: hostSeatMetaRef.current,
        seatIndex,
        sittingOut,
      });
      if (!res) return;
      hostTableRef.current = res.table;
      hostSeatMetaRef.current = res.seatMeta;
      const textEn = !sittingOut
        ? `${res.seatName} is back at the table.`
        : res.queuedNextHand
          ? `${res.seatName} will sit out starting next hand.`
          : `${res.seatName} is now sitting out.`;
      const textZh = !sittingOut
        ? `${res.seatName} 已回到牌桌。`
        : res.queuedNextHand
          ? `${res.seatName} 将在下一手开始暂离。`
          : `${res.seatName} 已暂离牌桌。`;
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
      broadcastHostState({ preserveExistingDeadline: true });
    } else if (role === 'guest' && channelRef.current) {
      channelRef.current.sendControl(
        { type: 'sit_out_request', sittingOut },
        hostPeerIdRef.current ?? undefined
      );
      setConnectionNote(
        sittingOut
          ? isZh
            ? '已发送暂离请求…'
            : 'Sit-out request sent…'
          : isZh
            ? '已发送回到牌桌请求…'
            : 'Rejoin request sent…'
      );
    }
  };

  const handleMyAction = (action: 'fold' | 'check' | 'call' | 'raise', raiseToChips?: number) => {
    if (!publicSnap || publicSnap.paused || (role === 'host' && hostPausedRef.current)) return;
    const bb = publicSnap.settings.bigBlindChips;
    const raiseToBb = typeof raiseToChips === 'number' ? raiseToChips / bb : undefined;

    const soundKind = action === 'fold' ? 'fold' : action === 'check' ? 'check' : 'chip';
    if (role === 'host' && hostTableRef.current) {
      hostTableRef.current = applyPlayerAction(hostTableRef.current, 0, action, raiseToBb);
      playTableEventSound(soundKind, {
        enabled: profile.soundEnabled,
        is3DManaged: tableViewMode === '3d',
      });
      broadcastHostState();
    } else if (role === 'guest' && channelRef.current) {
      const actionKey = `${publicSnap.handNumber}:${publicSnap.actionSeq ?? 0}`;
      if (guestPendingActionKeyRef.current === actionKey) {
        return;
      }
      guestPendingActionKeyRef.current = actionKey;
      if (guestActionLockTimerRef.current !== null) {
        window.clearTimeout(guestActionLockTimerRef.current);
      }
      guestActionLockTimerRef.current = window.setTimeout(() => {
        guestActionLockTimerRef.current = null;
        if (guestPendingActionKeyRef.current === actionKey) {
          guestPendingActionKeyRef.current = '';
        }
      }, 2500);
      channelRef.current.sendAction(
        {
          handNumber: publicSnap.handNumber,
          actionSeq: publicSnap.actionSeq,
          action,
          raiseToBb,
        },
        hostPeerIdRef.current ?? undefined
      );
      playTableEventSound(soundKind, {
        enabled: profile.soundEnabled,
        is3DManaged: tableViewMode === '3d',
      });
    }
  };

  const handleCopyInvite = async () => {
    if (!activeRoomCode) return;
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?room=${activeRoomCode}`
        : `?room=${activeRoomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(false);
    }
  };

  const sendChatText = (rawText: string) => {
    const text = rawText.trim();
    if (!text || !channelRef.current) return;
    const msg: ChatMessageItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender:
        nickname.trim() ||
        (role === 'host' ? (isZh ? '房主' : 'Host') : isZh ? '牌友' : 'Guest'),
      text: text.slice(0, 140),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev.slice(-30), msg]);
    channelRef.current.sendChat(msg);
  };

  const handleSendChat = () => {
    sendChatText(chatInput);
    setChatInput('');
  };

  const pillClass = (active: boolean, disabled = false) =>
    `min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap inline-flex items-center justify-center ${
      disabled
        ? 'bg-[#110D0B] border-[#D9B36C]/10 text-[#7A6F67] cursor-not-allowed opacity-55'
        : active
          ? 'bg-[#D9B36C] border-[#D9B36C] text-[#14100C] cursor-pointer shadow-sm'
          : 'bg-[#110D0B] border-[#D9B36C]/22 text-[#F5EFE6] hover:border-[#D9B36C]/50 hover:bg-[#1F1915] cursor-pointer'
    }`;

  // --- LOBBY SCREEN (Create or Join Room) ---
  if (role === 'none') {
    const inviteCode = normalizeRoomCode(initialRoomCode ?? '');
    const isInviteLanding = Boolean(inviteCode);

    return (
      <div className="max-w-[740px] mx-auto px-3 sm:px-6 pt-3 sm:pt-3.5 pb-24 lg:pb-10 space-y-3 sm:space-y-3.5">
        <div className="space-y-1.5">
          {isInviteLanding ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F261E] border border-[#2EB886]/40 text-xs font-bold text-[#A7F3D0] mb-1">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isZh ? `好友邀请 · 房间 ${inviteCode}` : `Table Invite · ${inviteCode}`}
              </span>
            </span>
          ) : (
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#D9B36C]">
              {isZh ? '私人俱乐部包间' : 'Private Salon Tables'}
            </p>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F5EFE6]">
            {isInviteLanding
              ? isZh
                ? `加入私人牌桌 ${inviteCode}`
                : `Join private table ${inviteCode}`
              : isZh
                ? '和朋友开一桌私局'
                : 'Play poker with friends'}
          </h1>
          <p className="text-sm sm:text-base text-[#B8ABA0] max-w-2xl">
            {isInviteLanding
              ? isZh
                ? '填好你的玩家昵称，点击下方按钮立刻入座，无需注册。'
                : 'Enter your display name below and take a seat right away — no signup needed.'
              : isZh
                ? '无需注册账号，也不用下载 App。自定义筹码深度、前注、抓头与出牌倒计时，空位还能自由选择四档电脑强度补齐。'
                : 'No accounts, no downloads. Set custom stacks, antes, straddle, turn timers, and 4-tier bot skill — then share one link.'}
          </p>
        </div>

        {/* Notice if removed from a room by its Host */}
        {kickedBanner && (
          <div
            role="status"
            aria-live="polite"
            data-testid="friends-kicked-banner"
            className="rounded-2xl bg-[#2A1217] border border-[#D94254]/45 px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#FFE4E8]"
          >
            <span>{kickedBanner}</span>
            <button
              type="button"
              onClick={() => setKickedBanner('')}
              aria-label={isZh ? '关闭提示' : 'Dismiss notice'}
              className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-[#3A1921] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Non-blocking Resume Banner if user navigated away from an active room in this tab */}
        {resumableSession && !isInviteLanding && (
          <div
            data-testid="friends-resume-banner"
            className="club-panel rounded-2xl border border-[#D9B36C]/40 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <div className="text-sm text-[#F5EFE6]">
                <span className="font-mono font-bold text-[#E7C787]">
                  {resumableSession.roomCode}
                </span>
                {resumableSession.role === 'host' && resumableSession.settings.roomName && (
                  <span className="font-bold text-[#F5EFE6] ml-2">
                    {resumableSession.settings.roomName}
                  </span>
                )}
                <span className="text-[#B8ABA0] ml-2">
                  {resumableSession.role === 'host' && resumableSession.table
                    ? isZh
                      ? `进行中的房主牌桌（第 ${resumableSession.table.handNumber} 手）`
                      : `Active hosted table (Hand #${resumableSession.table.handNumber})`
                    : isZh
                      ? '上次未离开的私人房间'
                      : 'Recent active private room'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="friends-resume-session-btn"
                onClick={() => resumeSavedSession(resumableSession)}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '恢复牌桌' : 'Resume Table'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFriendsSession();
                  setResumableSession(null);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer whitespace-nowrap transition-colors"
              >
                {isZh ? '忽略' : 'Dismiss'}
              </button>
            </div>
          </div>
        )}

        {/* Shared Nickname Field */}
        <div className="club-panel rounded-2xl px-3 py-2.5 sm:px-3.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <label htmlFor="friends-nickname" className="text-sm font-bold text-[#F5EFE6] shrink-0">
            {isZh ? '你的玩家昵称' : 'Your display name'}
          </label>
          <input
            id="friends-nickname"
            name="nickname"
            type="text"
            maxLength={18}
            enterKeyHint="done"
            autoComplete="nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={isZh ? '例如：小王 / Alex' : 'e.g. Alex'}
            className="min-h-[44px] flex-1 rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3.5 text-base sm:text-sm text-[#F5EFE6] placeholder:text-[#7A6F67]"
          />
        </div>

        {/* Host / Join Mode Tabs */}
        <div
          role="tablist"
          aria-label={isZh ? '私人牌桌模式' : 'Private table mode'}
          className="grid grid-cols-2 rounded-2xl bg-[#161210] border border-[#D9B36C]/22 p-1 gap-1"
        >
          <button
            ref={hostTabRef}
            id="friends-tab-host"
            data-testid="friends-tab-host"
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'host'}
            tabIndex={lobbyTab === 'host' ? 0 : -1}
            onClick={() => selectLobbyTab('host')}
            onKeyDown={handleLobbyTabKeyDown}
            className="relative min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap inline-flex items-center justify-center transition-colors cursor-pointer text-[#B8ABA0] hover:text-[#F5EFE6] hover:bg-[#1C1613] aria-selected:bg-[#241D18] aria-selected:text-[#F5EFE6] aria-selected:after:content-[''] aria-selected:after:absolute aria-selected:after:inset-x-4 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-[#D9B36C]"
          >
            {isZh ? '创建私局' : 'Host a Table'}
          </button>
          <button
            ref={joinTabRef}
            id="friends-tab-join"
            data-testid="friends-tab-join"
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'join'}
            tabIndex={lobbyTab === 'join' ? 0 : -1}
            onClick={() => selectLobbyTab('join')}
            onKeyDown={handleLobbyTabKeyDown}
            className="relative min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap inline-flex items-center justify-center transition-colors cursor-pointer text-[#B8ABA0] hover:text-[#F5EFE6] hover:bg-[#1C1613] aria-selected:bg-[#10261F] aria-selected:text-[#F5EFE6] aria-selected:after:content-[''] aria-selected:after:absolute aria-selected:after:inset-x-4 aria-selected:after:bottom-0 aria-selected:after:border-b-[3px] aria-selected:after:border-[#2EB886]"
          >
            {isZh ? '输入房间码加入' : 'Join by Code'}
          </button>
        </div>

        {/* Host Tab Panel */}
        <div
          role="tabpanel"
          id="friends-panel-host"
          aria-labelledby="friends-tab-host"
          hidden={lobbyTab !== 'host'}
        >
          <form
            aria-labelledby="friends-host-heading"
            onSubmit={(e) => {
              e.preventDefault();
              startHosting();
            }}
            className="club-panel rounded-2xl p-3.5 sm:p-4 space-y-2.5 border-t-2 border-t-[#D9B36C]"
          >
            <div className="space-y-0.5">
              <h2 id="friends-host-heading" className="text-lg sm:text-xl font-bold text-[#F5EFE6]">
                {isZh ? '创建私人牌桌' : 'Host a private table'}
              </h2>
              <p className="text-xs sm:text-sm text-[#B8ABA0]">
                {isZh
                  ? '配置牌桌规则与电脑牌友强度，生成专属链接邀请好友。'
                  : 'Configure table rules and bot skill, then share your invite link.'}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              {/* Optional Table Name + Venue side-by-side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="host-room-name" className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '桌面名称（可选）' : 'Table name (optional)'}
                  </label>
                  <input
                    id="host-room-name"
                    data-testid="friends-room-name-input"
                    name="roomName"
                    type="text"
                    maxLength={28}
                    enterKeyHint="done"
                    value={hostRoomName}
                    onChange={(e) => setHostRoomName(e.target.value)}
                    placeholder={
                      isZh
                        ? '例如：周五朋友局'
                        : "e.g. Friday Hold'em"
                    }
                    className="min-h-[44px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-base sm:text-sm text-[#F5EFE6] placeholder:text-[#7A6F67]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="host-venue" className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '场馆风格' : 'Lounge venue'}
                  </label>
                  <select
                    id="host-venue"
                    name="venue"
                    value={hostVenue}
                    onChange={(e) => setHostVenue(e.target.value as VenueId)}
                    className="club-select min-h-[44px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-[#F5EFE6] font-semibold cursor-pointer"
                  >
                    {VENUES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {isZh ? v.nameZh : v.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="host-seats" className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '座位数' : 'Table size'}
                  </label>
                  <select
                    id="host-seats"
                    name="maxSeats"
                    value={hostMaxSeats}
                    onChange={(e) => handleHostSeatsChange(Number(e.target.value) as ArenaSize)}
                    className="club-select min-h-[44px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-[#F5EFE6] font-semibold cursor-pointer"
                  >
                    <option value={2}>{isZh ? '2 人单挑' : '2 Players'}</option>
                    <option value={4}>{isZh ? '4 人桌' : '4 Players'}</option>
                    <option value={6}>{isZh ? '6 人桌' : '6 Players'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="host-blinds" className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '起始盲注' : 'Starting blinds'}
                  </label>
                  <select
                    id="host-blinds"
                    name="bigBlind"
                    value={hostBigBlind}
                    onChange={(e) => setHostBigBlind(Number(e.target.value) as 20 | 50 | 100)}
                    className="club-select min-h-[44px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-[#F5EFE6] font-semibold cursor-pointer"
                  >
                    <option value={20}>10 / 20</option>
                    <option value={50}>25 / 50</option>
                    <option value={100}>50 / 100</option>
                  </select>
                </div>
              </div>

              {/* Starting Stack & Antes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <fieldset className="space-y-1">
                  <legend className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '起始筹码深度' : 'Starting stack'}
                  </legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {STACK_OPTIONS.map((bb) => (
                      <button
                        key={bb}
                        type="button"
                        data-testid={`friends-stack-${bb}`}
                        aria-pressed={hostStartingStackBb === bb}
                        onClick={() => setHostStartingStackBb(bb)}
                        className={pillClass(hostStartingStackBb === bb)}
                      >
                        {bb} BB
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="space-y-1">
                  <legend className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '每手前注' : 'Table ante'}
                  </legend>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ANTE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`friends-ante-${opt.value}`}
                        aria-pressed={hostAnteBb === opt.value}
                        onClick={() => setHostAnteBb(opt.value)}
                        className={pillClass(hostAnteBb === opt.value)}
                      >
                        {isZh ? opt.zh : opt.en}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              {/* Optional Turn Timer */}
              <fieldset className="space-y-1">
                <legend className="text-xs font-bold text-[#D9B36C]">
                  {isZh ? '单步出牌限时' : 'Turn timer'}
                </legend>
                <div className="grid grid-cols-4 gap-1.5">
                  {TIMER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`friends-timer-${opt.value}`}
                      aria-pressed={hostTurnTimerSec === opt.value}
                      onClick={() => setHostTurnTimerSec(opt.value)}
                      className={pillClass(hostTurnTimerSec === opt.value)}
                    >
                      {isZh ? opt.zh : opt.en}
                    </button>
                  ))}
                </div>
              </fieldset>

              {/* Primary Host CTA positioned above the 1280x800 fold */}
              <button
                type="submit"
                data-testid="friends-create-btn"
                className="min-h-[48px] w-full rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-extrabold text-[15px] cursor-pointer transition-colors shadow-[0_10px_24px_rgba(217,179,108,0.28)]"
              >
                {isZh ? '创建私人牌桌' : 'Create Private Table'}
              </button>

              {/* House rules & bots remain directly interactive below the primary button */}
              <div className="pt-2 border-t border-[#D9B36C]/15 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#B8ABA0]">
                  {isZh ? '进阶规则与电脑设置' : 'House rules & bots'}
                </p>

                {/* Rebuy & Auto Top-Up Toggle */}
                <div className="min-h-[44px] rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="friends-rebuy-toggle"
                      className="text-xs sm:text-sm font-semibold text-[#F5EFE6] block cursor-pointer"
                    >
                      {isZh ? '允许补码与自动补满' : 'Allow rebuys & auto top-up'}
                    </label>
                    <p id="friends-rebuy-help" className="text-xs text-[#B8ABA0] leading-snug mt-0.5">
                      {isZh
                        ? '关闭后禁止补码与自动补满，筹码归零将被淘汰（可搭配下方升盲开启 SNG）。'
                        : 'Turn off for no-rebuy elimination (pair with Sit & Go below for rising blinds).'}
                    </p>
                  </div>
                  <input
                    id="friends-rebuy-toggle"
                    name="rebuyEnabled"
                    data-testid="friends-rebuy-toggle"
                    type="checkbox"
                    aria-describedby="friends-rebuy-help"
                    checked={hostRebuyEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setHostRebuyEnabled(next);
                      if (next) setHostBlindEscalationHands(0);
                    }}
                    className="club-switch shrink-0 cursor-pointer"
                  />
                </div>

                {/* Sit & Go Blind Escalation Pace */}
                <div
                  role="group"
                  aria-labelledby="friends-sng-heading"
                  className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-2.5"
                >
                  <p id="friends-sng-heading" className="text-xs font-bold text-[#D9B36C]">
                    {isZh ? '升盲节奏（SNG 锦标赛）' : 'Blind escalation (Sit & Go)'}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {SNG_PACE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`friends-sng-pace-${opt.value}`}
                        aria-pressed={hostBlindEscalationHands === opt.value}
                        onClick={() => {
                          setHostBlindEscalationHands(opt.value);
                          if (opt.value > 0) {
                            setHostRebuyEnabled(false);
                            setHostStraddleEnabled(false);
                          }
                        }}
                        className={pillClass(hostBlindEscalationHands === opt.value)}
                      >
                        {isZh ? opt.zh : opt.en}
                      </button>
                    ))}
                  </div>
                  {hostBlindEscalationHands > 0 && (
                    <p
                      data-testid="friends-sng-note"
                      className="text-xs text-[#E7C787] leading-snug"
                    >
                      {isZh
                        ? `已开启 SNG 模式：禁止补码与抓头，每 ${hostBlindEscalationHands} 手自动升盲，自动统计最终排名与奖池结算。`
                        : `Sit & Go active: rebuys & straddle off, blinds rise every ${hostBlindEscalationHands} hands, final standings & prize split tracked.`}
                    </p>
                  )}
                </div>

                {/* Straddle Toggle */}
                <label
                  htmlFor="friends-straddle-toggle"
                  className={`min-h-[44px] rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                    hostMaxSeats < 4 ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <span className="min-w-0">
                    <span
                      className={`text-xs sm:text-sm font-semibold block ${
                        hostMaxSeats < 4 ? 'text-[#7A6F67]' : 'text-[#F5EFE6]'
                      }`}
                    >
                      {isZh ? '开启 UTG 抓头（2× 大盲）' : 'UTG Straddle (2× BB)'}
                    </span>
                    <span className="text-xs text-[#B8ABA0] block leading-snug mt-0.5">
                      {hostMaxSeats < 4
                        ? isZh
                          ? '仅 4 人桌或 6 人桌可用'
                          : 'Available on 4- or 6-player tables'
                        : isZh
                          ? '枪口位翻前自动加倍盲注并保留行动权'
                          : 'First to act posts a live 2× blind with last preflop option'}
                    </span>
                  </span>
                  <input
                    id="friends-straddle-toggle"
                    data-testid="friends-straddle-toggle"
                    type="checkbox"
                    disabled={hostMaxSeats < 4}
                    checked={hostMaxSeats >= 4 && hostStraddleEnabled}
                    onChange={(e) => setHostStraddleEnabled(e.target.checked)}
                    className="club-switch shrink-0 cursor-pointer"
                  />
                </label>

                {/* Bot Fill & 4-Tier Bot Skill */}
                <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 p-3.5 space-y-2">
                  <label
                    htmlFor="friends-fill-bots-toggle"
                    className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-[#F5EFE6]">
                      {isZh ? '空位由电脑牌友自动补齐' : 'Fill empty seats with bots'}
                    </span>
                    <input
                      id="friends-fill-bots-toggle"
                      data-testid="friends-fill-bots-toggle"
                      type="checkbox"
                      checked={fillWithBots}
                      onChange={(e) => setFillWithBots(e.target.checked)}
                      className="club-switch shrink-0 cursor-pointer"
                    />
                  </label>

                  <fieldset className="space-y-1.5" disabled={!fillWithBots}>
                    <legend className="text-xs font-bold text-[#B8ABA0]">
                      {isZh ? '电脑牌友强度（4 档）' : 'Bot skill tier'}
                    </legend>
                    <div className="grid grid-cols-4 gap-1.5">
                      {BOT_TIERS.map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          data-testid={`friends-bot-tier-${tier.id}`}
                          disabled={!fillWithBots}
                          aria-pressed={hostBotDifficulty === tier.id}
                          onClick={() => setHostBotDifficulty(tier.id)}
                          className={pillClass(hostBotDifficulty === tier.id, !fillWithBots)}
                        >
                          {isZh ? tier.zh : tier.en}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>

                {/* Hand Archiving (default ON, persisted locally) */}
                <label
                  htmlFor="friends-host-archive-toggle"
                  className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer px-1"
                >
                  <span className="text-xs sm:text-sm text-[#F5EFE6]">
                    {isZh
                      ? '将打完的好友局牌局保存到“我的战绩”'
                      : 'Save finished hands to My Game'}
                  </span>
                  <input
                    id="friends-host-archive-toggle"
                    data-testid="friends-archive-toggle"
                    type="checkbox"
                    checked={archiveEnabled}
                    onChange={(e) => handleToggleArchiveEnabled(e.target.checked)}
                    className="club-switch shrink-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </form>
        </div>

        {/* Join Tab Panel */}
        <div
          role="tabpanel"
          id="friends-panel-join"
          aria-labelledby="friends-tab-join"
          hidden={lobbyTab !== 'join'}
        >
          <form
            aria-labelledby="friends-join-heading"
            onSubmit={(e) => {
              e.preventDefault();
              joinExistingRoom();
            }}
            className={`club-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 border-t-2 border-t-[#2EB886] ${
              isInviteLanding ? 'ring-1 ring-[#2EB886]/40' : ''
            }`}
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 id="friends-join-heading" className="text-xl font-bold text-[#F5EFE6]">
                  {isZh ? '加入朋友的房间' : "Join a friend's room"}
                </h2>
                <p className="text-sm text-[#B8ABA0]">
                  {isZh
                    ? '输入朋友发给你的 6 位房间码（例如 TR-4K9M），或直接打开分享链接。刷新页面后会自动回到你的原座位。'
                    : 'Enter the room code your friend shared (like TR-4K9M) to sit right down. Refreshing mid-hand reconnects you to your seat.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-code" className="text-xs font-bold text-[#D9B36C]">
                  {isZh ? '房间码' : 'Room code'}
                </label>
                <input
                  id="join-code"
                  name="roomCode"
                  data-testid="friends-code-input"
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="go"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="TR-4K9M"
                  className="min-h-[48px] w-full rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-4 font-mono text-base font-bold tracking-widest text-[#E7C787] placeholder:text-[#7A6F67] uppercase"
                />
              </div>

              <label
                htmlFor="friends-guest-archive-toggle"
                className="min-h-[44px] flex items-center gap-3 cursor-pointer"
              >
                <input
                  id="friends-guest-archive-toggle"
                  type="checkbox"
                  checked={archiveEnabled}
                  onChange={(e) => handleToggleArchiveEnabled(e.target.checked)}
                  className="w-6 h-6 accent-[#D9B36C] cursor-pointer shrink-0"
                />
                <span className="text-xs sm:text-sm text-[#F5EFE6]">
                  {isZh
                    ? '把这桌打完的手牌存进我的本机战绩'
                    : 'Save my finished hands from this room to My Game'}
                </span>
              </label>
            </div>

            <button
              type="submit"
              data-testid="friends-join-btn"
              disabled={!normalizeRoomCode(joinCodeInput)}
              className="min-h-[50px] w-full rounded-xl bg-[#16664D] hover:bg-[#1C7C5E] disabled:opacity-40 text-[#F5EFE6] border border-[#2EB886]/45 font-bold text-[15px] cursor-pointer transition-colors"
            >
              {isZh ? '加入牌桌' : 'Join Table'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- ACTIVE ROOM (Waiting Lobby or Live Table) ---
  const activeSettings = publicSnap?.settings ?? hostSettingsRef.current;
  const venue = VENUE_BY_ID[activeSettings?.venueId ?? hostVenue];
  const bbChips = activeSettings?.bigBlindChips ?? hostBigBlind;
  const bbToChips = (bb: number) => Math.max(0, Math.round(bb * bbChips));
  const activeBlindLevel = publicSnap?.blindLevel ?? 1;
  const activeBlindMultiplier = publicSnap?.blindMultiplier ?? 1;
  const activeBbChips = Math.max(1, bbToChips(activeBlindMultiplier));
  const activeSbChips = Math.max(
    1,
    bbToChips(Math.round(0.5 * activeBlindMultiplier * 100) / 100)
  );
  const handsUntilNextLevel = publicSnap?.handsUntilNextLevel ?? null;
  const isEliminationRoom = Boolean(activeSettings && !activeSettings.rebuyEnabled);
  const isSitAndGoRoom = Boolean(
    isEliminationRoom && activeSettings && activeSettings.blindEscalationHands > 0
  );

  const isPlaying = publicSnap?.status === 'playing';
  const mySeat = mySeatIndex >= 0 ? publicSnap?.seats[mySeatIndex] : undefined;
  const targetStartBb = (publicSnap?.pendingSettings ?? activeSettings)?.startingStackBb ?? 100;
  const myStackShort = Boolean(
    isPlaying && mySeat && mySeat.stackBb + (mySeat.pendingRebuyBb ?? 0) < targetStartBb - 0.01
  );
  const myPendingRebuyBb = mySeat?.pendingRebuyBb ?? 0;
  const actingSeat =
    isPlaying && publicSnap && publicSnap.actingSeatIndex !== null
      ? publicSnap.seats[publicSnap.actingSeatIndex] ?? null
      : null;
  const isPaused = Boolean(publicSnap?.paused);
  const activeSeatedCount =
    publicSnap?.activeSeatedCount ??
    (publicSnap
      ? publicSnap.seats.filter((s) => !s.eliminated && !s.sittingOut && !s.sitOutNextHand).length
      : 0);
  const hasEnoughActivePlayers = activeSeatedCount >= 2;

  const isMyTurn = Boolean(
    isPlaying &&
      publicSnap &&
      !isPaused &&
      publicSnap.phase !== 'SHOWDOWN' &&
      mySeatIndex >= 0 &&
      publicSnap.actingSeatIndex === mySeatIndex
  );

  const isOfflinePeerBlocking = Boolean(
    role === 'host' &&
      isPlaying &&
      !isPaused &&
      publicSnap &&
      publicSnap.phase !== 'SHOWDOWN' &&
      actingSeat &&
      actingSeat.kind === 'peer' &&
      !actingSeat.connected
  );

  const turnTimerSec = publicSnap?.turnTimerSec ?? 0;
  const showTurnTimer = Boolean(
    isPlaying &&
      publicSnap &&
      publicSnap.phase !== 'SHOWDOWN' &&
      turnTimerSec > 0 &&
      actingSeat &&
      actingSeat.kind !== 'bot' &&
      turnRemainingMsUi !== null
  );
  const timerRemainingSec =
    turnRemainingMsUi !== null ? Math.max(0, Math.ceil(turnRemainingMsUi / 1000)) : 0;
  const timerUrgent = timerRemainingSec <= 5;

  const toCallBb =
    publicSnap && mySeat ? Math.max(0, publicSnap.currentBetBb - mySeat.streetBetBb) : 0;
  const callChips = bbToChips(Math.min(mySeat?.stackBb ?? 0, toCallBb));
  const myStackChips = bbToChips(mySeat?.stackBb ?? 0);
  const canCheck = toCallBb <= 0.001;
  const maxRaiseToChips = bbToChips((mySeat?.streetBetBb ?? 0) + (mySeat?.stackBb ?? 0));
  const minRaiseToChips = Math.min(
    maxRaiseToChips,
    Math.max(activeBbChips, bbToChips(publicSnap?.minRaiseBb ?? activeBlindMultiplier))
  );

  const seatViews: Table2DSeatView[] = (publicSnap?.seats ?? []).map((s) => {
    const isMe = s.seatIndex === mySeatIndex;
    const bot = s.botId ? BOT_BY_ID[s.botId] : null;
    return {
      seatIndex: s.seatIndex,
      name: s.name,
      avatarId: isMe ? 'hero' : s.kind === 'bot' && s.botId ? s.botId : 'friend',
      accentColor: bot?.accentColor,
      isHero: isMe,
      isDealer: publicSnap?.buttonSeatIndex === s.seatIndex,
      position: s.position || undefined,
      isActiveTurn: Boolean(
        isPlaying && publicSnap?.phase !== 'SHOWDOWN' && publicSnap?.actingSeatIndex === s.seatIndex
      ),
      isWinner: Boolean(
        publicSnap?.phase === 'SHOWDOWN' && publicSnap.winnerSeatIndices.includes(s.seatIndex)
      ),
      folded: s.folded,
      eliminated: Boolean(s.eliminated),
      sittingOut: Boolean(s.sittingOut),
      allIn: s.allIn,
      stackChips: bbToChips(s.stackBb),
      streetBetChips: bbToChips(s.streetBetBb),
      cards:
        s.eliminated || (s.sittingOut && s.folded)
          ? null
          : isMe
            ? myPrivateCards
            : s.revealedCards ?? (s.folded ? null : [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 's' }]),
      revealCards: !s.eliminated && !(s.sittingOut && s.folded) && (isMe || Boolean(s.revealedCards)),
      statusTag: s.eliminated
        ? isZh
          ? '已淘汰'
          : 'Eliminated'
        : s.sittingOut
          ? isZh
            ? '暂离'
            : 'Sitting Out'
          : !s.connected
            ? isZh
              ? '离线'
              : 'Offline'
            : s.sitOutNextHand && !s.allIn && s.lastActionKind !== 'post_straddle'
              ? isZh
                ? '下局暂离'
                : 'Sit Out Next'
              : s.folded
                ? isZh
                  ? '已弃牌'
                  : 'Folded'
                : s.allIn
                  ? isZh
                    ? '全下'
                    : 'All-In'
                  : s.lastActionKind === 'post_straddle'
                    ? isZh
                      ? '抓头'
                      : 'Straddle'
                    : s.lastActionKind === 'check'
                      ? isZh
                        ? '过牌'
                        : 'Check'
                      : undefined,
    };
  });

  const ruleBadges: string[] = [];
  if (activeSettings) {
    ruleBadges.push(`${activeSettings.bigBlindChips / 2}/${activeSettings.bigBlindChips}`);
    ruleBadges.push(`${activeSettings.startingStackBb} BB`);
    if (activeSettings.anteBb > 0) {
      ruleBadges.push(isZh ? `前注 ${activeSettings.anteBb} BB` : `Ante ${activeSettings.anteBb} BB`);
    }
    if (activeSettings.straddleEnabled) {
      ruleBadges.push(isZh ? '抓头 2×' : 'Straddle 2×');
    }
    if (!activeSettings.rebuyEnabled) {
      const paceOpt = SNG_PACE_OPTIONS.find(
        (o) => o.value === activeSettings.blindEscalationHands
      );
      if (paceOpt && paceOpt.value > 0) {
        ruleBadges.push(isZh ? paceOpt.badgeZh : paceOpt.badgeEn);
      } else {
        ruleBadges.push(isZh ? '禁止补码' : 'No Rebuy');
      }
    }
    if (activeSettings.turnTimerSec > 0) {
      ruleBadges.push(isZh ? `${activeSettings.turnTimerSec}秒限时` : `${activeSettings.turnTimerSec}s Timer`);
    }
    if (activeSettings.fillWithBots) {
      ruleBadges.push(
        isZh
          ? `${getTierLabel(activeSettings.botDifficulty, true)}电脑`
          : `${getTierLabel(activeSettings.botDifficulty, false)} Bots`
      );
    }
  }

  // --- PRE-DEAL WAITING ROOM ---
  if (!isPlaying || !publicSnap) {
    return (
      <div
        data-testid="friends-waiting-room"
        className="max-w-[1100px] mx-auto px-2.5 sm:px-6 pt-4 pb-24 lg:pb-10 space-y-4"
      >
        {/* Savile Salon Waiting Room Header */}
        <div className="club-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-mono font-extrabold text-[#E7C787] tabular-nums whitespace-nowrap">
              <Wifi className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2EB886] shrink-0" aria-hidden="true" />
              <span data-testid="active-room-code">{activeRoomCode}</span>
            </span>

            <button
              type="button"
              data-testid="copy-invite-btn"
              onClick={handleCopyInvite}
              className="min-h-[38px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/26 text-xs sm:text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedInvite ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#2EB886]" aria-hidden="true" />
                  <span>{isZh ? '链接已复制' : 'Invite Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
                  <span>{isZh ? '复制邀请链接' : 'Copy Invite Link'}</span>
                </>
              )}
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#B8ABA0] tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
              <span>
                {publicSnap?.seats.length ?? 1} / {activeSettings?.maxSeats ?? hostMaxSeats}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="friends-room-controls-btn"
              onClick={() => handleOpenRoomControls('rules')}
              title={
                role === 'host'
                  ? isZh
                    ? '房间规则、补码与座位管理'
                    : 'Room rules, rebuys & seat management'
                  : isZh
                    ? '查看牌桌规则与座位'
                    : 'View table rules & seats'
              }
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">
                {role === 'host'
                  ? isZh
                    ? '房间管理'
                    : 'Room Controls'
                  : isZh
                    ? '牌桌规则'
                    : 'Table Rules'}
              </span>
            </button>

            <button
              type="button"
              data-testid="friends-live-archive-toggle"
              aria-pressed={archiveEnabled}
              onClick={() => handleToggleArchiveEnabled(!archiveEnabled)}
              title={
                isZh
                  ? '开关“保存牌局到我的战绩”'
                  : 'Toggle saving finished hands to My Game'
              }
              className={`min-h-[38px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                archiveEnabled
                  ? 'bg-[#0F261E] border-[#2EB886]/45 text-[#A7F3D0] hover:bg-[#14352A]'
                  : 'bg-[#1F1915] hover:bg-[#2B231D] border-[#D9B36C]/22 text-[#B8ABA0]'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">
                {archiveEnabled
                  ? isZh
                    ? `记录中${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
                    : `Saving${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
                  : isZh
                    ? '保存战绩'
                    : 'Save Hands'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleChatDrawer}
              className="relative min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#D9B36C]" aria-hidden="true" />
              <span>
                {isZh ? '聊天' : 'Chat'} ({messages.length})
              </span>
              {unreadChatCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94254] text-[10px] font-extrabold text-white inline-flex items-center justify-center tabular-nums">
                  {unreadChatCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="friends-leave-btn"
              onClick={leaveRoom}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-[#2A1217] hover:bg-[#3A1921] border border-[#D94254]/45 text-xs font-semibold text-[#FDA4AF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '离开房间' : 'Leave'}</span>
            </button>
          </div>
        </div>

        {connectionNote && (
          <div
            role={guestConnectFailed ? 'alert' : 'status'}
            aria-live={guestConnectFailed ? 'assertive' : 'polite'}
            data-testid="friends-status-note"
            className={`rounded-xl border px-4 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2.5 ${
              guestConnectFailed
                ? 'bg-[#2A1217]/85 border-[#D94254]/50 text-[#FFE4E8]'
                : 'bg-[#1F1915] border-[#D9B36C]/35 text-[#E7C787]'
            }`}
          >
            <span className="leading-snug">{connectionNote}</span>
            {guestConnectFailed && role === 'guest' && activeRoomCode && (
              <button
                type="button"
                data-testid="friends-retry-btn"
                onClick={() =>
                  joinExistingRoom(activeRoomCode, {
                    nicknameOverride: nicknameRef.current,
                    savedSeatIndex: guestSeatLockedRef.current ? mySeatIndex : undefined,
                  })
                }
                className="min-h-[34px] px-3 rounded-lg bg-[#D9B36C] hover:bg-[#E7C787] text-[#140E0C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? '重试连接' : 'Retry'}</span>
              </button>
            )}
          </div>
        )}

        <div className="club-panel rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#F5EFE6]">
              {activeSettings?.roomName || (isZh ? '等待朋友入座' : 'Waiting at the table')}
            </h2>
            <p className="text-sm text-[#B8ABA0]">
              {isZh
                ? '把房间链接发给朋友。房主随时可以点击“开始发牌”。'
                : 'Share the invite link above. The host can start dealing whenever everyone is ready.'}
            </p>
          </div>

          {/* Room Rules Summary Pills */}
          <div
            data-testid="friends-room-rules"
            className="flex flex-wrap items-center justify-center gap-1.5"
          >
            <span className="px-3 py-1 rounded-full bg-[#110D0B] border border-[#D9B36C]/24 text-xs font-semibold text-[#F5EFE6]">
              {isZh ? venue.nameZh : venue.nameEn}
            </span>
            {ruleBadges.map((badge) => (
              <span
                key={badge}
                className="px-3 py-1 rounded-full bg-[#110D0B] border border-[#D9B36C]/24 text-xs font-mono font-semibold text-[#E7C787] tabular-nums"
              >
                {badge}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(publicSnap?.seats ?? []).map((s) => (
              <div
                key={s.seatIndex}
                className="px-4 py-2 rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 text-sm font-bold text-[#F5EFE6] inline-flex items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    s.connected ? 'bg-[#2EB886]' : 'bg-[#D94254]'
                  }`}
                />
                <span>{s.name}</span>
                {s.kind === 'host' && s.name !== '房主' && s.name !== 'Host' && (
                  <span className="text-xs text-[#D9B36C]">
                    ({isZh ? '房主' : 'Host'})
                  </span>
                )}
              </div>
            ))}
          </div>

          {role === 'host' && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="friends-lobby-controls-btn"
                onClick={() => handleOpenRoomControls('rules')}
                className="min-h-[50px] px-5 py-3 rounded-xl bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/26 text-[#F5EFE6] font-bold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
                <span>{isZh ? '调整规则 / 座位' : 'Edit Rules & Seats'}</span>
              </button>
              <button
                type="button"
                data-testid="friends-start-deal-btn"
                onClick={handleHostDealFirstHand}
                className="min-h-[50px] px-7 py-3 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-extrabold text-[15px] inline-flex items-center gap-2 cursor-pointer transition-colors shadow-[0_10px_24px_rgba(217,179,108,0.28)]"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{isZh ? '开始发牌' : 'Start Dealing'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Waiting Room Chat */}
        {chatOpen && (
          <div className="club-panel rounded-2xl p-4 space-y-3">
            <div className="max-h-36 overflow-y-auto space-y-1.5 text-sm">
              {messages.length === 0 ? (
                <p className="text-xs text-[#B8ABA0]">
                  {isZh ? '还没有聊天消息，打个招呼吧！' : 'No messages yet. Say hello to the table!'}
                </p>
              ) : (
                messages.map((m) => (
                  <p key={m.id} className="text-[#F5EFE6]">
                    <span className="font-bold text-[#E7C787] mr-1.5">{m.sender}:</span>
                    <span>{m.text}</span>
                  </p>
                ))
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isZh ? '快捷表情回复' : 'Quick table reactions'}>
              {QUICK_TABLE_REACTIONS.map((rx) => (
                <button
                  key={rx.id}
                  type="button"
                  onClick={() => sendChatText(isZh ? rx.zh : rx.en)}
                  className="min-h-[32px] px-2.5 rounded-full bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                >
                  {isZh ? rx.zh : rx.en}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                name="chatMessage"
                enterKeyHint="send"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={isZh ? '说点什么…' : 'Say something…'}
                aria-label={isZh ? '输入牌桌聊天消息' : 'Type a table chat message'}
                className="min-h-[42px] flex-1 rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-base sm:text-sm text-[#F5EFE6] placeholder:text-[#7A6F67]"
              />
              <button
                type="submit"
                aria-label={isZh ? '发送消息' : 'Send message'}
                className="min-h-[42px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-bold inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}

        {controlsOpen && (
          <Suspense fallback={null}>
            <RoomControlsDialog
              open={controlsOpen}
              initialTab={controlsInitialTab}
              role={role}
              snapshot={publicSnap}
              mySeatIndex={mySeatIndex}
              kickedPeers={kickedPeersUi}
              onClose={() => setControlsOpen(false)}
              onRequestRebuy={handleRequestRebuy}
              onApplySettings={handleApplyRoomSettings}
              onKickSeat={handleKickOrReplaceSeat}
              onAllowRejoin={handleAllowRejoin}
              onSwapBot={handleSwapBot}
              onAddLobbyBot={handleAddLobbyBot}
              onRemoveLobbyBot={handleRemoveLobbyBot}
              onMoveLobbySeat={handleMoveLobbySeat}
              onResetAllStacks={handleResetAllStacks}
              archiveEnabled={archiveEnabled}
              archivedHandsCount={archivedHandsCount}
              onToggleArchive={handleToggleArchiveEnabled}
            />
          </Suspense>
        )}
      </div>
    );
  }

  // --- ACTIVE FULL-VIEWPORT LIVE FRIENDS TABLE (2D & 3D Parity) ---
  const friendsWonByFold =
    publicSnap.phase === 'SHOWDOWN' &&
    (Boolean(publicSnap.isUncontestedShowdown) ||
      publicSnap.seats.filter((s) => !s.folded).length <= 1);

  const friendsPotDisplay = resolveTablePotDisplay({
    phase: publicSnap.phase,
    seats: publicSnap.seats.map((s, idx) => ({
      seatIndex: s.seatIndex,
      name: s.name,
      totalInvestedBb: s.totalInvestedBb ?? 0,
      folded: s.folded,
      allIn: s.allIn,
      cards: seatViews[idx]?.cards ?? null,
      revealCards: seatViews[idx]?.revealCards ?? false,
    })),
    board: publicSnap.board,
    potBb: publicSnap.potBb,
    winnerSeatIndices: publicSnap.winnerSeatIndices,
    winnerSpec: publicSnap.winnerSpec ?? null,
    wonByFold: friendsWonByFold,
    locale,
    bbToChips,
    getSeatName: (seatIdx, fallback) => publicSnap.seats[seatIdx]?.name ?? fallback,
  });

  const friendsSeatViews: Table2DSeatView[] = seatViews.map((sv) => ({
    ...sv,
    winnerLabel: sv.isWinner ? friendsPotDisplay.winnerLabelBySeat.get(sv.seatIndex) : undefined,
  }));

  const friendsWinnerBanner =
    publicSnap.phase === 'SHOWDOWN' &&
    publicSnap.winnerSeatIndices.length > 0 &&
    !friendsPotDisplay.winnerBannerLines
      ? publicSnap.winnerSeatIndices
          .map((i) => publicSnap.seats[i]?.name)
          .filter(Boolean)
          .join(' & ') + (isZh ? ' 赢下底池' : ' won the pot')
      : null;

  const friendsWinningReasonLabel = friendsPotDisplay.winningReasonLabel;

  const friendsHeroHandLabel =
    mySeat && !mySeat.folded
      ? getLiveHandStrengthLabel(myPrivateCards, publicSnap.board, locale)
      : null;

  const friendsStreetLabel =
    publicSnap.phase === 'PREFLOP'
      ? isZh
        ? '翻牌前'
        : 'Before the Flop'
      : publicSnap.phase === 'FLOP'
        ? isZh
          ? '翻牌'
          : 'Flop'
        : publicSnap.phase === 'TURN'
          ? isZh
            ? '转牌'
            : 'Turn'
          : publicSnap.phase === 'RIVER'
            ? isZh
              ? '河牌'
              : 'River'
            : friendsWonByFold
              ? isZh
                ? '所有人弃牌'
                : 'Everyone folded'
              : isZh
                ? '摊牌'
                : 'Showdown';

  const seats3D: Seat3DSpec[] = friendsSeatViews.map((sv, idx) => {
    const raw = publicSnap.seats[idx];
    const validPos: Position =
      sv.position === 'BTN' ||
      sv.position === 'SB' ||
      sv.position === 'BB' ||
      sv.position === 'UTG' ||
      sv.position === 'HJ' ||
      sv.position === 'CO'
        ? sv.position
        : 'BTN';
    return {
      seatIndex: sv.seatIndex,
      label: sv.name,
      position: validPos,
      stackBb: raw?.stackBb ?? 0,
      stackText: sv.stackChips.toLocaleString(),
      streetBetBb: raw?.streetBetBb ?? 0,
      betText: sv.streetBetChips > 0 ? sv.streetBetChips.toLocaleString() : undefined,
      cards: sv.cards,
      revealCards: sv.revealCards,
      folded: sv.folded,
      eliminated: sv.eliminated,
      isHero: sv.isHero,
      isDealer: sv.isDealer,
      isActiveTurn: sv.isActiveTurn,
      isWinner: sv.isWinner,
      winnerLabel: sv.winnerLabel,
      isAllIn: sv.allIn,
      actionText: sv.statusTag,
      accentColor: sv.accentColor,
    };
  });

  const seatAvatars: Record<number, BotId | 'hero' | 'friend'> = {};
  for (const sv of seatViews) {
    seatAvatars[sv.seatIndex] = sv.avatarId;
  }

  const friendsCenterBadge = (
    <div className="flex items-center gap-1.5 min-w-0">
      <div className="club-pill min-h-[40px] px-2 sm:px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#E7C787] tabular-nums whitespace-nowrap">
        <Wifi className="w-3.5 h-3.5 text-[#2EB886] shrink-0" aria-hidden="true" />
        <span data-testid="active-room-code">{activeRoomCode}</span>
        <button
          type="button"
          data-testid="copy-invite-btn"
          onClick={handleCopyInvite}
          title={isZh ? '复制邀请链接' : 'Copy invite link'}
          aria-label={isZh ? '复制邀请链接' : 'Copy invite link'}
          className="hidden sm:inline-flex min-h-[28px] px-1.5 rounded-lg bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/24 text-[11px] font-sans font-semibold text-[#F5EFE6] items-center gap-1 cursor-pointer transition-colors"
        >
          {copiedInvite ? (
            <>
              <Check className="w-3 h-3 text-[#2EB886]" aria-hidden="true" />
              <span className="hidden lg:inline">{isZh ? '已复制' : 'Copied'}</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3 text-[#D9B36C]" aria-hidden="true" />
              <span className="hidden lg:inline">{isZh ? '邀请' : 'Invite'}</span>
            </>
          )}
        </button>
      </div>

      {isEliminationRoom && (
        <div
          data-testid="friends-sng-pill"
          title={
            isZh
              ? `${isSitAndGoRoom ? 'SNG 锦标赛' : '淘汰赛'} · 第 ${activeBlindLevel} 级盲注 ${activeSbChips}/${activeBbChips} · 剩余 ${publicSnap.seats.filter((s) => !s.eliminated).length}/${publicSnap.seats.length} 人${handsUntilNextLevel !== null ? ` · 再过 ${handsUntilNextLevel} 手升盲` : ''}`
              : `${isSitAndGoRoom ? 'Sit & Go' : 'Freezeout'} · Level ${activeBlindLevel} blinds ${activeSbChips}/${activeBbChips} · ${publicSnap.seats.filter((s) => !s.eliminated).length}/${publicSnap.seats.length} left${handsUntilNextLevel !== null ? ` · +${handsUntilNextLevel}h to next level` : ''}`
          }
          className="hidden sm:inline-flex club-pill min-h-[40px] px-2 sm:px-2.5 rounded-xl border border-[#D9B36C]/40 items-center gap-1 text-[11px] sm:text-xs font-mono font-bold text-[#E7C787] tabular-nums whitespace-nowrap"
        >
          <Trophy className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          <span>Lv.{activeBlindLevel}</span>
          <span className="hidden sm:inline text-[#F5EFE6]">
            {activeSbChips}/{activeBbChips}
          </span>
          <span className="hidden md:inline text-[#B8ABA0]">
            · {publicSnap.seats.filter((s) => !s.eliminated).length}/{publicSnap.seats.length}
          </span>
          {handsUntilNextLevel !== null && (
            <span className="hidden lg:inline text-[#6EE7B7]">
              · +{handsUntilNextLevel}h
            </span>
          )}
        </div>
      )}

      {showTurnTimer && actingSeat && (
        <div
          data-testid="friends-turn-timer"
          className={`min-h-[40px] px-2 sm:px-2.5 rounded-xl border inline-flex items-center gap-1.5 text-xs font-extrabold font-mono tabular-nums whitespace-nowrap backdrop-blur-md ${
            timerUrgent
              ? 'bg-[#2A1217]/95 border-[#D94254]/55 text-[#FDA4AF]'
              : 'club-pill border-[#D9B36C]/45 text-[#E7C787]'
          }`}
        >
          <Clock
            className={`w-3.5 h-3.5 shrink-0 ${timerUrgent ? 'text-[#FDA4AF]' : 'text-[#D9B36C]'}`}
            aria-hidden="true"
          />
          <span className="hidden md:inline font-sans font-semibold text-[#F5EFE6]">
            {actingSeat.seatIndex === mySeatIndex
              ? isZh
                ? '轮到你'
                : 'Your turn'
              : actingSeat.name}
          </span>
          <span data-testid="friends-turn-timer-seconds">{timerRemainingSec}s</span>
        </div>
      )}

      {publicSnap.pendingSettings && (
        <button
          type="button"
          data-testid="friends-pending-rules-pill"
          onClick={() => handleOpenRoomControls('rules')}
          className="hidden lg:inline-flex min-h-[40px] px-2.5 rounded-xl bg-[#D9B36C]/18 border border-[#D9B36C]/50 text-[11px] font-bold text-[#E7C787] items-center gap-1 cursor-pointer whitespace-nowrap backdrop-blur-md transition-colors hover:bg-[#D9B36C]/26"
        >
          <span>{isZh ? '下局规则待生效' : 'Rules queued'}</span>
        </button>
      )}
    </div>
  );

  const friendsExtraRight = (
    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
      {role === 'host' && isPlaying && (
        <button
          type="button"
          data-testid="friends-pause-btn"
          aria-pressed={isPaused}
          onClick={handleTogglePause}
          title={isPaused ? (isZh ? '恢复牌桌' : 'Resume table') : isZh ? '暂停牌桌' : 'Pause table'}
          aria-label={isPaused ? (isZh ? '恢复牌桌' : 'Resume table') : isZh ? '暂停牌桌' : 'Pause table'}
          className={`hidden sm:inline-flex min-h-[40px] min-w-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-bold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
            isPaused
              ? 'bg-[#D9B36C] border-[#D9B36C] text-[#14100C]'
              : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55'
          }`}
        >
          {isPaused ? (
            <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
          ) : (
            <Pause className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          )}
          <span className="hidden 2xl:inline">
            {isPaused ? (isZh ? '恢复' : 'Resume') : isZh ? '暂停' : 'Pause'}
          </span>
        </button>
      )}

      {mySeat && !mySeat.eliminated && isPlaying && (
        <button
          type="button"
          data-testid="friends-sitout-btn"
          aria-pressed={Boolean(mySeat.sittingOut || mySeat.sitOutNextHand)}
          onClick={() =>
            handleToggleSitOut(mySeatIndex, !(mySeat.sittingOut || mySeat.sitOutNextHand))
          }
          title={
            mySeat.sittingOut
              ? isZh
                ? '回到牌桌'
                : "I'm Back"
              : mySeat.sitOutNextHand
                ? isZh
                  ? '取消下局暂离'
                  : 'Cancel sit out next hand'
                : isZh
                  ? '暂离牌桌'
                  : 'Sit out'
          }
          aria-label={
            mySeat.sittingOut
              ? isZh
                ? '回到牌桌'
                : "I'm Back"
              : mySeat.sitOutNextHand
                ? isZh
                  ? '取消下局暂离'
                  : 'Cancel sit out next hand'
                : isZh
                  ? '暂离牌桌'
                  : 'Sit out'
          }
          className={`hidden sm:inline-flex min-h-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-bold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
            mySeat.sittingOut
              ? 'bg-[#16664D] border-[#2EB886]/55 text-[#F5EFE6]'
              : mySeat.sitOutNextHand
                ? 'bg-[#D9B36C]/18 border-[#D9B36C]/55 text-[#E7C787]'
                : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55'
          }`}
        >
          <span>
            {mySeat.sittingOut
              ? isZh
                ? '回到牌桌'
                : "I'm Back"
              : mySeat.sitOutNextHand
                ? isZh
                  ? '取消暂离'
                  : 'Cancel'
                : isZh
                  ? '暂离'
                  : 'Sit Out'}
          </span>
        </button>
      )}

      {mySeat && activeSettings?.rebuyEnabled !== false && (
        <button
          type="button"
          data-testid="friends-quick-rebuy-btn"
          onClick={() => handleOpenRoomControls('seats')}
          title={isZh ? '补充筹码或查看座位' : 'Rebuy chips or view seats'}
          aria-label={isZh ? '补充筹码或查看座位' : 'Rebuy chips or view seats'}
          className={`hidden sm:inline-flex min-h-[40px] min-w-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-bold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
            myStackShort
              ? 'bg-[#D9B36C]/18 border-[#D9B36C]/60 text-[#E7C787] backdrop-blur-md'
              : myPendingRebuyBb > 0
                ? 'bg-[#0F261E]/90 border-[#2EB886]/50 text-[#A7F3D0] backdrop-blur-md'
                : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55'
          }`}
        >
          <Coins className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
          <span className="hidden xl:inline">
            {myPendingRebuyBb > 0
              ? `+${Math.round(myPendingRebuyBb)} BB`
              : isZh
                ? '补码'
                : 'Rebuy'}
          </span>
        </button>
      )}

      <button
        type="button"
        data-testid="friends-ledger-btn"
        onClick={() => handleOpenRoomControls('ledger')}
        title={isZh ? '账单与结算' : 'Session ledger & settle-up'}
        aria-label={isZh ? '账单与结算' : 'Session ledger and settle-up'}
        className="min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55"
      >
        <ReceiptText className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">{isZh ? '账单' : 'Ledger'}</span>
      </button>

      <button
        type="button"
        data-testid="friends-room-controls-btn"
        onClick={() => handleOpenRoomControls('seats')}
        title={
          role === 'host'
            ? isZh
              ? '房间规则、补码与座位管理'
              : 'Room rules, rebuys & seat management'
            : isZh
              ? '查看牌桌规则与座位'
              : 'View table rules & seats'
        }
        aria-label={
          role === 'host'
            ? isZh
              ? '房间规则、补码与座位管理'
              : 'Room rules, rebuys & seat management'
            : isZh
              ? '查看牌桌规则与座位'
              : 'View table rules & seats'
        }
        className={`min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
          publicSnap.pendingSettings
            ? 'bg-[#D9B36C]/18 border-[#D9B36C]/60 text-[#E7C787] backdrop-blur-md'
            : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">
          {role === 'host'
            ? isZh
              ? '房间管理'
              : 'Controls'
            : isZh
              ? '规则'
              : 'Rules'}
        </span>
      </button>

      <button
        type="button"
        data-testid="friends-live-archive-toggle"
        aria-pressed={archiveEnabled}
        onClick={() => handleToggleArchiveEnabled(!archiveEnabled)}
        title={
          isZh
            ? '开关“保存牌局到我的战绩”'
            : 'Toggle saving finished hands to My Game'
        }
        aria-label={
          isZh
            ? '开关保存牌局到我的战绩'
            : 'Toggle saving finished hands to My Game'
        }
        className={`hidden md:inline-flex min-h-[40px] min-w-[40px] px-2.5 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
          archiveEnabled
            ? 'bg-[#0F261E]/90 border-[#2EB886]/50 text-[#A7F3D0] backdrop-blur-md'
            : 'club-pill text-[#B8ABA0] hover:text-[#F5EFE6] hover:border-[#D9B36C]/50'
        }`}
      >
        <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="sr-only xl:not-sr-only">
          {archiveEnabled
            ? isZh
              ? `记录中${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
              : `Saving${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
            : isZh
              ? '保存战绩'
              : 'Save Hands'}
        </span>
      </button>

      <button
        type="button"
        data-testid="friends-live-chat-btn"
        onClick={toggleChatDrawer}
        aria-pressed={chatOpen}
        aria-label={isZh ? `聊天 (${messages.length})` : `Chat (${messages.length})`}
        title={isZh ? '牌桌聊天' : 'Table chat'}
        className={`relative min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
          chatOpen
            ? 'bg-[#D9B36C]/18 border-[#D9B36C]/60 text-[#E7C787] backdrop-blur-md'
            : 'club-pill text-[#F5EFE6] hover:border-[#D9B36C]/55'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline tabular-nums">
          {isZh ? '聊天' : 'Chat'} ({messages.length})
        </span>
        {unreadChatCount > 0 && (
          <span
            data-testid="friends-chat-unread-badge"
            className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94254] text-[10px] font-extrabold text-white inline-flex items-center justify-center tabular-nums shadow-sm"
          >
            {unreadChatCount}
          </span>
        )}
      </button>

      <button
        type="button"
        data-testid="friends-leave-btn"
        onClick={leaveRoom}
        aria-label={isZh ? '离开房间' : 'Leave room'}
        title={isZh ? '离开房间' : 'Leave room'}
        className="min-h-[40px] min-w-[36px] sm:min-w-[40px] px-2 sm:px-2.5 rounded-xl bg-[#2A1217]/92 hover:bg-[#3A1921] border border-[#D94254]/45 text-xs font-semibold text-[#FDA4AF] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap backdrop-blur-md transition-colors"
      >
        <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">{isZh ? '离开' : 'Leave'}</span>
      </button>
    </div>
  );

  return (
    <div
      data-testid="friends-table-viewport"
      className="h-[100dvh] bg-[#0D0B0A] flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Full-Bleed Friends Table Stage (2D & 3D Parity) */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        <div className="absolute top-0 inset-x-0 z-30 pointer-events-none">
          <TableFloatingHeader
            switcherLabel={activeSettings?.roomName || (isZh ? venue.nameZh : venue.nameEn)}
            switcherSubLabel={`${publicSnap.seats.length}/${activeSettings?.maxSeats ?? hostMaxSeats} · ${
              isZh ? `第 ${publicSnap.handNumber} 手` : `Hand ${publicSnap.handNumber}`
            } · ${friendsStreetLabel}`}
            hideStaticPillOnMobile
            tableViewMode={tableViewMode}
            onSetTableViewMode={setTableViewMode}
            onOpenTerms={onOpenTerms}
            centerBadge={friendsCenterBadge}
            extraRight={friendsExtraRight}
          />
        </div>

        {/* Non-blocking Floating Status Toast (never pushes viewport into vertical scroll) */}
        {connectionNote && (
          <div
            role="status"
            aria-live="polite"
            data-testid="friends-status-note"
            className="absolute top-[58px] left-1/2 -translate-x-1/2 z-30 w-[min(560px,calc(100vw-1.5rem))] rounded-xl bg-[#161210]/95 backdrop-blur-md border border-[#D9B36C]/40 px-3.5 py-2 text-xs sm:text-sm text-[#E7C787] shadow-[0_12px_30px_rgba(4,2,2,0.72)] flex items-center justify-between gap-2"
          >
            <span className="leading-snug">{connectionNote}</span>
            <button
              type="button"
              onClick={() => setConnectionNote('')}
              aria-label={isZh ? '关闭提示' : 'Dismiss notice'}
              className="min-h-[28px] min-w-[28px] rounded-lg hover:bg-[#1F1915] text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Non-blocking Floating Paused Banner */}
        {isPaused && (
          <div
            role="status"
            aria-live="polite"
            data-testid="friends-paused-banner"
            className={`absolute ${
              connectionNote ? 'top-[108px]' : 'top-[58px]'
            } left-1/2 -translate-x-1/2 z-35 w-[min(560px,calc(100vw-1.5rem))] rounded-xl bg-[#1F1915]/96 backdrop-blur-md border border-[#D9B36C]/55 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_14px_34px_rgba(4,2,2,0.78)]`}
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#E7C787]">
              <Pause className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <span>
                {role === 'host'
                  ? isZh
                    ? '牌桌已暂停 · 倒计时与行动已冻结'
                    : 'Table paused · Timer & actions frozen'
                  : isZh
                    ? '房主已暂停牌桌 · 等待恢复'
                    : 'Table paused by host · Waiting to resume'}
              </span>
            </div>
            {role === 'host' && (
              <button
                type="button"
                data-testid="friends-resume-btn"
                onClick={handleTogglePause}
                className="min-h-[34px] px-3 rounded-lg bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{isZh ? '继续牌局' : 'Resume'}</span>
              </button>
            )}
          </div>
        )}

        {/* Host Offline-Peer Recovery Floating Banner */}
        {isOfflinePeerBlocking && actingSeat && (
          <div
            data-testid="friends-offline-recovery"
            className={`absolute ${
              connectionNote ? 'top-[108px]' : 'top-[58px]'
            } left-1/2 -translate-x-1/2 z-35 w-[min(560px,calc(100vw-1.5rem))] rounded-xl bg-[#2A1217]/96 backdrop-blur-md border border-[#D94254]/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_14px_34px_rgba(4,2,2,0.78)]`}
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm text-[#FFE4E8]">
              <WifiOff className="w-4 h-4 text-[#FDA4AF] shrink-0" aria-hidden="true" />
              <span>
                {isZh
                  ? `${actingSeat.name} 暂时离线，正在等待重连。`
                  : `${actingSeat.name} is offline and reconnecting.`}
              </span>
            </div>
            <button
              type="button"
              data-testid="friends-recover-offline-btn"
              onClick={handleHostRecoverOfflineSeat}
              className="min-h-[34px] px-3 rounded-lg bg-[#D94254] hover:bg-[#E55365] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
            >
              {isZh ? '代为过牌 / 弃牌' : 'Auto Check / Fold'}
            </button>
          </div>
        )}

        {/* Active Stage: 2D Velvet Salon or 3D Hybrid WebGL Stage */}
        {tableViewMode === '3d' ? (
          <div className="relative w-full h-full min-h-0 overflow-hidden bg-[#0D0B0A]">
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center text-sm text-[#B8ABA0]">
                  {isZh ? '正在加载 3D 牌桌…' : 'Loading 3D table…'}
                </div>
              }
            >
              <Studio3DTable
                board={publicSnap.board}
                potBb={publicSnap.potBb}
                potText={bbToChips(publicSnap.potBb).toLocaleString()}
                potPills={friendsPotDisplay.potPills}
                streetLabel={friendsStreetLabel}
                seats={seats3D}
                venueId={venue.id}
                fourColorDeck={profile.fourColorDeck}
                soundEnabled={profile.soundEnabled}
                showSoundToggle={false}
                fillParent
                topSafeInsetPx={64}
                bottomSafeInsetPx={24}
                winnerBanner={friendsWinnerBanner}
                winnerBannerLines={friendsPotDisplay.winnerBannerLines}
                winningReasonLabel={friendsWinningReasonLabel}
                heroHandLabel={friendsHeroHandLabel}
                phase={publicSnap.phase}
                seatAvatars={seatAvatars}
                onFallbackTo2D={() => setTableViewMode('2d')}
              />
            </Suspense>
          </div>
        ) : (
          <Table2DStage
            venue={venue}
            seats={friendsSeatViews}
            board={publicSnap.board}
            potChips={bbToChips(publicSnap.potBb)}
            potPills={friendsPotDisplay.potPills}
            phase={publicSnap.phase}
            fourColorDeck={profile.fourColorDeck}
            winnerBanner={friendsWinnerBanner}
            winnerBannerLines={friendsPotDisplay.winnerBannerLines}
            winningReasonLabel={friendsWinningReasonLabel}
            handNumber={publicSnap.handNumber}
            fillParent
            topSafeInsetPx={64}
            onOpenTerms={onOpenTerms}
          />
        )}
      </div>

      {/* Pinned Bottom Action Dock + Floating Chat Overlay */}
      <div className="relative z-40 shrink-0 px-2 sm:px-4 pt-1 pb-2 bg-gradient-to-t from-[#0D0B0A] via-[#0D0B0A]/94 to-transparent">
        <div className="relative max-w-[1140px] mx-auto">
          {!chatOpen && liveChatToast && (
            <div
              role="status"
              aria-live="polite"
              data-testid="friends-chat-toast"
              className="absolute right-0 bottom-[calc(100%+8px)] z-45 max-w-[min(320px,calc(100vw-1.5rem))] rounded-xl bg-[#161210]/94 backdrop-blur-md border border-[#D9B36C]/35 px-3 py-2 text-xs text-[#F5EFE6] shadow-[0_12px_30px_rgba(4,2,2,0.75)] flex items-center gap-2 pointer-events-auto"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#D9B36C] shrink-0" aria-hidden="true" />
              <p className="truncate">
                <span className="font-bold text-[#E7C787] mr-1">{liveChatToast.sender}:</span>
                <span>{liveChatToast.text}</span>
              </p>
            </div>
          )}
          {chatOpen && (
            <div className="absolute inset-x-0 bottom-[calc(100%+8px)] z-50 club-panel backdrop-blur-md bg-[#161210]/96 rounded-2xl border border-[#D9B36C]/35 p-3 sm:p-3.5 space-y-2.5 shadow-[0_18px_48px_rgba(4,2,2,0.86)]">
              <div className="flex items-center justify-between gap-2 border-b border-[#D9B36C]/15 pb-1.5">
                <span className="text-xs font-bold text-[#D9B36C]">
                  {isZh ? '牌桌聊天' : 'Table Chat'}
                </span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label={isZh ? '关闭聊天' : 'Close chat'}
                  className="min-h-[28px] min-w-[28px] rounded-lg hover:bg-[#1F1915] text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 text-sm">
                {messages.length === 0 ? (
                  <p className="text-xs text-[#B8ABA0]">
                    {isZh ? '还没有聊天消息，打个招呼吧！' : 'No messages yet. Say hello to the table!'}
                  </p>
                ) : (
                  messages.map((m) => (
                    <p key={m.id} className="text-[#F5EFE6]">
                      <span className="font-bold text-[#E7C787] mr-1.5">{m.sender}:</span>
                      <span>{m.text}</span>
                    </p>
                  ))
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={isZh ? '快捷表情回复' : 'Quick table reactions'}>
                {QUICK_TABLE_REACTIONS.map((rx) => (
                  <button
                    key={rx.id}
                    type="button"
                    onClick={() => sendChatText(isZh ? rx.zh : rx.en)}
                    className="min-h-[32px] px-2.5 rounded-full bg-[#1F1915] hover:bg-[#2B231D] border border-[#D9B36C]/22 text-xs font-semibold text-[#F5EFE6] cursor-pointer transition-colors"
                  >
                    {isZh ? rx.zh : rx.en}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  name="chatMessage"
                  enterKeyHint="send"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={isZh ? '说点什么…' : 'Say something…'}
                  aria-label={isZh ? '输入牌桌聊天消息' : 'Type a table chat message'}
                  className="min-h-[42px] flex-1 rounded-xl bg-[#110D0B] border border-[#D9B36C]/22 px-3 text-base sm:text-sm text-[#F5EFE6] placeholder:text-[#7A6F67]"
                />
                <button
                  type="submit"
                  aria-label={isZh ? '发送消息' : 'Send message'}
                  className="min-h-[42px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] font-bold inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          )}

          <TableActionDock
            isHeroTurn={isMyTurn && !isPaused}
            isShowdown={publicSnap.phase === 'SHOWDOWN'}
            shortcutsDisabled={isPaused || controlsOpen}
            waitingText={
              isPaused
                ? role === 'host'
                  ? isZh
                    ? '牌桌已暂停 · 点击继续恢复'
                    : 'Table paused · Resume when ready'
                  : isZh
                    ? '房主已暂停牌桌…'
                    : 'Table paused by host…'
                : publicSnap.phase === 'SHOWDOWN' && !hasEnoughActivePlayers
                  ? isZh
                    ? '需至少 2 位未暂离玩家才能继续'
                    : 'Waiting for 2 active players to deal next hand…'
                  : publicSnap.phase === 'SHOWDOWN' && role !== 'host'
                    ? isZh
                      ? '等待房主发下一手牌…'
                      : 'Waiting for host to deal next hand…'
                    : mySeat?.eliminated
                      ? isZh
                        ? '你已淘汰 · 观战中'
                        : 'Eliminated · Watching remaining players'
                      : mySeat?.sittingOut || (publicSnap.phase === 'SHOWDOWN' && mySeat?.sitOutNextHand)
                        ? isZh
                          ? '你已暂离 · 将跳过发牌'
                          : 'You are sitting out'
                        : isZh
                          ? `等待 ${publicSnap.seats[publicSnap.actingSeatIndex ?? 0]?.name ?? '对手'} 行动…`
                          : `Waiting for ${publicSnap.seats[publicSnap.actingSeatIndex ?? 0]?.name ?? 'opponent'}…`
            }
            waitingAction={
              isPaused && role === 'host'
                ? {
                    label: isZh ? '恢复牌桌' : 'Resume',
                    onClick: handleTogglePause,
                    testId: 'dock-resume-btn',
                    tone: 'brass',
                  }
                : !isPaused &&
                    mySeat &&
                    !mySeat.eliminated &&
                    (mySeat.sittingOut || (publicSnap.phase === 'SHOWDOWN' && mySeat.sitOutNextHand))
                  ? {
                      label: isZh ? '回到牌桌' : "I'm Back",
                      onClick: () => handleToggleSitOut(mySeatIndex, false),
                      testId: 'dock-sit-back-in-btn',
                      tone: 'emerald',
                    }
                  : null
            }
            showdownSecondaryAction={
              !isPaused &&
              role === 'host' &&
              hasEnoughActivePlayers &&
              mySeat &&
              !mySeat.eliminated &&
              (mySeat.sittingOut || mySeat.sitOutNextHand)
                ? {
                    label: isZh ? '回到牌桌' : "I'm Back",
                    onClick: () => handleToggleSitOut(mySeatIndex, false),
                    testId: 'dock-sit-back-in-btn',
                    tone: 'emerald',
                  }
                : null
            }
            canFold={!canCheck}
            canCheck={canCheck}
            canCall={!canCheck && myStackChips > 0}
            callChips={callChips}
            leavesAfterCallChips={Math.max(0, myStackChips - callChips)}
            canRaise={myStackChips > callChips}
            isBet={publicSnap.currentBetBb === 0}
            minRaiseToChips={minRaiseToChips}
            maxRaiseToChips={maxRaiseToChips}
            potChips={bbToChips(publicSnap.potBb)}
            bigBlindChips={activeBbChips}
            onFold={() => handleMyAction('fold')}
            onCheckOrCall={() => handleMyAction(canCheck ? 'check' : 'call')}
            onRaiseTo={(total) => handleMyAction('raise', total)}
            onNextHand={handleHostNextHand}
            canDealNextHand={role === 'host' && !isPaused && hasEnoughActivePlayers}
            friendsFinished={
              publicSnap.freezeoutFinished
                ? (() => {
                    const winnerSeat =
                      publicSnap.seats.find((s) => s.stackBb > 0) ??
                      publicSnap.seats[publicSnap.winnerSeatIndices[0] ?? 0];
                    const startH = publicSnap.tournamentStartHandNumber ?? 1;
                    const tHands =
                      publicSnap.handNumber >= startH
                        ? Math.max(1, publicSnap.handNumber - startH + 1)
                        : publicSnap.handNumber;
                    return {
                      winnerName: winnerSeat?.name ?? (isZh ? '赢家' : 'Winner'),
                      isHost: role === 'host',
                      isWinner: winnerSeat?.seatIndex === mySeatIndex,
                      handsPlayed: tHands,
                      isSitAndGo: isSitAndGoRoom,
                      blindLevel: activeBlindLevel,
                      totalSeats: publicSnap.seats.length,
                    };
                  })()
                : null
            }
            onRestartFriendsTable={handleHostRematch}
            onViewFriendsLedger={() => handleOpenRoomControls('ledger')}
            soundEnabled={profile.soundEnabled}
            inTheater
          />
        </div>
      </div>

      {/* Room Controls & Rebuy Modal Dialog */}
      {controlsOpen && (
        <Suspense fallback={null}>
          <RoomControlsDialog
            open={controlsOpen}
            initialTab={controlsInitialTab}
            role={role}
            snapshot={publicSnap}
            mySeatIndex={mySeatIndex}
            kickedPeers={kickedPeersUi}
            onClose={() => setControlsOpen(false)}
            onRequestRebuy={handleRequestRebuy}
            onApplySettings={handleApplyRoomSettings}
            onKickSeat={handleKickOrReplaceSeat}
            onAllowRejoin={handleAllowRejoin}
            onSwapBot={handleSwapBot}
            onAddLobbyBot={handleAddLobbyBot}
            onRemoveLobbyBot={handleRemoveLobbyBot}
            onMoveLobbySeat={handleMoveLobbySeat}
            onResetAllStacks={handleResetAllStacks}
            onTogglePause={handleTogglePause}
            onToggleSitOut={handleToggleSitOut}
            archiveEnabled={archiveEnabled}
            archivedHandsCount={archivedHandsCount}
            onToggleArchive={handleToggleArchiveEnabled}
          />
        </Suspense>
      )}
    </div>
  );
}
