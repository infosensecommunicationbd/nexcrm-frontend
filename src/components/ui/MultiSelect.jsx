import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from './FloatingPopover';

const SEARCH_THRESHOLD = 8;

/**
 * MultiSelect — a checkbox-list dropdown with optional search.
 * Props:
 *   label, id, options: [{value, label}], value: string[], onChange(nextArray), error, placeholder, searchable
 */
export default function MultiSelect({
  label,
  id,
  options = [],
  value = [],
  onChange,
  error,
  placeholder,
  className = '',
  required = false,
  searchable = 'auto',
  // Sit above modals (z-[90]); matches Select so dropdowns work inside dialogs.
  zIndex = 110,
}) {
  const { t } = useTranslation('common');
  const resolvedPlaceholder = placeholder ?? t('select.placeholder');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const buttonRef = useRef(null);
  const searchInputRef = useRef(null);

  const showSearch =
    searchable === true || (searchable === 'auto' && options.length >= SEARCH_THRESHOLD);

  const selectedSet = useMemo(() => new Set(value), [value]);

  const displayLabel = useMemo(() => {
    if (value.length === 0) return resolvedPlaceholder;
    const labels = options
      .filter((opt) => selectedSet.has(opt.value))
      .map((opt) => opt.label);
    return labels.join(', ');
  }, [options, selectedSet, value.length, resolvedPlaceholder]);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = useMemo(() => {
    if (!showSearch || !normalizedQuery) return options;
    return options.filter((o) =>
      String(o.label ?? '').toLowerCase().includes(normalizedQuery)
    );
  }, [options, normalizedQuery, showSearch]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (showSearch) {
      const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [open, showSearch]);

  const toggle = (val) => {
    if (selectedSet.has(val)) {
      onChange?.(value.filter((v) => v !== val));
    } else {
      onChange?.([...value, val]);
    }
  };

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
          {required && <span className="ms-0.5 text-red-500">*</span>}
        </label>
      )}
      <button
        ref={buttonRef}
        type="button"
        id={id}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-[2.75rem] w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-start text-base transition-colors focus:outline-none focus:ring-2 md:min-h-0 md:text-sm ${
          error
            ? 'border-red-500 focus:ring-red-500'
            : 'border-slate-200 focus:border-primary-500 focus:ring-primary-500'
        }`}
      >
        <span className={`truncate ${value.length === 0 ? 'text-slate-400' : 'text-slate-900'}`}>
          {displayLabel}
        </span>
        <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        matchTriggerWidth
        minWidth={180}
        zIndex={zIndex}
        className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex flex-col">
          {showSearch && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <svg
                  className="pointer-events-none absolute start-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-4.35-4.35M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z"
                  />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('select.searchPlaceholder')}
                  className="w-full rounded-md border border-slate-200 bg-white py-2.5 ps-8 pe-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 md:py-1.5 md:text-sm"
                />
              </div>
            </div>
          )}
          <ul className="max-h-60 overflow-auto py-1">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-400">
                {options.length === 0 ? t('select.noOptions') : t('select.noResults')}
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => toggle(opt.value)}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-base text-slate-700 hover:bg-primary-50 hover:text-primary-700 md:py-2 md:text-sm"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-300'
                        }`}
                      >
                        {checked && (
                          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        )}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </FloatingPopover>
    </div>
  );
}
