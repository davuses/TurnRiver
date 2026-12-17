import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { CloudSyncController } from '../../cloud/useCloudSync';
import { useLocale } from '../../i18n/LocaleContext';

export interface CloudSyncPanelProps {
  cloud: CloudSyncController;
  localHandsCount: number;
  onOpenAccountDialog: () => void;
}

function formatSyncTime(epochMs: number | null, isZh: boolean): string {
  if (!epochMs) return isZh ? '尚未同步' : 'Not synced yet';
  try {
    return new Intl.DateTimeFormat(isZh ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function CloudSyncPanel({
  cloud,
  localHandsCount,
  onOpenAccountDialog,
}: CloudSyncPanelProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [confirmClearCloud, setConfirmClearCloud] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleSyncNow = async () => {
    setNotice(null);
    const summary = await cloud.syncNow();
    if (summary) {
      setNotice({
        tone: 'ok',
        text: isZh
          ? `云同步完成：拉取 ${summary.handsMergedFromCloud} 手，上传 ${summary.handsUploaded} 手（共 ${summary.totalHands} 手牌局）。`
          : `Cloud synced: ${summary.handsMergedFromCloud} merged from cloud, ${summary.handsUploaded} uploaded (${summary.totalHands} total hands).`,
      });
    }
  };

  const handleClearCloudArchive = async () => {
    const ok = await cloud.clearCloudArchive();
    setConfirmClearCloud(false);
    if (ok) {
      setNotice({
        tone: 'ok',
        text: isZh
          ? '已清空云端牌局批次（本机牌局记录未受影响）。'
          : 'Cloud hand archive cleared (your local hands on this device were kept).',
      });
    }
  };

  const badge = (() => {
    if (cloud.status === 'syncing') {
      return {
        tone: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
        label: isZh ? '同步中…' : 'Syncing…',
      };
    }
    if (cloud.status === 'synced') {
      return {
        tone: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
        label: isZh ? '云同步已开启' : 'Synced',
      };
    }
    if (cloud.status === 'offline') {
      return {
        tone: 'bg-amber-400/15 border-amber-300/35 text-amber-200',
        label: isZh ? '离线 · 本机保存中' : 'Offline · Local safe',
      };
    }
    if (cloud.status === 'error') {
      return {
        tone: 'bg-rose-500/15 border-rose-400/35 text-rose-200',
        label: isZh ? '同步暂缓' : 'Sync paused',
      };
    }
    if (!cloud.isConfigured) {
      return {
        tone: 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200',
        label: isZh ? '免账号本机模式' : 'Local-first',
      };
    }
    return {
      tone: 'bg-white/8 border-white/15 text-[#C7D5E8]',
      label: isZh ? '可选 · 未开启' : 'Optional · Off',
    };
  })();

  return (
    <section
      data-testid="mygame-cloud-sync-panel"
      aria-labelledby="cloud-sync-heading"
      className="club-panel rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="cloud-sync-heading"
              className="text-base sm:text-lg font-bold text-white inline-flex items-center gap-2"
            >
              {cloud.status === 'offline' ? (
                <CloudOff className="w-4 h-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Cloud className="w-4 h-4 text-[#F2C45A]" aria-hidden="true" />
              )}
              <span>{isZh ? '跨设备云同步（可选）' : 'Cross-Device Cloud Sync (Optional)'}</span>
            </h2>
            <span
              data-testid="mygame-cloud-status-badge"
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.tone}`}
            >
              {badge.label}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#9BAEC8] max-w-[66ch]">
            {cloud.session
              ? isZh
                ? `已连接账号 ${cloud.session.email}。你的筹码、进度、定级赛与最多 5,000 手牌局会按批次无损合并同步。`
                : `Connected as ${cloud.session.email}. Your bankroll, puzzles, match history, and up to 5,000 hands merge safely across devices.`
              : isZh
                ? '默认完全免账号且仅保存在本机。开启可选云同步后，换手机或电脑可自动无缝接续你的筹码、战绩与牌局复盘。'
                : 'Local-first by default with no account required. Turn on optional cloud sync anytime to keep your bankroll, matches, and hand log in sync across devices.'}
          </p>
        </div>

        {!cloud.session && (
          <button
            type="button"
            data-testid="mygame-cloud-signin-btn"
            onClick={onOpenAccountDialog}
            className="min-h-[42px] px-4 rounded-xl bg-[#F2C45A] hover:bg-[#F7D177] text-[#111622] text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Cloud className="w-4 h-4" aria-hidden="true" />
            <span>
              {cloud.isConfigured
                ? isZh
                  ? '登录开启同步'
                  : 'Sign In to Sync'
                : isZh
                  ? '查看同步说明'
                  : 'Sync Info'}
            </span>
          </button>
        )}
      </div>

      {cloud.session ? (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#0D1625] border border-white/10 px-3.5 py-2.5">
              <p className="text-[#9BAEC8]">{isZh ? '上次同步' : 'Last Synced'}</p>
              <p className="font-bold text-white mt-0.5 tabular-nums">
                {formatSyncTime(cloud.lastSyncedAt, isZh)}
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1625] border border-white/10 px-3.5 py-2.5">
              <p className="text-[#9BAEC8]">{isZh ? '已归档牌局' : 'Synced Hand Archive'}</p>
              <p className="font-bold text-white mt-0.5 tabular-nums">
                {isZh
                  ? `${localHandsCount} 手（按月分批）`
                  : `${localHandsCount} hands (batched)`}
              </p>
            </div>
            <div className="rounded-xl bg-[#0D1625] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[#9BAEC8]">{isZh ? '自动同步' : 'Auto-Sync'}</p>
                <p className="font-bold text-white mt-0.5">
                  {cloud.autoSync
                    ? isZh
                      ? '已开启'
                      : 'Enabled'
                    : isZh
                      ? '仅手动'
                      : 'Manual only'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cloud.autoSync}
                aria-label={isZh ? '切换自动云同步' : 'Toggle automatic cloud sync'}
                onClick={() => cloud.setAutoSync(!cloud.autoSync)}
                className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
                  cloud.autoSync ? 'bg-[#F2C45A] justify-end' : 'bg-[#263650] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#0B111B] shadow-sm" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="mygame-cloud-sync-now"
              disabled={cloud.status === 'syncing' || cloud.status === 'offline'}
              onClick={() => void handleSyncNow()}
              className="min-h-[42px] px-4 rounded-xl bg-[#1B2B45] hover:bg-[#253A5C] disabled:opacity-50 border border-amber-300/35 text-sm font-bold text-amber-200 inline-flex items-center gap-2 cursor-pointer"
            >
              {cloud.status === 'syncing' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isZh ? '立即同步' : 'Sync Now'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAccountDialog}
              className="min-h-[42px] px-4 rounded-xl bg-[#142034] hover:bg-[#1E2F4A] border border-white/15 text-sm font-semibold text-[#DCE6F5] inline-flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>{isZh ? '管理账号' : 'Account'}</span>
            </button>

            <button
              type="button"
              data-testid="mygame-cloud-signout"
              onClick={() => void cloud.signOut()}
              className="min-h-[42px] px-4 rounded-xl bg-[#142034] hover:bg-[#1E2F4A] border border-white/15 text-sm font-semibold text-[#DCE6F5] inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#9BAEC8]" aria-hidden="true" />
              <span>{isZh ? '退出登录' : 'Sign Out'}</span>
            </button>

            {!confirmClearCloud ? (
              <button
                type="button"
                data-testid="mygame-cloud-clear-btn"
                onClick={() => setConfirmClearCloud(true)}
                className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-400/30 text-xs sm:text-sm font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer sm:ml-auto"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isZh ? '清空云端牌局' : 'Clear Cloud Hands'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 sm:ml-auto">
                <button
                  type="button"
                  data-testid="mygame-cloud-clear-confirm"
                  onClick={() => void handleClearCloudArchive()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs sm:text-sm font-bold text-white cursor-pointer"
                >
                  {isZh ? '确认清空云端' : 'Confirm Clear Cloud'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearCloud(false)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#162338] text-xs sm:text-sm font-semibold text-[#C7D5E8] cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#0D1625] border border-white/10 px-4 py-3 flex items-center gap-2.5 text-xs text-[#9BAEC8]">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span>
            {isZh
              ? '本机已保存的筹码、小谜题与历史牌局均不会丢失；你也可以直接展开下方「本地数据备份与迁移」导出 JSON 文件。'
              : 'Your chips, puzzles, and hand archive stay safe on this device. You can also export a JSON backup anytime right below.'}
          </span>
        </div>
      )}

      {(notice || cloud.errorMessage) && (
        <p
          role="status"
          aria-live="polite"
          data-testid="mygame-cloud-notice"
          className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
            notice?.tone === 'ok' && !cloud.errorMessage
              ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
          }`}
        >
          {cloud.errorMessage ?? notice?.text}
        </p>
      )}
    </section>
  );
}
