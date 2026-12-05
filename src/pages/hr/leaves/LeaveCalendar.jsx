import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { isHalfDayLeave } from '../../../utils/leaveDates';

const WEEKDAY_KEYS_MON_FIRST = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const MONTH_KEYS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

// Pill (bordered chip) classes for the calendar cells, keyed by the canonical
// leave status. Colors are aligned with LEAVE_STATUS_BADGE_COLOR (shared) —
// the Tailwind class strings live here because the shared map exposes Badge
// color names, not the bordered-pill class combination this calendar needs.
const STATUS_PILL = {
  approved: 'bg-green-100 text-green-800 border-green-200',
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  rejected: 'bg-red-100 text-red-800 border-red-200',
  cancelled: 'bg-slate-100 text-slate-700 border-slate-200',
};

const PERIOD_BUTTONS = [
  { id: 'month', labelKey: 'leave.periodMonth' },
  { id: 'week', labelKey: 'leave.periodWeek' },
  { id: 'day', labelKey: 'leave.periodDay' },
  { id: 'list', labelKey: 'leave.periodList' },
];

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function parseDate(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getMondayOfWeek(date) {
  const d = startOfDay(date);
  const day = d.getDay(); // 0 (Sun) - 6 (Sat)
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getMonthGridStart(date) {
  const firstOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
  return getMondayOfWeek(firstOfMonth);
}

function eventCoversDate(leave, date) {
  const start = parseDate(leave.start_date);
  if (!start) return false;
  const end = parseDate(leave.end_date) || start;
  const target = startOfDay(date);
  return target >= startOfDay(start) && target <= startOfDay(end);
}

function holidayCoversDate(holiday, date) {
  const start = parseDate(holiday.date);
  if (!start) return false;
  const end = parseDate(holiday.end_date) || start;
  const target = startOfDay(date);
  return target >= startOfDay(start) && target <= startOfDay(end);
}

// Local YYYY-MM-DD (toISOString would shift the day for anyone east of UTC).
function toYmd(date) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// How far ahead the List period looks from its anchor day.
const LIST_RANGE_DAYS = 90;

// Only pending + approved leave occupies the calendar; rejected/cancelled
// requests never render as time off.
const SHOWN_STATUSES = new Set(['pending', 'approved']);

function formatLongDate(date) {
  return date.toLocaleDateString(i18n.language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * `onRangeChange(from, to)` (YYYY-MM-DD) fires on mount and whenever the
 * visible range changes (navigation / period switch) so the page can fetch the
 * leave + holidays for exactly what's on screen.
 */
export default function LeaveCalendar({ leaves: rawLeaves = [], holidays = [], onEventClick, onRangeChange }) {
  const { t } = useTranslation('hrTime');
  const weekdayShort = (d) => new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(d);
  const monthShort = (d) => new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(d);
  const monthLong = (m) => t(`months.${MONTH_KEYS[m]}`);
  const durationLabel = (v) => t(`status.${({ full_day: 'fullDay', multiple: 'multipleDays', first_half: 'firstHalf', second_half: 'secondHalf', specific_days: 'specificDays' })[v] || v}`);
  const [period, setPeriod] = useState('month');
  const [anchorDate, setAnchorDate] = useState(() => startOfDay(new Date()));
  const today = startOfDay(new Date());
  const leaves = useMemo(() => rawLeaves.filter((l) => SHOWN_STATUSES.has(l.status)), [rawLeaves]);

  const navigate = (direction) => {
    const next = new Date(anchorDate);
    if (period === 'month') {
      next.setDate(1);
      next.setMonth(next.getMonth() + direction);
    } else if (period === 'week' || period === 'list') {
      next.setDate(next.getDate() + direction * 7);
    } else if (period === 'day') {
      next.setDate(next.getDate() + direction);
    }
    setAnchorDate(next);
  };

  const monthGridDays = useMemo(() => {
    const start = getMonthGridStart(anchorDate);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const start = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const upcomingLeaves = useMemo(() => {
    const enriched = leaves
      .map((l) => {
        const start = parseDate(l.start_date);
        return { ...l, __start: start, __end: parseDate(l.end_date) || start };
      })
      .filter((l) => l.__start)
      .sort((a, b) => a.__start - b.__start);
    return enriched;
  }, [leaves]);

  // The date range on screen for the current period.
  const visibleRange = useMemo(() => {
    let start;
    let end;
    if (period === 'month') {
      start = getMonthGridStart(anchorDate);
      end = addDays(start, 41);
    } else if (period === 'week') {
      start = getMondayOfWeek(anchorDate);
      end = addDays(start, 6);
    } else if (period === 'day') {
      start = startOfDay(anchorDate);
      end = start;
    } else {
      start = startOfDay(anchorDate);
      end = addDays(start, LIST_RANGE_DAYS - 1);
    }
    return { from: toYmd(start), to: toYmd(end) };
  }, [period, anchorDate]);

  const onRangeChangeRef = useRef(onRangeChange);
  useEffect(() => { onRangeChangeRef.current = onRangeChange; });
  useEffect(() => {
    onRangeChangeRef.current?.(visibleRange.from, visibleRange.to);
  }, [visibleRange.from, visibleRange.to]);

  const titleLabel = useMemo(() => {
    if (period === 'day') {
      return formatLongDate(anchorDate);
    }
    if (period === 'week') {
      const start = weekDays[0];
      const end = weekDays[6];
      const sm = monthShort(start);
      const em = monthShort(end);
      if (start.getFullYear() === end.getFullYear()) {
        return `${start.getDate()} ${sm} - ${end.getDate()} ${em} ${end.getFullYear()}`;
      }
      return `${start.getDate()} ${sm} ${start.getFullYear()} - ${end.getDate()} ${em} ${end.getFullYear()}`;
    }
    return `${monthLong(anchorDate.getMonth())} ${anchorDate.getFullYear()}`;
  }, [period, anchorDate, weekDays, t]);

  const dayHolidays = (date) => holidays.filter((h) => holidayCoversDate(h, date));

  const renderHolidayChip = (h, key) => (
    <div
      key={`h-${h.id}-${key}`}
      className="block w-full truncate rounded-md border border-pink-200 bg-pink-50 px-2 py-1 text-start text-[11px] font-medium text-pink-700"
      title={t('leave.calendarHoliday', { name: h.name })}
    >
      ★ {h.name}
    </div>
  );

  const renderEventPill = (leave, opts = {}) => {
    const cls = STATUS_PILL[leave.status] || STATUS_PILL.cancelled;
    const name = leave.employee?.name || '—';
    const type = leave.leave_type_name || leave.leave_type || '';
    const half = isHalfDayLeave(leave);
    const label = opts.compact ? name : `${name}${type ? ` · ${type}` : ''}`;
    const halfLabel = half ? ` · ${durationLabel(leave.duration_type)}` : '';
    return (
      <button
        key={`${leave.id}-${opts.k || ''}`}
        type="button"
        onClick={() => onEventClick?.(leave)}
        className={`block w-full truncate rounded-md border px-2 py-1 text-start text-[11px] font-medium transition-colors hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary-200 ${cls}`}
        title={`${name} · ${type || leave.status}${halfLabel}`}
      >
        {half ? <span className="me-1 font-semibold" aria-label={t('leave.calendarHalfDay')}>½</span> : null}
        {label}
      </button>
    );
  };

  const renderMonth = () => (
    <>
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
        {WEEKDAY_KEYS_MON_FIRST.map((k, i) => (
          <div
            key={k}
            className="border-e border-slate-200 px-3 py-2 text-center text-sm font-semibold text-slate-700 last:border-e-0"
          >
            {weekdayShort(monthGridDays[i])}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {monthGridDays.map((date) => {
          const isCurrentMonth = date.getMonth() === anchorDate.getMonth();
          const isToday = isSameDay(date, today);
          const dayEvents = leaves.filter((l) => eventCoversDate(l, date));
          return (
            <div
              key={date.toISOString()}
              className={`relative min-h-[7rem] border-b border-e border-slate-200 p-2 last:border-r-0 ${
                isCurrentMonth ? 'bg-white' : 'bg-slate-50/60'
              } ${isToday ? 'ring-1 ring-inset ring-primary-200' : ''}`}
            >
              <div className="flex justify-end">
                <span
                  className={`text-xs font-medium ${
                    isToday
                      ? 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary-600 text-white'
                      : isCurrentMonth
                      ? 'text-slate-700'
                      : 'text-slate-400'
                  }`}
                >
                  {date.getDate()}
                </span>
              </div>
              <div className="mt-1 space-y-1">
                {dayHolidays(date).map((h) => renderHolidayChip(h, date.toISOString()))}
                {dayEvents.slice(0, 3).map((l) => renderEventPill(l, { k: date.toISOString() }))}
                {dayEvents.length > 3 ? (
                  <div className="px-1 text-[11px] font-medium text-slate-400">
                    {t('leave.moreCount', { count: dayEvents.length - 3 })}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );

  const renderWeek = () => (
    <>
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
        {weekDays.map((d) => {
          const isToday = isSameDay(d, today);
          return (
            <div
              key={d.toISOString()}
              className="border-e border-slate-200 px-3 py-2 text-center text-sm font-semibold text-slate-700 last:border-e-0"
            >
              <div>{weekdayShort(d)}</div>
              <div className={`mt-0.5 text-base ${isToday ? 'text-primary-600' : 'text-slate-900'}`}>
                {d.getDate()} {monthShort(d)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-7">
        {weekDays.map((d) => {
          const dayEvents = leaves.filter((l) => eventCoversDate(l, d));
          const hol = dayHolidays(d);
          return (
            <div
              key={d.toISOString()}
              className="min-h-[18rem] border-b border-e border-slate-200 p-2 last:border-r-0"
            >
              <div className="space-y-1">
                {hol.map((h) => renderHolidayChip(h, `w-${d.toISOString()}`))}
                {dayEvents.length === 0 && hol.length === 0 ? (
                  <p className="text-[11px] text-slate-400">{t('leave.calendarNoLeaves')}</p>
                ) : (
                  dayEvents.map((l) => renderEventPill(l, { k: `w-${d.toISOString()}` }))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );

  const renderDay = () => {
    const dayEvents = leaves.filter((l) => eventCoversDate(l, anchorDate));
    const hol = dayHolidays(anchorDate);
    return (
      <div className="px-6 py-6">
        <h4 className="mb-4 text-base font-semibold text-slate-900">{formatLongDate(anchorDate)}</h4>
        {hol.length ? (
          <ul className="mb-2 space-y-2">
            {hol.map((h) => (
              <li key={`day-h-${h.id}`}>{renderHolidayChip(h, 'day')}</li>
            ))}
          </ul>
        ) : null}
        {dayEvents.length === 0 && hol.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-12 text-center text-sm text-slate-400">
            {t('leave.noLeavesScheduled')}
          </p>
        ) : (
          <ul className="space-y-2">
            {dayEvents.map((l) => (
              <li key={l.id}>{renderEventPill(l, { k: 'day' })}</li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const renderList = () => {
    // From the anchor day on, including leave that's already in progress.
    const from = startOfDay(anchorDate);
    const upcoming = upcomingLeaves.filter((l) => l.__end >= from);
    const heading = isSameDay(from, today)
      ? t('leave.calendarUpcoming')
      : t('leave.calendarLeavesFrom', { from: from.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' }), to: '' }).replace(/\s*→\s*$/, '');
    return (
      <div className="px-6 py-6">
        <h4 className="mb-4 text-base font-semibold text-slate-900">{heading}</h4>
        {upcoming.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-12 text-center text-sm text-slate-400">
            {t('leave.noUpcoming')}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {upcoming.map((l) => {
              const cls = STATUS_PILL[l.status] || STATUS_PILL.cancelled;
              const name = l.employee?.name || '—';
              const type = l.leave_type_name || l.leave_type || '';
              const start = parseDate(l.start_date);
              const end = parseDate(l.end_date) || start;
              const dateStr =
                (start && end && isSameDay(start, end)
                  ? start.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
                  : `${start?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' })} → ${end?.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })}`)
                + (isHalfDayLeave(l) ? t('leave.calendarHalfSuffix') : '');
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => onEventClick?.(l)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-start transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{name}</p>
                      <p className="truncate text-xs text-slate-500">{type}</p>
                    </div>
                    <span className="text-xs text-slate-500">{dateStr}</span>
                    <span className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium ${cls}`}>
                      {t(`status.${l.status}`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label={t('myTime.previous')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            aria-label={t('myTime.next')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(startOfDay(new Date()))}
            className="ms-1 inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200"
          >
            {t('myTime.today')}
          </button>
        </div>

        <div className="text-base font-semibold text-slate-900">{titleLabel}</div>

        <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
          {PERIOD_BUTTONS.map((btn, idx) => {
            const isActive = period === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPeriod(btn.id)}
                aria-pressed={isActive}
                className={`h-9 px-3 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-200 ${
                  idx === 0 ? '' : 'border-s border-slate-200'
                } ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {t(btn.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {period === 'month' ? renderMonth() : null}
      {period === 'week' ? renderWeek() : null}
      {period === 'day' ? renderDay() : null}
      {period === 'list' ? renderList() : null}
    </div>
  );
}
