import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CloudSyncController } from '../../cloud/useCloudSync';
import { useLocale } from '../../i18n/LocaleContext';

export type AccountAuthTabMode = 'signin' | 'signup' | 'magic' | 'reset';

export interface AccountSyncDialogProps {
  open: boolean;
  cloud: CloudSyncController;
  initialTab?: AccountAuthTabMode;
  onClose: () => void;
  onOpenMyGame: () => void;
}

function formatSyncTimestamp(epochMs: number | null, isZh: boolean): string {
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

export function AccountSyncDialog({
  open,
  cloud,
  initialTab = 'signin',
  onClose,
  onOpenMyGame,
}: AccountSyncDialogProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  const [tab, setTab] = useState<AccountAuthTabMode>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setFeedback(null);
      setPassword('');
      setShowPassword(false);
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setTab(initialTab);
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [initialTab, open]);

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const el = dialogRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setSubmitting(true);
    setFeedback(null);

    try {
      const res =
        tab === 'signin'
          ? await cloud.signInWithPassword(trimmedEmail, password)
          : tab === 'signup'
            ? await cloud.signUpWithPassword(trimmedEmail, password)
            : tab === 'reset'
              ? await cloud.requestPasswordReset(trimmedEmail)
              : await cloud.sendMagicLink(trimmedEmail);

      if (!res.ok) {
        setFeedback({ tone: 'err', text: res.message });
        return;
      }

      if (res.notice === 'reset_sent') {
        setFeedback({
          tone: 'ok',
          text: isZh
            ? `已向 ${trimmedEmail} 发送密码重置链接，打开邮件中的链接即可设置新密码。`
            : `Password reset link sent to ${trimmedEmail}. Open the link in your inbox to choose a new password.`,
        });
        setPassword('');
      } else if (res.notice === 'check_email') {
        setFeedback({
          tone: 'ok',
          text: isZh
            ? `已向 ${trimmedEmail} 发送验证链接，点击邮件中的链接即可完成登录。`
            : `Check ${trimmedEmail} for your sign-in link to finish connecting this device.`,
        });
        setPassword('');
      } else {
        setFeedback({
          tone: 'ok',
          text: isZh
            ? '登录成功，已自动安全合并你的本机与云端进度！'
            : 'Signed in! Your local and cloud progress have been safely merged.',
        });
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    if (newPassword.length < 6) {
      setFeedback({
        tone: 'err',
        text: isZh
          ? '请输入至少 6 位的新密码。'
          : 'Please choose a new password with at least 6 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        tone: 'err',
        text: isZh ? '两次输入的新密码不一致，请检查后再试。' : 'Passwords do not match. Please try again.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await cloud.updatePassword(newPassword);
      if (!res.ok) {
        setFeedback({ tone: 'err', text: res.message });
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setFeedback({
        tone: 'ok',
        text: isZh
          ? '新密码已保存，你的云同步已恢复正常连接！'
          : 'Password updated! Your cloud sync is active and up to date.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSync = async () => {
    setFeedback(null);
    const summary = await cloud.syncNow();
    if (summary) {
      setFeedback({
        tone: 'ok',
        text: isZh
          ? `同步完成：合并云端 ${summary.handsMergedFromCloud} 手，上传 ${summary.handsUploaded} 手（共 ${summary.totalHands} 手）。`
          : `Synced: ${summary.handsMergedFromCloud} pulled from cloud, ${summary.handsUploaded} uploaded (${summary.totalHands} total hands).`,
      });
    }
  };

  const handleSignOut = async () => {
    await cloud.signOut();
    setFeedback({
      tone: 'ok',
      text: isZh
        ? '已退出云端账号。你的所有筹码与牌局记录仍完整保存在本机。'
        : 'Signed out. All chips, puzzles, and hands remain safely on this device.',
    });
  };

  const statusPill = (() => {
    if (cloud.status === 'syncing') {
      return {
        tone: 'bg-[#D9B36C]/15 border-[#D9B36C]/40 text-[#E7C787]',
        label: isZh ? '正在同步…' : 'Syncing…',
      };
    }
    if (cloud.status === 'synced') {
      return {
        tone: 'bg-[#0E4D3A]/45 border-[#2EB886]/45 text-emerald-200',
        label: isZh ? '已同步' : 'Synced',
      };
    }
    if (cloud.status === 'offline') {
      return {
        tone: 'bg-[#D9B36C]/16 border-[#D9B36C]/45 text-[#E7C787]',
        label: isZh ? '离线 · 本机保存中' : 'Offline · Saved locally',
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
        label: isZh ? '仅本机保存' : 'Local-first mode',
      };
    }
    return {
      tone: 'bg-[#1F1915] border-[#D9B36C]/22 text-[#DDD3C6]',
      label: isZh ? '未登录（本机保存）' : 'Not signed in',
    };
  })();

  return (
    <dialog
      ref={dialogRef}
      data-testid="account-sync-dialog"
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
      className="p-0 bg-transparent text-[#F5EFE6] w-[min(480px,calc(100vw-1.5rem))] rounded-2xl overflow-visible"
    >
      <div className="club-panel rounded-2xl border border-[#D9B36C]/30 overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#D9B36C]/20 flex items-center justify-between gap-3 bg-[#161210]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#D9B36C]/14 border border-[#D9B36C]/35 flex items-center justify-center shrink-0">
              {cloud.status === 'offline' ? (
                <CloudOff className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              ) : (
                <Cloud className="w-4 h-4 text-[#D9B36C]" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h1 id={titleId} className="font-display text-lg font-bold text-[#F5EFE6] leading-tight truncate">
                {isZh ? '可选跨设备云同步' : 'Optional Cloud Sync'}
              </h1>
              <span
                className={`inline-flex items-center gap-1 mt-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${statusPill.tone}`}
              >
                {statusPill.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="account-dialog-close"
            onClick={() => dialogRef.current?.close()}
            aria-label={isZh ? '关闭云同步弹窗' : 'Close cloud sync dialog'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/22 text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[calc(100dvh-7.5rem)] overflow-y-auto bg-[#110D0B]">
          {cloud.passwordRecoveryRequired && cloud.session ? (
            /* Password Recovery completion view */
            <div data-testid="auth-recovery-form" className="space-y-4">
              <div className="rounded-xl bg-[#D9B36C]/12 border border-[#D9B36C]/35 p-4 flex items-start gap-3">
                <KeyRound className="w-5 h-5 text-[#D9B36C] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-[#F5EFE6]">
                    {isZh ? '为你的账号设置新密码' : 'Choose a new password'}
                  </p>
                  <p className="text-xs text-[#DDD3C6] leading-relaxed break-words">
                    {isZh ? (
                      <>
                        已通过重置邮件验证账号{' '}
                        <span className="font-semibold text-[#F5EFE6] break-all">
                          {cloud.session.email}
                        </span>
                        。设置新密码后即可继续跨设备同步。
                      </>
                    ) : (
                      <>
                        Verified reset link for{' '}
                        <span className="font-semibold text-[#F5EFE6] break-all">
                          {cloud.session.email}
                        </span>
                        . Set a new password below to finish.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <form onSubmit={handleUpdatePassword} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="turnriver-recovery-password"
                    className="block text-xs font-bold text-[#DDD3C6]"
                  >
                    {isZh ? '新密码（至少 6 位）' : 'New password (6+ characters)'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="turnriver-recovery-password"
                      name="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      data-testid="auth-new-password-input"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      enterKeyHint="next"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={isZh ? '输入新密码' : 'Enter new password'}
                      className="w-full min-h-[44px] rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/24 focus:border-[#D9B36C] focus:outline-none pl-3.5 pr-12 text-sm text-[#F5EFE6] placeholder:text-[#8F8277]"
                    />
                    <button
                      type="button"
                      aria-pressed={showNewPassword}
                      aria-label={
                        showNewPassword
                          ? isZh
                            ? '隐藏新密码'
                            : 'Hide new password'
                          : isZh
                            ? '显示新密码'
                            : 'Show new password'
                      }
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="absolute right-1.5 min-h-[36px] min-w-[36px] rounded-lg text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="turnriver-recovery-confirm"
                    className="block text-xs font-bold text-[#DDD3C6]"
                  >
                    {isZh ? '确认新密码' : 'Confirm new password'}
                  </label>
                  <input
                    id="turnriver-recovery-confirm"
                    name="confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    data-testid="auth-confirm-password-input"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    enterKeyHint="done"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={isZh ? '再次输入新密码' : 'Re-enter new password'}
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/24 focus:border-[#D9B36C] focus:outline-none px-3.5 text-sm text-[#F5EFE6] placeholder:text-[#8F8277]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    data-testid="auth-update-password-btn"
                    disabled={submitting}
                    className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] disabled:opacity-55 text-[#14100C] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{isZh ? '保存新密码' : 'Update Password'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="auth-cancel-recovery-btn"
                    onClick={() => {
                      setFeedback(null);
                      cloud.cancelPasswordRecovery();
                    }}
                    className="min-h-[46px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/24 text-xs sm:text-sm font-semibold text-[#DDD3C6] transition-colors cursor-pointer"
                  >
                    {isZh ? '稍后设置' : 'Skip for now'}
                  </button>
                </div>
              </form>
            </div>
          ) : cloud.session ? (
            /* Signed-in view */
            <div className="space-y-4">
              <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/22 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#B8ABA0]">
                    {isZh ? '当前已登录账号' : 'Signed in as'}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{cloud.providerMode === 'mock' ? 'Preview Sync' : 'Supabase'}</span>
                  </span>
                </div>
                <p
                  data-testid="account-signed-in-email"
                  className="text-sm sm:text-base font-bold text-[#F5EFE6] break-all"
                >
                  {cloud.session.email}
                </p>
                <p className="font-mono text-xs text-[#B8ABA0] tabular-nums">
                  {isZh ? '上次同步：' : 'Last synced: '}
                  {formatSyncTimestamp(cloud.lastSyncedAt, isZh)}
                  {cloud.lastSummary
                    ? isZh
                      ? ` · 已同步 ${cloud.lastSummary.totalHands} 手牌局`
                      : ` · ${cloud.lastSummary.totalHands} hands synced`
                    : ''}
                </p>
              </div>

              {/* Auto-sync switch */}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#161210] border border-[#D9B36C]/20 px-4 py-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#F5EFE6]">
                    {isZh ? '对局时自动同步' : 'Auto-sync while playing'}
                  </p>
                  <p className="text-xs text-[#B8ABA0]">
                    {isZh
                      ? '后台自动合并筹码、谜题、定级赛与牌局记录。'
                      : 'Quietly merges bankroll, puzzles, matches, and hands in the background.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cloud.autoSync}
                  data-testid="account-autosync-toggle"
                  onClick={() => cloud.setAutoSync(!cloud.autoSync)}
                  aria-label={isZh ? '开关对局自动同步' : 'Toggle auto-sync while playing'}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
                    cloud.autoSync ? 'bg-[#D9B36C] justify-end' : 'bg-[#2C231D] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-[#0D0B0A] shadow-sm" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="account-sync-now-btn"
                  disabled={cloud.status === 'syncing' || cloud.status === 'offline'}
                  onClick={() => void handleManualSync()}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] disabled:opacity-50 disabled:cursor-not-allowed text-[#14100C] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                  data-testid="account-open-mygame-btn"
                  onClick={() => {
                    dialogRef.current?.close();
                    onOpenMyGame();
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/28 text-sm font-semibold text-[#F5EFE6] transition-colors cursor-pointer"
                >
                  {isZh ? '查看同步详情' : 'Sync Details'}
                </button>
              </div>

              <div className="pt-2 border-t border-[#D9B36C]/18 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#B8ABA0]">
                  {isZh
                    ? '退出后所有记录仍保留在本机。'
                    : 'Signing out keeps all data safely on this device.'}
                </p>
                <button
                  type="button"
                  data-testid="account-signout-btn"
                  onClick={() => void handleSignOut()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#D94254]/14 hover:bg-[#D94254]/24 border border-[#D94254]/40 text-xs sm:text-sm font-bold text-rose-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isZh ? '退出登录' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          ) : !cloud.isConfigured ? (
            /* Unconfigured local-first explanation + Local Backup shortcut */
            <div data-testid="account-local-only-info" className="space-y-4">
              <div className="rounded-xl bg-[#0E4D3A]/35 border border-[#2EB886]/45 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-100">
                    {isZh
                      ? '无需账号，所有记录已安全保存在本机'
                      : 'No account needed — everything is saved on this device'}
                  </p>
                  <p className="text-xs text-emerald-200/90 leading-relaxed">
                    {isZh
                      ? '你的免费筹码、引导进度、小谜题、定级赛与历史牌局都以本机优先方式存储，离线也能随时畅玩。'
                      : 'Your play chips, guided progress, puzzles, matches, and hand archive stay private in your browser and work offline.'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#161210] border border-[#D9B36C]/20 p-4 space-y-2">
                <p className="text-xs font-bold text-[#D9B36C]">
                  {isZh ? '需要更换设备？现在就能直接迁移' : 'Moving to another device right now?'}
                </p>
                <p className="text-xs text-[#DDD3C6] leading-relaxed">
                  {isZh
                    ? '在「我的战绩」中可一键导出 JSON 备份文件或复制 TR2 备份码，立即把筹码和牌局迁到新设备。'
                    : 'Use Local Backup & Transfer in My Game to export a JSON file or TR2 backup code in one click.'}
                </p>
                <p className="text-[11px] text-[#B8ABA0] leading-relaxed pt-1">
                  {isZh
                    ? '站长/自托管部署只需配置 VITE_SUPABASE_URL 与 VITE_SUPABASE_PUBLISHABLE_KEY 并执行 RLS 迁移脚本，即可开启自动云同步。'
                    : 'For hosted deployments, set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY with the included Supabase RLS migration to enable live cloud accounts.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/22 text-sm font-semibold text-[#DDD3C6] transition-colors cursor-pointer"
                >
                  {isZh ? '继续本地游玩' : 'Stay Local-Only'}
                </button>
                <button
                  type="button"
                  data-testid="account-go-backup-btn"
                  onClick={() => {
                    dialogRef.current?.close();
                    onOpenMyGame();
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] text-[#14100C] text-sm font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{isZh ? '前往本地备份' : 'Open Local Backup'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Signed-out & Configured Auth Form */
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-[#DDD3C6] leading-relaxed">
                {isZh
                  ? '登录后可跨手机与电脑同步筹码、谜题、定级赛与牌局复盘。本机现有进度会自动安全合并，不会被覆盖。'
                  : 'Sync your chips, puzzles, match ledger, and hand archive across devices. Existing local progress merges safely without overwriting.'}
              </p>

              {/* Auth Mode Tabs or Reset Header */}
              {tab === 'reset' ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#161210] border border-[#D9B36C]/22 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <KeyRound className="w-4 h-4 text-[#D9B36C] shrink-0" aria-hidden="true" />
                    <span className="text-xs sm:text-sm font-bold text-[#F5EFE6] truncate">
                      {isZh ? '重置登录密码' : 'Reset your password'}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="auth-back-signin-btn"
                    onClick={() => {
                      setTab('signin');
                      setFeedback(null);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#1F1915] hover:bg-[#2A221C] border border-[#D9B36C]/22 text-xs font-semibold text-[#DDD3C6] hover:text-[#F5EFE6] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isZh ? '返回登录' : 'Back to Sign In'}</span>
                  </button>
                </div>
              ) : (
                <div
                  role="tablist"
                  aria-label={isZh ? '登录方式' : 'Sign-in method'}
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/20"
                >
                  {(
                    [
                      { id: 'signin', en: 'Sign In', zh: '登录' },
                      { id: 'signup', en: 'Create Account', zh: '注册账号' },
                      { id: 'magic', en: 'Email Link', zh: '免密邮件' },
                    ] as const
                  ).map((item) => {
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`auth-tab-${item.id}`}
                        onClick={() => {
                          setTab(item.id);
                          setFeedback(null);
                        }}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#D9B36C] text-[#14100C]'
                            : 'text-[#B8ABA0] hover:text-[#F5EFE6]'
                        }`}
                      >
                        {isZh ? item.zh : item.en}
                      </button>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="turnriver-auth-email"
                    className="block text-xs font-bold text-[#DDD3C6]"
                  >
                    {isZh ? '电子邮箱' : 'Email address'}
                  </label>
                  <input
                    id="turnriver-auth-email"
                    name="email"
                    type="email"
                    data-testid="auth-email-input"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    enterKeyHint={tab === 'magic' || tab === 'reset' ? 'done' : 'next'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/24 focus:border-[#D9B36C] focus:outline-none px-3.5 text-sm text-[#F5EFE6] placeholder:text-[#8F8277]"
                  />
                </div>

                {(tab === 'signin' || tab === 'signup') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="turnriver-auth-password"
                        className="block text-xs font-bold text-[#DDD3C6]"
                      >
                        {isZh ? '密码（至少 6 位）' : 'Password (6+ characters)'}
                      </label>
                      {tab === 'signin' && (
                        <button
                          type="button"
                          data-testid="auth-forgot-password-btn"
                          onClick={() => {
                            setTab('reset');
                            setPassword('');
                            setFeedback(null);
                          }}
                          className="min-h-[28px] px-1.5 text-xs font-semibold text-[#D9B36C] hover:text-[#E7C787] underline-offset-2 hover:underline cursor-pointer"
                        >
                          {isZh ? '忘记密码？' : 'Forgot password?'}
                        </button>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <input
                        id="turnriver-auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        data-testid="auth-password-input"
                        autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                        minLength={6}
                        required
                        enterKeyHint="done"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isZh ? '输入密码' : 'Enter password'}
                        className="w-full min-h-[44px] rounded-xl bg-[#0D0B0A] border border-[#D9B36C]/24 focus:border-[#D9B36C] focus:outline-none pl-3.5 pr-12 text-sm text-[#F5EFE6] placeholder:text-[#8F8277]"
                      />
                      <button
                        type="button"
                        aria-pressed={showPassword}
                        aria-label={
                          showPassword
                            ? isZh
                              ? '隐藏密码'
                              : 'Hide password'
                            : isZh
                              ? '显示密码'
                              : 'Show password'
                        }
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 min-h-[36px] min-w-[36px] rounded-lg text-[#B8ABA0] hover:text-[#F5EFE6] inline-flex items-center justify-center cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="auth-submit-btn"
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl bg-[#D9B36C] hover:bg-[#E7C787] disabled:opacity-55 text-[#14100C] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : tab === 'magic' ? (
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  ) : tab === 'reset' ? (
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Cloud className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {tab === 'signin'
                      ? isZh
                        ? '登录并同步'
                        : 'Sign In & Sync'
                      : tab === 'signup'
                        ? isZh
                          ? '创建同步账号'
                          : 'Create Sync Account'
                        : tab === 'reset'
                          ? isZh
                            ? '发送密码重置邮件'
                            : 'Send Reset Link'
                          : isZh
                            ? '发送免密登录邮件'
                            : 'Send Sign-In Link'}
                  </span>
                </button>
              </form>

              <p className="text-[11px] text-[#B8ABA0] text-center">
                {isZh
                  ? '完全可选 · 你也可以随时继续免账号本机游玩。'
                  : '100% optional — keep playing locally anytime without an account.'}
              </p>
            </div>
          )}

          {/* Status / Error Feedback */}
          {(feedback || cloud.errorMessage) && (
            <p
              role="status"
              aria-live="polite"
              data-testid="account-sync-feedback"
              className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                feedback?.tone === 'ok' && !cloud.errorMessage
                  ? 'bg-[#0E4D3A]/40 border-[#2EB886]/45 text-emerald-200'
                  : 'bg-[#D94254]/16 border-[#D94254]/45 text-rose-200'
              }`}
            >
              {cloud.errorMessage ?? feedback?.text}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
