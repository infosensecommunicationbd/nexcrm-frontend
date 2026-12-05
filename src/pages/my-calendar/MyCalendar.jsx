import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadingState, ErrorState, PageHeader, Badge, Button } from '../../components';
import { GanttView } from '../../components/views';
import Select from '../../components/ui/Select';
import Tooltip from '../../components/ui/Tooltip';
import Checkbox from '../../components/ui/Checkbox';
import FloatingPopover from '../../components/ui/FloatingPopover';
import myCalendarService from '../../services/myCalendarService';
import CalendarSettingsModal from './CalendarSettingsModal';
import useAuth from '../../hooks/useAuth';
import useIsMobile from '../../hooks/useIsMobile';
import Modal from '../../components/ui/Modal';
import QuickAddMenu from '../../components/quick-add/QuickAddMenu';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import { getErrorMessage } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import taskService from '../../services/taskService';
import projectService from '../../services/projectService';
import dealService from '../../services/dealService';
import meetingService from '../../services/meetingService';
import followUpService from '../../services/followUpService';
import eventService from '../../services/eventService';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

/* ==================================================================== */
/*  Type metadata — keep in sync with backend MyCalendarController::TYPES */
/* ==================================================================== */

const TYPE_META = {
  tasks:              { label: 'Tasks',              color: 'primary', dot: 'bg-primary-500' },
  time_logs:          { label: 'Time logs',          color: 'indigo',  dot: 'bg-indigo-500' },
  follow_ups:         { label: 'Follow-ups',         color: 'violet',  dot: 'bg-violet-500' },
  deals:              { label: 'Deals',              color: 'emerald', dot: 'bg-emerald-500' },
  projects:           { label: 'Projects',           color: 'primary', dot: 'bg-primary-500' },
  project_milestones: { label: 'Milestones',         color: 'primary', dot: 'bg-primary-500' },
  tickets:            { label: 'Support Tickets',    color: 'fuchsia', dot: 'bg-fuchsia-500' },
  invoices:           { label: 'Invoices',           color: 'amber',   dot: 'bg-amber-500' },
  sub_deals:          { label: 'Client POs',         color: 'orange',  dot: 'bg-orange-500' },
  vendor_costs:       { label: 'Vendor Costs',       color: 'rose',    dot: 'bg-rose-500' },
  leaves:             { label: 'Leaves',             color: 'teal',    dot: 'bg-teal-500' },
  shifts:             { label: 'Shifts',             color: 'primary', dot: 'bg-primary-500' },
  holidays:           { label: 'Holidays',           color: 'pink',    dot: 'bg-pink-500' },
  birthdays:          { label: 'Birthdays',          color: 'pink',    dot: 'bg-pink-400' },
  anniversaries:      { label: 'Anniversaries',      color: 'amber',   dot: 'bg-amber-400' },
  meetings:           { label: 'Meetings',           color: 'primary', dot: 'bg-primary-500' },
  announcements:      { label: 'Announcements',      color: 'yellow',  dot: 'bg-yellow-400' },
  events:             { label: 'Events',             color: 'lime',    dot: 'bg-lime-500' },
};

const ALL_TYPES = Object.keys(TYPE_META);

/**
 * Resolve the background-class for an event bar from its type, so the chip
 * color always matches the Legend dot (both use TYPE_META[type].dot).
 * Overdue items stay flagged by the ⚠ the backend prepends to the title.
 */
function eventBgClass(event) {
  const meta = TYPE_META[event?.type];
  return meta?.dot || 'bg-slate-400';
}

const typeFilterOptions = (t) => [
  { value: '', label: t('calendar.allTypes') },
  ...ALL_TYPES.map((ty) => ({ value: ty, label: typeLabel(t, ty) })),
];

/**
 * Which event types can be dragged on the Gantt, how, and how to persist the new
 * date(s) to that type's own endpoint. GanttView always returns { start_date,
 * due_date }; for `move` (single-date) types the two are equal, so we write the
 * single date. Types not listed stay locked — invoices / sub-deals / vendor-costs
 * / milestones are nested endpoints that need a parent id, and HR/system items
 * (holidays, leaves, shifts, birthdays, time logs, tickets…) shouldn't be dragged.
 */
const GANTT_RESCHEDULE = {
  tasks:      { mode: 'resize', save: (id, d) => taskService.update(id, { start_date: d.start_date, due_date: d.due_date }) },
  projects:   { mode: 'resize', save: (id, d) => projectService.update(id, { start_date: d.start_date, due_date: d.due_date }) },
  events:     { mode: 'resize', save: (id, d) => eventService.update(id, { start_date: d.start_date, end_date: d.due_date }) },
  deals:      { mode: 'move',   save: (id, d) => dealService.update(id, { expected_close_date: d.due_date }) },
  follow_ups: { mode: 'move',   save: (id, d) => followUpService.update(id, { due_date: d.due_date }) },
  meetings:   { mode: 'move',   save: (id, d) => meetingService.update(id, { meeting_date: d.due_date }) },
};

// The toolbar exposes two independent dropdowns: the date *range* (period) and
// the *display* mode. Range drives the data window + navigation; display drives
// how those events are rendered. They compose freely (e.g. List + Week, Gantt + Year).
const RANGE_MODES = ['day', 'week', 'month', 'year'];
const DISPLAY_MODES = ['calendar', 'list', 'gantt'];

// Month / weekday names come from Intl with the active locale (never
// hand-translated arrays), Monday-first to match the grid math below.
const monthName = (mi, style = 'long') =>
  new Intl.DateTimeFormat(i18n.language, { month: style }).format(new Date(2021, mi, 1));
const MONTH_NAMES = Array.from({ length: 12 }, (_, mi) => mi); // indices only; use monthName()
const weekdayLabel = (idx) =>
  new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(new Date(2024, 0, 1 + idx)); // 2024-01-01 is a Monday
const WEEKDAY_LABELS = Array.from({ length: 7 }, (_, i) => i); // indices only; use weekdayLabel()
const typeLabel = (t, type) => t(`calendar.types.${type}`, { defaultValue: TYPE_META[type]?.label || type });

/* ==================================================================== */
/*  Date helpers — vanilla JS, no library                                */
/* ==================================================================== */

function toIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/** Monday-first week index (0..6). */
function weekdayIndex(date) {
  return (date.getDay() + 6) % 7;
}

/** Monday of the week containing `date`. */
function startOfWeek(date) {
  const d = new Date(date);
  d.setDate(d.getDate() - weekdayIndex(d));
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function formatLongDate(iso) {
  return new Intl.DateTimeFormat(i18n.language, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }).format(parseIso(iso));
}

function formatShortDate(iso) {
  return new Intl.DateTimeFormat(i18n.language, { month: 'short', day: 'numeric' }).format(parseIso(iso));
}

function formatHour(h) {
  const d = new Date(2021, 0, 1, h);
  return new Intl.DateTimeFormat(i18n.language, { hour: 'numeric' }).format(d);
}

/** Grid of 42 cells (6 weeks) covering the given month, Monday-first. */
function buildMonthGrid(anchor) {
  const firstOfMonth = startOfMonth(anchor);
  const gridStart = addDays(firstOfMonth, -weekdayIndex(firstOfMonth));
  const cells = [];
  for (let i = 0; i < 42; i++) {
    cells.push(addDays(gridStart, i));
  }
  return cells;
}

/* Time-grid config used by Week and Day views. */
const HOUR_START = 6;                                       // 6 AM
const HOUR_END = 22;                                        // 10 PM
const HOUR_HEIGHT = 48;                                     // px per hour
const HOURS = Array.from(
  { length: HOUR_END - HOUR_START },
  (_, i) => HOUR_START + i,
);

/**
 * Pack events into non-overlapping lanes using a greedy algorithm.
 * Both Week and Day views use this for their all-day bar row.
 */
function packLanes(bars) {
  const lanes = [];
  for (const bar of bars) {
    const laneIdx = lanes.findIndex((lane) =>
      lane.every((other) => other.endCol < bar.startCol || other.startCol > bar.endCol)
    );
    if (laneIdx >= 0) {
      lanes[laneIdx].push(bar);
      bar.lane = laneIdx;
    } else {
      bar.lane = lanes.length;
      lanes.push([bar]);
    }
  }
  return lanes.length;
}

/* ==================================================================== */
/*  Top bar pieces                                                       */
/* ==================================================================== */

/**
 * Filter popover — a floating checklist of every event type. It reads and
 * writes the SAME per-type `visibility` state the Legend's eye toggles use, so
 * unchecking a type here strikes it out in the Legend (and vice-versa), and the
 * choice persists to calendar settings through the shared `onToggle`.
 * Checked = shown on the calendar; "Reset" turns every type back on.
 */
function TypeFilterPopover({ open, anchorRef, onClose, visibility = {}, onToggle, onReset, onClear }) {
  const { t: tr } = useTranslation('calendar');
  const hiddenCount = ALL_TYPES.filter((t) => visibility[t] === false).length;

  return (
    <FloatingPopover
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      placement="bottom-end"
      className="w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      group="calendar-toolbar"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {tr('calendar.filterTypes')}
        </span>
        <span className="text-[11px] text-slate-400">
          {tr('calendar.shownCount', { shown: ALL_TYPES.length - hiddenCount, total: ALL_TYPES.length })}
        </span>
      </div>
      <ul className="max-h-80 overflow-y-auto px-2 py-2 space-y-0.5" role="group" aria-label="Event types">
        {ALL_TYPES.map((t) => {
          const checked = visibility[t] !== false;
          const id = `calendar-filter-${t}`;
          return (
            <li key={t}>
              <label
                htmlFor={id}
                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                <Checkbox
                  id={id}
                  checked={checked}
                  onChange={() => onToggle?.(t)}
                  aria-label={checked ? tr('calendar.hideType', { label: typeLabel(tr, t) }) : tr('calendar.showType', { label: typeLabel(tr, t) })}
                />
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TYPE_META[t].dot} ${checked ? '' : 'opacity-40'}`} />
                <span className={`min-w-0 flex-1 truncate ${checked ? '' : 'text-slate-400'}`}>{typeLabel(tr, t)}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2">
        <span className="text-[11px] text-slate-400">
          {hiddenCount === 0 ? tr('calendar.allTypesShown') : hiddenCount === ALL_TYPES.length ? tr('calendar.allTypesHidden') : tr('calendar.hiddenCount', { count: hiddenCount })}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClear}
            disabled={hiddenCount === ALL_TYPES.length}
            title={tr('calendar.uncheckAll')}
          >
            {tr('calendar.clearLabel')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={onReset}
            disabled={hiddenCount === 0}
            title={tr('calendar.checkAll')}
          >
            {tr('common:actions.reset')}
          </Button>
        </div>
      </div>
    </FloatingPopover>
  );
}

function TypeLegendPanel({ onClose, visibility = {}, onToggle }) {
  const { t: tr } = useTranslation('calendar');
  // Hidden types are collapsed out of the legend by default; the header eye
  // reveals them so they can be turned back on.
  const [showHidden, setShowHidden] = useState(false);
  const rows = showHidden ? ALL_TYPES : ALL_TYPES.filter((t) => visibility[t] !== false);
  const hiddenCount = ALL_TYPES.filter((t) => visibility[t] === false).length;

  return (
    <aside className="w-full self-start rounded-xl border border-slate-300 bg-white lg:w-56 lg:shrink-0">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {tr('calendar.legend')}
        </span>
        <div className="flex items-center gap-1.5">
          <Tooltip
            title={showHidden ? tr('calendar.collapseHiddenTypes') : tr('calendar.showHiddenTypesTooltip')}
            description={showHidden ? tr('calendar.collapseHiddenDesc') : tr('calendar.showHiddenDesc')}
          >
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            className="relative text-slate-400 hover:text-slate-600"
            aria-label={showHidden ? tr('calendar.collapseHiddenTypes') : tr('calendar.showHiddenTypes')}
          >
            {showHidden ? (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
              </svg>
            )}
            {!showHidden && hiddenCount > 0 ? (
              <span className="absolute -right-1.5 -top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-slate-400 px-1 text-[9px] font-bold leading-none text-white">
                {hiddenCount}
              </span>
            ) : null}
          </button>
          </Tooltip>
          <Tooltip title={tr('calendar.hideLegendTooltip')} description={tr('calendar.hideLegendTooltipDesc')}>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
            aria-label={tr('calendar.hideLegend')}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          </Tooltip>
        </div>
      </div>
      <ul className="px-2 py-2 space-y-0.5">
        {rows.map((t) => {
          const hidden = visibility[t] === false;
          return (
            <li key={t} className="group flex items-center gap-2 rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-slate-50">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TYPE_META[t].dot} ${hidden ? 'opacity-40' : ''}`} />
              <span className={`min-w-0 flex-1 truncate ${hidden ? 'text-slate-400 line-through' : ''}`}>{typeLabel(tr, t)}</span>
              <Tooltip
                title={hidden ? tr('calendar.showOnCalendar') : tr('calendar.hideFromCalendar')}
                description={hidden ? tr('calendar.showTypeDesc', { label: typeLabel(tr, t) }) : tr('calendar.hideTypeDesc', { label: typeLabel(tr, t) })}
              >
              <button
                type="button"
                onClick={() => onToggle?.(t)}
                aria-label={hidden ? tr('calendar.showType', { label: typeLabel(tr, t) }) : tr('calendar.hideType', { label: typeLabel(tr, t) })}
                className={`shrink-0 text-slate-400 transition-opacity hover:text-slate-700 ${hidden ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
              >
                {hidden ? (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                  </svg>
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )}
              </button>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/* ==================================================================== */
/*  Month view — multi-day span support                                  */
/* ==================================================================== */

const MAX_EVENTS_PER_DAY = 3;

/**
 * Render events spanning multiple days as horizontal bars across a week row.
 * We pre-index events by week-row so a single multi-day event becomes one bar.
 * Keep it simple: each week is rendered independently.
 */
function MonthGrid({ anchor, events, onEventClick, onDayClick }) {
  const { t } = useTranslation('calendar');
  const cells = useMemo(() => buildMonthGrid(anchor), [anchor]);
  const activeMonth = anchor.getMonth();
  const today = new Date();
  // Below `md` a ~42px-wide cell can't show a text bar, so lanes shrink to
  // compact colour chips and the hover-only peek (dead on touch) is dropped
  // in favour of the tappable "+N more" day modal.
  const isMobile = useIsMobile();
  const laneHeight = isMobile ? 10 : 22;
  const barHeight = isMobile ? 8 : 18;
  const [hoverDay, setHoverDay] = useState(null); // peek popover for "+N more"
  const [modalDay, setModalDay] = useState(null); // detailed day events popup
  const eventsOnDay = (day) => {
    const iso = toIso(day);
    return events.filter((e) => e.start <= iso && e.end >= iso);
  };

  // Group events per week row (6 rows).
  const weekRows = useMemo(() => {
    const rows = [];
    for (let w = 0; w < 6; w++) {
      const days = cells.slice(w * 7, w * 7 + 7);
      const rowStart = days[0];
      const rowEnd = days[6];
      const rowStartIso = toIso(rowStart);
      const rowEndIso = toIso(rowEnd);

      // Events overlapping this week row.
      const overlapping = events
        .filter((e) => e.end >= rowStartIso && e.start <= rowEndIso)
        .map((e) => {
          const startDate = e.start < rowStartIso ? rowStart : parseIso(e.start);
          const endDate = e.end > rowEndIso ? rowEnd : parseIso(e.end);
          return {
            event: e,
            startCol: weekdayIndex(startDate),
            endCol: weekdayIndex(endDate),
            continuesLeft: e.start < rowStartIso,
            continuesRight: e.end > rowEndIso,
          };
        })
        // Longer bars first so the layout packer favours them on top rows.
        .sort((a, b) => (b.endCol - b.startCol) - (a.endCol - a.startCol));

      // Greedy lane-packing so overlapping bars stack vertically.
      const lanes = [];
      overlapping.forEach((bar) => {
        const laneIdx = lanes.findIndex((lane) => lane.every((other) => {
          return other.endCol < bar.startCol || other.startCol > bar.endCol;
        }));
        if (laneIdx >= 0) {
          lanes[laneIdx].push(bar);
          bar.lane = laneIdx;
        } else {
          bar.lane = lanes.length;
          lanes.push([bar]);
        }
      });

      rows.push({ days, bars: overlapping });
    }
    return rows;
  }, [cells, events]);

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b border-slate-300 bg-slate-100">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d} className="px-1 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600 border-e border-slate-200 last:border-e-0 sm:px-2 sm:py-2">
            {weekdayLabel(d)}
          </div>
        ))}
      </div>

      {/* Week rows */}
      <div className="flex flex-col">
        {weekRows.map((row, wIdx) => {
          const visibleBars = row.bars.filter((b) => b.lane < MAX_EVENTS_PER_DAY);
          const hiddenCountByCol = Array(7).fill(0);
          row.bars.forEach((b) => {
            if (b.lane >= MAX_EVENTS_PER_DAY) {
              for (let c = b.startCol; c <= b.endCol; c++) hiddenCountByCol[c]++;
            }
          });

          return (
            <div key={wIdx} className="relative grid min-h-[76px] grid-cols-7 border-b border-slate-300 last:border-b-0 md:min-h-[120px]">
              {row.days.map((day, dIdx) => {
                const isCurrentMonth = day.getMonth() === activeMonth;
                const isToday = sameDay(day, today);
                const hidden = hiddenCountByCol[dIdx];
                const dayEvents = eventsOnDay(day);
                return (
                  <div
                    key={dIdx}
                    onClick={() => onDayClick?.(day)}
                    title={t('calendar.quickAddTitle')}
                    className={`relative cursor-pointer border-r border-slate-300 last:border-r-0 px-1 pb-1 pt-1 transition-colors hover:bg-primary-50/40 sm:px-2 ${
                      isCurrentMonth ? 'bg-white' : 'bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-end">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday
                            ? 'bg-primary-600 text-white'
                            : isCurrentMonth
                              ? 'text-slate-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {day.getDate()}
                      </span>
                    </div>
                    {/* Lane rows — reserve space for bars */}
                    <div className="mt-1 md:mt-6" style={{ height: MAX_EVENTS_PER_DAY * laneHeight }} />
                    {hidden > 0 && (
                      <div
                        className="absolute bottom-1 start-1 end-1 sm:start-2 sm:end-2"
                        onMouseEnter={() => setHoverDay(day)}
                        onMouseLeave={() => setHoverDay(null)}
                      >
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setModalDay(day); }}
                          className="block w-full text-start text-[10px] font-semibold text-primary-600 hover:underline"
                        >
                          {t('calendar.more', { count: hidden })}
                        </button>
                        {!isMobile && hoverDay && sameDay(hoverDay, day) && dayEvents.length > 0 && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute bottom-full z-40 mb-1 max-h-64 w-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-xl ${dIdx >= 4 ? 'end-0' : 'start-0'}`}
                          >
                            <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {new Intl.DateTimeFormat(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' }).format(day)}
                            </p>
                            <ul className="space-y-0.5">
                              {dayEvents.map((e) => (
                                <li key={e.id} className="flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] text-slate-700">
                                  <span className={`h-2 w-2 shrink-0 rounded-full ${eventBgClass(e)}`} />
                                  <span className="shrink-0">{e.icon}</span>
                                  <span className="truncate">{e.title}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Absolute-positioned bars overlay */}
              {visibleBars.map((bar, bIdx) => {
                const leftPct = (bar.startCol / 7) * 100;
                const widthPct = ((bar.endCol - bar.startCol + 1) / 7) * 100;
                const top = 28 + bar.lane * laneHeight;
                const inset = isMobile ? 2 : 4;
                return (
                  <button
                    key={bIdx + '-' + bar.event.id}
                    type="button"
                    onClick={() => onEventClick(bar.event)}
                    title={bar.event.title}
                    className={`absolute truncate text-start font-medium text-white shadow-sm transition-shadow hover:shadow ${
                      isMobile ? 'rounded-full' : 'rounded-md px-2 text-[11px]'
                    } ${eventBgClass(bar.event)}`}
                    style={{
                      left: `calc(${leftPct}% + ${inset}px)`,
                      width: `calc(${widthPct}% - ${inset * 2}px)`,
                      top,
                      height: barHeight,
                      lineHeight: `${barHeight}px`,
                      borderTopLeftRadius: bar.continuesLeft ? 0 : undefined,
                      borderBottomLeftRadius: bar.continuesLeft ? 0 : undefined,
                      borderTopRightRadius: bar.continuesRight ? 0 : undefined,
                      borderBottomRightRadius: bar.continuesRight ? 0 : undefined,
                    }}
                  >
                    {isMobile ? null : (
                      <>
                        <span className="me-1">{bar.event.icon}</span>
                        {bar.event.title}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {modalDay && (
        <Modal
          isOpen
          onClose={() => setModalDay(null)}
          title={new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(modalDay)}
          size="md"
        >
          <ul className="space-y-2">
            {eventsOnDay(modalDay).map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => { setModalDay(null); onEventClick(e); }}
                  className="flex w-full items-start gap-3 rounded-lg border border-slate-200 px-3 py-2 text-start transition-colors hover:bg-slate-50"
                >
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${eventBgClass(e)}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <span className="shrink-0">{e.icon}</span>
                      <span className="truncate">{e.title}</span>
                    </span>
                    {e.description ? (
                      <span className="mt-0.5 block truncate text-xs text-slate-500">{e.description}</span>
                    ) : null}
                    <span className="mt-0.5 block text-[11px] font-medium text-slate-400">{typeLabel(t, e.type)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

/* ==================================================================== */
/*  Week view — 7-day time-slot grid with all-day bar row at top         */
/* ==================================================================== */

function WeekGrid({ anchor, events, onEventClick }) {
  const { t } = useTranslation('calendar');
  // The week grid needs a 60px time gutter plus 7 columns; below `md` that
  // leaves ~47px per day, so we present the single-day grid instead.
  const isMobile = useIsMobile();
  const weekStart = useMemo(() => startOfWeek(anchor), [anchor]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const weekStartIso = toIso(days[0]);
  const weekEndIso = toIso(days[6]);
  const today = new Date();

  /* Build all-day bars overlapping this week, greedily lane-packed. */
  const { allDayBars, laneCount } = useMemo(() => {
    const bars = events
      .filter((e) => e.all_day && e.end >= weekStartIso && e.start <= weekEndIso)
      .map((e) => {
        const startDate = e.start < weekStartIso ? days[0] : parseIso(e.start);
        const endDate = e.end > weekEndIso ? days[6] : parseIso(e.end);
        return {
          event: e,
          startCol: weekdayIndex(startDate),
          endCol: weekdayIndex(endDate),
          continuesLeft: e.start < weekStartIso,
          continuesRight: e.end > weekEndIso,
        };
      })
      .sort((a, b) => (b.endCol - b.startCol) - (a.endCol - a.startCol));

    const lanes = packLanes(bars);
    return { allDayBars: bars, laneCount: lanes };
  }, [events, days, weekStartIso, weekEndIso]);

  const allDayHeight = Math.max(laneCount, 1) * 22 + 12;

  if (isMobile) {
    return <DayGrid anchor={anchor} events={events} onEventClick={onEventClick} />;
  }

  /* Timed events would appear in the hour grid here. Today every source
     returns all-day only, so the hour grid is reserved for future sources
     (Google Calendar, meetings) without needing another refactor. */

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      {/* Day header row */}
      <div className="grid border-b border-slate-300 bg-slate-100" style={{ gridTemplateColumns: '60px repeat(7, minmax(0, 1fr))' }}>
        <div className="border-r border-slate-300" />
        {days.map((d, i) => {
          const isToday = sameDay(d, today);
          return (
            <div
              key={i}
              className={`border-r border-slate-300 last:border-r-0 py-2 text-center ${
                isToday ? 'bg-primary-50/60' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {weekdayLabel(i)}
              </p>
              <p
                className={`mx-auto mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                  isToday ? 'bg-primary-600 text-white' : 'text-slate-700'
                }`}
              >
                {d.getDate()}
              </p>
            </div>
          );
        })}
      </div>

      {/* All-day bar row */}
      <div
        className="relative grid border-b border-slate-300 bg-white"
        style={{
          gridTemplateColumns: '60px repeat(7, minmax(0, 1fr))',
          minHeight: allDayHeight,
        }}
      >
        <div className="border-e border-slate-300 px-2 pt-2 text-end text-[9px] font-semibold uppercase tracking-wide text-slate-500">
          {t('calendar.allDay')}
        </div>
        {days.map((_, i) => (
          <div key={i} className="border-r border-slate-300 last:border-r-0" />
        ))}
        {allDayBars.map((bar, bIdx) => {
          // The grid has a 60px time-label gutter on the left; the remaining
          // width is split into 7 day columns. Express bar position as a
          // unitless multiplier of (100% - 60px) so CSS calc stays valid.
          const startFrac = bar.startCol / 7;
          const widthFrac = (bar.endCol - bar.startCol + 1) / 7;
          const top = 6 + bar.lane * 22;
          return (
            <button
              key={bIdx + '-' + bar.event.id}
              type="button"
              onClick={() => onEventClick(bar.event)}
              title={bar.event.title}
              className={`absolute truncate rounded-md px-2 text-start text-[11px] font-medium text-white shadow-sm hover:shadow transition-shadow ${eventBgClass(bar.event)}`}
              style={{
                left: `calc(60px + ${startFrac} * (100% - 60px) + 4px)`,
                width: `calc(${widthFrac} * (100% - 60px) - 8px)`,
                top,
                height: 18,
                lineHeight: '18px',
                borderTopLeftRadius: bar.continuesLeft ? 0 : undefined,
                borderBottomLeftRadius: bar.continuesLeft ? 0 : undefined,
                borderTopRightRadius: bar.continuesRight ? 0 : undefined,
                borderBottomRightRadius: bar.continuesRight ? 0 : undefined,
              }}
            >
              <span className="me-1">{bar.event.icon}</span>
              {bar.event.title}
            </button>
          );
        })}
      </div>

      {/* Hour grid — scrollable */}
      <div className="overflow-y-auto" style={{ maxHeight: '60vh' }}>
        <div
          className="grid"
          style={{ gridTemplateColumns: '60px repeat(7, minmax(0, 1fr))' }}
        >
          {/* Time labels column */}
          <div className="border-r border-slate-300">
            {HOURS.map((h) => (
              <div
                key={h}
                className="border-b border-slate-200 pr-2 pt-1 text-right text-[10px] font-medium text-slate-500"
                style={{ height: HOUR_HEIGHT }}
              >
                {formatHour(h)}
              </div>
            ))}
          </div>
          {/* Day columns */}
          {days.map((d, i) => {
            const isToday = sameDay(d, today);
            return (
              <div
                key={i}
                className={`border-r border-slate-300 last:border-r-0 ${isToday ? 'bg-primary-50/30' : ''}`}
              >
                {HOURS.map((h) => (
                  <div
                    key={h}
                    className="border-b border-slate-200"
                    style={{ height: HOUR_HEIGHT }}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================================================================== */
/*  Day view — single-column time-slot grid                              */
/* ==================================================================== */

function DayGrid({ anchor, events, onEventClick }) {
  const { t } = useTranslation('calendar');
  const dayIso = toIso(anchor);
  const today = new Date();
  const isToday = sameDay(anchor, today);

  const dayEvents = useMemo(
    () => events.filter((e) => e.start <= dayIso && e.end >= dayIso),
    [events, dayIso]
  );
  const allDayEvents = dayEvents.filter((e) => e.all_day);

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      {/* Day header */}
      <div className="flex items-center gap-4 border-b border-slate-300 bg-slate-100 px-5 py-4">
        <div
          className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-bold ${
            isToday ? 'bg-primary-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          {anchor.getDate()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(anchor)}
          </p>
          <p className="text-xs text-slate-500">
            {t('calendar.eventCount', { count: dayEvents.length })}
            {isToday ? t('calendar.todaySuffix') : ''}
          </p>
        </div>
      </div>

      {/* All-day stack */}
      {allDayEvents.length > 0 && (
        <div className="border-b border-slate-300 bg-white px-5 py-4">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {t('calendar.allDayWithCount', { count: allDayEvents.length })}
          </p>
          <div className="space-y-1.5">
            {allDayEvents.map((e) => {
              const meta = TYPE_META[e.type] || { dot: 'bg-slate-400' };
              const spans = e.end !== e.start;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onEventClick(e)}
                  className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm text-white shadow-sm transition-all hover:shadow ${eventBgClass(e)}`}
                >
                  <span className="text-base leading-none">{e.icon}</span>
                  <span className="flex-1 truncate font-medium">{e.title}</span>
                  <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                    {typeLabel(t, e.type)}
                  </span>
                  {spans && (
                    <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                      {formatShortDate(e.start)} → {formatShortDate(e.end)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Hour grid */}
      <div className="overflow-y-auto" style={{ maxHeight: '60vh' }}>
        <div className="grid" style={{ gridTemplateColumns: '60px 1fr' }}>
          <div className="border-r border-slate-300">
            {HOURS.map((h) => (
              <div
                key={h}
                className="border-b border-slate-200 pr-2 pt-1 text-right text-[10px] font-medium text-slate-500"
                style={{ height: HOUR_HEIGHT }}
              >
                {formatHour(h)}
              </div>
            ))}
          </div>
          <div className={isToday ? 'bg-primary-50/20' : ''}>
            {HOURS.map((h) => (
              <div
                key={h}
                className="border-b border-slate-200"
                style={{ height: HOUR_HEIGHT }}
              />
            ))}
          </div>
        </div>
      </div>

      {allDayEvents.length === 0 && dayEvents.length === 0 && (
        <div className="border-t border-slate-300 px-6 py-8 text-center">
          <p className="text-sm font-medium text-slate-500">{t('calendar.noEventsDay')}</p>
        </div>
      )}
    </div>
  );
}

/* ==================================================================== */
/*  Year view — 12 mini-months; days with events get a dot. Click a day   */
/*  to drill into it, or a month name to open that month.                  */
/* ==================================================================== */

function YearGrid({ anchor, events, onPickDay, onPickMonth }) {
  const { t } = useTranslation('calendar');
  const year = anchor.getFullYear();
  const today = new Date();

  // Index events by ISO day across the year (a multi-day event marks each day it covers).
  const byDay = useMemo(() => {
    const map = new Map();
    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year, 11, 31);
    for (const e of events) {
      const start = parseIso(e.start);
      const end = parseIso(e.end || e.start);
      if (end < yearStart || start > yearEnd) continue;
      let cur = start < yearStart ? new Date(yearStart) : new Date(start);
      const last = end > yearEnd ? new Date(yearEnd) : new Date(end);
      while (cur <= last) {
        const iso = toIso(cur);
        if (!map.has(iso)) map.set(iso, []);
        map.get(iso).push(e);
        cur = addDays(cur, 1);
      }
    }
    return map;
  }, [events, year]);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MONTH_NAMES.map((mi) => {
        const cells = buildMonthGrid(new Date(year, mi, 1));
        return (
          <div key={mi} className="rounded-xl border border-slate-200 bg-white p-3">
            <button
              type="button"
              onClick={() => onPickMonth(mi)}
              className="mb-2 w-full text-start text-sm font-semibold text-slate-800 transition-colors hover:text-primary-700"
            >
              {monthName(mi)}
            </button>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {WEEKDAY_LABELS.map((w, i) => (
                <div key={i} className="text-[9px] font-semibold uppercase text-slate-400">{weekdayLabel(w).charAt(0)}</div>
              ))}
              {cells.map((day, di) => {
                const inMonth = day.getMonth() === mi;
                const iso = toIso(day);
                const has = inMonth && byDay.has(iso);
                const isToday = sameDay(day, today);
                return (
                  <button
                    key={di}
                    type="button"
                    disabled={!inMonth || !has}
                    onClick={() => has && onPickDay(day)}
                    title={has ? t('calendar.eventsTitle', { count: byDay.get(iso).length }) : undefined}
                    className={`relative flex h-6 items-center justify-center rounded text-[10px] ${
                      !inMonth
                        ? 'text-transparent'
                        : isToday
                          ? 'bg-primary-600 font-bold text-white'
                          : has
                            ? 'font-semibold text-slate-800 hover:bg-primary-50'
                            : 'cursor-default text-slate-400'
                    }`}
                  >
                    {day.getDate()}
                    {has && !isToday ? (
                      <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-primary-500" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ==================================================================== */
/*  List view                                                            */
/* ==================================================================== */

function ListView({ events, onEventClick }) {
  const { t } = useTranslation('calendar');
  const groups = useMemo(() => {
    const map = new Map();
    for (const e of events) {
      if (!map.has(e.start)) map.set(e.start, []);
      map.get(e.start).push(e);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [events]);

  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-700">{t('calendar.listEmptyTitle')}</p>
        <p className="mt-1 text-xs text-slate-500">{t('calendar.listEmptyMessage')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {groups.map(([date, items]) => (
        <div key={date} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 bg-slate-50">
            <p className="text-sm font-semibold text-slate-900">{formatLongDate(date)}</p>
            <p className="text-[11px] font-medium text-slate-500">{t('calendar.eventCount', { count: items.length })}</p>
          </div>
          <ul className="divide-y divide-slate-100">
            {items.map((e) => {
              const meta = TYPE_META[e.type] || {};
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onEventClick(e)}
                    className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-slate-50"
                  >
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot || 'bg-slate-400'}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        <span className="me-1">{e.icon}</span>
                        {e.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{typeLabel(t, e.type)}{e.description ? ` · ${e.description}` : ''}</p>
                    </div>
                    {e.end && e.end !== e.start && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {t('calendar.until', { date: formatShortDate(e.end) })}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ==================================================================== */
/*  Detail popup                                                         */
/* ==================================================================== */

/** Soft badge colors for common status / priority detail values. */
function detailValueColor(label, value) {
  const l = String(label || '').toLowerCase();
  const v = String(value || '').toLowerCase();
  if (l.includes('status') || l.includes('stage')) {
    if (/(complete|done|won|paid|approved|resolved|closed)/.test(v)) return 'green';
    if (/(progress|open|active|sent|pending|scheduled)/.test(v)) return 'blue';
    if (/(risk|overdue|urgent|high|critical)/.test(v)) return 'red';
    if (/(not started|draft|cancelled|lost)/.test(v)) return 'gray';
    if (/(medium|waiting)/.test(v)) return 'yellow';
    return 'blue';
  }
  if (l.includes('priority')) {
    if (/(urgent|critical|high)/.test(v)) return 'red';
    if (/(medium|normal)/.test(v)) return 'yellow';
    if (/(low)/.test(v)) return 'gray';
  }
  return null;
}

function EventDetailModal({ event, onClose, onOpenSource }) {
  const { t } = useTranslation('calendar');
  if (!event) return null;
  const meta = TYPE_META[event.type] || { label: event.type, dot: 'bg-slate-400' };
  const hasLink = !!event.link;
  const hasRange = event.end && event.end !== event.start;
  const details = Array.isArray(event.details) ? event.details : [];

  // Pull status/priority out for the hero strip when present.
  const statusRow = details.find((d) => /status|stage/i.test(d.label || ''));
  const priorityRow = details.find((d) => /priority/i.test(d.label || ''));
  const otherDetails = details.filter((d) => d !== statusRow && d !== priorityRow);

  return (
    <Modal
      isOpen={!!event}
      onClose={onClose}
      size="md"
      title={(
        <span className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
          <span className="truncate">{typeLabel(t, event.type)}</span>
        </span>
      )}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>{t('common:actions.close')}</Button>
          {hasLink && (
            <Button size="sm" onClick={() => onOpenSource(event)}>
              {t('calendar.openRecord', { label: typeLabel(t, event.type) })}
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
              </svg>
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Title hero */}
        <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white px-3.5 py-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 text-base font-semibold leading-snug text-slate-900">
              <span className="me-1.5 text-sm opacity-70">{event.icon}</span>
              {event.title}
            </h3>
            {event.source_id != null && (
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-500">
                #{event.source_id}
              </span>
            )}
          </div>
          {(statusRow || priorityRow) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {statusRow && (
                <Badge color={detailValueColor(statusRow.label, statusRow.value) || 'blue'}>
                  {statusRow.value}
                </Badge>
              )}
              {priorityRow && (
                <Badge color={detailValueColor(priorityRow.label, priorityRow.value) || 'gray'}>
                  {t('calendar.prioritySuffix', { value: priorityRow.value })}
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* When — mini calendar chip */}
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <span className="inline-flex h-10 w-10 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <span className={`w-full py-0.5 text-center text-[8px] font-bold uppercase tracking-wide text-white ${meta.dot}`}>
              {event.start ? monthName(parseIso(event.start).getMonth(), 'short') : '—'}
            </span>
            <span className="flex flex-1 items-center text-sm font-bold leading-none text-slate-900">
              {event.start ? parseIso(event.start).getDate() : '—'}
            </span>
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('calendar.when')}</p>
            <p className="text-sm font-medium text-slate-800">
              {event.start ? formatLongDate(event.start) : '—'}
            </p>
            {hasRange && (
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{t('calendar.through', { date: formatLongDate(event.end) })}</span>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {t('calendar.multiDay')}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Remaining details */}
        {(otherDetails.length > 0 || event.description) && (
          <div className="rounded-xl border border-slate-200 px-3 py-3">
            <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('calendar.details')}</p>
            {otherDetails.length > 0 ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {otherDetails.map((row, i) => {
                  const color = detailValueColor(row.label, row.value);
                  return (
                    <div key={`${row.label}-${i}`} className="min-w-0">
                      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {row.label}
                      </p>
                      {color ? (
                        <Badge color={color}>{row.value || '—'}</Badge>
                      ) : (
                        <p className="truncate text-sm font-medium text-slate-800">{row.value || '—'}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-slate-700">{event.description}</p>
            )}
            {otherDetails.length > 0 && event.description ? (
              <p className="mt-3 border-t border-slate-100 pt-2.5 text-sm leading-relaxed text-slate-600">
                {event.description}
              </p>
            ) : null}
          </div>
        )}

        {hasLink && (
          <button
            type="button"
            onClick={() => onOpenSource(event)}
            className="group flex w-full items-center justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50/60 px-3 py-2.5 text-start transition-colors hover:border-primary-200 hover:bg-primary-50"
          >
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-primary-600/80">
                {t('calendar.viewFullRecord')}
              </span>
              <span className="block truncate text-sm font-medium text-primary-800">
                {t('calendar.openSource', { label: typeLabel(t, event.type) })}
              </span>
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-primary-600 shadow-sm ring-1 ring-primary-100 transition-transform group-hover:translate-x-0.5">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
              </svg>
            </span>
          </button>
        )}
      </div>
    </Modal>
  );
}

/* ==================================================================== */
/*  Page shell                                                           */
/* ==================================================================== */

export default function MyCalendar() {
  const { t } = useTranslation('calendar');
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [rangeMode, setRangeMode] = useState('month');   // day | week | month | year
  const [displayMode, setDisplayMode] = useState('calendar'); // calendar | list | gantt
  const [typeFilter, setTypeFilter] = useState('');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const filterButtonRef = useRef(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const toast = useToast();
  // Per-event-type visibility, controlled from the Legend's eye toggles and
  // persisted in calendar_preferences.visibility. A type is visible unless false.
  const [visibility, setVisibility] = useState({});
  const { user } = useAuth();
  const userRole = user?.role?.slug || user?.role || '';
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [followUpQuickOpen, setFollowUpQuickOpen] = useState(false);
  // The visible window is driven by the Range dropdown (day/week/month/year),
  // anchored on `anchor` and navigated with prev/next/today. Every display mode
  // (calendar/list/gantt) shares this window, so a type filter narrows them all.
  const windowRange = useMemo(() => {
    const y = anchor.getFullYear();
    if (rangeMode === 'day') return { start: anchor, end: anchor };
    if (rangeMode === 'week') {
      const s = startOfWeek(anchor);
      return { start: s, end: addDays(s, 6) };
    }
    if (rangeMode === 'year') return { start: new Date(y, 0, 1), end: new Date(y, 11, 31) };
    return { start: startOfMonth(anchor), end: endOfMonth(anchor) };
  }, [anchor, rangeMode]);

  // Fetch the window — for the Month calendar grid we pad to a 3-month span so
  // events overflowing into adjacent-month cells are still available.
  const fetchRange = useMemo(() => {
    if (rangeMode === 'month') {
      const from = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
      const to = new Date(anchor.getFullYear(), anchor.getMonth() + 2, 0);
      return { from: toIso(from), to: toIso(to) };
    }
    return { from: toIso(windowRange.start), to: toIso(windowRange.end) };
  }, [anchor, rangeMode, windowRange]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await myCalendarService.getEvents({
        from: fetchRange.from,
        to: fetchRange.to,
      });
      setEvents(res.data?.events || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the calendar' }));
    } finally {
      setLoading(false);
    }
  }, [fetchRange.from, fetchRange.to]);

  useEffect(() => { fetchEvents(); }, [fetchEvents, refreshTick]);

  // Anything created elsewhere on the page (e.g. the AI assistant's confirm
  // card) announces itself; refetch so it appears without a manual reload.
  useEffect(() => {
    const onCreated = () => setRefreshTick((t) => t + 1);
    window.addEventListener('nexcrm:record-created', onCreated);
    return () => window.removeEventListener('nexcrm:record-created', onCreated);
  }, []);

  // Load saved per-type visibility once (legend eye toggles + persistence).
  // If the user already toggled a type before this response lands (the feed
  // request can delay it), keep their choice — never clobber it with the
  // older server snapshot.
  const visibilityTouchedRef = useRef(false);
  useEffect(() => {
    myCalendarService.getSettings()
      .then((res) => {
        if (visibilityTouchedRef.current) return;
        setVisibility(res.data?.calendar_preferences?.visibility || {});
      })
      .catch((e) => { console.error('Failed to load calendar visibility settings', e); });
  }, []);

  const toggleType = useCallback((type) => {
    visibilityTouchedRef.current = true;
    setVisibility((prev) => {
      const next = { ...prev, [type]: prev[type] === false }; // hidden → visible, else → hidden
      myCalendarService.updateSettings({ calendar_preferences: { visibility: next } }).catch(() => {});
      return next;
    });
  }, []);

  // Filter popover "Reset": every type back on. The backend deep-merges
  // `visibility`, so an empty object would persist nothing — send an explicit
  // `true` for every type so the reset survives a reload.
  const resetVisibility = useCallback(() => {
    visibilityTouchedRef.current = true;
    const next = Object.fromEntries(ALL_TYPES.map((t) => [t, true]));
    setVisibility(next);
    myCalendarService.updateSettings({ calendar_preferences: { visibility: next } }).catch(() => {});
  }, []);

  // Filter popover "Clear": every type off in one go (explicit map for the same
  // deep-merge reason as Reset).
  const clearVisibility = useCallback(() => {
    visibilityTouchedRef.current = true;
    const next = Object.fromEntries(ALL_TYPES.map((t) => [t, false]));
    setVisibility(next);
    myCalendarService.updateSettings({ calendar_preferences: { visibility: next } }).catch(() => {});
  }, []);

  const hiddenTypeCount = useMemo(() => ALL_TYPES.filter((t) => visibility[t] === false).length, [visibility]);

  // Type filtering: the "All types" dropdown narrows to one type; the legend's
  // per-type visibility hides individual types. Both compose.
  const filteredEvents = useMemo(() => {
    return events.filter((e) => visibility[e.type] !== false && (!typeFilter || e.type === typeFilter));
  }, [events, typeFilter, visibility]);

  // Adapt the heterogeneous calendar feed to the shared Gantt's task shape. A
  // composite id keeps React keys unique across types (a task and a meeting can
  // share a numeric id); the original event is stashed for the click handler.
  const ganttItems = useMemo(
    () => filteredEvents.filter((e) => e.start).map((e, i) => ({
      id: `${e.type}-${e.id}-${i}`,
      start: e.start,
      end: e.end || e.start,
      title: e.title,
      type: e.type,
      icon: e.icon,
      _event: e,
    })),
    [filteredEvents],
  );

  // Composite-id → original event, so the Gantt's reschedule callback (which hands
  // back the bar's id) can resolve the source record.
  const ganttIndex = useMemo(() => {
    const m = new Map();
    ganttItems.forEach((it) => m.set(it.id, it._event));
    return m;
  }, [ganttItems]);

  // Drag-to-reschedule on the Gantt. Optimistically moves the bar, persists to the
  // event type's own endpoint, and reverts on failure. Locked types never call this.
  const handleGanttReschedule = useCallback(async (itemId, dates) => {
    const ev = ganttIndex.get(itemId);
    const cfg = ev && GANTT_RESCHEDULE[ev.type];
    if (!ev || !cfg) return;
    const prev = { start: ev.start, end: ev.end };
    setEvents((list) => list.map((e) => (e.id === ev.id ? { ...e, start: dates.start_date, end: dates.due_date } : e)));
    try {
      await cfg.save(ev.source_id, dates);
    } catch (err) {
      setEvents((list) => list.map((e) => (e.id === ev.id ? { ...e, start: prev.start, end: prev.end } : e)));
      toast.error(getErrorMessage(err, { action: 'update', entity: typeLabel(t, ev.type) }));
    }
  }, [ganttIndex, toast]);

  const monthEvents = useMemo(() => {
    const monthStartIso = toIso(startOfMonth(anchor));
    const monthEndIso = toIso(endOfMonth(anchor));
    // Events that overlap the visible month at all.
    return filteredEvents.filter((e) => e.end >= monthStartIso && e.start <= monthEndIso);
  }, [filteredEvents, anchor]);

  // List view shows exactly the events inside the selected range window.
  const windowEvents = useMemo(() => {
    const s = toIso(windowRange.start);
    const en = toIso(windowRange.end);
    return filteredEvents.filter((e) => e.end >= s && e.start <= en);
  }, [filteredEvents, windowRange]);

  // Prev/next step by the selected range (day/week/month/year).
  const stepAnchor = (dir) => {
    if (rangeMode === 'day') setAnchor(addDays(anchor, dir));
    else if (rangeMode === 'week') setAnchor(addDays(anchor, dir * 7));
    else if (rangeMode === 'year') setAnchor(new Date(anchor.getFullYear() + dir, 0, 1));
    else setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1));
  };
  const handlePrev = () => stepAnchor(-1);
  const handleNext = () => stepAnchor(1);
  const handleToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    setAnchor(d);
  };

  const handleOpenSource = (event) => {
    setSelected(null);
    if (event?.link) navigate(event.link);
  };

  // Quick Add (from clicking a calendar day) — navigate to the chosen module's
  // create flow, mirroring the top-header Quick Add behavior.
  const handleQuickAdd = (item) => {
    setQuickAddOpen(false);
    if (item.action === 'follow-up') { setFollowUpQuickOpen(true); return; }
    navigate(item.direct ? item.path : `${item.path}?action=create`);
  };

  const headerLabel = useMemo(() => {
    if (rangeMode === 'year') {
      return `${anchor.getFullYear()}`;
    }
    if (rangeMode === 'day') {
      return new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(anchor);
    }
    if (rangeMode === 'week') {
      const ws = startOfWeek(anchor);
      const we = addDays(ws, 6);
      const fmt = new Intl.DateTimeFormat(i18n.language, { month: 'long', day: 'numeric' });
      const fmtY = new Intl.DateTimeFormat(i18n.language, { month: 'long', day: 'numeric', year: 'numeric' });
      return `${fmt.format(ws)} – ${fmtY.format(we)}`;
    }
    return new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(anchor);
  }, [anchor, rangeMode]);

  return (
    <div className="space-y-4 pb-8">
      <PageHeader title={t('calendar.title')} description={t('calendar.subtitle')} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="w-full sm:w-48">
            <Select
              id="calendar-type-filter"
              name="type"
              value={typeFilter}
              options={typeFilterOptions(t)}
              onChange={(e) => setTypeFilter(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Tooltip title={t('calendar.filter')} description={t('calendar.filterDescription')}>
          <button
            ref={filterButtonRef}
            type="button"
            onClick={() => setShowFilter((v) => !v)}
            className={`relative inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              showFilter || hiddenTypeCount > 0
                ? 'border-primary-300 bg-primary-50 text-primary-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            aria-expanded={showFilter}
            aria-haspopup="dialog"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
            </svg>
            Filter
            {hiddenTypeCount > 0 ? (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold leading-none text-white">
                {hiddenTypeCount}
              </span>
            ) : null}
          </button>
          </Tooltip>
          <TypeFilterPopover
            open={showFilter}
            anchorRef={filterButtonRef}
            onClose={() => setShowFilter(false)}
            visibility={visibility}
            onToggle={toggleType}
            onReset={resetVisibility}
            onClear={clearVisibility}
          />
          <Tooltip title={t('calendar.legend')} description={t('calendar.legendDescription')}>
          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              showLegend
                ? 'border-primary-300 bg-primary-50 text-primary-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            aria-pressed={showLegend}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
            </svg>
            Legend
          </button>
          </Tooltip>
          {/* Period nav — [‹] <period> [›] Today; the period reflects the Range dropdown. */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
            <Tooltip title={t('calendar.previous')} description={t('calendar.previousDescription')}>
            <button
              type="button"
              onClick={handlePrev}
              className="flex h-9 w-8 items-center justify-center rounded-l-lg text-slate-500 hover:text-slate-900"
              aria-label={t('calendar.previous')}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            </Tooltip>
            <span className="flex h-9 min-w-[100px] items-center justify-center border-x border-slate-200 px-2 text-center text-xs font-semibold text-slate-900 sm:min-w-[140px] sm:px-3">
              {headerLabel}
            </span>
            <Tooltip title={t('calendar.next')} description={t('calendar.nextDescription')}>
            <button
              type="button"
              onClick={handleNext}
              className="flex h-9 w-8 items-center justify-center text-slate-500 hover:text-slate-900"
              aria-label={t('calendar.next')}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
            </Tooltip>
            <Tooltip title={t('calendar.today')} description={t('calendar.todayDescription')}>
            <button
              type="button"
              onClick={handleToday}
              aria-label={t('calendar.today')}
              className="inline-flex h-9 items-center rounded-r-lg border-l border-slate-200 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3"
            >
              <svg className="h-4 w-4 sm:hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
              </svg>
              <span className="hidden sm:inline">{t('calendar.today')}</span>
            </button>
            </Tooltip>
          </div>
          <div className="w-24 sm:w-32">
            <Select
              id="calendar-display-mode"
              name="displayMode"
              value={displayMode}
              options={DISPLAY_MODES.map((m) => ({ value: m, label: t(`calendar.display${m[0].toUpperCase() + m.slice(1)}`) }))}
              onChange={(e) => setDisplayMode(e.target.value)}
              searchable={false}
            />
          </div>
          <div className="w-20 sm:w-28">
            <Select
              id="calendar-range-mode"
              name="rangeMode"
              value={rangeMode}
              options={RANGE_MODES.map((m) => ({ value: m, label: t(`calendar.range${m[0].toUpperCase() + m.slice(1)}`) }))}
              onChange={(e) => setRangeMode(e.target.value)}
              searchable={false}
            />
          </div>
          <Tooltip title={t('calendar.calendarSettings')} description={t('calendar.settingsDescription')}>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            aria-label={t('calendar.calendarSettings')}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
          </Tooltip>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <LoadingState message={t('calendar.loadingCalendar')} />
            </div>
          ) : error ? (
            <div className="flex min-h-[40vh] items-center justify-center">
              <ErrorState message={error} onRetry={fetchEvents} />
            </div>
          ) : displayMode === 'list' ? (
            <ListView events={windowEvents} onEventClick={setSelected} />
          ) : displayMode === 'gantt' ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <GanttView
                data={ganttItems}
                titleKey="title"
                startKey="start"
                endKey="end"
                onItemClick={(it) => setSelected(it._event)}
                onTaskReschedule={handleGanttReschedule}
                getDragMode={(it) => GANTT_RESCHEDULE[it.type]?.mode || 'none'}
                grouping="type"
                groupingOptions={[{ value: 'type', label: t('calendar.ganttGroupByType') }]}
                getGroupKey={(it) => it.type}
                getGroupLabel={(ty) => typeLabel(t, ty)}
                groupOrder={ALL_TYPES}
                barColorClass={(it) => `${eventBgClass(it._event)} text-white`}
                itemIcon={(it) => it.icon}
                showWorkload={false}
                markOverdue={false}
                emptyTitle={t('calendar.ganttEmptyTitle')}
                emptyDescription={t('calendar.ganttEmptyDesc')}
                emptyScheduledText={t('calendar.ganttEmptyScheduled')}
              />
            </div>
          ) : rangeMode === 'day' ? (
            <DayGrid anchor={anchor} events={filteredEvents} onEventClick={setSelected} />
          ) : rangeMode === 'week' ? (
            <WeekGrid anchor={anchor} events={filteredEvents} onEventClick={setSelected} />
          ) : rangeMode === 'year' ? (
            <YearGrid
              anchor={anchor}
              events={filteredEvents}
              onPickDay={(day) => { setAnchor(day); setRangeMode('day'); setDisplayMode('calendar'); }}
              onPickMonth={(mi) => { setAnchor(new Date(anchor.getFullYear(), mi, 1)); setRangeMode('month'); setDisplayMode('calendar'); }}
            />
          ) : (
            <MonthGrid anchor={anchor} events={monthEvents} onEventClick={setSelected} onDayClick={() => setQuickAddOpen(true)} />
          )}
        </div>
        {showLegend && <TypeLegendPanel onClose={() => setShowLegend(false)} visibility={visibility} onToggle={toggleType} />}
      </div>

      <EventDetailModal
        event={selected}
        onClose={() => setSelected(null)}
        onOpenSource={handleOpenSource}
      />

      <CalendarSettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        onSaved={() => setRefreshTick((t) => t + 1)}
      />

      <Modal isOpen={quickAddOpen} onClose={() => setQuickAddOpen(false)} title={t('calendar.quickAdd')} size="xl">
        <QuickAddMenu userRole={userRole} onSelect={handleQuickAdd} />
      </Modal>

      <FollowUpFormModal
        open={followUpQuickOpen}
        onClose={() => setFollowUpQuickOpen(false)}
        onCreated={() => setRefreshTick((t) => t + 1)}
      />
    </div>
  );
}
