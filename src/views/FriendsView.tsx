import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  Send,
  Users,
  Wifi,
} from 'lucide-react';
import {
  applyPlayerAction,
  startNewHand,
  type ArenaSize,
  type PokerTableState,
} from '../poker/tableEngine';
import { sharedBotAiClient } from '../workers/botAiClient';
import type { Card } from '../poker/types';
import {
  buildPublicRoomSnapshot,
  connectFriendsRoom,
  createHostTableForSeats,
  generateRoomCode,
  getOrCreateClientToken,
  normalizeRoomCode,
  upsertPeerSeatOnHost,
  validateAndApplyPeerAction,
  type ChatMessageItem,
  type FriendRoomSettings,
  type FriendsP2PChannel,
  type PublicRoomSnapshot,
  type RoomSeatMeta,
} from '../multiplayer/friendsEngine';
import { BOT_BY_ID, VENUE_BY_ID, VENUES, type VenueId } from '../data/botsAndVenues';
import type { ClubProfileState } from '../store/useClubStore';
import { useLocale } from '../i18n/LocaleContext';
import { playPokerSound } from '../utils/sound';
import { Table2DStage, type Table2DSeatView } from '../components/table/Table2DStage';
import { TableActionDock } from '../components/table/TableActionDock';

export interface FriendsViewProps {
  profile: ClubProfileState;
  initialRoomCode?: string;
  onUpdateNickname: (name: string) => void;
  onSyncRoomUrl: (roomCode?: string) => void;
  onOpenTerms: () => void;
}

export function FriendsView({
  profile,
  initialRoomCode,
  onUpdateNickname,
  onSyncRoomUrl,
  onOpenTerms,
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
  const [fillWithBots, setFillWithBots] = useState<boolean>(true);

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

  // Host authoritative refs
  const channelRef = useRef<FriendsP2PChannel | null>(null);
  const hostSettingsRef = useRef<FriendRoomSettings | null>(null);
  const hostSeatMetaRef = useRef<RoomSeatMeta[]>([]);
  const hostTableRef = useRef<PokerTableState | null>(null);
  const hostPeerIdRef = useRef<string | null>(null);
  const guestHelloTimerRef = useRef<number | null>(null);

  const clientToken = useMemo(() => getOrCreateClientToken(), []);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCodeInput(normalizeRoomCode(initialRoomCode));
    }
  }, [initialRoomCode]);

  const broadcastHostState = useCallback(() => {
    const ch = channelRef.current;
    const settings = hostSettingsRef.current;
    if (!ch || !settings) return;
    const table = hostTableRef.current;
    const meta = hostSeatMetaRef.current;
    const snap = buildPublicRoomSnapshot(
      settings,
      table ? 'playing' : 'lobby',
      table,
      meta
    );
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
  }, []);

  const leaveRoom = useCallback(() => {
    if (guestHelloTimerRef.current !== null) {
      window.clearInterval(guestHelloTimerRef.current);
      guestHelloTimerRef.current = null;
    }
    channelRef.current?.leave();
    channelRef.current = null;
    hostSettingsRef.current = null;
    hostSeatMetaRef.current = [];
    hostTableRef.current = null;
    hostPeerIdRef.current = null;
    setRole('none');
    setActiveRoomCode('');
    setPublicSnap(null);
    setMyPrivateCards(null);
    setMessages([]);
    setConnectionNote('');
    setTheaterMode(false);
    onSyncRoomUrl(undefined);
  }, [onSyncRoomUrl]);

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

  // Host Bot Turn Automation (off-main-thread Web Worker + monotonic stale-state guard)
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
    const token = `friends:${publicSnap.settings.roomCode}:${snapHand}:${snapLogLen}:${actingIdx}`;

    let cancelled = false;
    let timerId: number | null = null;
    const delayPromise = new Promise<void>((resolve) => {
      timerId = window.setTimeout(resolve, 450);
    });
    const decisionPromise = sharedBotAiClient.decide(table, actingIdx, {
      token,
      difficulty: table.config.botDifficulty ?? 'balanced',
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
        profile.soundEnabled
      );
      broadcastHostState();
    });

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      sharedBotAiClient.cancelPending();
    };
  }, [role, publicSnap, broadcastHostState, profile.soundEnabled]);

  const startHosting = () => {
    const cleanName = nickname.trim() || (isZh ? '房主' : 'Host');
    onUpdateNickname(cleanName);
    const code = generateRoomCode();
    const settings: FriendRoomSettings = {
      roomCode: code,
      venueId: hostVenue,
      maxSeats: hostMaxSeats,
      bigBlindChips: hostBigBlind,
      fillWithBots,
    };

    const ch = connectFriendsRoom(code);
    channelRef.current = ch;
    hostSettingsRef.current = settings;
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

    ch.onJoin((payload, peerId) => {
      upsertPeerSeatOnHost(
        hostSeatMetaRef.current,
        peerId,
        payload,
        settings.maxSeats,
        Boolean(hostTableRef.current),
        isZh ? '牌友' : 'Friend'
      );
      broadcastHostState();
    });

    ch.onAction((payload, peerId) => {
      const cur = hostTableRef.current;
      if (!cur) return;
      const next = validateAndApplyPeerAction(cur, hostSeatMetaRef.current, peerId, payload);
      if (next) {
        hostTableRef.current = next;
        playPokerSound(payload.action === 'fold' ? 'card' : 'chip', profile.soundEnabled);
        broadcastHostState();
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
        broadcastHostState();
      }
    });

    setRole('host');
    setActiveRoomCode(code);
    setMySeatIndex(0);
    setConnectionNote(
      isZh
        ? '房间已就绪！复制链接发给朋友，或直接点击“开始发牌”。'
        : 'Room live! Share the invite link with friends, or click Start Dealing anytime.'
    );
    onSyncRoomUrl(code);
    broadcastHostState();
  };

  const joinExistingRoom = (codeOverride?: string) => {
    const code = normalizeRoomCode(codeOverride ?? joinCodeInput);
    if (!code) return;
    const cleanName = nickname.trim() || (isZh ? '牌友' : 'Guest');
    onUpdateNickname(cleanName);

    const ch = connectFriendsRoom(code);
    channelRef.current = ch;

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
      const mySeat = snap.seats.find((s) => s.name === cleanName && s.kind === 'peer');
      if (mySeat) {
        setMySeatIndex(mySeat.seatIndex);
      }
    });

    ch.onPrivateCards((payload) => {
      setMySeatIndex(payload.seatIndex);
      setMyPrivateCards(payload.cards);
    });

    ch.onChat((msg) => {
      setMessages((prev) => [...prev.slice(-30), msg]);
    });

    ch.room.onPeerLeave(({ peerId }) => {
      if (hostPeerIdRef.current === peerId) {
        setConnectionNote(
          isZh
            ? '房主暂时离线，正在等待重新连接…'
            : 'Host disconnected. Waiting for reconnection…'
        );
      }
    });

    setRole('guest');
    setActiveRoomCode(code);
    setConnectionNote(
      isZh ? `正在连接房间 ${code}…` : `Connecting to room ${code}…`
    );
    onSyncRoomUrl(code);
    // Announce immediately and retry gently until the host sends the first snapshot
    window.setTimeout(() => sendHello(), 400);
    if (guestHelloTimerRef.current !== null) {
      window.clearInterval(guestHelloTimerRef.current);
    }
    guestHelloTimerRef.current = window.setInterval(() => {
      if (channelRef.current === ch) {
        sendHello();
      }
    }, 2000);
  };

  const handleHostDealFirstHand = () => {
    if (role !== 'host' || !hostSettingsRef.current) return;
    const { table, finalMeta } = createHostTableForSeats(
      hostSettingsRef.current,
      hostSeatMetaRef.current
    );
    hostSeatMetaRef.current = finalMeta;
    hostTableRef.current = table;
    playPokerSound('card', profile.soundEnabled);
    broadcastHostState();
  };

  const handleHostNextHand = () => {
    if (role !== 'host' || !hostTableRef.current) return;
    hostTableRef.current = startNewHand(hostTableRef.current);
    playPokerSound('card', profile.soundEnabled);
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
              ? '无需注册账号，也不用下载 App。建好房间发一条链接给朋友就能一起打牌，空位还能让电脑牌友自动补齐。'
              : 'No accounts, no downloads. Start a private table, share one link, and fill empty seats with bots if you want.'}
          </p>
        </div>

        {/* Shared Nickname Field */}
        <div className="club-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <label htmlFor="friends-nickname" className="text-sm font-bold text-white shrink-0">
            {isZh ? '你的牌桌昵称' : 'Your table name'}
          </label>
          <input
            id="friends-nickname"
            type="text"
            maxLength={18}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={isZh ? '例如：小王 / Alex' : 'e.g. Alex'}
            className="min-h-[44px] flex-1 rounded-xl bg-[#0D1524] border border-white/15 px-3.5 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Host Card (moves second when arriving via an invite link) */}
          <div
            className={`club-panel rounded-2xl p-6 space-y-5 border-t-2 border-t-[#E63E56] ${
              isInviteLanding ? 'order-2' : 'order-1'
            }`}
          >
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-white">
                {isZh ? '创建私人牌桌' : 'Host a private table'}
              </h2>
              <p className="text-sm text-[#9BAEC8]">
                {isZh ? '选好场馆和盲注，马上生成专属房间链接。' : 'Pick a lounge and blinds, then share the room link.'}
              </p>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="space-y-1">
                <label htmlFor="host-venue" className="text-xs font-bold text-[#B7C7DF]">
                  {isZh ? '场馆风格' : 'Lounge venue'}
                </label>
                <select
                  id="host-venue"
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
                    value={hostMaxSeats}
                    onChange={(e) => setHostMaxSeats(Number(e.target.value) as ArenaSize)}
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

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fillWithBots}
                  onChange={(e) => setFillWithBots(e.target.checked)}
                  className="w-4 h-4 accent-[#F2C45A]"
                />
                <span className="text-sm text-[#DCE6F5]">
                  {isZh ? '人数不够时用电脑牌友自动补位' : 'Fill empty seats with bots'}
                </span>
              </label>
            </div>

            <button
              type="button"
              data-testid="friends-create-btn"
              onClick={startHosting}
              className="min-h-[50px] w-full rounded-xl bg-[#C82641] hover:bg-[#D8314D] text-white font-bold text-[15px] cursor-pointer shadow-[0_8px_22px_rgba(200,38,65,0.28)]"
            >
              {isZh ? '创建私人牌桌' : 'Create Private Table'}
            </button>
          </div>

          {/* Join Card (appears FIRST above the fold when arriving via an invite link) */}
          <div
            className={`club-panel rounded-2xl p-6 flex flex-col justify-between gap-5 border-t-2 border-t-emerald-400 ${
              isInviteLanding ? 'order-1 ring-1 ring-emerald-400/35' : 'order-2'
            }`}
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-white">
                  {isZh ? '加入朋友的房间' : "Join a friend's room"}
                </h2>
                <p className="text-sm text-[#9BAEC8]">
                  {isZh
                    ? '输入朋友发给你的 6 位房间码（例如 TR-4K9M），或直接打开分享链接。'
                    : 'Enter the room code your friend shared (like TR-4K9M) to sit right down.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="join-code" className="text-xs font-bold text-[#B7C7DF]">
                  {isZh ? '房间码' : 'Room code'}
                </label>
                <input
                  id="join-code"
                  data-testid="friends-code-input"
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="TR-4K9M"
                  className="min-h-[48px] w-full rounded-xl bg-[#0D1524] border border-white/15 px-4 text-base font-bold tracking-widest text-amber-200 placeholder:text-slate-600 uppercase"
                />
              </div>
            </div>

            <button
              type="button"
              data-testid="friends-join-btn"
              disabled={!normalizeRoomCode(joinCodeInput)}
              onClick={() => joinExistingRoom()}
              className="min-h-[50px] w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-[#0A1813] font-bold text-[15px] cursor-pointer"
            >
              {isZh ? '加入牌桌' : 'Join Table'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- ACTIVE ROOM (Waiting Lobby or Live Table) ---
  const venue = VENUE_BY_ID[publicSnap?.settings.venueId ?? hostVenue];
  const bbChips = publicSnap?.settings.bigBlindChips ?? hostBigBlind;
  const bbToChips = (bb: number) => Math.max(0, Math.round(bb * bbChips));

  const isPlaying = publicSnap?.status === 'playing';
  const mySeat = publicSnap?.seats[mySeatIndex];
  const isMyTurn =
    Boolean(isPlaying && publicSnap && publicSnap.phase !== 'SHOWDOWN' && publicSnap.actingSeatIndex === mySeatIndex);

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
      isActiveTurn: Boolean(isPlaying && publicSnap?.phase !== 'SHOWDOWN' && publicSnap?.actingSeatIndex === s.seatIndex),
      isWinner: Boolean(publicSnap?.phase === 'SHOWDOWN' && publicSnap.winnerSeatIndices.includes(s.seatIndex)),
      folded: s.folded,
      allIn: s.allIn,
      stackChips: bbToChips(s.stackBb),
      streetBetChips: bbToChips(s.streetBetBb),
      cards: isMe ? myPrivateCards : s.revealedCards ?? (s.folded ? null : [{ rank: 'A', suit: 's' }, { rank: 'K', suit: 's' }]),
      revealCards: isMe || Boolean(s.revealedCards),
      statusTag: s.folded
        ? isZh
          ? '已弃牌'
          : 'Folded'
        : s.allIn
        ? isZh
          ? '全下'
          : 'All-In'
        : s.lastActionKind === 'check'
        ? isZh
          ? '过牌'
          : 'Check'
        : undefined,
    };
  });

  const inFriendsTheater = isPlaying && theaterMode;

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
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-200 tabular-nums">
            <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span data-testid="active-room-code">{activeRoomCode}</span>
          </span>

          <button
            type="button"
            data-testid="copy-invite-btn"
            onClick={handleCopyInvite}
            className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#1A2A44] hover:bg-[#23395B] border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{isZh ? '链接已复制' : 'Invite Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span className={inFriendsTheater ? 'hidden sm:inline' : ''}>
                  {isZh ? '复制邀请链接' : 'Copy Invite Link'}
                </span>
              </>
            )}
          </button>

          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#9BAEC8]">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {publicSnap?.seats.length ?? 1} / {publicSnap?.settings.maxSeats ?? hostMaxSeats}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isPlaying && (
            <button
              type="button"
              data-testid="friends-toggle-theater"
              aria-pressed={theaterMode}
              onClick={() => setTheaterMode((v) => !v)}
              className={`min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                inFriendsTheater
                  ? 'bg-[#F2C45A]/15 border-[#F2C45A]/55 text-[#F2C45A] hover:bg-[#F2C45A]/25'
                  : 'bg-[#152236] hover:bg-[#1E304C] border-white/15 text-[#DCE6F5]'
              }`}
            >
              {inFriendsTheater ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '退出大屏' : 'Exit'}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{isZh ? '大屏' : 'Theater'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#152236] hover:bg-[#1E304C] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>
              {isZh ? '聊天' : 'Chat'} ({messages.length})
            </span>
          </button>
          <button
            type="button"
            onClick={leaveRoom}
            className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className={inFriendsTheater ? 'hidden sm:inline' : ''}>
              {isZh ? '离开房间' : 'Leave'}
            </span>
          </button>
        </div>
      </div>

      {connectionNote && !inFriendsTheater && (
        <div className="rounded-xl bg-amber-400/12 border border-amber-300/35 px-4 py-2.5 text-sm text-amber-100">
          {connectionNote}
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

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(publicSnap?.seats ?? []).map((s) => (
              <div
                key={s.seatIndex}
                className="px-4 py-2 rounded-xl bg-[#0E1624] border border-white/15 text-sm font-bold text-white"
              >
                {s.name}
                {s.kind === 'host' && (
                  <span className="ml-1.5 text-xs text-amber-300">
                    ({isZh ? '房主' : 'Host'})
                  </span>
                )}
              </div>
            ))}
          </div>

          {role === 'host' && (
            <button
              type="button"
              data-testid="friends-start-deal-btn"
              onClick={handleHostDealFirstHand}
              className="min-h-[50px] px-7 py-3 rounded-xl bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] font-extrabold text-[15px] inline-flex items-center gap-2 cursor-pointer shadow-[0_10px_24px_rgba(242,196,90,0.28)]"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{isZh ? '开始发牌' : 'Start Dealing'}</span>
            </button>
          )}
        </div>
      ) : (
        <>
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
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={isZh ? '说点什么…' : 'Say something…'}
                className="min-h-[42px] flex-1 rounded-xl bg-[#0D1524] border border-white/15 px-3 text-sm text-white"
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
    </div>
  );
}
