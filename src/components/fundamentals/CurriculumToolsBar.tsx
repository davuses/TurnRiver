import { useState } from 'react';
import { BookMarked, Clock, Download, RotateCcw, Upload, X } from 'lucide-react';
import { GLOSSARY_ENTRIES } from '../../content/glossary';
import { REGISTRY_BY_ID } from '../../content/curriculumRegistry';
import type { CanonicalModuleId } from '../../content/types';
import { DEFAULT_REVIEW_SCHEDULER, type ReviewScheduleItem } from '../../learning';
import type { SchedulerMode } from '../../storage';
import { useLocale } from '../../i18n/LocaleContext';

interface CurriculumToolsBarProps {
  reviewQueue?: Record<string, ReviewScheduleItem>;
  schedulerMode?: SchedulerMode;
  onChangeSchedulerMode?: (mode: SchedulerMode) => void;
  onJumpToModule?: (moduleId: CanonicalModuleId) => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => void;
  onConfirmReset: (confirmed: boolean) => boolean;
}

export function CurriculumToolsBar({
  reviewQueue = {},
  schedulerMode = 'expanding',
  onChangeSchedulerMode,
  onJumpToModule,
  onExportJson,
  onImportJson,
  onConfirmReset,
}: CurriculumToolsBarProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';

  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [resetPending, setResetPending] = useState(false);
  const [importText, setImportText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const reviewItems = Object.values(reviewQueue).sort(
    (a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)
  );
  const dueCount = reviewItems.filter((item) => DEFAULT_REVIEW_SCHEDULER.isDue(item)).length;

  const handleDownloadJson = () => {
    const json = onExportJson();
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'turnriver-curriculum-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(isZh ? '已导出学习进度 JSON 文件。' : 'Exported curriculum progress JSON.');
    } catch {
      setImportText(json);
      setStatusMessage(
        isZh ? '已生成备份 JSON，可从下方复制。' : 'Backup JSON generated below for copy.'
      );
    }
  };

  const handleImportSubmit = () => {
    try {
      onImportJson(importText);
      setImportText('');
      setStatusMessage(isZh ? '已成功恢复学习进度！' : 'Curriculum progress restored!');
    } catch (err) {
      setStatusMessage(
        isZh
          ? `导入失败：${err instanceof Error ? err.message : 'JSON 格式无效'}`
          : `Import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`
      );
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setGlossaryOpen((v) => !v);
            setReviewOpen(false);
            setBackupOpen(false);
          }}
          aria-expanded={glossaryOpen}
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <BookMarked className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>{isZh ? '术语词典 (含进阶参考)' : 'Glossary & Reference'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setReviewOpen((v) => !v);
            setGlossaryOpen(false);
            setBackupOpen(false);
          }}
          aria-expanded={reviewOpen}
          data-testid="review-queue-toggle"
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          <span>
            {isZh
              ? `间隔复习队列 (${dueCount > 0 ? `${dueCount} 待复习` : reviewItems.length})`
              : `Review Queue (${dueCount > 0 ? `${dueCount} due` : reviewItems.length})`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setBackupOpen((v) => !v);
            setGlossaryOpen(false);
            setReviewOpen(false);
            setResetPending(false);
          }}
          aria-expanded={backupOpen}
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0E1513] border border-[#1F2D28] text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#E5B95C]" aria-hidden="true" />
          <span>{isZh ? '备份 / 导入 / 重置' : 'Export / Import / Reset'}</span>
        </button>
      </div>

      {/* Spaced Review Queue Drawer (REQ-PED-03 / UD-07) */}
      {reviewOpen && (
        <section
          aria-label={isZh ? '间隔复习队列' : 'Spaced Review Queue'}
          data-testid="review-queue-drawer"
          className="bg-[#0B1210] border border-[#22352E] rounded-xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {schedulerMode === 'fsrs_recall'
                  ? isZh
                    ? '间隔复习队列 (FSRS 仅限回忆项 · M4)'
                    : 'Spaced Review Queue (FSRS Recall-Only · M4)'
                  : isZh
                  ? '间隔复习队列 (Expanding Interval)'
                  : 'Spaced Review Queue (Expanding Interval)'}
              </h3>
              <p className="text-xs text-slate-400">
                {schedulerMode === 'fsrs_recall'
                  ? isZh
                    ? '仅对规则/数学回忆项启用 ts-fsrs（仅按客观对错评分）；策略迁移项仍保留固定扩展间隔，永不以作答速度扣分。'
                    : 'Uses ts-fsrs strictly for recall items (binary pass/fail only); transfer items stay on expanding intervals. Speed is never penalized.'
                  : isZh
                  ? '起始复习间隔 [1, 3, 7, 21] 天（未验证起始策略，答错重置为 1 天；不以作答速度扣分）。'
                  : 'Starting schedule [1, 3, 7, 21] days (resets to 1 day on lapse; never penalizes thinking speed).'}
              </p>
              {onChangeSchedulerMode && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeSchedulerMode('expanding')}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      schedulerMode === 'expanding'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[#121C19] border-[#243630] text-slate-300'
                    }`}
                  >
                    {isZh ? '默认扩展间隔 [1,3,7,21]d' : 'Expanding [1,3,7,21]d (Default)'}
                  </button>
                  <button
                    type="button"
                    data-testid="scheduler-fsrs-toggle"
                    onClick={() => onChangeSchedulerMode('fsrs_recall')}
                    className={`min-h-[32px] px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      schedulerMode === 'fsrs_recall'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#121C19] border-[#243630] text-slate-300'
                    }`}
                  >
                    {isZh ? 'FSRS 回忆调度器 (M4 选修)' : 'FSRS Recall-Only (M4 Optional)'}
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              aria-label={isZh ? '关闭复习队列' : 'Close review queue'}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#141F1B] border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {reviewItems.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              {isZh
                ? '暂无复习计划：完成任意模块的无提示测验题后，系统将自动安排 1/3/7/21 天间隔复习。'
                : 'No scheduled reviews yet — complete any unhinted assessment item to populate your 1/3/7/21-day queue.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
              {reviewItems.map((item) => {
                const modId = item.conceptId as CanonicalModuleId;
                const entry = REGISTRY_BY_ID[modId];
                const due = DEFAULT_REVIEW_SCHEDULER.isDue(item);
                return (
                  <div
                    key={item.conceptId}
                    className="bg-[#0E1714] border border-[#1E2E28] rounded-lg p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-white truncate">
                        <span className="text-emerald-400 mr-1.5">{item.conceptId}</span>
                        {entry ? entry.title[locale] : item.conceptId}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.reviewType === 'transfer'
                          ? isZh
                            ? '迁移推理'
                            : 'Transfer'
                          : isZh
                          ? '规则/数学回忆'
                          : 'Recall'}
                        {' · '}
                        {isZh ? `间隔 ${item.intervalDays} 天` : `${item.intervalDays}d interval`}
                        {' · '}
                        <span className={due ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                          {due
                            ? isZh
                              ? '已到期'
                              : 'Due now'
                            : item.dueAt.slice(0, 10)}
                        </span>
                      </div>
                    </div>
                    {onJumpToModule && entry?.shipped && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToModule(modId);
                          setReviewOpen(false);
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/50 text-emerald-200 text-xs font-medium shrink-0 cursor-pointer"
                      >
                        {isZh ? '去复习' : 'Review'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Glossary Drawer (REQ-PROD-04: core + non-censored reference terms) */}
      {glossaryOpen && (
        <section
          aria-label={isZh ? '术语词典' : 'Poker Glossary'}
          className="bg-[#0B1210] border border-[#22352E] rounded-xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {isZh ? '德州扑克术语词典' : 'Hold’em Glossary & Reference Inspector'}
              </h3>
              <p className="text-xs text-slate-400">
                {isZh
                  ? '包含阶段一至阶段三全部核心术语，以及自由查阅但不计入核心考核的进阶参考词条。'
                  : 'Includes all Milestone 1–3 core terms plus freely readable advanced reference entries.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGlossaryOpen(false)}
              aria-label={isZh ? '关闭词典' : 'Close glossary'}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#141F1B] border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
            {GLOSSARY_ENTRIES.map((entry) => (
              <div
                key={entry.id}
                className="bg-[#0E1714] border border-[#1E2E28] rounded-lg p-3 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-white">{entry.term[locale]}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      entry.category === 'core_m1'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : entry.category === 'core_m2'
                        ? 'bg-sky-500/15 text-sky-300'
                        : entry.category === 'core_m3'
                        ? 'bg-amber-500/15 text-amber-200'
                        : 'bg-slate-700/60 text-slate-300'
                    }`}
                  >
                    {entry.category !== 'reference_advanced'
                      ? entry.moduleIds.join(', ')
                      : isZh
                      ? '进阶参考'
                      : 'Reference'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{entry.definition[locale]}</p>
                {entry.caveat && (
                  <p className="text-[11px] text-amber-300/90 italic">{entry.caveat[locale]}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Backup / Import / Confirmation-Guarded Reset (TST-11) */}
      {backupOpen && (
        <section
          aria-label={isZh ? '本地进度备份与重置' : 'Local Progress Backup & Reset'}
          className="bg-[#0B1210] border border-[#22352E] rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              {isZh ? '本地数据管理（Schema v2）' : 'Local Progress Storage (Schema v2)'}
            </h3>
            <button
              type="button"
              onClick={() => setBackupOpen(false)}
              aria-label={isZh ? '关闭数据面板' : 'Close storage panel'}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#141F1B] border border-[#243630] text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/60 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '导出 JSON 备份' : 'Export JSON Backup'}</span>
            </button>

            {!resetPending ? (
              <button
                type="button"
                onClick={() => setResetPending(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-rose-500/10 border border-rose-400/50 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isZh ? '重置课程进度' : 'Reset Curriculum Progress'}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 bg-rose-500/10 border border-rose-400/60 rounded-lg px-3 py-1.5">
                <span className="text-xs text-rose-200">
                  {isZh ? '确认清空所有本地课程进度？' : 'Confirm wiping local curriculum progress?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmReset(true);
                    setResetPending(false);
                    setStatusMessage(isZh ? '已重置课程进度。' : 'Curriculum progress reset.');
                  }}
                  className="min-h-[36px] px-3 py-1 rounded bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {isZh ? '确认清空' : 'Confirm Reset'}
                </button>
                <button
                  type="button"
                  onClick={() => setResetPending(false)}
                  className="min-h-[36px] px-3 py-1 rounded bg-[#141E1B] text-slate-300 text-xs cursor-pointer"
                >
                  {isZh ? '取消' : 'Cancel'}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-[#1D2D27]">
            <label className="block text-xs text-slate-300">
              {isZh ? '粘贴 JSON 备份以恢复：' : 'Paste exported JSON to restore:'}
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={3}
                placeholder='{"format":"turnriver-curriculum-backup", ...}'
                className="mt-1 w-full rounded-lg bg-[#070B0A] border border-[#243630] p-2 text-xs text-slate-200 font-mono"
              />
            </label>
            <button
              type="button"
              onClick={handleImportSubmit}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#141E1B] border border-[#2A3E37] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZh ? '导入并恢复' : 'Import & Restore'}</span>
            </button>
          </div>

          {statusMessage && (
            <div role="status" aria-live="polite" className="text-xs text-emerald-300">
              {statusMessage}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
