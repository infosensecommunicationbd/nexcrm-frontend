import { useMemo, useRef, useState } from 'react';
import FloatingPopover from '../ui/FloatingPopover';
import Tooltip from '../ui/Tooltip';

import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

const PRESET_LABEL_KEYS = {
  today: 'duration.today',
  last_30_days: 'duration.last30Days',
  this_month: 'duration.thisMonth',
  last_month: 'duration.lastMonth',
  last_90_days: 'duration.last90Days',
  last_6_months: 'duration.last6Months',
  last_1_year: 'duration.last1Year',
  custom: 'duration.customRange',
};

const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'last_1_year', label: 'Last 1 Year' },
  { value: 'custom', label: 'Custom Range' },
];

function toIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDurationRange(value) {
  if (!value) return { from: '', to: '' };

  if (typeof value === 'string' && value.startsWith('custom:')) {
    const [, from = '', to = ''] = value.split(':');
    return { from, to };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(today);

  const start = new Date(today);
  switch (value) {
    case 'today':
      break;
    case 'last_30_days':
      start.setDate(start.getDate() - 29);
      break;
    case 'this_month':
      start.setDate(1);
      break;
    case 'last_month': {
      start.setMonth(start.getMonth() - 1, 1);
      end.setDate(0);
      break;
    }
    case 'last_90_days':
      start.setDate(start.getDate() - 89);
      break;
    case 'last_6_months':
      start.setMonth(start.getMonth() - 6);
      break;
    case 'last_1_year':
      start.setFullYear(start.getFullYear() - 1);
      break;
    default:
      return { from: '', to: '' };
  }

  return { from: toIso(start), to: toIso(end) };
}

function parseCustom(value) {
  if (typeof value === 'string' && value.startsWith('custom:')) {
    const [, from = '', to = ''] = value.split(':');
    return { from, to };
  }
  return { from: '', to: '' };
}

export default function DurationFilterDropdown({
  label,
  value = '',
  onChange,
}) {
  const { t } = useTranslation('records');
  const resolvedLabel = label ?? t('duration.duration');
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(() => parseCustom(value));
  const [customMode, setCustomMode] = useState(false);

  const isCustom = typeof value === 'string' && value.startsWith('custom:');
  const activePresetValue = isCustom || customMode ? 'custom' : value;

  const activeLabel = useMemo(() => {
    if (!value) return null;
    if (isCustom) {
      const { from, to } = parseCustom(value);
      if (from && to) return `${from} → ${to}`;
      return i18n.t('records:duration.customRange');
    }
    const preset = PRESETS.find((p) => p.value === value);
    return preset ? (PRESET_LABEL_KEYS[preset.value] ? i18n.t(`records:${PRESET_LABEL_KEYS[preset.value]}`) : preset.label) : null;
  }, [value, isCustom]);

  const hasActive = !!activeLabel;

  const handlePresetClick = (presetValue) => {
    if (presetValue === 'custom') {
      setCustom(parseCustom(value));
      setCustomMode(true);
      return;
    }
    setCustomMode(false);
    onChange?.(presetValue);
    setOpen(false);
  };

  const applyCustom = () => {
    if (!custom.from || !custom.to) return;
    onChange?.(`custom:${custom.from}:${custom.to}`);
    setCustomMode(false);
    setOpen(false);
  };

  const clear = () => {
    onChange?.('');
    setCustom({ from: '', to: '' });
    setCustomMode(false);
    setOpen(false);
  };

  return (
    <div className="inline-flex">
      <Tooltip
        title={t('quickFilters.filterBy', { label: resolvedLabel })}
        description={t('quickFilters.durationDesc', { label: String(resolvedLabel).toLowerCase() })}
        disabled={open}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((c) => !c)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
            hasActive
              ? 'border-primary-200 bg-primary-50 text-primary-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-700'
          }`}
        >
          <span className="truncate max-w-[14rem]">
            {hasActive ? `${resolvedLabel}: ${activeLabel}` : resolvedLabel}
          </span>
          <svg
            className={`h-3 w-3 transition-transform ${open ? 'rotate-180 text-primary-500' : 'text-slate-400'}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => { setOpen(false); setCustomMode(false); }}
        className="rounded-xl border border-slate-200 bg-white shadow-xl"
        minWidth={220}
        maxWidth={320}
        group="records-quick-filters"
      >
        <div className="py-1">
          {PRESETS.map((preset) => {
            const isActive = activePresetValue === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => handlePresetClick(preset.value)}
                className={`flex w-full items-center justify-between px-4 py-2 text-left text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{PRESET_LABEL_KEYS[preset.value] ? t(PRESET_LABEL_KEYS[preset.value]) : preset.label}</span>
              </button>
            );
          })}

          {activePresetValue === 'custom' ? (
            <div className="border-t border-slate-100 p-3 space-y-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">{t('duration.from')}</label>
                <input
                  type="date"
                  value={custom.from}
                  onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">{t('duration.to')}</label>
                <input
                  type="date"
                  value={custom.to}
                  onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={clear}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                >
                  {t('common:actions.clearAll')}
                </button>
                <button
                  type="button"
                  onClick={applyCustom}
                  disabled={!custom.from || !custom.to}
                  className="rounded-md bg-primary-600 px-3 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t('common:actions.apply')}
                </button>
              </div>
            </div>
          ) : null}

          {hasActive && activePresetValue !== 'custom' ? (
            <div className="border-t border-slate-100 p-2">
              <button
                type="button"
                onClick={clear}
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-start text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                {t('duration.clearSelection')}
              </button>
            </div>
          ) : null}
        </div>
      </FloatingPopover>
    </div>
  );
}
