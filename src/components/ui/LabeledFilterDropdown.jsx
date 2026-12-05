import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from './FloatingPopover';

export default function LabeledFilterDropdown({
  icon,
  label,
  value,
  options,
  onChange,
  minWidth = 140,
  searchable = false,
  renderOption,
}) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const buttonRef = useRef(null);
  const searchInputRef = useRef(null);
  const selected = options.find((o) => String(o.value) === String(value));
  const displayValue = selected?.label ?? (options[0]?.label ?? '');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (searchable) {
      const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [open, searchable]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = !searchable || !normalizedQuery
    ? options
    : options.filter((o) => String(o.label ?? '').toLowerCase().includes(normalizedQuery));

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200"
        style={{ minWidth }}
      >
        {icon && <span className="text-slate-500">{icon}</span>}
        {label && <span className="text-slate-500">{label}</span>}
        <span className="font-medium text-slate-900 ms-auto truncate">{displayValue}</span>
        <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        matchTriggerWidth
        minWidth={220}
        zIndex={110}
        className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex flex-col">
          {searchable && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <svg
                  className="pointer-events-none absolute start-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('select.searchPlaceholder')}
                  className="w-full rounded-md border border-slate-200 bg-white py-1.5 ps-8 pe-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
              </div>
            </div>
          )}
          <ul className="max-h-72 overflow-auto py-1" role="listbox">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-400">{t('select.noResults')}</li>
            ) : filteredOptions.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <li key={`${opt.value}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => { onChange(opt.value); setOpen(false); }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-sm transition-colors text-slate-700 hover:bg-primary-50 hover:text-primary-700 ${isSelected ? 'font-semibold text-primary-700' : ''}`}
                  >
                    {renderOption ? renderOption(opt, isSelected) : <span className="truncate">{opt.label}</span>}
                    {isSelected && (
                      <svg className="h-4 w-4 shrink-0 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </FloatingPopover>
    </>
  );
}
