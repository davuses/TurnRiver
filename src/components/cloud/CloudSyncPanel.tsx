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
        tone: 'bg-[#D9B36C]/15 border-[#D9B36C]/40 text-[#E7C787]',
        label: isZh ? '同步中…' : 'Syncing…',
      };
    }
    if (cloud.status === 'synced') {
      return {
        tone: 'bg-[#0E4D3A]/45 border-[#2EB886]/45 text-emerald-200',
        label: isZh ? '云同步已开启' : 'Synced',
      };
    }
    if (cloud.status === 'offline') {
      return {
        tone: 'bg-[#D9B36C]/16 border-[#D9B36C]/45 text-[#E7C787]',
        label: isZh ? '离线 · 本机保存中' : 'Offline · Local safe',
      };
    }
    if (cloud.status === 'error') {
      return {
        tone: 'bg-[#D94254]/18 border-[#D94254]/45 text-rose-200',
        label: isZh ? '同步暂缓' : 'Sync paused',
      };
    }
    if (!cloud.isConfigured) {
      return {
        tone: 'bg-[#0E4D3A]/40 border-[#2EB886]/40 text-emerald-200',
        label: isZh ? '免账号本机模式' : 'Local-first',
      };
    }
    return {
      tone: 'bg-[#1F1915] border-[#D9B36C]/22 text-[#DDD3C6]',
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
              className="font-display text-base sm:text-lg font-bold text-[#F5EFE6] inline-flex items-center gap-2"
            >
              {cloud.status === 'offline' ? (
                <CloudOff className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              ) : (
                <Cloud className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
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
          <p className="text-xs sm:text-sm text-[#B8ABA0] max-w-[66ch] leading-relaxed">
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
            className="min-h-[42px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-sm font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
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
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5">
              <p className="text-[#B8ABA0]">{isZh ? '上次同步' : 'Last Synced'}</p>
              <p className="font-mono font-bold text-[#F5EFE6] mt-0.5 tabular-nums">
                {formatSyncTime(cloud.lastSyncedAt, isZh)}
              </p>
            </div>
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5">
              <p className="text-[#B8ABA0]">{isZh ? '已归档牌局' : 'Synced Hand Archive'}</p>
              <p className="font-mono font-bold text-[#F5EFE6] mt-0.5 tabular-nums">
                {isZh
                  ? `${localHandsCount} 手（按月分批）`
                  : `${localHandsCount} hands (batched)`}
              </p>
            </div>
            <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[#B8ABA0]">{isZh ? '自动同步' : 'Auto-Sync'}</p>
                <p className="font-bold text-[#F5EFE6] mt-0.5">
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
                  cloud.autoSync ? 'bg-[#D9B36C] justify-end' : 'bg-[#2C231D] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#0D0B0A] shadow-sm" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="mygame-cloud-sync-now"
              disabled={cloud.status === 'syncing' || cloud.status === 'offline'}
              onClick={() => void handleSyncNow()}
              className="min-h-[42px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] disabled:opacity-50 border border-[#D9B36C]/40 hover:border-[#D9B36C]/70 text-sm font-bold text-[#E7C787] inline-flex items-center gap-2 transition-colors cursor-pointer"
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
              className="min-h-[42px] px-4 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-[#2EB886]" aria-hidden="true" />
              <span>{isZh ? '管理账号' : 'Account'}</span>
            </button>

            <button
              type="button"
              data-testid="mygame-cloud-signout"
              onClick={() => void cloud.signOut()}
              className="min-h-[42px] px-4 rounded-xl bg-[#161210] hover:bg-[#1F1915] border border-[#D9B36C]/22 text-sm font-semibold text-[#F5EFE6] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#B8ABA0]" aria-hidden="true" />
              <span>{isZh ? '退出登录' : 'Sign Out'}</span>
            </button>

            {!confirmClearCloud ? (
              <button
                type="button"
                data-testid="mygame-cloud-clear-btn"
                onClick={() => setConfirmClearCloud(true)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#D94254]/14 hover:bg-[#D94254]/24 border border-[#D94254]/40 text-xs sm:text-sm font-semibold text-rose-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer sm:ml-auto"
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
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#B82E40] hover:bg-[#C9374A] text-xs sm:text-sm font-bold text-[#F5EFE6] transition-colors cursor-pointer"
                >
                  {isZh ? '确认清空云端' : 'Confirm Clear Cloud'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearCloud(false)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/22 text-xs sm:text-sm font-semibold text-[#DDD3C6] transition-colors cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#110D0B] border border-[#D9B36C]/18 px-4 py-3 flex items-center gap-2.5 text-xs text-[#B8ABA0]">
          <ShieldCheck className="w-4 h-4 text-[#2EB886] shrink-0" aria-hidden="true" />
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
              ? 'bg-[#0E4D3A]/40 border-[#2EB886]/45 text-emerald-200'
              : 'bg-[#D94254]/16 border-[#D94254]/45 text-rose-200'
          }`}
        >
          {cloud.errorMessage ?? notice?.text}
        </p>
      )}
    </section>
  );
}
