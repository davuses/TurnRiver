import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  BookmarkCheck,
  Check,
  Clock,
  Coins,
  Copy,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  RefreshCw,
  Send,
  SlidersHorizontal,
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
import type { Card } from '../poker/types';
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
  loadFriendsSession,
  moveLobbySeatOnHost,
  normalizeFriendRoomSettings,
  normalizeRoomCode,
  removeLobbyBotSeatOnHost,
  resetTableStacksOnHost,
  saveFriendsSession,
  swapBotPersonaOnHost,
  upsertPeerSeatOnHost,
  validateAndApplyPeerAction,
  type ChatMessageItem,
  type FriendAnteBb,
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
import { BOT_BY_ID, VENUE_BY_ID, VENUES, type VenueId } from '../data/botsAndVenues';
import type { ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { playPokerSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { TableActionDock } from '../components/table/TableActionDock';
import {
  RoomControlsDialog,
  type RoomControlsTab,
} from '../components/friends/RoomControlsDialog';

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
    profile.nickname && profile.nickname !== 'You' ? profile.nickname : ''
  );
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode ?? '');
  const [hostVenue, setHostVenue] = useState<VenueId>('brooklyn');
  const [hostMaxSeats, setHostMaxSeats] = useState<ArenaSize>(6);
  const [hostBigBlind, setHostBigBlind] = useState<20 | 50 | 100>(20);
  const [hostStartingStackBb, setHostStartingStackBb] = useState<FriendStartingStackBb>(100);
  const [hostAnteBb, setHostAnteBb] = useState<FriendAnteBb>(0);
  const [hostStraddleEnabled, setHostStraddleEnabled] = useState<boolean>(false);
  const [hostTurnTimerSec, setHostTurnTimerSec] = useState<FriendTurnTimerSec>(0);
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);
  const [hostBotDifficulty, setHostBotDifficulty] = useState<AiDifficulty>('balanced');
  const [archiveEnabled, setArchiveEnabled] = useState<boolean>(false);
  const [archivedHandsCount, setArchivedHandsCount] = useState<number>(0);

  // Active room state
  const [role, setRole] = useState<'none' | 'host' | 'guest'>('none');
  const [activeRoomCode, setActiveRoomCode] = useState<string>('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [connectionNote, setConnectionNote] = useState<string>('');
  const [publicSnap, setPublicSnap] = useState<PublicRoomSnapshot | null>(null);
  const [mySeatIndex, setMySeatIndex] = useState<number>(0);
  const [myPrivateCards, setMyPrivateCards] = useState<[Card, Card] | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [theaterMode, setTheaterMode] = useState(false);
  const [turnRemainingMsUi, setTurnRemainingMsUi] = useState<number | null>(null);
  const [resumableSession, setResumableSession] = useState<FriendsSessionSnapshot | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [controlsInitialTab, setControlsInitialTab] = useState<RoomControlsTab>('seats');
  const [kickedPeersUi, setKickedPeersUi] = useState<KickedPeerRecord[]>([]);
  const [kickedBanner, setKickedBanner] = useState<string>('');

  // Authoritative & session refs
  const channelRef = useRef<FriendsP2PChannel | null>(null);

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
  const hostTableRef = useRef<PokerTableState | null>(null);
  const hostHandStartStacksRef = useRef<number[]>([]);
  const hostTurnDeadlineRef = useRef<number | null>(null);
  const hostTurnKeyRef = useRef<string>('');
  const hostPeerIdRef = useRef<string | null>(null);
  const guestHelloTimerRef = useRef<number | null>(null);
  const guestSeatLockedRef = useRef<boolean>(false);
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
      table: hostTableRef.current,
      handStartStacksBb: hostHandStartStacksRef.current,
      archivedHandNumber: archivedHandNumberRef.current,
      archiveEnabled: archiveEnabledRef.current,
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

      const snap = buildPublicRoomSnapshot(
        settings,
        table ? 'playing' : 'lobby',
        table,
        meta,
        {
          turnRemainingMs,
          handStartStacksBb: hostHandStartStacksRef.current,
          pendingSettings: hostPendingSettingsRef.current,
          allowLateJoin: hostAllowLateJoinRef.current,
        }
      );

      if (turnRemainingMs !== null) {
        localTurnDeadlineRef.current = Date.now() + turnRemainingMs;
        setTurnRemainingMsUi(turnRemainingMs);
      } else {
        localTurnDeadlineRef.current = null;
        setTurnRemainingMsUi(null);
      }

      setPublicSnap(snap);
      ch.sendState(snap);

      if (table) {
        // Host keeps seat 0's cards locally; send each peer ONLY their own cards
        setMySeatIndex(0);
        setMyPrivateCards(table.seats[0]?.cards ?? null);
        for (const m of meta) {
          if (m.kind === 'peer' && m.peerId && m.connected) {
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
        for (const m of meta) {
          if (m.kind === 'peer' && m.peerId && m.connected) {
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
          }
        );
        if (seated) {
          broadcastHostState({ preserveExistingDeadline: true });
        }
      });

      ch.onAction((payload, peerId) => {
        const cur = hostTableRef.current;
        if (!cur) return;
        const next = validateAndApplyPeerAction(cur, hostSeatMetaRef.current, peerId, payload);
        if (next) {
          hostTableRef.current = next;
          playPokerSound(payload.action === 'fold' ? 'card' : 'chip', soundEnabledRef.current);
          broadcastHostState();
        }
      });

      ch.onControl((msg, peerId) => {
        if (msg.type === 'rebuy_request') {
          const curSettings = hostSettingsRef.current;
          if (!curSettings || !hostTableRef.current) return;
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
        }
      });

      ch.onChat((msg) => {
        setMessages((prev) => [...prev.slice(-30), msg]);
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
    [broadcastHostState]
  );

  const leaveRoom = useCallback(() => {
    if (guestHelloTimerRef.current !== null) {
      window.clearInterval(guestHelloTimerRef.current);
      guestHelloTimerRef.current = null;
    }
    channelRef.current?.leave();
    channelRef.current = null;
    hostSettingsRef.current = null;
    hostPendingSettingsRef.current = null;
    hostKickedPeersRef.current = [];
    hostAllowLateJoinRef.current = true;
    hostSeatMetaRef.current = [];
    hostTableRef.current = null;
    hostHandStartStacksRef.current = [];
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
    setConnectionNote('');
    setTheaterMode(false);
    setTurnRemainingMsUi(null);
    onSyncRoomUrl(undefined);
  }, [onSyncRoomUrl]);

  const joinExistingRoom = useCallback(
    (codeOverride?: string, opts?: { nicknameOverride?: string; restored?: boolean; savedSeatIndex?: number }) => {
      const code = normalizeRoomCode(codeOverride ?? joinCodeInput);
      if (!code) return;
      const cleanName =
        (opts?.nicknameOverride ?? nicknameRef.current).trim() || (isZhRef.current ? '牌友' : 'Guest');
      setNickname(cleanName);
      onUpdateNickname(cleanName);

      channelRef.current?.leave();
      const ch = connectFriendsRoom(code);
      channelRef.current = ch;
      guestSeatLockedRef.current = typeof opts?.savedSeatIndex === 'number';
      if (typeof opts?.savedSeatIndex === 'number') {
        setMySeatIndex(opts.savedSeatIndex);
      }

      const sendHello = (targetPeer?: string) => {
        ch.sendJoin({ name: cleanName, clientToken }, targetPeer);
      };

      ch.room.onPeerJoin(({ peerId }) => {
        sendHello(peerId);
      });

      ch.onState((snap, fromPeerId) => {
        hostPeerIdRef.current = fromPeerId;
        if (guestHelloTimerRef.current !== null) {
          window.clearInterval(guestHelloTimerRef.current);
          guestHelloTimerRef.current = null;
        }
        setPublicSnap(snap);
        setConnectionNote('');

        if (snap.turnRemainingMs !== null) {
          localTurnDeadlineRef.current = Date.now() + snap.turnRemainingMs;
          setTurnRemainingMsUi(snap.turnRemainingMs);
        } else {
          localTurnDeadlineRef.current = null;
          setTurnRemainingMsUi(null);
        }

        if (!guestSeatLockedRef.current) {
          const mySeat = snap.seats.find((s) => s.name === cleanName && s.kind === 'peer');
          if (mySeat) {
            setMySeatIndex(mySeat.seatIndex);
            persistGuestSession(code, mySeat.seatIndex, cleanName);
          }
        }
      });

      ch.onPrivateCards((payload) => {
        guestSeatLockedRef.current = true;
        setMySeatIndex(payload.seatIndex);
        setMyPrivateCards(payload.cards);
        persistGuestSession(code, payload.seatIndex, cleanName);
      });

      ch.onChat((msg) => {
        setMessages((prev) => [...prev.slice(-30), msg]);
      });

      ch.onControl((msg) => {
        if (msg.type === 'kicked') {
          leaveRoom();
          setKickedBanner(
            isZhRef.current
              ? `房主已将你移出房间 ${msg.roomCode || code}。`
              : `You were removed from room ${msg.roomCode || code} by the host.`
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
      persistGuestSession(code, opts?.savedSeatIndex ?? 1, cleanName);
      onSyncRoomUrl(code);
      window.setTimeout(() => sendHello(), 350);
      if (guestHelloTimerRef.current !== null) {
        window.clearInterval(guestHelloTimerRef.current);
      }
      guestHelloTimerRef.current = window.setInterval(() => {
        if (channelRef.current === ch) {
          sendHello();
        }
      }, 2000);
    },
    [clientToken, joinCodeInput, leaveRoom, onSyncRoomUrl, onUpdateNickname, persistGuestSession]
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
      hostTableRef.current = saved.table;
      hostHandStartStacksRef.current = saved.handStartStacksBb;
      archivedHandNumberRef.current = saved.archivedHandNumber;
      hostTurnDeadlineRef.current =
        saved.turnDeadlineEpochMs && saved.turnDeadlineEpochMs > Date.now() + 1500
          ? saved.turnDeadlineEpochMs
          : null;
      hostTurnKeyRef.current = '';

      setNickname(saved.nickname);
      setHostVenue(saved.settings.venueId);
      setHostMaxSeats(saved.settings.maxSeats);
      setHostBigBlind(saved.settings.bigBlindChips);
      setHostStartingStackBb(saved.settings.startingStackBb);
      setHostAnteBb(saved.settings.anteBb);
      setHostStraddleEnabled(saved.settings.straddleEnabled);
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
    } else if (role === 'guest' && activeRoomCode) {
      persistGuestSession(activeRoomCode, mySeatIndex, nicknameRef.current.trim() || 'Friend');
    }
  }, [archiveEnabled, role, activeRoomCode, mySeatIndex, persistHostSession, persistGuestSession]);

  // Theater mode keyboard Escape & scroll lock
  useEffect(() => {
    const activeTheater = theaterMode && publicSnap?.status === 'playing';
    if (!activeTheater || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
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
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setTheaterMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [theaterMode, publicSnap?.status]);

  useEffect(() => {
    return () => {
      if (guestHelloTimerRef.current !== null) {
        window.clearInterval(guestHelloTimerRef.current);
        guestHelloTimerRef.current = null;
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
      playPokerSound('card', soundEnabledRef.current);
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
      if (cancelled || !policyDecision) return;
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
      playPokerSound(
        decision.type === 'raise' || decision.type === 'call' ? 'chip' : 'card',
        soundEnabledRef.current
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
    const cleanName = nickname.trim() || (isZh ? '房主' : 'Host');
    onUpdateNickname(cleanName);
    const code = generateRoomCode();
    const settings = normalizeFriendRoomSettings({
      roomCode: code,
      venueId: hostVenue,
      maxSeats: hostMaxSeats,
      bigBlindChips: hostBigBlind,
      fillWithBots,
      botDifficulty: hostBotDifficulty,
      startingStackBb: hostStartingStackBb,
      anteBb: hostAnteBb,
      straddleEnabled: hostMaxSeats >= 4 ? hostStraddleEnabled : false,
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
    hostHandStartStacksRef.current = [];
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
    hostTableRef.current = table;
    hostHandStartStacksRef.current = handStartStacksBb;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    setConnectionNote('');
    playPokerSound('card', profile.soundEnabled);
    broadcastHostState();
  };

  const handleHostNextHand = () => {
    if (role !== 'host' || !hostTableRef.current) return;
    const {
      table: next,
      handStartStacksBb,
      seatMeta: nextSeatMeta,
      settings: nextSettings,
      appliedPendingSettings,
    } = dealNextHostHand(hostTableRef.current, hostSeatMetaRef.current, {
      settings: hostSettingsRef.current ?? undefined,
      pendingSettings: hostPendingSettingsRef.current,
    });
    hostTableRef.current = next;
    hostSeatMetaRef.current = nextSeatMeta;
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
      }
    }
    hostHandStartStacksRef.current = handStartStacksBb;
    hostTurnDeadlineRef.current = null;
    hostTurnKeyRef.current = '';
    if (appliedPendingSettings) {
      const textEn = 'New room rules are now live for this hand.';
      const textZh = '新牌桌规则已在本手生效。';
      setConnectionNote(isZh ? textZh : textEn);
      channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    } else {
      setConnectionNote('');
    }
    playPokerSound('card', profile.soundEnabled);
    broadcastHostState();
  };

  const handleOpenRoomControls = (tab: RoomControlsTab) => {
    setControlsInitialTab(tab);
    setControlsOpen(true);
  };

  const handleRequestRebuy = (seatIndex: number, mode: RebuyMode) => {
    if (role === 'host') {
      const settings = hostSettingsRef.current;
      if (!settings || !hostTableRef.current) return;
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
    hostAllowLateJoinRef.current = allowLateJoin;

    setHostVenue(result.settings.venueId);
    setHostMaxSeats(result.settings.maxSeats);
    setHostBigBlind(result.settings.bigBlindChips);
    setHostStartingStackBb(result.settings.startingStackBb);
    setHostAnteBb(result.settings.anteBb);
    setHostStraddleEnabled(result.settings.straddleEnabled);
    setHostTurnTimerSec(result.settings.turnTimerSec);
    setFillWithBots(result.settings.fillWithBots);
    setHostBotDifficulty(result.settings.botDifficulty);

    if (prevTimer !== result.settings.turnTimerSec) {
      hostTurnDeadlineRef.current = null;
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
      seatIndex,
      banRejoin,
    });
    if (!res) return;
    hostSeatMetaRef.current = res.seatMeta;
    hostTableRef.current = res.table;
    hostKickedPeersRef.current = res.kickedPeers;
    setKickedPeersUi(res.kickedPeers);

    if (res.kickedPeerId && banRejoin) {
      channelRef.current?.sendControl(
        { type: 'kicked', roomCode: hostSettingsRef.current.roomCode },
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
    playPokerSound('chip', profile.soundEnabled);
    const textEn = 'Host reset all table stacks to starting depth.';
    const textZh = '房主已将全桌筹码重置为起始深度。';
    setConnectionNote(isZh ? textZh : textEn);
    channelRef.current?.sendControl({ type: 'room_notice', textEn, textZh });
    broadcastHostState({ preserveExistingDeadline: true });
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

  const handleMyAction = (action: 'fold' | 'check' | 'call' | 'raise', raiseToChips?: number) => {
    if (!publicSnap) return;
    const bb = publicSnap.settings.bigBlindChips;
    const raiseToBb = typeof raiseToChips === 'number' ? raiseToChips / bb : undefined;

    if (role === 'host' && hostTableRef.current) {
      hostTableRef.current = applyPlayerAction(hostTableRef.current, 0, action, raiseToBb);
      playPokerSound(action === 'fold' ? 'card' : 'chip', profile.soundEnabled);
      broadcastHostState();
    } else if (role === 'guest' && channelRef.current) {
      channelRef.current.sendAction(
        { handNumber: publicSnap.handNumber, action, raiseToBb },
        hostPeerIdRef.current ?? undefined
      );
      playPokerSound(action === 'fold' ? 'card' : 'chip', profile.soundEnabled);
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

  const handleSendChat = () => {
    const text = chatInput.trim();
    if (!text || !channelRef.current) return;
    const msg: ChatMessageItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: nickname.trim() || (role === 'host' ? 'Host' : 'Friend'),
      text: text.slice(0, 140),
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev.slice(-30), msg]);
    channelRef.current.sendChat(msg);
    setChatInput('');
  };

  const pillClass = (active: boolean, disabled = false) =>
    `min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap inline-flex items-center justify-center ${
      disabled
        ? 'bg-[#0C1320] border-white/8 text-[#5C708D] cursor-not-allowed opacity-55'
        : active
          ? 'bg-[#F2C45A] border-[#F2C45A] text-[#111622] cursor-pointer'
          : 'bg-[#0D1524] border-white/15 text-[#C7D5E8] hover:text-white hover:border-white/30 cursor-pointer'
    }`;

  // --- LOBBY SCREEN (Create or Join Room) ---
  if (role === 'none') {
    const inviteCode = normalizeRoomCode(initialRoomCode ?? '');
    const isInviteLanding = Boolean(inviteCode);

    return (
      <div className="max-w-[980px] mx-auto px-3 sm:px-6 pt-6 pb-24 lg:pb-14 space-y-6 sm:space-y-8">
        <div className="space-y-1.5">
          {isInviteLanding && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-xs font-bold text-emerald-200 mb-1">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isZh ? `好友邀请 · 房间 ${inviteCode}` : `Table Invite · ${inviteCode}`}
              </span>
            </span>
          )}
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white">
            {isInviteLanding
              ? isZh
                ? `加入私人牌桌 ${inviteCode}`
                : `Join private table ${inviteCode}`
              : isZh
                ? '和朋友开一桌私局'
                : 'Play poker with friends'}
          </h1>
          <p className="text-sm sm:text-base text-[#9BAEC8] max-w-2xl">
            {isInviteLanding
              ? isZh
                ? '填好你的牌桌昵称，点击下方按钮立刻入座，无需注册。'
                : 'Enter your table name below and take a seat right away — no signup needed.'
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
            className="rounded-2xl bg-rose-500/12 border border-rose-400/35 px-4 py-3 flex items-center justify-between gap-3 text-sm text-rose-100"
          >
            <span>{kickedBanner}</span>
            <button
              type="button"
              onClick={() => setKickedBanner('')}
              aria-label={isZh ? '关闭提示' : 'Dismiss notice'}
              className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-rose-400/20 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Non-blocking Resume Banner if user navigated away from an active room in this tab */}
        {resumableSession && !isInviteLanding && (
          <div
            data-testid="friends-resume-banner"
            className="club-panel rounded-2xl border border-amber-300/35 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw className="w-4 h-4 text-[#F2C45A] shrink-0" aria-hidden="true" />
              <div className="text-sm text-[#DCE6F5]">
                <span className="font-bold text-white">{resumableSession.roomCode}</span>
                <span className="text-[#9BAEC8] ml-2">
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
                className="min-h-[38px] px-3.5 rounded-xl bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                {isZh ? '恢复牌桌' : 'Resume Table'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFriendsSession();
                  setResumableSession(null);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-[#152236] hover:bg-[#1E304C] border border-white/15 text-xs font-semibold text-[#C7D5E8] cursor-pointer whitespace-nowrap"
              >
                {isZh ? '忽略' : 'Dismiss'}
              </button>
            </div>
          </div>
        )}

        {/* Shared Nickname Field */}
        <div className="club-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <label htmlFor="friends-nickname" className="text-sm font-bold text-white shrink-0">
            {isZh ? '你的牌桌昵称' : 'Your table name'}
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
            className="min-h-[44px] flex-1 rounded-xl bg-[#0D1524] border border-white/15 px-3.5 text-base sm:text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {/* Host Card (moves second when arriving via an invite link) */}
          <form
            aria-labelledby="friends-host-heading"
            onSubmit={(e) => {
              e.preventDefault();
              startHosting();
            }}
            className={`club-panel rounded-2xl p-5 sm:p-6 space-y-4 border-t-2 border-t-[#E63E56] ${
              isInviteLanding ? 'order-2' : 'order-1'
            }`}
          >
            <div className="space-y-1">
              <h2 id="friends-host-heading" className="text-xl font-bold text-white">
                {isZh ? '创建私人牌桌' : 'Host a private table'}
              </h2>
              <p className="text-sm text-[#9BAEC8]">
                {isZh
                  ? '配置牌桌规则与电脑牌友强度，生成专属链接邀请好友。'
                  : 'Configure table rules and bot skill, then share your invite link.'}
              </p>
            </div>

            <div className="space-y-3.5 text-sm">
              {/* Venue + Seats + Blinds */}
              <div className="space-y-1">
                <label htmlFor="host-venue" className="text-xs font-bold text-[#B7C7DF]">
                  {isZh ? '场馆风格' : 'Lounge venue'}
                </label>
                <select
                  id="host-venue"
                  name="venue"
                  value={hostVenue}
                  onChange={(e) => setHostVenue(e.target.value as VenueId)}
                  className="club-select min-h-[44px] w-full rounded-xl bg-[#0D1524] border border-white/15 px-3 text-white font-semibold cursor-pointer"
                >
                  {VENUES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {isZh ? v.nameZh : v.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="host-seats" className="text-xs font-bold text-[#B7C7DF]">
                    {isZh ? '座位数' : 'Table size'}
                  </label>
                  <select
                    id="host-seats"
                    name="maxSeats"
                    value={hostMaxSeats}
                    onChange={(e) => handleHostSeatsChange(Number(e.target.value) as ArenaSize)}
                    className="club-select min-h-[44px] w-full rounded-xl bg-[#0D1524] border border-white/15 px-3 text-white font-semibold cursor-pointer"
                  >
                    <option value={2}>{isZh ? '2 人单挑' : '2 Players'}</option>
                    <option value={4}>{isZh ? '4 人桌' : '4 Players'}</option>
                    <option value={6}>{isZh ? '6 人桌' : '6 Players'}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="host-blinds" className="text-xs font-bold text-[#B7C7DF]">
                    {isZh ? '起始盲注' : 'Starting blinds'}
                  </label>
                  <select
                    id="host-blinds"
                    name="bigBlind"
                    value={hostBigBlind}
                    onChange={(e) => setHostBigBlind(Number(e.target.value) as 20 | 50 | 100)}
                    className="club-select min-h-[44px] w-full rounded-xl bg-[#0D1524] border border-white/15 px-3 text-white font-semibold cursor-pointer"
                  >
                    <option value={20}>10 / 20</option>
                    <option value={50}>25 / 50</option>
                    <option value={100}>50 / 100</option>
                  </select>
                </div>
              </div>

              {/* Starting Stack & Antes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold text-[#B7C7DF]">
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

                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-bold text-[#B7C7DF]">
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
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-bold text-[#B7C7DF]">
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

              {/* Straddle Toggle */}
              <div className="rounded-xl bg-[#0D1524] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor="friends-straddle-toggle"
                    className={`text-xs sm:text-sm font-semibold block ${
                      hostMaxSeats < 4 ? 'text-[#6C809E]' : 'text-[#DCE6F5] cursor-pointer'
                    }`}
                  >
                    {isZh ? '开启 UTG 抓头（2× 大盲）' : 'UTG Straddle (2× BB)'}
                  </label>
                  <p className="text-[11px] text-[#8DA2C0]">
                    {hostMaxSeats < 4
                      ? isZh
                        ? '仅 4 人桌或 6 人桌可用'
                        : 'Available on 4- or 6-player tables'
                      : isZh
                        ? '枪口位翻前自动加倍盲注并保留行动权'
                        : 'First to act posts a live 2× blind with last preflop option'}
                  </p>
                </div>
                <input
                  id="friends-straddle-toggle"
                  data-testid="friends-straddle-toggle"
                  type="checkbox"
                  disabled={hostMaxSeats < 4}
                  checked={hostMaxSeats >= 4 && hostStraddleEnabled}
                  onChange={(e) => setHostStraddleEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#F2C45A] shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                />
              </div>

              {/* Bot Fill & 4-Tier Bot Skill */}
              <div className="rounded-xl bg-[#0D1524] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="friends-fill-bots-toggle"
                    className="text-xs sm:text-sm font-semibold text-[#DCE6F5] cursor-pointer"
                  >
                    {isZh ? '空位由电脑牌友自动补齐' : 'Fill empty seats with bots'}
                  </label>
                  <input
                    id="friends-fill-bots-toggle"
                    data-testid="friends-fill-bots-toggle"
                    type="checkbox"
                    checked={fillWithBots}
                    onChange={(e) => setFillWithBots(e.target.checked)}
                    className="w-5 h-5 accent-[#F2C45A] shrink-0 cursor-pointer"
                  />
                </div>

                <fieldset className="space-y-1.5" disabled={!fillWithBots}>
                  <legend className="text-xs font-bold text-[#9BAEC8]">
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

              {/* Optional Hand Archiving */}
              <div className="flex items-center gap-2.5 pt-0.5">
                <input
                  id="friends-host-archive-toggle"
                  data-testid="friends-archive-toggle"
                  type="checkbox"
                  checked={archiveEnabled}
                  onChange={(e) => setArchiveEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#F2C45A] cursor-pointer shrink-0"
                />
                <label
                  htmlFor="friends-host-archive-toggle"
                  className="text-xs sm:text-sm text-[#DCE6F5] cursor-pointer"
                >
                  {isZh
                    ? '将打完的好友局牌局保存到“我的战绩”（可选）'
                    : 'Save finished hands to My Game notebook (optional)'}
                </label>
              </div>
            </div>

            <button
              type="submit"
              data-testid="friends-create-btn"
              className="min-h-[50px] w-full rounded-xl bg-[#C82641] hover:bg-[#D8314D] text-white font-bold text-[15px] cursor-pointer shadow-[0_8px_22px_rgba(200,38,65,0.28)]"
            >
              {isZh ? '创建私人牌桌' : 'Create Private Table'}
            </button>
          </form>

          {/* Join Card (appears FIRST above the fold when arriving via an invite link) */}
          <form
            aria-labelledby="friends-join-heading"
            onSubmit={(e) => {
              e.preventDefault();
              joinExistingRoom();
            }}
            className={`club-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 border-t-2 border-t-emerald-400 ${
              isInviteLanding ? 'order-1 ring-1 ring-emerald-400/35' : 'order-2'
            }`}
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 id="friends-join-heading" className="text-xl font-bold text-white">
                  {isZh ? '加入朋友的房间' : "Join a friend's room"}
                </h2>
                <p className="text-sm text-[#9BAEC8]">
                  {isZh
                    ? '输入朋友发给你的 6 位房间码（例如 TR-4K9M），或直接打开分享链接。刷新页面后会自动回到你的原座位。'
                    : 'Enter the room code your friend shared (like TR-4K9M) to sit right down. Refreshing mid-hand reconnects you to your seat.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-code" className="text-xs font-bold text-[#B7C7DF]">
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
                  className="min-h-[48px] w-full rounded-xl bg-[#0D1524] border border-white/15 px-4 text-base font-bold tracking-widest text-amber-200 placeholder:text-slate-600 uppercase"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <input
                  id="friends-guest-archive-toggle"
                  type="checkbox"
                  checked={archiveEnabled}
                  onChange={(e) => setArchiveEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#F2C45A] cursor-pointer shrink-0"
                />
                <label
                  htmlFor="friends-guest-archive-toggle"
                  className="text-xs sm:text-sm text-[#DCE6F5] cursor-pointer"
                >
                  {isZh
                    ? '把这桌打完的手牌存进我的本机战绩'
                    : 'Save my finished hands from this room to My Game'}
                </label>
              </div>
            </div>

            <button
              type="submit"
              data-testid="friends-join-btn"
              disabled={!normalizeRoomCode(joinCodeInput)}
              className="min-h-[50px] w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-[#0A1813] font-bold text-[15px] cursor-pointer"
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

  const isPlaying = publicSnap?.status === 'playing';
  const mySeat = publicSnap?.seats[mySeatIndex];
  const targetStartBb = (publicSnap?.pendingSettings ?? activeSettings)?.startingStackBb ?? 100;
  const myStackShort = Boolean(
    isPlaying && mySeat && mySeat.stackBb + (mySeat.pendingRebuyBb ?? 0) < targetStartBb - 0.01
  );
  const myPendingRebuyBb = mySeat?.pendingRebuyBb ?? 0;
  const actingSeat =
    isPlaying && publicSnap && publicSnap.actingSeatIndex !== null
      ? publicSnap.seats[publicSnap.actingSeatIndex] ?? null
      : null;
  const isMyTurn = Boolean(
    isPlaying && publicSnap && publicSnap.phase !== 'SHOWDOWN' && publicSnap.actingSeatIndex === mySeatIndex
  );

  const isOfflinePeerBlocking = Boolean(
    role === 'host' &&
      isPlaying &&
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
    Math.max(bbChips, bbToChips(publicSnap?.minRaiseBb ?? 1))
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
      allIn: s.allIn,
      stackChips: bbToChips(s.stackBb),
      streetBetChips: bbToChips(s.streetBetBb),
      cards: isMe
        ? myPrivateCards
        : s.revealedCards ?? (s.folded ? null : [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 's' }]),
      revealCards: isMe || Boolean(s.revealedCards),
      statusTag: !s.connected
        ? isZh
          ? '离线'
          : 'Offline'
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

  const inFriendsTheater = isPlaying && theaterMode;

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

  return (
    <div
      data-testid={inFriendsTheater ? 'friends-theater-container' : 'friends-standard-container'}
      className={
        inFriendsTheater
          ? 'fixed inset-0 z-50 h-[100dvh] bg-[#080E18] flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]'
          : 'max-w-[1160px] mx-auto px-2.5 sm:px-6 pt-3 pb-24 lg:pb-10 space-y-3'
      }
    >
      {/* Room Header Bar */}
      <div
        className={
          inFriendsTheater
            ? 'shrink-0 border-b border-white/10 bg-[#0A111D]/95 px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2'
            : 'club-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3'
        }
      >
        <div
          className={
            inFriendsTheater
              ? 'flex flex-nowrap items-center gap-1.5 sm:gap-2.5 min-w-0'
              : 'flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0'
          }
        >
          <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-amber-200 tabular-nums whitespace-nowrap">
            <Wifi className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span data-testid="active-room-code">{activeRoomCode}</span>
          </span>

          <button
            type="button"
            data-testid="copy-invite-btn"
            onClick={handleCopyInvite}
            className={`min-h-[36px] sm:min-h-[38px] rounded-lg bg-[#1A2A44] hover:bg-[#23395B] border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
            }`}
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{isZh ? '链接已复制' : 'Invite Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span className={inFriendsTheater ? 'sr-only sm:not-sr-only' : ''}>
                  {isZh ? '复制邀请链接' : 'Copy Invite Link'}
                </span>
              </>
            )}
          </button>

          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#9BAEC8]">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {publicSnap?.seats.length ?? 1} / {activeSettings?.maxSeats ?? hostMaxSeats}
            </span>
          </span>

          {/* Compact inline turn timer pill in Theater Mode so table stays pixel-locked */}
          {inFriendsTheater && showTurnTimer && (
            <span
              data-testid="friends-theater-timer-pill"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums border whitespace-nowrap shrink-0 ${
                timerUrgent
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  : 'bg-amber-400/15 border-amber-300/40 text-amber-200'
              }`}
            >
              <Clock className="w-3 h-3" aria-hidden="true" />
              <span>{timerRemainingSec}s</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {isPlaying && mySeat && (
            <button
              type="button"
              data-testid="friends-quick-rebuy-btn"
              onClick={() => handleOpenRoomControls('seats')}
              title={isZh ? '补充筹码或查看座位' : 'Rebuy chips or view seats'}
              className={`min-h-[36px] sm:min-h-[38px] rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
              } ${
                myStackShort
                  ? 'bg-[#F2C45A]/18 border-[#F2C45A]/55 text-[#F2C45A] hover:bg-[#F2C45A]/28'
                  : myPendingRebuyBb > 0
                    ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-[#152236] hover:bg-[#1E304C] border-white/15 text-[#DCE6F5]'
              }`}
            >
              <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className={inFriendsTheater ? 'sr-only md:not-sr-only' : 'sr-only sm:not-sr-only'}>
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
            data-testid="friends-room-controls-btn"
            onClick={() => handleOpenRoomControls(isPlaying ? 'seats' : 'rules')}
            title={
              role === 'host'
                ? isZh
                  ? '房间规则、补码与座位管理'
                  : 'Room rules, rebuys & seat management'
                : isZh
                  ? '查看牌桌规则与座位'
                  : 'View table rules & seats'
            }
            className={`min-h-[36px] sm:min-h-[38px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
            } ${
              publicSnap?.pendingSettings
                ? 'bg-amber-400/15 border-amber-300/45 text-amber-200 hover:bg-amber-400/25'
                : 'bg-[#152236] hover:bg-[#1E304C] border-white/15 text-[#DCE6F5]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className={inFriendsTheater ? 'sr-only md:not-sr-only' : 'sr-only sm:not-sr-only'}>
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
            onClick={() => setArchiveEnabled((v) => !v)}
            title={
              isZh
                ? '开关“保存牌局到我的战绩”'
                : 'Toggle saving finished hands to My Game'
            }
            className={`min-h-[36px] sm:min-h-[38px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
            } ${
              archiveEnabled
                ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-[#152236] hover:bg-[#1E304C] border-white/15 text-[#9BAEC8]'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className={inFriendsTheater ? 'sr-only md:not-sr-only' : 'sr-only sm:not-sr-only'}>
              {archiveEnabled
                ? isZh
                  ? `记录中${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
                  : `Saving${archivedHandsCount > 0 ? ` (${archivedHandsCount})` : ''}`
                : isZh
                  ? '保存战绩'
                  : 'Save Hands'}
            </span>
          </button>

          {isPlaying && (
            <button
              type="button"
              data-testid="friends-toggle-theater"
              aria-pressed={theaterMode}
              onClick={() => setTheaterMode((v) => !v)}
              className={`min-h-[36px] sm:min-h-[38px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                inFriendsTheater
                  ? 'px-2 sm:px-3 bg-[#F2C45A]/15 border-[#F2C45A]/55 text-[#F2C45A] hover:bg-[#F2C45A]/25'
                  : 'px-2.5 sm:px-3 bg-[#152236] hover:bg-[#1E304C] border-white/15 text-[#DCE6F5]'
              }`}
            >
              {inFriendsTheater ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">{isZh ? '退出大屏' : 'Exit'}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">{isZh ? '大屏' : 'Theater'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className={`min-h-[36px] sm:min-h-[38px] rounded-lg bg-[#152236] hover:bg-[#1E304C] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span className={inFriendsTheater ? 'sr-only sm:not-sr-only' : ''}>
              {isZh ? '聊天' : 'Chat'} ({messages.length})
            </span>
          </button>
          <button
            type="button"
            data-testid="friends-leave-btn"
            onClick={leaveRoom}
            className={`min-h-[36px] sm:min-h-[38px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              inFriendsTheater ? 'px-2 sm:px-3' : 'px-2.5 sm:px-3'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className={inFriendsTheater ? 'sr-only sm:not-sr-only' : ''}>
              {isZh ? '离开房间' : 'Leave'}
            </span>
          </button>
        </div>
      </div>

      {connectionNote && !inFriendsTheater && (
        <div
          role="status"
          aria-live="polite"
          data-testid="friends-status-note"
          className="rounded-xl bg-amber-400/12 border border-amber-300/35 px-4 py-2.5 text-sm text-amber-100"
        >
          {connectionNote}
        </div>
      )}

      {/* Host Offline-Peer Recovery Strip */}
      {isOfflinePeerBlocking && actingSeat && !inFriendsTheater && (
        <div
          data-testid="friends-offline-recovery"
          className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-sm text-rose-100">
            <WifiOff className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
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
            className="min-h-[36px] px-3 rounded-lg bg-rose-400 hover:bg-rose-300 text-[#1A0910] text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            {isZh ? '代为过牌 / 弃牌' : 'Auto Check / Fold'}
          </button>
        </div>
      )}

      {/* Pre-Deal Waiting Lobby OR Live Table */}
      {!isPlaying ? (
        <div className="club-panel rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              {isZh ? '等待朋友入座' : 'Waiting at the table'}
            </h2>
            <p className="text-sm text-[#9BAEC8]">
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
            <span className="px-2.5 py-1 rounded-full bg-[#131F32] border border-white/12 text-xs font-semibold text-[#DCE6F5]">
              {isZh ? venue.nameZh : venue.nameEn}
            </span>
            {ruleBadges.map((badge) => (
              <span
                key={badge}
                className="px-2.5 py-1 rounded-full bg-[#131F32] border border-white/12 text-xs font-semibold text-amber-200 tabular-nums"
              >
                {badge}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(publicSnap?.seats ?? []).map((s) => (
              <div
                key={s.seatIndex}
                className="px-4 py-2 rounded-xl bg-[#0E1624] border border-white/15 text-sm font-bold text-white inline-flex items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    s.connected ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                />
                <span>{s.name}</span>
                {s.kind === 'host' && (
                  <span className="text-xs text-amber-300">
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
                className="min-h-[50px] px-5 py-3 rounded-xl bg-[#152236] hover:bg-[#1E304C] border border-white/15 text-[#DCE6F5] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#F2C45A]" aria-hidden="true" />
                <span>{isZh ? '调整规则 / 座位' : 'Edit Rules & Seats'}</span>
              </button>
              <button
                type="button"
                data-testid="friends-start-deal-btn"
                onClick={handleHostDealFirstHand}
                className="min-h-[50px] px-7 py-3 rounded-xl bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] font-extrabold text-[15px] inline-flex items-center gap-2 cursor-pointer shadow-[0_10px_24px_rgba(242,196,90,0.28)]"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{isZh ? '开始发牌' : 'Start Dealing'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Standard-mode Live Turn Countdown Bar */}
          {showTurnTimer && !inFriendsTheater && actingSeat && (
            <div
              data-testid="friends-turn-timer"
              className={`club-panel rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 border ${
                timerUrgent ? 'border-rose-400/50' : 'border-amber-300/25'
              }`}
            >
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                <Clock
                  className={`w-4 h-4 shrink-0 ${timerUrgent ? 'text-rose-300' : 'text-[#F2C45A]'}`}
                  aria-hidden="true"
                />
                <span>
                  {actingSeat.seatIndex === mySeatIndex
                    ? isZh
                      ? '轮到你行动'
                      : 'Your turn'
                    : isZh
                      ? `${actingSeat.name} 思考中`
                      : `${actingSeat.name}'s turn`}
                </span>
              </div>

              <progress
                className="match-progress flex-1 h-2 min-w-[80px]"
                value={Math.max(0, turnRemainingMsUi ?? 0)}
                max={turnTimerSec * 1000}
                aria-label={
                  isZh
                    ? `剩余行动时间 ${timerRemainingSec} 秒`
                    : `${timerRemainingSec} seconds remaining to act`
                }
                style={
                  {
                    '--progress-bar-fill': timerUrgent ? '#FB7185' : '#F2C45A',
                  } as CSSProperties
                }
              />

              <span
                data-testid="friends-turn-timer-seconds"
                className={`text-xs sm:text-sm font-extrabold tabular-nums whitespace-nowrap ${
                  timerUrgent ? 'text-rose-300' : 'text-amber-200'
                }`}
              >
                {timerRemainingSec}s
              </span>
            </div>
          )}

          <div className={inFriendsTheater ? 'flex-1 min-h-0 flex flex-col px-0 sm:px-3 pt-0 sm:pt-2' : ''}>
            <Table2DStage
              venue={venue}
              seats={seatViews}
              board={publicSnap.board}
              potChips={bbToChips(publicSnap.potBb)}
              phase={publicSnap.phase}
              fourColorDeck={profile.fourColorDeck}
              winnerBanner={
                publicSnap.phase === 'SHOWDOWN'
                  ? publicSnap.winnerSeatIndices
                      .map((i) => publicSnap.seats[i]?.name)
                      .filter(Boolean)
                      .join(' & ') + (isZh ? ' 赢下底池' : ' won the pot')
                  : null
              }
              handNumber={publicSnap.handNumber}
              fillParent={inFriendsTheater}
              onOpenTerms={onOpenTerms}
            />
          </div>

          <div
            className={
              inFriendsTheater
                ? 'relative z-40 shrink-0 px-2 sm:px-4 py-2 bg-[#0A111D]/94 border-t border-white/10'
                : ''
            }
          >
            <div className={inFriendsTheater ? 'relative max-w-[1140px] mx-auto' : ''}>
              <TableActionDock
                isHeroTurn={isMyTurn}
                isShowdown={publicSnap.phase === 'SHOWDOWN'}
                waitingText={
                  publicSnap.phase === 'SHOWDOWN' && role !== 'host'
                    ? isZh
                      ? '等待房主发下一手牌…'
                      : 'Waiting for host to deal next hand…'
                    : isZh
                      ? `等待 ${publicSnap.seats[publicSnap.actingSeatIndex ?? 0]?.name ?? '对手'} 行动…`
                      : `Waiting for ${publicSnap.seats[publicSnap.actingSeatIndex ?? 0]?.name ?? 'opponent'}…`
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
                bigBlindChips={bbChips}
                onFold={() => handleMyAction('fold')}
                onCheckOrCall={() => handleMyAction(canCheck ? 'check' : 'call')}
                onRaiseTo={(total) => handleMyAction('raise', total)}
                onNextHand={handleHostNextHand}
                canDealNextHand={role === 'host'}
                inTheater={inFriendsTheater}
              />
            </div>
          </div>
        </>
      )}

      {/* Collapsible Table Chat (overlays above dock in Theater so table/avatars never shift) */}
      {chatOpen && (
        <div
          className={
            inFriendsTheater
              ? 'fixed inset-x-0 bottom-[91px] z-50 border-t border-b border-white/15 bg-[#0D1626]/98 px-3 py-2.5 shadow-2xl backdrop-blur-md'
              : 'club-panel rounded-2xl p-4 space-y-3'
          }
        >
          <div className={inFriendsTheater ? 'max-w-[1140px] mx-auto space-y-2' : 'space-y-3'}>
            <div className="max-h-36 overflow-y-auto space-y-1.5 text-sm">
              {messages.length === 0 ? (
                <p className="text-xs text-[#9BAEC8]">
                  {isZh ? '还没有聊天消息，打个招呼吧！' : 'No messages yet. Say hello to the table!'}
                </p>
              ) : (
                messages.map((m) => (
                  <p key={m.id} className="text-[#DCE6F5]">
                    <span className="font-bold text-amber-200 mr-1.5">{m.sender}:</span>
                    <span>{m.text}</span>
                  </p>
                ))
              )}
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
                className="min-h-[42px] flex-1 rounded-xl bg-[#0D1524] border border-white/15 px-3 text-base sm:text-sm text-white"
              />
              <button
                type="submit"
                aria-label={isZh ? '发送消息' : 'Send message'}
                className="min-h-[42px] px-4 rounded-xl bg-[#F2C45A] text-[#111622] font-bold inline-flex items-center justify-center cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Room Controls & Rebuy Modal Dialog (Top-layer, zero layout shift in Theater mode) */}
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
      />
    </div>
  );
}
