import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Badge, Button, StatRow, LoadingState, ErrorState } from '../../components';
import { HorizontalBarList } from '../../components/charts';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import { QUICK_ADD_GROUPS, matchesRole } from '../../components/quick-add/QuickAddMenu';
import { useToast } from '../../components/ui/Toast';
import dashboardService from '../../services/dashboardService';
import useAuth from '../../hooks/useAuth';
import { permissionKeyForPath } from '../../config/navigation';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency, formatDate, capitalize } from '../../utils/formatters';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import { ICONS } from '../sales/salesChartConstants';

// Period presets accepted by GET /dashboard/crm?range=. Persisted the same way
// the Sales Reporting page persists its window: the URL is the source of truth,
// localStorage is the fallback when no querystring is present.
const RANGE_PRESETS = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'ytd', label: 'YTD' },
];
const DEFAULT_RANGE = '30d';
const RANGE_STORAGE_KEY = 'nexcrm_crm_overview_range';
const isValidRange = (id) => RANGE_PRESETS.some((p) => p.id === id);

function readInitialRange() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('range');
    if (isValidRange(fromUrl)) return fromUrl;
    const stored = window.localStorage.getItem(RANGE_STORAGE_KEY);
    if (isValidRange(stored)) return stored;
  } catch {
    // Malformed URL / storage unavailable — fall through to the default.
  }
  return DEFAULT_RANGE;
}

// Extra tile icons not covered by the shared sales set (SVG path `d`).
const TILE_ICONS = {
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18zm0-4.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM12 12h.01',
  briefcase: 'M20.25 14.15v4.075c0 1.313-.964 2.43-2.27 2.58a48.4 48.4 0 01-11.96 0c-1.306-.15-2.27-1.267-2.27-2.58v-4.075M20.25 14.15A2.25 2.25 0 0022.5 11.9V8.1a2.25 2.25 0 00-2.25-2.25H3.75A2.25 2.25 0 001.5 8.1v3.8a2.25 2.25 0 002.25 2.25m16.5 0H3.75M9 5.85V4.5A1.5 1.5 0 0110.5 3h3A1.5 1.5 0 0115 4.5v1.35',
  clipboard: 'M9 12.75L11.25 15 15 9.75M8.25 4.5h7.5a2.25 2.25 0 012.25 2.25v12A2.25 2.25 0 0115.75 21h-7.5A2.25 2.25 0 016 18.75v-12A2.25 2.25 0 018.25 4.5zM9 3.75h6v1.5H9z',
  bank: 'M3 10.5h18M4.5 10.5v7.5m3.75-7.5v7.5m7.5-7.5v7.5m3.75-7.5v7.5M2.25 21h19.5M12 3l9 4.5H3L12 3z',
};

// Record types a follow-up / task can hang off → their detail route.
const RECORD_ROUTES = {
  contact: ROUTES.CONTACT_DETAILS,
  company: ROUTES.COMPANY_DETAILS,
  lead: ROUTES.LEAD_DETAILS,
  deal: ROUTES.DEAL_DETAILS,
  ticket: ROUTES.TICKET_DETAILS,
};

// `followable_type` may arrive as a bare key ("deal") or a fully-qualified class
// name — normalise on the last namespace segment, lower-cased.
function recordRoute(type, id) {
  if (!type || !id) return null;
  const key = String(type).split('\\').pop().toLowerCase();
  const route = RECORD_ROUTES[key];
  return route ? route.replace(':id', id) : null;
}

const pad = (n) => String(n).padStart(2, '0');
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
// Past-due check on a date or datetime string, compared by calendar day.
const isPast = (value) => !!value && String(value).slice(0, 10) < todayIso();

const PRIORITY_COLOR = { urgent: 'red', high: 'orange', medium: 'yellow', low: 'green' };

export default function CrmOverview() {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const toast = useToast();
  const { user, can } = useAuth();
  const [, setSearchParams] = useSearchParams();
  usePageTitle(t('crm:overview.pageTitle'));

  const [range, setRange] = useState(readInitialRange);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [followUpOpen, setFollowUpOpen] = useState(false);

  const fetchData = async (r = range) => {
    try {
      setLoading(true);
      setError(null);
      const res = await dashboardService.crm({ range: r });
      setData(res.data);
    } catch (err) {
      const message = getErrorMessage(err, { action: 'load', entity: 'the CRM overview' });
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(range); /* eslint-disable-next-line */ }, [range]);

  // Mirror the active range into the URL + localStorage so a bookmark / reload reopens it.
  useEffect(() => {
    setSearchParams({ range }, { replace: true });
    try { window.localStorage.setItem(RANGE_STORAGE_KEY, range); } catch { /* storage unavailable — URL still carries it */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  // Quick actions reuse the LIVE Quick Add config (same items, same role +
  // permission gate as the top-bar menu) — CRM section + the Follow-up action.
  const userRole = user?.role?.slug || user?.role || '';
  const quickActions = useMemo(() => {
    const crm = QUICK_ADD_GROUPS.find((g) => g.section === 'CRM')?.items || [];
    const followUp = (QUICK_ADD_GROUPS.find((g) => g.section === 'Work')?.items || []).filter((i) => i.action === 'follow-up');
    return [...crm, ...followUp].filter((item) =>
      matchesRole(item.roles, userRole)
      && can(permissionKeyForPath(item.path ? item.path.split('?')[0] : ''), 'create'),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userRole, can]);

  // Identical to TopHeader.handleQuickAddItem: path items open the list page's
  // create modal via ?action=create; the Follow-up item opens FollowUpFormModal.
  const runQuickAction = (item) => {
    if (item.action === 'follow-up') { setFollowUpOpen(true); return; }
    navigate(item.direct ? item.path : `${item.path}?action=create`);
  };
  const quickActionLabel = (item) => (item.action === 'follow-up' ? t('crm:overview.addFollowUp') : t('crm:overview.newItem', { label: item.label }));

  const kpis = data?.kpis || {};

  const dealStageRows = useMemo(() => {
    const valueMap = data?.deals_by_stage?.value || {};
    const countMap = data?.deals_by_stage?.count || {};
    return Object.entries(valueMap).map(([stage, value]) => ({
      stage,
      label: capitalize(stage),
      value: Number(value) || 0,
      meta: t('crm:overview.dealCount', { count: countMap[stage] || 0 }),
    }));
  }, [data]);

  const leadStageRows = useMemo(
    () => Object.entries(data?.leads_by_stage || {}).map(([stage, count]) => ({ stage, label: capitalize(stage), value: Number(count) || 0 })),
    [data],
  );

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => fetchData(range)} />;
  if (!data) return null;

  const stats = [
    { key: 'contacts', label: t('crm:fields.contacts'), value: kpis.contacts || 0, subtitle: t('crm:overview.newSubtitle', { count: kpis.contacts_new || 0 }), icon: ICONS.users, onClick: () => navigate(ROUTES.CONTACTS) },
    { key: 'leads', label: t('crm:fields.leads'), value: kpis.leads_open || 0, subtitle: t('crm:overview.leadsSubtitle', { newCount: kpis.leads_new || 0, wonCount: kpis.leads_won || 0 }), icon: TILE_ICONS.target, bg: 'bg-amber-50', iconColor: 'text-amber-600', onClick: () => navigate(ROUTES.LEADS) },
    { key: 'clients', label: t('crm:fields.clients'), value: kpis.clients || 0, subtitle: t('crm:overview.activeSubtitle', { count: kpis.clients_active || 0 }), icon: ICONS.users, onClick: () => navigate(ROUTES.CLIENTS) },
    { key: 'projects', label: t('crm:overview.activeProjects'), value: kpis.active_projects || 0, icon: TILE_ICONS.briefcase, bg: 'bg-violet-50', iconColor: 'text-violet-600', onClick: () => navigate(`${ROUTES.PROJECTS}?status=in_progress`) },
    {
      key: 'tasks',
      label: t('crm:fields.dueTasks'),
      value: kpis.due_tasks || 0,
      icon: TILE_ICONS.clipboard,
      subtitle: kpis.overdue_tasks ? <span className="text-rose-600">{t('crm:overview.overdueCount', { count: kpis.overdue_tasks })}</span> : t('crm:overview.noneOverdue'),
      bg: kpis.overdue_tasks ? 'bg-rose-50' : 'bg-primary-50',
      iconColor: kpis.overdue_tasks ? 'text-rose-600' : 'text-primary-700',
      onClick: () => navigate(ROUTES.TASKS),
    },
    { key: 'revenue', label: t('crm:shared.revenue'), value: formatCurrency(kpis.won_value || 0), subtitle: t('crm:overview.wonSubtitle', { count: kpis.won_count || 0 }), icon: ICONS.won, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => navigate(`${ROUTES.DEALS}?stage=won`) },
    { key: 'pipeline', label: t('crm:fields.pipeline'), value: formatCurrency(kpis.pipeline_value || 0), subtitle: t('crm:overview.openSubtitle', { count: kpis.open_deals || 0 }), icon: ICONS.pipeline, onClick: () => navigate(ROUTES.DEALS) },
    { key: 'collected', label: t('crm:overview.collected'), value: formatCurrency(kpis.collected || 0), subtitle: t('crm:overview.invoicedSubtitle', { amount: formatCurrency(kpis.invoiced || 0) }), icon: TILE_ICONS.bank, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => navigate(ROUTES.FINANCE_INVOICES) },
  ];

  const dueTasks = data.due_tasks || [];
  const followUps = data.pending_follow_ups || [];
  const recent = data.recent || {};

  return (
    <div>
      {/* Header row: quick actions (left) + period selector (right) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{t('crm:overview.quickActions')}</span>
          {quickActions.map((item) => (
            <Button key={item.action || item.path} variant="secondary" onClick={() => runQuickAction(item)}>
              {quickActionLabel(item)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {RANGE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setRange(p.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  range === p.id ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Button variant="secondary" onClick={() => navigate(ROUTES.DEALS)}>{t('crm:overview.viewDeals')}</Button>
        </div>
      </div>

      <StatRow stats={stats} className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8" />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left column: due CRM tasks + pending follow-ups */}
        <div className="space-y-4">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:overview.dueCrmTasks')}</h3>
              <button type="button" onClick={() => navigate(ROUTES.TASKS)} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('crm:shared.viewAll')}</button>
            </div>
            {dueTasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{t('crm:overview.noTasksDue')}</p>
            ) : (
              <div className="space-y-1">
                {dueTasks.map((task) => {
                  const record = task.contact || task.company;
                  const recordHref = task.contact
                    ? recordRoute('contact', task.contact.id)
                    : (task.company ? recordRoute('company', task.company.id) : null);
                  const overdue = isPast(task.due_date) && task.status !== 'completed';
                  return (
                    <div key={task.id} className="flex items-center justify-between gap-3 rounded-lg border-b border-slate-100 px-2 py-2 last:border-0 hover:bg-slate-50">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => navigate(ROUTES.TASK_DETAILS.replace(':id', task.id))}
                          className="block max-w-full truncate text-start text-sm font-medium text-slate-800 hover:text-primary-700"
                        >
                          {task.title}
                        </button>
                        <p className="truncate text-xs text-slate-400">
                          {record && recordHref ? (
                            <button type="button" onClick={() => navigate(recordHref)} className="hover:text-primary-700">{record.name}</button>
                          ) : (
                            <span>{t('crm:shared.noLinkedRecord')}</span>
                          )}
                          {' · '}
                          {task.assignee?.name || t('crm:fields.unassigned')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {task.priority && <Badge color={PRIORITY_COLOR[task.priority] || 'gray'}>{capitalize(task.priority)}</Badge>}
                        <span className={`text-xs tabular-nums ${overdue ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>
                          {task.due_date ? formatDate(task.due_date) : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('crm:overview.pendingFollowUps')}</h3>
              <span className="text-xs text-slate-400">{t('crm:overview.pendingCount', { count: kpis.pending_follow_ups || 0 })}</span>
            </div>
            {followUps.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{t('crm:overview.noFollowUpsPending')}</p>
            ) : (
              <div className="space-y-1">
                {followUps.map((f) => {
                  const href = recordRoute(f.followable_type, f.followable_id);
                  const overdue = isPast(f.due_at);
                  const inner = (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{f.title}</p>
                        <p className="truncate text-xs text-slate-400">{f.followable_name || t('crm:shared.noLinkedRecord')}</p>
                      </div>
                      <span className={`shrink-0 text-xs tabular-nums ${overdue ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>
                        {f.due_at ? formatDate(f.due_at) : '—'}
                      </span>
                    </>
                  );
                  return href ? (
                    <button key={f.id} type="button" onClick={() => navigate(href)} className="flex w-full items-center justify-between gap-3 rounded-lg border-b border-slate-100 px-2 py-2 text-start last:border-0 hover:bg-slate-50">
                      {inner}
                    </button>
                  ) : (
                    <div key={f.id} className="flex items-center justify-between gap-3 border-b border-slate-100 px-2 py-2 last:border-0">{inner}</div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right column: deals by stage, leads by stage, recent records */}
        <div className="space-y-4">
          <HorizontalBarList
            title={t('crm:overview.dealsByStage')}
            subtitle={t('crm:overview.dealsByStageSubtitle')}
            data={dealStageRows}
            formatValue={(v) => formatCurrency(v)}
            emptyHint={t('crm:overview.noDealsYet')}
            onItemClick={(r) => navigate(`${ROUTES.DEALS}?stage=${encodeURIComponent(r.stage)}`)}
          />
          <HorizontalBarList
            title={t('crm:overview.leadsByStage')}
            subtitle={t('crm:overview.leadsByStageSubtitle')}
            data={leadStageRows}
            emptyHint={t('crm:overview.noLeadsYet')}
            onItemClick={(r) => navigate(`${ROUTES.LEADS}?stage=${encodeURIComponent(r.stage)}`)}
          />
          <Card>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('crm:overview.recent')}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <RecentList
                title={t('crm:fields.contacts')}
                items={recent.contacts}
                empty={t('crm:overview.noRecentContacts')}
                onViewAll={() => navigate(ROUTES.CONTACTS)}
                render={(c) => ({ href: ROUTES.CONTACT_DETAILS.replace(':id', c.id), primary: c.name, secondary: c.company || c.email || '' })}
              />
              <RecentList
                title={t('crm:fields.leads')}
                items={recent.leads}
                empty={t('crm:overview.noRecentLeads')}
                onViewAll={() => navigate(ROUTES.LEADS)}
                render={(l) => ({ href: ROUTES.LEAD_DETAILS.replace(':id', l.id), primary: l.title, secondary: [capitalize(l.stage || ''), l.source ? capitalize(l.source) : null].filter(Boolean).join(' · ') })}
              />
              <RecentList
                title={t('crm:fields.deals')}
                items={recent.deals}
                empty={t('crm:overview.noRecentDeals')}
                onViewAll={() => navigate(ROUTES.DEALS)}
                render={(d) => ({ href: ROUTES.DEAL_DETAILS.replace(':id', d.id), primary: d.title, secondary: `${formatCurrency(d.value || 0)} · ${capitalize(d.stage || '')}` })}
              />
            </div>
          </Card>
        </div>
      </div>

      <FollowUpFormModal
        open={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        onCreated={() => fetchData(range)}
      />
    </div>
  );
}

// Compact "recent records" column: title, the returned rows as links, honest empty text.
function RecentList({ title, items = [], empty, onViewAll, render }) {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const rows = Array.isArray(items) ? items : [];
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
        <button type="button" onClick={onViewAll} className="text-[10px] font-medium text-primary-600 hover:text-primary-700">{t('crm:shared.viewAll')}</button>
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-0.5">
          {rows.map((row) => {
            const { href, primary, secondary } = render(row);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => navigate(href)}
                  className="block w-full rounded-md px-1.5 py-1 text-start hover:bg-slate-50"
                >
                  <p className="truncate text-xs font-medium text-slate-800">{primary}</p>
                  {secondary ? <p className="truncate text-[11px] text-slate-400">{secondary}</p> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
