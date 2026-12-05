import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button, Badge, RecordDetailShell, LoadingState, ErrorState, EmptyState,
} from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import UserAvatar from '../../components/ui/UserAvatar';
import Tooltip from '../../components/ui/Tooltip';
import AssignPlanModal from '../../components/admin/AssignPlanModal';
import superAdminService from '../../services/superAdminService';
import planService from '../../services/planService';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import {
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';

const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  users: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  support: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
};

// subscription_state → badge color + label.
const SUBSCRIPTION_STATE = {
  active: { color: 'green', labelKey: 'subActive' },
  trialing: { color: 'blue', labelKey: 'subTrialing' },
  inactive: { color: 'gray', labelKey: 'subInactive' },
  none: { color: 'gray', labelKey: 'subNone' },
  disabled: { color: 'red', labelKey: 'subDisabled' },
};

const ROLE_COLORS = {
  'super-admin': 'bg-amber-50 text-amber-700 border-amber-200',
  organization: 'bg-primary-50 text-primary-700 border-primary-200',
  sales: 'bg-purple-50 text-purple-700 border-purple-200',
  'support-agent': 'bg-teal-50 text-teal-700 border-teal-200',
  employee: 'bg-gray-100 text-gray-700 border-gray-200',
  client: 'bg-orange-50 text-orange-700 border-orange-200',
};

function StatusBadge({ active }) {
  const { t } = useTranslation('admin');
  return active ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 border border-green-200">
      <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
      {t('shared.active')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
      {t('shared.disabled')}
    </span>
  );
}

function StatTile({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-center">
      <p className="text-xl font-bold text-slate-900 tabular-nums">{value ?? 0}</p>
      <p className="mt-0.5 text-xs text-slate-500">{label}</p>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-4 py-1.5">
      <span className="flex-shrink-0 text-xs text-slate-500">{label}</span>
      <span className="min-w-0 truncate text-sm text-slate-800 text-end">{value ?? '—'}</span>
    </div>
  );
}

const USAGE_FIELDS = [
  { key: 'users', labelKey: 'shared.users' },
  { key: 'companies', labelKey: 'orgDetail.companies' },
  { key: 'contacts', labelKey: 'orgDetail.contacts' },
  { key: 'leads', labelKey: 'orgDetail.leads' },
  { key: 'deals', labelKey: 'orgDetail.deals' },
  { key: 'projects', labelKey: 'orgDetail.projects' },
  { key: 'tickets', labelKey: 'orgDetail.tickets' },
];

export default function OrganizationDetail() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [allPlans, setAllPlans] = useState([]);
  const [assignPlanOpen, setAssignPlanOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchOrg = useCallback(({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    superAdminService.getOrganization(id)
      .then((res) => setOrg(res.data))
      .catch((err) => setError(getErrorMessage(err, { action: 'load', entity: 'the organization' })))
      .finally(() => { if (!silent) setLoading(false); });
  }, [id]);

  useEffect(() => { fetchOrg(); }, [fetchOrg]);

  useEffect(() => {
    // Super-admin context: fetch ALL plans (incl. inactive) so an org's current
    // assignment always resolves in the picker — not the public active-only list.
    planService.getAll({ per_page: 100 })
      .then((res) => {
        const payload = res.data;
        const list = Array.isArray(payload) ? payload : payload?.items ?? payload?.plans ?? payload?.data ?? [];
        setAllPlans(list);
      })
      .catch((err) => toast.error(getErrorMessage(err, { action: 'load', entity: 'plans' })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAssignPlan = async (targetOrg, planId, trialDaysOverride) => {
    try {
      await superAdminService.assignPlan(targetOrg.id, planId, trialDaysOverride);
      setAssignPlanOpen(false);
      toast.success(t('orgDetail.planUpdated'));
      fetchOrg({ silent: true });
    } catch (err) {
      setAssignPlanOpen(false);
      toast.error(getErrorMessage(err, { action: 'update', entity: 'plan' }));
    }
  };

  const handleToggle = async () => {
    if (!org || toggling) return;
    const ok = await confirm({
      title: org.is_active ? t('organizations.disableOrg') : t('organizations.activateOrg'),
      message: org.is_active
        ? t('orgDetail.disableMessage', { name: org.name })
        : t('organizations.activateMessage', { name: org.name }),
      confirmLabel: org.is_active ? t('organizations.yesDisable') : t('organizations.yesActivate'),
      variant: org.is_active ? 'danger' : 'info',
      requireText: false,
    });
    if (!ok) return;
    setToggling(true);
    try {
      await superAdminService.toggleOrganization(org.id);
      // Refetch (silent) so the server-derived subscription_state/disabled_at
      // refresh too — a local is_active flip leaves the header badge stale.
      fetchOrg({ silent: true });
      toast.success(org.is_active ? t('orgDetail.orgDisabled') : t('orgDetail.orgActivated'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'organization' }));
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!org || deleting) return;
    const ok = await confirm({
      title: t('organizations.deleteOrg'),
      message: t('orgDetail.deleteMessage', { name: org.name }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await superAdminService.deleteOrganization(org.id);
      toast.success(t('orgDetail.orgDeleted'));
      navigate(ROUTES.SUPER_ADMIN_ORGANIZATIONS);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'organization' }));
      setDeleting(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchOrg} />;
  if (!org) return <EmptyState title={t('orgDetail.notFound')} />;

  const recentUsers = org.recent_users || [];
  const systemTickets = org.system_tickets || [];
  const counts = org.counts || {};
  const stateMeta = SUBSCRIPTION_STATE[org.subscription_state] || SUBSCRIPTION_STATE.none;
  const plan = org.plan;

  // Badge the TRUE per-org totals (from withCount) so they agree with the Usage
  // card — the tables themselves only show the 10 most recent (backend cap).
  const tabs = [
    { key: 'overview', label: t('orgDetail.overview'), icon: ICONS.overview },
    { key: 'users', label: t('shared.users'), icon: ICONS.users, count: counts.users ?? recentUsers.length },
    { key: 'support', label: t('orgDetail.support'), icon: ICONS.support, count: counts.system_tickets ?? systemTickets.length },
  ];

  const headerBadges = (
    <>
      <StatusBadge active={org.is_active} />
      {plan ? <Badge color="violet">{plan.name}</Badge> : <span className="text-xs italic text-slate-400">{t('shared.noPlan')}</span>}
    </>
  );

  const headerActions = (
    <>
      <Tooltip title={t('organizations.assignPlan')} description={t('organizations.assignPlanDesc')}>
        <span className="inline-flex">
          <Button variant="secondary" onClick={() => setAssignPlanOpen(true)}>{t('organizations.assignPlan')}</Button>
        </span>
      </Tooltip>
      <Tooltip
        title={org.is_active ? t('organizations.disableOrg') : t('organizations.activateOrg')}
        description={org.is_active ? t('organizations.disableOrgDesc') : t('organizations.activateOrgDesc')}
      >
        <span className="inline-flex">
          <Button
            variant={org.is_active ? 'secondary' : 'primary'}
            onClick={handleToggle}
            disabled={toggling}
          >
            {toggling ? t('shared.saving') : org.is_active ? t('organizations.disable') : t('organizations.activate')}
          </Button>
        </span>
      </Tooltip>
      <Tooltip title={t('organizations.deleteOrg')} description={t('organizations.deleteOrgDesc')}>
        <span className="inline-flex">
          <Button variant="danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? tc('actions.deleting') : tc('actions.delete')}
          </Button>
        </span>
      </Tooltip>
    </>
  );

  /* ── Overview tab ─────────────────────────────────────────────────────── */
  const renderOverview = () => (
    <div className="space-y-6">
      {/* Usage grid */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">{t('orgDetail.usage')}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {USAGE_FIELDS.map((f) => (
            <StatTile key={f.key} label={t(f.labelKey)} value={counts[f.key]} />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Owner */}
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('orgDetail.ownerTitle')}</h3>
          {org.owner ? (
            <div className="flex items-center gap-3">
              <UserAvatar user={{ name: org.owner.name, avatar_url: org.owner.avatar_url }} size={40} className="flex-shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{org.owner.name}</p>
                <p className="truncate text-xs text-slate-500">{org.owner.email}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {t('orgDetail.lastLoginLine', { value: org.owner.last_login_at ? formatDate(org.owner.last_login_at) : t('shared.never') })}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400">{t('orgDetail.noOwner')}</p>
          )}

          <div className="mt-4 border-t border-slate-100 pt-3">
            <InfoRow label={t('shared.email')} value={org.email} />
            <InfoRow label={t('orgDetail.phone')} value={formatPhoneDisplay(org.phone)} />
            <InfoRow
              label={t('orgDetail.website')}
              value={org.website
                ? <a href={org.website} target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">{org.website}</a>
                : '—'}
            />
            <InfoRow label={t('orgDetail.industry')} value={org.industry} />
            <InfoRow label={t('orgDetail.size')} value={org.size} />
            <InfoRow label={t('shared.created')} value={org.created_at ? formatDate(org.created_at) : '—'} />
          </div>
        </div>

        {/* Plan & Subscription */}
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t('orgDetail.planSubscription')}</h3>
            <Tooltip title={t('orgDetail.changePlan')} description={t('orgDetail.changePlanDesc')}>
              <button onClick={() => setAssignPlanOpen(true)} className="text-xs font-medium text-primary-600 hover:text-primary-700">
                {t('orgDetail.change')}
              </button>
            </Tooltip>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">{plan ? plan.name : t('orgDetail.noPlanAssigned')}</p>
              {plan && (
                <p className="text-xs text-slate-500">
                  {Number(plan.price) === 0 ? t('orgDetail.free') : t('orgDetail.priceLabel', { price: Number(plan.price).toFixed(0), interval: plan.billing_interval })}
                </p>
              )}
            </div>
            <Badge color={stateMeta.color}>{t(`orgDetail.${stateMeta.labelKey}`)}</Badge>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3">
            <InfoRow label={t('orgDetail.subscribed')} value={org.subscribed_at ? formatDate(org.subscribed_at) : '—'} />
            <InfoRow label={t('orgDetail.trialEnds')} value={org.trial_ends_at ? formatDate(org.trial_ends_at) : '—'} />
            {plan?.trial_days != null && <InfoRow label={t('orgDetail.planTrial')} value={t('orgDetail.trialDays', { count: plan.trial_days })} />}
          </div>

          {plan?.features?.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-medium text-slate-500">{t('orgDetail.features')}</p>
              <ul className="space-y-1">
                {plan.features.map((f, i) => (
                  <li key={`${f}-${i}`} className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span className="text-emerald-500">✓</span> {f}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  /* ── Users tab ────────────────────────────────────────────────────────── */
  const renderUsers = () => (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      {recentUsers.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-400">{t('orgDetail.noUsers')}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.user')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.role')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.status')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.lastLogin')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {recentUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar user={{ name: u.name, avatar_url: u.avatar_url }} size={32} className="flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{u.name}</p>
                        <p className="truncate text-xs text-slate-400">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.role
                      ? <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border ${ROLE_COLORS[u.role?.slug] ?? 'bg-gray-100 text-gray-700 border-gray-200'}`}>{u.role.name}</span>
                      : <span className="text-sm text-slate-400">—</span>}
                  </td>
                  <td className="px-4 py-3"><StatusBadge active={u.is_active} /></td>
                  <td className="px-4 py-3 text-sm text-slate-500">
                    {u.last_login_at ? formatDate(u.last_login_at) : <span className="text-slate-400">{t('shared.never')}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {counts.users > recentUsers.length && (
            <p className="border-t border-slate-100 px-4 py-2.5 text-center text-xs text-slate-400">
              {t('orgDetail.showingUsers', { shown: recentUsers.length, total: counts.users })}{' '}
              <button
                type="button"
                onClick={() => navigate(`${ROUTES.SUPER_ADMIN_USERS}?organization_id=${org.id}`)}
                className="font-medium text-primary-600 hover:underline"
              >
                {t('orgDetail.viewAllUsers')}
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );

  /* ── Support tab ──────────────────────────────────────────────────────── */
  const renderSupport = () => (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      {systemTickets.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-400">{t('orgDetail.noTickets')}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('orgDetail.subject')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.status')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('tickets.priorityLabel')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('orgDetail.replies')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('orgDetail.requester')}</th>
                <th className="px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.created')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {systemTickets.map((t) => (
                <tr
                  key={t.id}
                  className="cursor-pointer hover:bg-slate-50"
                  onClick={() => navigate(`${ROUTES.SUPER_ADMIN_SYSTEM_TICKETS}?ticket=${t.id}`)}
                >
                  <td className="px-4 py-3 text-sm font-medium text-slate-800">{t.subject}</td>
                  <td className="px-4 py-3"><Badge color={TICKET_STATUS_BADGE_COLOR[t.status] || 'gray'}>{TICKET_STATUS_LABELS[t.status] || t.status || '—'}</Badge></td>
                  <td className="px-4 py-3"><Badge color={TICKET_PRIORITY_BADGE_COLOR[t.priority] || 'gray'}>{TICKET_PRIORITY_LABELS[t.priority] || t.priority || '—'}</Badge></td>
                  <td className="px-4 py-3 text-sm text-slate-600 tabular-nums">{t.replies_count ?? 0}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{t.requester?.name ?? '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-500">{t.created_at ? formatDate(t.created_at) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(counts.system_tickets ?? 0) > systemTickets.length && (
            <p className="border-t border-slate-100 px-4 py-2.5 text-center text-xs text-slate-400">
              {t('orgDetail.showingTickets', { shown: systemTickets.length, total: counts.system_tickets })}{' '}
              <button
                type="button"
                onClick={() => navigate(ROUTES.SUPER_ADMIN_SYSTEM_TICKETS)}
                className="font-medium text-primary-600 hover:underline"
              >
                {t('orgDetail.viewAll')}
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <RecordDetailShell
        pageTitle={org.name}
        title={org.name}
        badges={headerBadges}
        subtitle={org.slug}
        onBack={() => navigate(ROUTES.SUPER_ADMIN_ORGANIZATIONS)}
        backLabel={t('orgDetail.backLabel')}
        actions={headerActions}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'overview' && renderOverview()}
        {activeTab === 'users' && renderUsers()}
        {activeTab === 'support' && renderSupport()}
      </RecordDetailShell>

      <AssignPlanModal
        org={assignPlanOpen ? org : null}
        plans={allPlans}
        onConfirm={handleAssignPlan}
        onCancel={() => setAssignPlanOpen(false)}
      />

      <ConfirmDialogEl />
    </>
  );
}
