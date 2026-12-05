import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadingState, ErrorState, DateRangePicker, PageHeader, Card } from '../../components';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import { useAttendance } from '../../contexts/AttendanceContext';
import dashboardService from '../../services/dashboardService';
import announcementService from '../../services/announcementService';
import workspaceService from '../../services/workspaceService';
import { getUiPreferences, updateUiPreference } from '../../services/uiPreferencesService';
import DashboardSetupCard from '../../components/account-menu/DashboardSetupCard';
import OnboardingTour from '../../components/account-menu/OnboardingTour';
import { useTranslation } from 'react-i18next';
import { formatCurrencyIntl as formatCurrency, formatDateIntl as formatDate, formatNumberIntl } from './dashboardFormat';
import { getErrorMessage } from '../../utils/apiError';
import { KpiCard } from './advanced/AdvancedDashboardKpis';
import AdvancedDashboardChart from './advanced/AdvancedDashboardChart';
import {
  PendingLeavesPanel,
  PendingFollowUpsPanel,
  GoalsPanel,
  ReviewsPanel,
} from './advanced/AdvancedDashboardLists';
import { useMeetingsWidget, MeetingsSectionCard, ViewAllMeetingsButton } from './DashboardMeetingsWidget';
import {
  CheckInOutCard,
  OnLeaveTodayPanel,
  LeavePanel,
  UpcomingHolidaysPanel,
  UpcomingEventsPanel,
} from './DashboardTodayWidgets';

const TABS = [
  { id: 'overview', labelKey: 'tabs.overview', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { id: 'hr', labelKey: 'tabs.hr', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { id: 'finance', labelKey: 'tabs.finance', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
];

// Default range presets are handled inside DateRangePicker; we only need the
// initial 30-day window here.
// Local "YYYY-MM-DD" (NOT toISOString, which returns the UTC date and lands on
// "yesterday" for positive-UTC-offset users — so the default window would end a
// day early). Mirrors DateRangePicker's own local formatter.
function toIso(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function defaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 29);
  return { from: toIso(start), to: toIso(end) };
}

function TabBar({ tabs, active, onChange }) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              isActive
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d={tab.icon} />
            </svg>
            {t(tab.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

function SectionHeading({ icon, children }) {
  return (
    <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
      <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
        <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
      </svg>
      {children}
    </h2>
  );
}

// Generic stat metric for the HR/Finance tabs. Backed by the shared KpiCard
// primitive (advanced/AdvancedDashboardKpis) so styling stays consistent with
// the Overview KPI strip; `icon`/`color` default to a neutral chart glyph.
const STAT_TILE_ICON = 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z';

function StatTile({ label, value, hint, icon = STAT_TILE_ICON, color = 'slate', route }) {
  return <KpiCard label={label} value={value} hint={hint} icon={icon} color={color} route={route} />;
}

function HrTab({ data, onRefresh }) {
  const { can } = useAuth();
  const { t } = useTranslation('dashboard');
  // Shared attendance state so check-in/out here, in the header pill, and in My Time
  // all stay in sync instantly. data.me_today is only a first-paint fallback.
  const { meToday: ctxMe, setMeToday } = useAttendance();
  const tab = data?.tabs?.hr || {};

  const showLeave = can('hr-leaves', 'view') || can('hr-employees', 'view');
  const showHolidays = can('hr-holidays', 'view');
  const showPendingLeaves = can('hr-leaves', 'view');
  const showPanels = showLeave || showHolidays || showPendingLeaves;
  const showGoals = can('hr-goals', 'view');
  const showReviews = can('hr-reviews', 'view');
  const showGoalsReviews = showGoals || showReviews;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <StatTile
          label={t('hr.totalEmployees')}
          value={formatNumberIntl(tab.total_employees ?? 0)}
          icon="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
          color="violet"
          route={ROUTES.HR_EMPLOYEES}
        />
        <StatTile
          label={t('hr.active')}
          value={formatNumberIntl(tab.active_employees ?? 0)}
          icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          color="emerald"
          route={ROUTES.HR_EMPLOYEES}
        />
        <StatTile
          label={t('hr.onLeaveToday')}
          value={formatNumberIntl(tab.on_leave_today ?? 0)}
          icon="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          color="amber"
          route={ROUTES.HR_LEAVES}
        />
        <StatTile
          label={t('hr.todayAttendance')}
          value={`${tab.attendance_today ?? 0}/${tab.attendance_total ?? 0}`}
          icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          color="primary"
          route={ROUTES.HR_ATTENDANCE}
        />
        {/* My attendance — personal check-in, right after Today Attendance */}
        <div className="sm:col-span-2 lg:col-span-2">
          <CheckInOutCard meToday={ctxMe ?? data?.me_today} onChange={setMeToday} showPunchLog={false} />
        </div>
      </div>

      {showPanels && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {showLeave && <OnLeaveTodayPanel items={data?.on_leave_today || []} />}
          {showHolidays && <UpcomingHolidaysPanel items={data?.upcoming_holidays || []} />}
          {showPendingLeaves && <PendingLeavesPanel items={data?.pending_leaves || []} onChanged={onRefresh} />}
        </div>
      )}

      {/* Goals & Reviews: active OKRs + open performance reviews */}
      {showGoalsReviews && (
        <section>
          <SectionHeading icon="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z">
            {t('sections.goalsReviews')}
          </SectionHeading>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {showGoals && <GoalsPanel items={data?.goals || []} />}
            {showReviews && <ReviewsPanel items={data?.reviews || []} />}
          </div>
        </section>
      )}
    </div>
  );
}

function FinanceTab({ data }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  const tab = data?.tabs?.finance || {};
  const incomeTotal = tab.income_total ?? 0;
  const expenseTotal = tab.expense_total ?? 0;
  const net = incomeTotal - expenseTotal;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label={t('finance.incomeRange')}
          value={formatCurrency(incomeTotal)}
          icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          color="emerald"
          route={ROUTES.FINANCE_CLIENT_PAYMENTS}
        />
        <StatTile
          label={t('finance.expenseRange')}
          value={formatCurrency(expenseTotal)}
          icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          color="rose"
          route={ROUTES.FINANCE_VENDOR_PAYMENTS}
        />
        <StatTile
          label={t('finance.net')}
          value={<span className={net >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{formatCurrency(net)}</span>}
          icon="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
          color={net >= 0 ? 'emerald' : 'rose'}
          route={ROUTES.FINANCE_OVERVIEW}
        />
        <StatTile
          label={t('finance.newInvoices')}
          value={formatNumberIntl(tab.new_invoices ?? 0)}
          icon="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          color="primary"
          route={ROUTES.FINANCE_INVOICES}
        />
        <StatTile
          label={t('finance.outstanding')}
          value={formatCurrency(Math.max(0, tab.outstanding_amount ?? 0))}
          hint={t('finance.overdue', { count: tab.due_invoices ?? 0 })}
          icon="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          color="amber"
          route={ROUTES.FINANCE_INVOICES}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdvancedDashboardChart
          title={t('finance.incomeTitle')}
          subtitle={t('finance.incomeSubtitle')}
          series={(data?.income?.series || []).map((p) => ({ label: p.date, value: p.amount }))}
          formatValue={(v) => formatCurrency(v)}
          color="emerald"
          height={180}
        />
        <AdvancedDashboardChart
          title={t('finance.expenseTitle')}
          subtitle={t('finance.expenseSubtitle')}
          series={(data?.expense?.series || []).map((p) => ({ label: p.date, value: p.amount }))}
          formatValue={(v) => formatCurrency(v)}
          color="rose"
          height={180}
        />
      </div>

      <Card className="p-0">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">{t('finance.recentPayments')}</h3>
          <button
            type="button"
            onClick={() => navigate(ROUTES.FINANCE_CLIENT_PAYMENTS)}
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            {tc('actions.view')}
          </button>
        </div>
        <div className="p-4">
          {(tab.recent_payments || []).length === 0 ? (
            <p className="px-1 text-xs text-slate-400">{t('finance.noRecentPayments')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(tab.recent_payments || []).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => navigate(ROUTES.FINANCE_CLIENT_PAYMENTS)}
                    className="-mx-1 flex w-full items-center justify-between gap-3 rounded-lg px-1 py-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">{formatCurrency(p.amount)}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {p.invoice_number ? t('finance.invoiceWithNumber', { number: p.invoice_number }) : t('finance.invoice')}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {p.payment_date ? formatDate(p.payment_date) : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}

const ANNOUNCEMENT_SEVERITY_DOT = {
  info: 'bg-primary-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  critical: 'bg-rose-500',
};

// True only for a "today or ongoing" announcement: already published and not past
// its expiry. Belt-and-suspenders for the API's `active=1` filter so an expired
// (or not-yet-published) announcement never surfaces on the dashboard even if the
// server returns one (e.g. before the backend filter deploys).
function isAnnouncementOngoing(a) {
  if (!a) return false;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const pub = a.publish_date ? String(a.publish_date).slice(0, 10) : null;
  const exp = a.expires_at ? String(a.expires_at).slice(0, 10) : null;
  if (pub && pub > today) return false; // not yet published
  if (exp && exp < today) return false; // expired
  return true;
}

// Pulls the most-recent *active* announcement for the KPI strip. `active:1` makes
// the API drop expired ones; we still re-check client-side (and pull a small page
// rather than just 1) so a lapsed announcement is never shown. The list endpoint
// orders pinned-first then by publish_date desc, so the first ongoing one wins.
function useRecentAnnouncement() {
  const [announcement, setAnnouncement] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await announcementService.list({ per_page: 10, active: 1 });
        const items = res?.data?.items || [];
        if (active) setAnnouncement(items.find(isAnnouncementOngoing) || null);
      } catch {
        if (active) setAnnouncement(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  return { announcement, loading };
}

// KPI-row card mirroring KpiCard, but surfaces the latest announcement instead of a count.
function AnnouncementCard({ announcement, loading }) {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  return (
    <button
      type="button"
      onClick={() => navigate(ROUTES.ANNOUNCEMENTS)}
      className="group flex h-full w-full flex-col rounded-xl border border-slate-200/80 bg-white p-4 text-left transition-all duration-200 hover:border-primary-200 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-yellow-700">
          {t('announcements.title')}
        </p>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-yellow-50">
          <svg className="h-4 w-4 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
          </svg>
        </div>
      </div>
      {loading ? (
        <LoadingState message={tc('actions.loading')} className="py-6" spinnerClassName="h-6 w-6" />
      ) : announcement ? (
        <>
          <p className="mt-2 line-clamp-2 text-sm font-bold leading-snug tracking-tight text-slate-900 group-hover:text-primary-700">
            {announcement.title}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${ANNOUNCEMENT_SEVERITY_DOT[announcement.severity] || ANNOUNCEMENT_SEVERITY_DOT.info}`} />
            {formatDate(announcement.publish_date)}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm font-semibold text-slate-400">{t('announcements.empty')}</p>
      )}
    </button>
  );
}

function OverviewTab({ data, kpisWithIncome, onRefresh }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  const { t } = useTranslation('dashboard');
  const { upcoming, pinned, loading: meetingsLoading, pinnedSet, togglePin } = useMeetingsWidget();
  const { announcement, loading: announcementLoading } = useRecentAnnouncement();
  const k = kpisWithIncome || {};
  const openTickets = Object.values(data?.tickets_by_priority || {})
    .reduce((sum, n) => sum + (Number(n) || 0), 0);

  // Each widget is shown only when the role can view its module.
  const showProjects = can('projects', 'view');
  const showTasks = can('tasks', 'view');
  const showTickets = can('support-tickets', 'view');
  const showAnnouncements = can('announcements', 'view');
  const showRow1 = showProjects || showTasks || showTickets || showAnnouncements;

  const showLeave = can('hr-leaves', 'view') || can('hr-employees', 'view');
  const showHolidays = can('hr-holidays', 'view');
  const showMeetings = can('meetings', 'view');
  const showEvents = can('events', 'view');
  // Middle section is split into two rows of three:
  //   Row A (people/time off): On Leave Today · Upcoming Leave · Upcoming Holidays
  //   Row B (calendar):        Upcoming Meetings · Pinned · Upcoming Events
  const showRowA = showLeave || showHolidays;
  const showRowB = showMeetings || showEvents;

  const showGoals = can('hr-goals', 'view');
  const showReviews = can('hr-reviews', 'view');
  const showGoalsReviews = showGoals || showReviews;

  return (
    <div className="space-y-4">
      {/* Row 1: Total Projects | Pending Tasks | Open Tickets | Announcements */}
      {showRow1 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {showProjects && (
            <KpiCard
              label={t('kpis.totalProjects')}
              value={formatNumberIntl(k.total_projects ?? 0)}
              icon="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
              color="primary"
              route={ROUTES.PROJECTS}
            />
          )}
          {showTasks && (
            <KpiCard
              label={t('kpis.pendingTasks')}
              value={formatNumberIntl(k.pending_tasks ?? 0)}
              hint={k.tasks_due_today ? t('kpis.tasksDueToday', { count: k.tasks_due_today }) : undefined}
              icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
              color="primary"
              route={ROUTES.TASKS}
            />
          )}
          {showTickets && (
            <KpiCard
              label={t('tickets.title')}
              value={formatNumberIntl(openTickets)}
              icon="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
              color="fuchsia"
              route={ROUTES.TICKETS}
            />
          )}
          {showAnnouncements && <AnnouncementCard announcement={announcement} loading={announcementLoading} />}
        </div>
      )}

      {/* Row 2a: Upcoming Meetings | Pinned | Upcoming Events */}
      {showRowB && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:auto-rows-[minmax(15rem,auto)]">
          {showMeetings && (
            <MeetingsSectionCard
              title={t('meetings.upcomingTitle')} subtitle={t('meetings.nextScheduled')} which="upcoming" items={upcoming} loading={meetingsLoading}
              emptyText={t('meetings.emptyUpcoming')} navigate={navigate}
              isPinnedSet={pinnedSet} onTogglePin={togglePin} titleClass="text-primary-700"
              headerAction={<ViewAllMeetingsButton />}
            />
          )}
          {showMeetings && (
            <MeetingsSectionCard
              title={t('meetings.pinnedTitle')} subtitle={t('meetings.pinnedSubtitle')} which="pinned" items={pinned} loading={meetingsLoading}
              emptyText={t('meetings.emptyPinned')} navigate={navigate}
              isPinnedSet={pinnedSet} onTogglePin={togglePin} isPinnedSection titleClass="text-primary-700"
              headerAction={<ViewAllMeetingsButton />}
            />
          )}
          {showEvents && <UpcomingEventsPanel items={data?.upcoming_events || []} />}
        </div>
      )}

      {/* Row 2b: Leave | Upcoming Holidays | Pending Follow-ups.
          For non-HR users (no leave/holiday access) the follow-ups panel renders
          full-width instead of as a lonely 1/3-width card. */}
      {showRowA ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:auto-rows-[minmax(15rem,auto)]">
          {showLeave && (
            <LeavePanel today={data?.on_leave_today || []} upcoming={data?.upcoming_leave || []} />
          )}
          {showHolidays && <UpcomingHolidaysPanel items={data?.upcoming_holidays || []} />}
          <PendingFollowUpsPanel items={data?.pending_follow_ups || []} onChanged={onRefresh} />
        </div>
      ) : (
        <PendingFollowUpsPanel items={data?.pending_follow_ups || []} onChanged={onRefresh} />
      )}

      {/* Goals & Reviews: active OKRs + open performance reviews */}
      {showGoalsReviews && (
        <section>
          <SectionHeading icon="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z">
            {t('sections.goalsReviews')}
          </SectionHeading>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {showGoals && <GoalsPanel items={data?.goals || []} />}
            {showReviews && <ReviewsPanel items={data?.reviews || []} />}
          </div>
        </section>
      )}
    </div>
  );
}

// First-run tour persistence: prefer server-side ui-preferences, fall back to
// localStorage so a "seen" flag is never lost. Auto-launches once for a brand-new
// or not-yet-finished internal user; never for clients; never blocks on error.
const TOUR_PREF_KEY = 'onboarding_tour_seen';
const TOUR_LS_KEY = 'nexcrm_tour_seen';

function tourSeenLocally() {
  try { return window.localStorage.getItem(TOUR_LS_KEY) === '1'; } catch { return false; }
}

function useFirstRunTour({ isClient }) {
  const [runTour, setRunTour] = useState(false);

  useEffect(() => {
    if (isClient) return undefined; // clients never see the tour
    let alive = true;

    (async () => {
      try {
        const prefs = await getUiPreferences();
        if (!alive) return;
        if (prefs?.[TOUR_PREF_KEY] || tourSeenLocally()) return; // already seen

        // Only auto-launch when the user still has setup to do (or we can't tell —
        // a brand-new user). A fully set-up returning user never gets the tour.
        let incomplete = true;
        try {
          const res = await workspaceService.setupProgress();
          const progress = res?.data?.progress;
          if (typeof progress === 'number') incomplete = progress < 100;
        } catch { /* default to showing it for genuinely new users */ }

        if (alive && incomplete) setRunTour(true);
      } catch { /* never block the dashboard on a tour decision */ }
    })();

    return () => { alive = false; };
  }, [isClient]);

  const finishTour = useCallback(() => {
    setRunTour(false);
    try { window.localStorage.setItem(TOUR_LS_KEY, '1'); } catch { /* ignore */ }
    updateUiPreference(TOUR_PREF_KEY, true).catch(() => {});
  }, []);

  return { runTour, finishTour };
}

export default function Dashboard() {
  const { can, user } = useAuth();
  const { t } = useTranslation('dashboard');
  const isClient = (user?.role?.slug || user?.role) === 'client';
  const { runTour, finishTour } = useFirstRunTour({ isClient });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  // Only show the HR/Finance tabs the role can view (Overview is always shown).
  const visibleTabs = useMemo(() => TABS.filter((tab) => {
    if (tab.id === 'hr') return can('hr-employees', 'view') || can('hr-leaves', 'view');
    if (tab.id === 'finance') return can('finance-overview', 'view');
    return true;
  }), [can]);
  const effectiveTab = visibleTabs.some((t) => t.id === activeTab) ? activeTab : 'overview';

  const [range, setRange] = useState(() => defaultRange()); // last 30 days

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardService.getAdvanced({ from: range.from, to: range.to });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the dashboard' }));
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const kpisWithIncome = useMemo(() => ({
    ...(data?.kpis || {}),
    income_total: data?.income?.total ?? 0,
    expense_total: data?.expense?.total ?? 0,
  }), [data]);

  const handleRangeChange = (next) => {
    // Ignore clears on the dashboard — the KPIs need a window, so fall back
    // to the last 30 days if the user wipes the range from the popover.
    if (!next.from || !next.to) {
      setRange(defaultRange());
      return;
    }
    setRange(next);
  };

  if (loading && !data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState message={t('loadingDashboard')} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <ErrorState message={error} onRetry={fetchData} />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      {/* PageHeader sets the canonical "Dashboard" title (consumed by TopHeader).
          With no actions it renders null, so the date-range control now sits on
          the tab row below instead of its own header row. */}
      <PageHeader title={t('title')} />

      {/* "Complete your setup" nudge — internal users only; self-hides once setup
          is complete or the card is dismissed. */}
      {!isClient && <DashboardSetupCard />}

      {/* Tab switcher (Overview | HR | Finance) with the date-range control on
          the same level, pinned to the right. */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabBar tabs={visibleTabs} active={effectiveTab} onChange={setActiveTab} />
          {/* Small bottom padding lifts the picker so it lines up with the tab
              labels — the tabs sit a touch higher because of their 2px active
              underline + 1px track below the text. */}
          <div className="pb-1">
            <DateRangePicker
              value={range}
              onChange={handleRangeChange}
              align="right"
              maxRangeDays={3650}
            />
          </div>
        </div>
      </div>

      {effectiveTab === 'overview' && (
        <OverviewTab
          data={data}
          kpisWithIncome={kpisWithIncome}
          onRefresh={fetchData}
        />
      )}
      {effectiveTab === 'hr' && <HrTab data={data} onRefresh={fetchData} />}
      {effectiveTab === 'finance' && <FinanceTab data={data} />}

      {/* Lightweight first-run tour — internal users only, shown once. */}
      <OnboardingTour run={runTour} onFinish={finishTour} />
    </div>
  );
}
