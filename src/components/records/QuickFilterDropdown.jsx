import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Checkbox from '../ui/Checkbox';
import FloatingPopover from '../ui/FloatingPopover';
import Tooltip from '../ui/Tooltip';

/**
 * QuickFilterDropdown — HubSpot-style multi-select filter dropdown.
 *
 * Always renders checkbox-based multi-select. To stay backwards-compatible with
 * existing list pages that hold filter state as strings, the `onChange` emission
 * mirrors the shape of the incoming `value`:
 *   - If `value` is an array, emits an array.
 *   - Otherwise emits a comma-joined string (empty string when nothing selected).
 */
export default function QuickFilterDropdown({
  label,
  options = [],
  value,
  onChange,
  buttonClassName = '',
  menuClassName = '',
  searchPlaceholder,
  compact = false,
  matchTriggerWidth = false,
  popoverGroup = 'records-quick-filters',
  tooltip,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setSearch('');
    }
  }, [open]);

  const isArrayMode = Array.isArray(value);

  const activeValues = useMemo(() => {
    if (Array.isArray(value)) {
      return value.filter((entry) => entry !== '' && entry != null);
    }
    if (typeof value === 'string' && value.length > 0) {
      return value.split(',').map((entry) => entry.trim()).filter(Boolean);
    }
    if (value != null && value !== '') {
      return [String(value)];
    }
    return [];
  }, [value]);

  const selectedCount = activeValues.length;
  const hasActive = selectedCount > 0;

  const filtered = useMemo(
    () => options.filter((option) => option.label.toLowerCase().includes(search.toLowerCase())),
    [options, search]
  );

  const emit = (nextArray) => {
    if (isArrayMode) {
      onChange?.(nextArray);
      return;
    }
    onChange?.(nextArray.length === 0 ? '' : nextArray.join(','));
  };

  const toggle = (optionValue) => {
    const stringValue = String(optionValue);
    const next = activeValues.includes(stringValue)
      ? activeValues.filter((entry) => entry !== stringValue)
      : [...activeValues, stringValue];
    emit(next);
  };

  const clearAll = () => {
    emit([]);
    setOpen(false);
  };

  const { t } = useTranslation('records');
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('common:table.searchPlaceholder');
  const fallbackTooltip = tooltip || {
    title: t('quickFilters.filterBy', { label }),
    description: t('quickFilters.filterByDesc', { label: String(label || '').toLowerCase() }),
  };

  const trigger = (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
          hasActive
            ? 'border-primary-200 bg-primary-50 text-primary-700'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-700'
        } ${compact ? 'px-2.5 py-1' : ''} ${buttonClassName}`}
      >
        <span className="truncate">{label}</span>
        {hasActive ? (
          <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white">
            {selectedCount}
          </span>
        ) : null}
        <svg
          className={`h-3 w-3 transition-transform ${open ? 'rotate-180 text-primary-500' : 'text-slate-400'}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
  );

  return (
    <div className="inline-flex">
      <Tooltip {...fallbackTooltip} disabled={open}>
        {trigger}
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        className={`rounded-xl border border-slate-200 bg-white shadow-xl ${menuClassName}`}
        matchTriggerWidth={matchTriggerWidth}
        minWidth={260}
        maxWidth={360}
        group={popoverGroup}
      >
        <div
          onKeyDown={(event) => {
            if (event.key === 'Enter' && filtered.length === 1) {
              event.preventDefault();
              toggle(filtered[0].value);
            }
          }}
        >
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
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
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={resolvedSearchPlaceholder}
                aria-label={resolvedSearchPlaceholder}
                className="w-full rounded-md border border-slate-200 py-1.5 pl-7 pr-2 text-xs focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                autoFocus
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {hasActive ? (
              <button
                type="button"
                onClick={clearAll}
                className="flex w-full items-center gap-1.5 px-3 py-1.5 text-start text-xs font-medium text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-100"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                {t('quickFilters.clearSelected', { count: selectedCount })}
              </button>
            ) : null}

            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">{t('quickFilters.noOptionsFound')}</p>
            ) : null}

            {filtered.map((option) => {
              if (option.value === '' || option.value == null) {
                return null;
              }

              const stringValue = String(option.value);
              const isChecked = activeValues.includes(stringValue);

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggle(option.value)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100 ${
                    isChecked ? 'bg-primary-50 text-primary-700' : 'text-slate-700'
                  }`}
                >
                  <Checkbox checked={isChecked} className="pointer-events-none" />
                  <span className="truncate">{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </FloatingPopover>
    </div>
  );
}
