import { useMemo, useState } from 'react';
import { BookOpenText, X } from 'lucide-react';
import { GLOSSARY_ENTRIES } from '../../content/glossary';
import type { CanonicalModuleId } from '../../content/types';
import { useLocale } from '../../i18n/LocaleContext';

interface LessonTermsBarProps {
  moduleId: CanonicalModuleId;
}

export function LessonTermsBar({ moduleId }: LessonTermsBarProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh-CN';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const terms = useMemo(
    () => GLOSSARY_ENTRIES.filter((entry) => entry.moduleIds.includes(moduleId)),
    [moduleId]
  );

  if (terms.length === 0) return null;

  const activeTerm = terms.find((t) => t.id === selectedId) ?? null;

  return (
    <div
      data-testid="lesson-terms-bar"
      className="rounded-xl bg-[#0A100E] border border-[#1C2A25] p-3 space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mr-1">
          <BookOpenText className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>{isZh ? '本课关键词（点击释义）：' : 'Key terms in this lesson:'}</span>
        </span>
        {terms.map((entry) => {
          const isSelected = activeTerm?.id === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              aria-expanded={isSelected}
              onClick={() => setSelectedId((prev) => (prev === entry.id ? null : entry.id))}
              className={`min-h-[30px] px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                  : 'bg-[#111B18] border-[#22352E] text-slate-200 hover:border-emerald-400/60 hover:text-white'
              }`}
            >
              {entry.term[locale]}
            </button>
          );
        })}
      </div>

      {activeTerm && (
        <div
          role="region"
          aria-label={activeTerm.term[locale]}
          className="rounded-lg bg-[#0E1714] border border-emerald-500/35 px-3 py-2.5 flex items-start justify-between gap-3"
        >
          <div className="space-y-1 text-xs leading-relaxed">
            <div className="font-semibold text-emerald-300">{activeTerm.term[locale]}</div>
            <p className="text-slate-200">{activeTerm.definition[locale]}</p>
            {activeTerm.example && (
              <p className="text-[11px] text-slate-400">{activeTerm.example[locale]}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            aria-label={isZh ? '收起词条释义' : 'Close term definition'}
            className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-md bg-[#141F1B] border border-[#243630] text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
