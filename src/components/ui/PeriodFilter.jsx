import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import DateRangePicker from './DateRangePicker';

/**
 * Inline period control: a segmented row of quick presets plus a "Custom"
 * date-range popover. Emits a normalized window `{ from, to, months, presetId }`
 * so analytics pages can drive both the date-bounded queries and the monthly
 * trend length from one control.
 *
 *   value    — { presetId } | { from, to } (custom)
 *   onChange — called with { from, to, months, presetId }
 */

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Labels resolve through i18n at access time so the chips follow language switches.
const presetLabel = (key) => i18n.t(`common:period.${key}`);
export const PERIOD_PRESETS = [
  { id: '7d', get label() { return presetLabel('preset7d'); }, days: 7, months: 3 },
  { id: '30d', get label() { return presetLabel('preset30d'); }, days: 30, months: 6 },
  { id: '90d', get label() { return presetLabel('preset90d'); }, days: 90, months: 6 },
  { id: 'ytd', get label() { return presetLabel('presetYtd'); }, ytd: true, months: 12 },
  { id: '12m', get label() { return presetLabel('preset12m'); }, days: 365, months: 12 },
];

export function resolvePeriod(presetId) {
  const preset = PERIOD_PRESETS.find((p) => p.id === presetId) || PERIOD_PRESETS[1];
  const to = new Date();
  let from = new Date();
  if (preset.ytd) {
    from = new Date(to.getFullYear(), 0, 1);
  } else {
    from.setDate(from.getDate() - (preset.days - 1));
  }
  return { from: iso(from), to: iso(to), months: preset.months, presetId: preset.id };
}

function monthsBetween(fromIso, toIso) {
  const [fy, fm] = fromIso.split('-').map(Number);
  const [ty, tm] = toIso.split('-').map(Number);
  const diff = (ty - fy) * 12 + (tm - fm) + 1;
  return Math.min(24, Math.max(1, diff));
}

export default function PeriodFilter({ value, onChange, className = '' }) {
  const { t } = useTranslation('common');
  const presetId = value?.presetId ?? null;
  const isCustom = !presetId && (value?.from || value?.to);

  const customRange = useMemo(
    () => ({ from: value?.from || '', to: value?.to || '' }),
    [value?.from, value?.to],
  );

  const pickPreset = (id) => onChange?.(resolvePeriod(id));

  const pickCustom = (range) => {
    if (!range.from && !range.to) {
      onChange?.(resolvePeriod('30d'));
      return;
    }
    const from = range.from || range.to;
    const to = range.to || range.from;
    onChange?.({ from, to, months: monthsBetween(from, to), presetId: null });
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
        {PERIOD_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => pickPreset(p.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              presetId === p.id ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <DateRangePicker
        value={customRange}
        onChange={pickCustom}
        placeholder={t('period.custom')}
        align="right"
        className={isCustom ? 'border-primary-300 bg-primary-50 text-primary-700' : ''}
      />
    </div>
  );
}
