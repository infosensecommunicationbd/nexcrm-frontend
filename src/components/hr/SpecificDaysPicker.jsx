import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../utils/formatters';

const WEEKDAY_KEYS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (year, month, day) => `${year}-${pad(month + 1)}-${pad(day)}`;
const todayKey = () => {
  const now = new Date();
  return dayKey(now.getFullYear(), now.getMonth(), now.getDate());
};

const Chevron = ({ d }) => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

/**
 * Pick any set of days on a month calendar — they don't need to be next to each
 * other (leave on the 19th and the 21st). `value` is an array of "YYYY-MM-DD".
 */
export default function SpecificDaysPicker({ label, value = [], onChange, error }) {
  const { t, i18n } = useTranslation('hr');
  const selected = useMemo(() => new Set(value), [value]);
  const sorted = useMemo(() => [...value].sort(), [value]);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = (sorted[0] || todayKey()).split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  const cells = useMemo(() => {
    const leading = new Date(cursor.year, cursor.month, 1).getDay();
    const days = new Date(cursor.year, cursor.month + 1, 0).getDate();
    return [...Array(leading).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  }, [cursor]);

  const today = todayKey();
  const monthLabel = new Date(cursor.year, cursor.month, 1)
    .toLocaleDateString(i18n.language || 'en-US', { month: 'long', year: 'numeric' });

  const move = (delta) => setCursor(({ year, month }) => {
    const next = new Date(year, month + delta, 1);
    return { year: next.getFullYear(), month: next.getMonth() };
  });
  const toggle = (key) => onChange(selected.has(key) ? value.filter((d) => d !== key) : [...value, key].sort());

  return (
    <div>
      {label ? <label className="mb-1 block text-sm font-medium text-slate-900">{label}</label> : null}
      <div className={`rounded-lg border p-3 ${error ? 'border-red-500' : 'border-slate-200'}`}>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label={t('daysPicker.previousMonth')} onClick={() => move(-1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
            <Chevron d="M15 19l-7-7 7-7" />
          </button>
          <span className="text-sm font-semibold text-slate-800">{monthLabel}</span>
          <button type="button" aria-label={t('daysPicker.nextMonth')} onClick={() => move(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
            <Chevron d="M9 5l7 7-7 7" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_KEYS.map((d) => (
            <div key={d} className="py-1 text-[11px] font-medium uppercase text-slate-400">{t(`daysPicker.weekdays.${d}`)}</div>
          ))}
          {cells.map((day, index) => {
            if (!day) return <div key={`blank-${index}`} />;
            const key = dayKey(cursor.year, cursor.month, day);
            const on = selected.has(key);
            const weekend = index % 7 === 0 || index % 7 === 6;
            let tone = weekend ? 'text-slate-400 hover:bg-slate-100' : 'text-slate-700 hover:bg-slate-100';
            if (on) tone = 'bg-primary-600 font-semibold text-white hover:bg-primary-700';
            return (
              <button
                key={key}
                type="button"
                aria-pressed={on}
                aria-label={formatDate(key)}
                onClick={() => toggle(key)}
                className={`h-9 rounded-md text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${tone} ${key === today && !on ? 'ring-1 ring-inset ring-primary-300' : ''}`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
      {sorted.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500">{t('daysPicker.selected', { count: sorted.length })}</span>
          {sorted.map((d) => (
            <span key={d} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
              {formatDate(d)}
              <button type="button" aria-label={t('daysPicker.removeDate', { date: formatDate(d) })} onClick={() => toggle(d)}
                className="leading-none text-primary-400 hover:text-primary-700">×</button>
            </span>
          ))}
          <button type="button" onClick={() => onChange([])} className="text-xs text-slate-500 hover:underline">{t('daysPicker.clear')}</button>
        </div>
      ) : (
        <p className="mt-1 text-xs text-slate-500">{t('daysPicker.hint')}</p>
      )}
      {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
