import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import dashboardService from '../../services/dashboardService';
import { useAttendance } from '../../contexts/AttendanceContext';
import { useTranslation } from 'react-i18next';
import { formatDateIntl as formatDate } from './dashboardFormat';
import { formatHHMM } from '../../utils/timeFormat';
import { formatLeaveSpan } from '../../utils/leaveDates';
import { ROUTES } from '../../constants/routes';

const PRIORITY_TONES = {
  urgent: 'bg-rose-50 text-rose-700 ring-rose-200',
  high: 'bg-amber-50 text-amber-700 ring-amber-200',
  medium: 'bg-primary-50 text-primary-700 ring-primary-200',
  low: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const PRIORITY_ORDER = ['urgent', 'high', 'medium', 'low'];

function Panel({ title, subtitle, headerRight, children, titleClass = 'text-slate-900' }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className={`text-sm font-semibold ${titleClass}`}>{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {headerRight}
      </div>
      <div className="flex-1 p-4">{children}</div>
    </div>
  );
}

function Empty({ message }) {
  return (
    <div className="flex h-full items-center justify-center">
      <p className="px-1 py-6 text-center text-xs text-slate-400">{message}</p>
    </div>
  );
}

function formatTime(t) {
  if (!t) return '—';
  return t.slice(0, 5);
}

// Best-effort device location for attendance. Resolves to { lat, lng, location }
// where `location` is a reverse-geocoded address (keyless OpenStreetMap), falling
// back to the coordinate string. Returns {} if the user denies permission or
// geolocation is unavailable — check-in still proceeds, just without a location.
async function captureLocation() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return {};
  let pos;
  try {
    pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true, timeout: 8000, maximumAge: 60000,
      });
    });
  } catch {
    return {}; // permission denied / unavailable
  }
  const lat = pos.coords.latitude;
  const lng = pos.coords.longitude;
  let location = `${lat.toFixed(5)}, ${lng.toFixed(5)}`; // coordinate fallback
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
      { headers: { Accept: 'application/json' }, signal: ctrl.signal },
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data?.display_name) location = String(data.display_name).slice(0, 250);
    }
  } catch {
    // keep the coordinate fallback
  }
  return { lat, lng, location };
}

export function CheckInOutCard({ meToday, onChange, compact = false, showPunchLog = true, bare = false }) {
  const { t } = useTranslation('dashboard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [, forceTick] = useState(0);
  const { refresh: refreshAttendance } = useAttendance();
  const autoFiredRef = useRef(false);

  const hasEmployee = !!meToday?.has_employee;
  // Session-based fields; fall back to the legacy booleans if the backend
  // hasn't deployed the multi-session shape yet.
  const sessionOpen = meToday?.session_open ?? !!meToday?.is_checked_in;
  const isComplete = meToday?.is_complete ?? !!meToday?.is_checked_out;
  const canContinue = meToday?.can_continue ?? false;
  const requiredSecs = meToday?.required_seconds;
  const hasRequired = typeof requiredSecs === 'number';
  const restDay = hasRequired && requiredSecs === 0;

  const closedSecs = meToday?.closed_seconds;
  const openStartedAt = meToday?.open_started_at;
  const openStartMs = openStartedAt ? new Date(openStartedAt).getTime() : null;

  // Tick every second while a session is open. `worked` (below) is recomputed
  // from the open session's absolute start each render, so it stays in step with
  // the wall clock even across tab switches and background-tab throttling.
  useEffect(() => {
    if (!sessionOpen) return undefined;
    const id = setInterval(() => forceTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [sessionOpen]);

  // Live worked seconds: reconstruct from the open session's absolute start when
  // available, else fall back to the server snapshot.
  let worked;
  if (sessionOpen && openStartMs != null && typeof closedSecs === 'number') {
    worked = closedSecs + Math.max(0, Math.floor((Date.now() - openStartMs) / 1000));
  } else if (!sessionOpen && typeof closedSecs === 'number') {
    worked = closedSecs;
  } else {
    worked = meToday?.worked_seconds ?? 0;
  }

  // Stop the displayed clock at the target once the day's hours are met (the
  // session may stay open for the brief moment before auto-checkout lands), so
  // the timer visibly halts at e.g. 08:00:00 rather than ticking past it.
  const reachedTarget = hasRequired && requiredSecs > 0 && worked >= requiredSecs;
  if (reachedTarget) worked = requiredSecs;

  const autoCheckoutEnabled = !!meToday?.auto_checkout;

  const action = async () => {
    setBusy(true);
    setError(null);
    try {
      const loc = await captureLocation();
      const fn = sessionOpen ? dashboardService.checkOut : dashboardService.checkIn;
      const res = await fn(loc);
      onChange?.(res.data);
      refreshAttendance?.();
    } catch (err) {
      // The api client flattens errors to { message, data, status } (no `.response`),
      // so read the message off the wrapped error rather than err.response.
      setError(err?.data?.message || err?.message || t('attendance.actionFailed'));
    } finally {
      setBusy(false);
    }
  };

  // Auto-stop: when the org enables it and the open session reaches the target,
  // close it once (silent — no location prompt). The server clamps the time to
  // exactly the target; this just makes it happen instantly while the tab is open.
  useEffect(() => {
    if (!autoCheckoutEnabled || !sessionOpen || !reachedTarget) {
      if (!sessionOpen || !reachedTarget) autoFiredRef.current = false;
      return;
    }
    if (autoFiredRef.current) return;
    autoFiredRef.current = true;
    (async () => {
      try {
        const res = await dashboardService.checkOut({});
        onChange?.(res.data);
        refreshAttendance?.();
      } catch {
        autoFiredRef.current = false; // allow a retry on the next tick
      }
    })();
  }, [autoCheckoutEnabled, sessionOpen, reachedTarget, onChange, refreshAttendance]);

  if (!hasEmployee) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5">
        <p className="text-sm font-semibold text-slate-700">{t('attendance.unavailableTitle')}</p>
        <p className="mt-1 text-xs text-slate-500">
          {t('attendance.unavailableMessage')}
        </p>
      </div>
    );
  }

  // Button machine: an open session can always be checked out (even past the
  // target); only NEW check-ins are blocked once the day is complete.
  let buttonLabel;
  let actionDisabled;
  if (restDay) {
    buttonLabel = t('attendance.restDay');
    actionDisabled = true;
  } else if (sessionOpen) {
    buttonLabel = t('attendance.checkOut');
    actionDisabled = false;
  } else if (isComplete) {
    buttonLabel = t('attendance.dayComplete');
    actionDisabled = true;
  } else if (canContinue) {
    buttonLabel = t('attendance.continue');
    actionDisabled = false;
  } else {
    buttonLabel = t('attendance.checkIn');
    actionDisabled = false;
  }

  const stateLabel = restDay
    ? t('attendance.restDay')
    : isComplete
      ? t('attendance.dayComplete')
      : sessionOpen
        ? t('attendance.currentlyWorking')
        : canContinue
          ? t('attendance.onBreak')
          : t('attendance.notCheckedIn');

  const stateTone = restDay || isComplete
    ? 'bg-slate-100 text-slate-600'
    : sessionOpen
      ? 'bg-emerald-50 text-emerald-700'
      : 'bg-amber-50 text-amber-700';

  const pct = hasRequired && requiredSecs > 0
    ? Math.min(100, Math.round((worked / requiredSecs) * 100))
    : 0;
  const remaining = hasRequired ? Math.max(0, requiredSecs - worked) : 0;
  // The server's is_complete is a snapshot; reflect a locally-reached target too
  // (reachedTarget computed above) so the label doesn't read "00:00:00 left".
  const showComplete = isComplete || reachedTarget;

  return (
    <div className={`flex h-full flex-col ${bare ? '' : `rounded-xl border border-slate-200 bg-white ${compact ? 'p-4' : 'p-5'}`}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {t('attendance.title')}
        </p>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${stateTone}`}>
          {stateLabel}
        </span>
      </div>

      <div className={`flex items-end justify-between gap-3 ${compact ? 'mt-2' : 'mt-4'}`}>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t('attendance.workedToday')}</p>
          <p className={`mt-1 font-mono font-bold tabular-nums text-slate-900 ${compact ? 'text-xl' : 'text-2xl'}`}>
            {formatHHMM(worked)}
          </p>
        </div>
        <button
          type="button"
          onClick={action}
          disabled={busy || actionDisabled}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors ${
            busy || actionDisabled
              ? 'cursor-not-allowed bg-slate-300'
              : sessionOpen
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d={sessionOpen ? 'M6 18L18 6M6 6l12 12' : 'M5 13l4 4L19 7'} />
          </svg>
          {busy ? '…' : buttonLabel}
        </button>
      </div>

      {/* Progress toward required hours */}
      {hasRequired && requiredSecs > 0 ? (
        <div className={compact ? 'mt-2' : 'mt-3'}>
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span className="tabular-nums">{formatHHMM(worked)} / {formatHHMM(requiredSecs)}</span>
            <span>{showComplete ? t('attendance.complete') : t('attendance.timeLeft', { time: formatHHMM(remaining) })}</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${showComplete ? 'bg-emerald-500' : 'bg-primary-500'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Punch log (IN/OUT times + clock-in location) — hidden on the dashboard. */}
      {showPunchLog ? (
        <>
          <div className={`grid grid-cols-2 gap-3 border-t border-slate-100 text-xs ${compact ? 'mt-3 pt-2' : 'mt-4 pt-3'}`}>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('attendance.in')}</p>
              <p className="mt-0.5 font-medium text-slate-700">{formatTime(meToday?.attendance?.clock_in)}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('attendance.out')}</p>
              <p className="mt-0.5 font-medium text-slate-700">{formatTime(meToday?.attendance?.clock_out)}</p>
            </div>
          </div>

          {meToday?.attendance?.clock_in_location ? (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-slate-500">
              <svg className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <span className="line-clamp-2">{meToday.attendance.clock_in_location}</span>
            </p>
          ) : null}
        </>
      ) : null}

      {meToday?.attendance?.is_late ? (
        <p className="mt-2 text-[11px] font-medium text-amber-700">{t('attendance.markedLate')}</p>
      ) : null}

      {error ? <p className="mt-3 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}

// A single leave row (avatar + name + leave type + date span). Shared by the HR
// tab's "On Leave Today" panel and the Overview "Leave" panel. The span is a
// single date for a one-day leave and "date · ½ day" for a half day.
function LeaveRow({ leave, navigate }) {
  const { t } = useTranslation('dashboard');
  return (
    <li>
      <button
        type="button"
        onClick={() => leave.employee_id && navigate(`${ROUTES.HR_EMPLOYEES}/${leave.employee_id}`)}
        className="-mx-1 flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-slate-50"
      >
        <UserAvatar user={{ name: leave.employee, avatar_url: leave.photo }} size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{leave.employee || t('fallbacks.unknown')}</p>
          <p className="text-xs text-slate-500">{leave.leave_type_name || leave.leave_type}</p>
        </div>
        <span className="shrink-0 text-[11px] text-slate-400">
          {formatLeaveSpan(leave)}
        </span>
      </button>
    </li>
  );
}

export function OnLeaveTodayPanel({ items = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  return (
    <Panel
      title={t('leave.onLeaveTodayTitle')}
      titleClass="text-teal-700"
      subtitle={items.length ? t('leave.away', { count: items.length }) : t('leave.everyoneIn')}
      headerRight={
        <button
          type="button"
          onClick={() => navigate(ROUTES.HR_LEAVES)}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {tc('actions.view')}
        </button>
      }
    >
      {items.length === 0 ? (
        <Empty message={t('leave.noOneOnLeaveToday')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((leave) => (
            <LeaveRow key={leave.id} leave={leave} navigate={navigate} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// Overview tab: a single "Leave" panel merging today's active leave and upcoming
// leave into one list (today first, then upcoming). Keeps the HR tab's separate
// panels untouched.
export function LeavePanel({ today = [], upcoming = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  const empty = today.length === 0 && upcoming.length === 0;
  return (
    <Panel
      title={t('leave.panelTitle')}
      titleClass="text-teal-700"
      subtitle={t('leave.panelSubtitle')}
      headerRight={
        <button
          type="button"
          onClick={() => navigate(ROUTES.HR_LEAVES)}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {tc('actions.view')}
        </button>
      }
    >
      {empty ? (
        <Empty message={t('leave.noOneOnLeave')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {today.map((leave) => (
            <LeaveRow key={`t-${leave.id}`} leave={leave} navigate={navigate} />
          ))}
          {upcoming.map((leave) => (
            <LeaveRow key={`u-${leave.id}`} leave={leave} navigate={navigate} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function HolidayDetailsModal({ holiday, onClose }) {
  const { t } = useTranslation('dashboard');
  const multiDay = holiday?.end_date && holiday.end_date !== holiday.date;
  return (
    <Modal isOpen={!!holiday} onClose={onClose} title={holiday?.name || t('holidays.modalFallbackTitle')} size="md">
      {holiday ? (
        <div className="space-y-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('holidays.date')}</p>
            <p className="mt-0.5 text-sm font-medium text-slate-800">
              {formatDate(holiday.date)}{multiDay ? ` → ${formatDate(holiday.end_date)}` : ''}
            </p>
          </div>
          {holiday.is_recurring ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-[11px] font-semibold text-pink-700">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
              {t('holidays.recurringAnnually')}
            </span>
          ) : null}
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('holidays.description')}</p>
            <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">
              {holiday.description || t('holidays.noDescription')}
            </p>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

export function UpcomingHolidaysPanel({ items = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  const [selected, setSelected] = useState(null);
  return (
    <>
      <Panel
        title={t('holidays.title')}
        titleClass="text-pink-700"
        subtitle={t('holidays.next', { count: 5 })}
        headerRight={
          <button
            type="button"
            onClick={() => navigate(ROUTES.HR_HOLIDAYS)}
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            {tc('actions.view')}
          </button>
        }
      >
        {items.length === 0 ? (
          <Empty message={t('holidays.empty')} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((h) => {
              // Prefer the server's count (org-local). The fallback parses the
              // bare date as LOCAL time — new Date('YYYY-MM-DD') is UTC midnight,
              // which reads a day early for anyone west of UTC.
              let days = Number.isFinite(h.days_until) ? h.days_until : null;
              if (days == null && h.date) {
                const [y, m, d] = String(h.date).split('-').map(Number);
                const start = new Date(y, m - 1, d);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                days = Math.max(0, Math.round((start - today) / (1000 * 60 * 60 * 24)));
              }
              const multiDay = h.end_date && h.end_date !== h.date;
              return (
                // One row per occurrence — a recurring holiday repeats its id across years.
                <li key={`${h.id}-${h.date}`}>
                  <button
                    type="button"
                    onClick={() => setSelected(h)}
                    className="-mx-1 flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{h.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatDate(h.date)}{multiDay ? ` → ${formatDate(h.end_date)}` : ''}
                        {h.is_recurring ? ` · ${t('holidays.yearly')}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700">
                      {days === 0 ? t('relative.today') : days === 1 ? t('relative.tomorrow') : t('relative.inDays', { count: days })}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <HolidayDetailsModal holiday={selected} onClose={() => setSelected(null)} />
    </>
  );
}

export function UpcomingEventsPanel({ items = [] }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  return (
    <Panel
      title={t('events.title')}
      titleClass="text-primary-700"
      subtitle={t('events.nextDays', { count: 30 })}
      headerRight={
        <button
          type="button"
          onClick={() => navigate(ROUTES.EVENTS)}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {tc('actions.view')}
        </button>
      }
    >
      {items.length === 0 ? (
        <Empty message={t('events.empty')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((ev) => {
            const date = ev.start_date ? new Date(ev.start_date) : null;
            const days =
              date != null
                ? Math.max(0, Math.round((date - new Date()) / (1000 * 60 * 60 * 24)))
                : null;
            return (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => navigate(`${ROUTES.EVENTS}/${ev.id}`)}
                  className="-mx-1 flex w-full items-center justify-between gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{ev.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {formatDate(ev.start_date)}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700">
                    {days === 0 ? t('relative.today') : days === 1 ? t('relative.tomorrow') : t('relative.inDays', { count: days })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function TicketQueuePanel({ counts = {} }) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');

  const rows = useMemo(() => {
    const total = PRIORITY_ORDER.reduce((acc, p) => acc + (counts[p] || 0), 0);
    return PRIORITY_ORDER.map((p) => ({
      priority: p,
      count: counts[p] || 0,
      pct: total ? Math.round(((counts[p] || 0) / total) * 100) : 0,
    }));
  }, [counts]);

  const total = rows.reduce((acc, r) => acc + r.count, 0);

  return (
    <Panel
      title={t('tickets.title')}
      subtitle={total ? t('tickets.unresolved', { count: total }) : t('tickets.allClear')}
      headerRight={
        <button
          type="button"
          onClick={() => navigate(ROUTES.TICKETS)}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {tc('actions.view')}
        </button>
      }
    >
      {total === 0 ? (
        <Empty message={t('tickets.empty')} />
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => (
            <li
              key={row.priority}
              className="flex items-center justify-between gap-3"
            >
              <span
                className={`inline-flex w-20 items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${
                  PRIORITY_TONES[row.priority] || PRIORITY_TONES.low
                }`}
              >
                {t(`tickets.priorities.${row.priority}`, { defaultValue: row.priority })}
              </span>
              <div className="flex-1">
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-400"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
              <span className="w-10 text-right text-sm font-semibold tabular-nums text-slate-700">
                {new Intl.NumberFormat(i18n.language).format(row.count)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
