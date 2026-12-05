import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

/**
 * Reusable date-range picker — renders as a button that opens a popover with
 * From/To inputs, quick preset chips, a live "Selected range" readout, and
 * Apply / Clear actions. Meant to replace the inline dual-date-input controls
 * scattered across Dashboard, Leaves, Finance, etc. so every date window in
 * NexCRM uses the same interaction.
 *
 * Controlled props:
 *   value        — { from: 'YYYY-MM-DD'|'', to: 'YYYY-MM-DD'|'' }
 *   onChange     — called with a new {from,to} when the user clicks Apply
 *                  (or Clear, which emits {from:'', to:''})
 *   placeholder  — text shown when no range is selected (default 'Select date range')
 *   align        — 'left' | 'right' — popover alignment relative to the button
 *   presets      — override the default quick-range chips. Each: {id,label,days?,months?,years?}
 *   maxRangeDays — cap on the number of days between from/to. Default: unrestricted.
 *   disabled     — disables the button
 *   className    — extra classes on the trigger button
 *   buttonLabel  — override button content entirely (renders value readout if omitted)
 */

// Default preset chips: labels resolve through `common:dateRange.preset*`
// at access time so they follow the active language. Callers may still pass
// their own `presets` (their labels are used as-is).
const DEFAULT_PRESETS = [
  { id: '7d', days: 7, get label() { return i18n.t('common:dateRange.preset7d'); } },
  { id: '15d', days: 15, get label() { return i18n.t('common:dateRange.preset15d'); } },
  { id: '1m', months: 1, get label() { return i18n.t('common:dateRange.preset1m'); } },
  { id: '3m', months: 3, get label() { return i18n.t('common:dateRange.preset3m'); } },
  { id: '6m', months: 6, get label() { return i18n.t('common:dateRange.preset6m'); } },
  { id: '1y', years: 1, get label() { return i18n.t('common:dateRange.preset1y'); } },
];

function toIso(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseIso(str) {
  if (!str) return null;
  const [y, m, d] = str.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function diffInDaysInclusive(fromIso, toIso) {
  const a = parseIso(fromIso);
  const b = parseIso(toIso);
  if (!a || !b) return 0;
  const ms = b.getTime() - a.getTime();
  return Math.max(0, Math.round(ms / 86400000)) + 1;
}

function computePreset(preset) {
  const end = new Date();
  const start = new Date();
  if (preset.days) {
    start.setDate(start.getDate() - (preset.days - 1));
  } else if (preset.months) {
    start.setMonth(start.getMonth() - preset.months);
    start.setDate(start.getDate() + 1);
  } else if (preset.years) {
    start.setFullYear(start.getFullYear() - preset.years);
    start.setDate(start.getDate() + 1);
  } else if (preset.thisYear) {
    return { from: toIso(new Date(end.getFullYear(), 0, 1)), to: toIso(end) };
  }
  return { from: toIso(start), to: toIso(end) };
}

function formatDisplay(fromIso, toIso) {
  if (!fromIso && !toIso) return '';
  const opts = { year: 'numeric', month: 'short', day: 'numeric' };
  const from = parseIso(fromIso);
  const to = parseIso(toIso);
  const fromStr = from ? from.toLocaleDateString(undefined, opts) : '—';
  const toStr = to ? to.toLocaleDateString(undefined, opts) : '—';
  if (fromIso === toIso) return fromStr;
  return `${fromStr} → ${toStr}`;
}

function formatSelectedDuration(fromIso, toIso) {
  if (!fromIso || !toIso) return '—';
  const days = diffInDaysInclusive(fromIso, toIso);
  if (days < 31) return i18n.t('common:dateRange.durationDays', { count: days });
  if (days < 365) {
    const months = Math.round(days / 30);
    return i18n.t('common:dateRange.durationMonths', { count: months });
  }
  const years = (days / 365).toFixed(1).replace(/\.0$/, '');
  return i18n.t('common:dateRange.durationYears', { count: Number(years) });
}

export default function DateRangePicker({
  value,
  onChange,
  placeholder,
  align = 'right',
  presets = DEFAULT_PRESETS,
  maxRangeDays,
  disabled = false,
  className = '',
  buttonLabel,
}) {
  const { t } = useTranslation('common');
  placeholder = placeholder ?? t('dateRange.selectRange');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from: value?.from || '', to: value?.to || '' });
  const [error, setError] = useState(null);
  const rootRef = useRef(null);

  // Keep the draft in sync with the controlled value when it changes outside
  // of this component (e.g. a preset button in a parent resets the range).
  useEffect(() => {
    setDraft({ from: value?.from || '', to: value?.to || '' });
  }, [value?.from, value?.to]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return undefined;
    const handleClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const handleKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectedDuration = useMemo(
    () => formatSelectedDuration(draft.from, draft.to),
    [draft.from, draft.to],
  );

  const validate = useCallback((next) => {
    if (next.from && next.to && next.from > next.to) {
      return i18n.t('common:dateRange.fromAfterTo');
    }
    if (maxRangeDays && next.from && next.to) {
      const days = diffInDaysInclusive(next.from, next.to);
      if (days > maxRangeDays) {
        return i18n.t('common:dateRange.rangeTooLong', { count: maxRangeDays });
      }
    }
    return null;
  }, [maxRangeDays]);

  const handlePreset = (preset) => {
    const next = computePreset(preset);
    setDraft(next);
    setError(validate(next));
  };

  const handleApply = () => {
    const err = validate(draft);
    if (err) { setError(err); return; }
    setError(null);
    onChange?.({ from: draft.from || '', to: draft.to || '' });
    setOpen(false);
  };

  const handleClear = () => {
    const cleared = { from: '', to: '' };
    setDraft(cleared);
    setError(null);
    onChange?.(cleared);
    setOpen(false);
  };

  const display = value?.from || value?.to
    ? formatDisplay(value.from, value.to)
    : placeholder;

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-[2.75rem] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0 ${className}`}
        title={display}
      >
        <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span className={value?.from || value?.to ? 'text-slate-900' : 'text-slate-400'}>
          {buttonLabel ?? display}
        </span>
      </button>

      {open && (
        <div
          // Below sm the panel is centred on the trigger and capped to the
          // viewport width; z-[110] keeps it above modals (z-90) like Select's.
          className={`absolute left-1/2 z-[110] mt-2 max-h-[80dvh] w-[calc(100vw-1.5rem)] max-w-[22rem] -translate-x-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-lg sm:w-[22rem] sm:translate-x-0 ${
            align === 'right' ? 'sm:start-auto sm:end-0' : 'sm:start-0'
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900">{t('dateRange.customRange')}</h4>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={t('ui.close')}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('dateRange.from')}</label>
              <input
                type="date"
                value={draft.from}
                onChange={(e) => {
                  const next = { ...draft, from: e.target.value };
                  setDraft(next);
                  setError(validate(next));
                }}
                className="block h-11 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-base text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 md:h-9 md:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">{t('dateRange.to')}</label>
              <input
                type="date"
                value={draft.to}
                onChange={(e) => {
                  const next = { ...draft, to: e.target.value };
                  setDraft(next);
                  setError(validate(next));
                }}
                className="block h-11 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-base text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 md:h-9 md:text-sm"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePreset(preset)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-xs text-slate-500">{t('dateRange.selectedRange')}</span>
            <span className="text-sm font-semibold text-slate-900">{selectedDuration}</span>
          </div>

          {error && (
            <p className="mt-2 text-xs text-red-600">{error}</p>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handleApply}
              className="flex-1 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1"
            >
              {t('dateRange.applyRange')}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('dateRange.clear')}
            </button>
          </div>

        </div>
      )}
    </div>
  );
}
