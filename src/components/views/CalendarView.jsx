import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { LABELS } from '../../constants/labels';
import LoadingState from '../ui/LoadingState';
import Select from '../ui/Select';

/* CalendarView — month grid shared by every records page.
   - Single-date placement: each item lands on `item[dateKey]`.
   - Range placement (optional `startKey` + `endKey`, used by Tasks): an item
     that runs Aug 24 → Sep 17 shows on every day in between, with a ▸ marker on
     its first day and a ⚑ on its last, so a task never "disappears" just
     because its due date is in another month.
   - The header says which field drives placement and how many items sit in
     other months, with a one-click jump to the nearest one, so an empty month
     is self-explanatory instead of looking broken. */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MAX_SPAN_DAYS = 366; // safety cap for a runaway start/end pair

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date, amount) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function addDays(date, amount) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function startOfWeek(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
}

function formatDayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Timezone-safe: an API value like '2026-09-17 23:59:00' (or a bare
// '2026-09-17') becomes local midnight of that calendar day, never shifted by
// the browser's UTC parsing of a non-ISO string.
function parseRecordDate(value) {
  if (!value) {
    return null;
  }
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [year, month, day] = str.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function formatHuman(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Per-item chip colours, keyed by the value returned from getItemColor(item)
// (uses the same colour vocabulary as the Badge component).
const CAL_ITEM_COLORS = {
  gray: { base: 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100', selected: 'border-slate-300 bg-slate-100 text-slate-800' },
  blue: { base: 'border-primary-100 bg-primary-50 text-primary-700 hover:bg-primary-100', selected: 'border-primary-300 bg-primary-100 text-primary-800' },
  yellow: { base: 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100', selected: 'border-amber-300 bg-amber-100 text-amber-800' },
  red: { base: 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100', selected: 'border-red-300 bg-red-100 text-red-800' },
  green: { base: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100', selected: 'border-emerald-300 bg-emerald-100 text-emerald-800' },
  orange: { base: 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100', selected: 'border-orange-300 bg-orange-100 text-orange-800' },
  navy: { base: 'border-primary-200 bg-primary-100 text-primary-800 hover:bg-primary-200', selected: 'border-primary-300 bg-primary-200 text-primary-900' },
};
const DEFAULT_CAL_ITEM_COLOR = CAL_ITEM_COLORS.blue;

export default function CalendarView({
  data = [],
  dateKey = 'created_at',
  startKey,
  endKey,
  dateFieldLabel,
  titleKey = 'title',
  showWeekends = true,
  itemsPerDay = 3,
  defaultPeriod = 'month',
  getItemColor,
  onItemClick,
  loading = false,
}) {
  const { t } = useTranslation('views');
  const today = new Date();
  const [currentDate, setCurrentDate] = useState(startOfMonth(today));
  const [selectedItemId, setSelectedItemId] = useState(null);
  const rangeMode = !!(startKey && endKey);

  // Every item with a usable date, normalised to a local-midnight start/end.
  const normalizedItems = useMemo(
    () =>
      data
        .map((item) => {
          let start;
          let end;
          if (rangeMode) {
            start = parseRecordDate(item[startKey]) || parseRecordDate(item[endKey]);
            end = parseRecordDate(item[endKey]) || start;
          } else {
            start = parseRecordDate(item[dateKey]);
            end = start;
          }
          if (start && end && end < start) end = start;
          return { ...item, __calendarDate: end || start, __start: start, __end: end };
        })
        .filter((item) => item.__start),
    [data, dateKey, startKey, endKey, rangeMode]
  );
  const undatedCount = data.length - normalizedItems.length;

  const selectableYears = useMemo(() => {
    const years = new Set([today.getFullYear(), currentDate.getFullYear()]);
    normalizedItems.forEach((item) => {
      years.add(item.__start.getFullYear());
      years.add(item.__end.getFullYear());
    });
    return Array.from(years).sort((left, right) => left - right);
  }, [currentDate, normalizedItems, today]);

  // Day key → [{ item, isStart, isEnd, single }]. A ranged item is placed on
  // every day it covers (capped), so it is visible in each month it touches.
  const itemsByDate = useMemo(() => {
    const grouped = {};
    normalizedItems.forEach((item) => {
      const span = Math.min(MAX_SPAN_DAYS, Math.max(0, Math.round((item.__end - item.__start) / 86400000)));
      for (let offset = 0; offset <= span; offset += 1) {
        const day = addDays(item.__start, offset);
        const key = formatDayKey(day);
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push({ item, isStart: offset === 0, isEnd: offset === span, single: span === 0 });
      }
    });
    return grouped;
  }, [normalizedItems]);

  const gridDays = useMemo(() => {
    const firstVisibleDate = startOfWeek(startOfMonth(currentDate));
    return Array.from({ length: 42 }, (_, index) => addDays(firstVisibleDate, index));
  }, [currentDate]);

  // Items that touch the visible month, and the nearest item outside it (the
  // next upcoming one, else the most recent past one) for the "Jump" affordance.
  const { visibleCount, nearestOutside } = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = addMonths(currentDate, 1);
    let visible = 0;
    let nextUp = null;
    let lastPast = null;
    normalizedItems.forEach((item) => {
      const touches = item.__start < monthEnd && item.__end >= monthStart;
      if (touches) { visible += 1; return; }
      if (item.__start >= monthEnd) {
        if (!nextUp || item.__start < nextUp.__start) nextUp = item;
      } else if (!lastPast || item.__end > lastPast.__end) {
        lastPast = item;
      }
    });
    return { visibleCount: visible, nearestOutside: nextUp || lastPast };
  }, [normalizedItems, currentDate]);
  const outsideCount = normalizedItems.length - visibleCount;

  if (loading) {
    return <LoadingState message={t('common:actions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }

  const placedByLabel = dateFieldLabel || dateKey;

  return (
    <div className="grid min-h-[42rem] gap-0">
      <section className="flex min-w-0 flex-col">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-2xl font-semibold text-slate-900">
              {MONTHS[currentDate.getMonth()]} {currentDate.getFullYear()}
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              <span>
                {rangeMode ? `Shown from start to ${String(placedByLabel).toLowerCase()}` : `Placed by ${placedByLabel}`}
                {' · '}
                {visibleCount} this month
                {outsideCount > 0 ? ` · ${outsideCount} in other months` : ''}
                {undatedCount > 0 ? ` · ${undatedCount} without a ${String(placedByLabel).toLowerCase()}` : ''}
              </span>
              {nearestOutside && visibleCount === 0 ? (
                <button
                  type="button"
                  onClick={() => setCurrentDate(startOfMonth(nearestOutside.__start))}
                  className="font-medium text-primary-600 hover:text-primary-700"
                >
                  Jump to {formatHuman(nearestOutside.__start)} →
                </button>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="w-36"
              value={currentDate.getMonth()}
              onChange={(event) =>
                setCurrentDate(new Date(currentDate.getFullYear(), Number(event.target.value), 1))
              }
              aria-label={t('views:calendar.selectMonth')}
              options={MONTHS.map((month, index) => ({ value: index, label: month }))}
            />

            <Select
              className="w-28"
              value={currentDate.getFullYear()}
              onChange={(event) =>
                setCurrentDate(new Date(Number(event.target.value), currentDate.getMonth(), 1))
              }
              aria-label={t('views:calendar.selectYear')}
              options={selectableYears.map((year) => ({ value: year, label: String(year) }))}
            />

            <button
              type="button"
              onClick={() => setCurrentDate(addMonths(currentDate, -1))}
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
            >
              <svg className="me-1 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>{t('views:calendar.prev')}</button>

            <button
              type="button"
              onClick={() => setCurrentDate(startOfMonth(today))}
              className="inline-flex h-10 items-center rounded-lg border border-primary-200 bg-primary-50 px-3 text-sm font-medium text-primary-700 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
            >{t('views:calendar.today')}</button>

            <button
              type="button"
              onClick={() => setCurrentDate(addMonths(currentDate, 1))}
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
            >{t('common:actions.next')}<svg className="ms-1 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        {visibleCount === 0 && normalizedItems.length > 0 ? (
          <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            Nothing lands in {MONTHS[currentDate.getMonth()]} {currentDate.getFullYear()}.
            {nearestOutside ? ` The nearest item is on ${formatHuman(nearestOutside.__start)}.` : ''}
          </div>
        ) : null}

        <div className={`grid ${showWeekends ? 'grid-cols-7' : 'grid-cols-5'} border-b border-slate-200 bg-slate-50`}>
          {DAYS.filter((_, idx) => showWeekends || (idx !== 0 && idx !== 6)).map((day) => (
            <div key={day} className="border-e border-slate-200 px-3 py-2 text-center text-xs font-semibold uppercase tracking-wide text-slate-500 last:border-r-0">
              {day}
            </div>
          ))}
        </div>

        <div className={`grid flex-1 ${showWeekends ? 'grid-cols-7' : 'grid-cols-5'}`}>
          {gridDays
            .filter((date) => showWeekends || (date.getDay() !== 0 && date.getDay() !== 6))
            .map((date) => {
            const dayKey = formatDayKey(date);
            const dayItems = itemsByDate[dayKey] || [];
            const isCurrentMonth = date.getMonth() === currentDate.getMonth();
            const isToday =
              date.getDate() === today.getDate() &&
              date.getMonth() === today.getMonth() &&
              date.getFullYear() === today.getFullYear();

            return (
              <div
                key={dayKey}
                className={`min-h-[7rem] border-b border-e border-slate-200 p-2 last:border-r-0 ${
                  isCurrentMonth ? 'bg-white' : 'bg-slate-50/70'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium ${
                    isToday ? 'bg-primary-600 text-white' : isCurrentMonth ? 'text-slate-700' : 'text-slate-400'
                  }`}>
                    {date.getDate()}
                  </span>
                  {dayItems.length > 0 ? (
                    <span className="text-[11px] font-medium text-slate-400">{dayItems.length}</span>
                  ) : null}
                </div>

                <div className="space-y-1">
                  {dayItems.slice(0, itemsPerDay).map(({ item, isStart, isEnd, single }) => {
                    const title = typeof titleKey === 'function' ? titleKey(item) : item[titleKey];
                    const isSelected = selectedItemId === item.id;
                    const palette = CAL_ITEM_COLORS[getItemColor?.(item)] || DEFAULT_CAL_ITEM_COLOR;
                    const middle = !single && !isStart && !isEnd;
                    const hint = single
                      ? title
                      : `${title} · ${formatHuman(item.__start)} → ${formatHuman(item.__end)}`;

                    return (
                      <button
                        key={`${item.id}-${dayKey}`}
                        type="button"
                        title={hint}
                        onClick={() => {
                          setSelectedItemId(item.id);
                          onItemClick?.(item);
                        }}
                        className={`flex w-full items-center gap-1 truncate rounded-md border px-2 py-1 text-start text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 ${
                          isSelected ? palette.selected : palette.base
                        } ${middle ? 'border-dashed opacity-75' : ''} ${!single && isStart && !isEnd ? 'rounded-r-sm' : ''} ${!single && isEnd && !isStart ? 'rounded-l-sm' : ''}`}
                      >
                        {!single && isStart ? <span aria-hidden="true" className="shrink-0">▸</span> : null}
                        <span className="truncate">{title}</span>
                        {!single && isEnd ? <span aria-hidden="true" className="ms-auto shrink-0">⚑</span> : null}
                      </button>
                    );
                  })}

                  {dayItems.length > itemsPerDay ? (
                    <div className="px-1 text-[11px] font-medium text-slate-400">+{dayItems.length - itemsPerDay} more</div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
