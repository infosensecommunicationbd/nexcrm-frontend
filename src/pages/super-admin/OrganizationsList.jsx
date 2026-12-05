import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Modal, RecordsView, LoadingState, ErrorState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import UserAvatar from '../../components/ui/UserAvatar';
import Tooltip from '../../components/ui/Tooltip';
import AssignPlanModal from '../../components/admin/AssignPlanModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import superAdminService from '../../services/superAdminService';
import planService from '../../services/planService';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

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

function PlanBadge({ plan, trialEndsAt }) {
  const { t } = useTranslation('admin');
  if (!plan) {
    return <span className="text-xs text-gray-400 italic">{t('shared.noPlan')}</span>;
  }
  const isTrialing = trialEndsAt && new Date(trialEndsAt) > new Date();
  return (
    <div>
      <span className="inline-flex items-center rounded-full bg-purple-50 border border-purple-200 px-2.5 py-0.5 text-xs font-medium text-purple-700">
        {plan.name}
      </span>
      {isTrialing && (
        <p className="text-[10px] text-primary-500 mt-0.5">
          {t('organizations.trialUntil', { date: new Date(trialEndsAt).toLocaleDateString() })}
        </p>
      )}
    </div>
  );
}

function OrgUsersDrawer({ org, onClose, onViewAll }) {
  const { t } = useTranslation('admin');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const load = useCallback(() => {
    if (!org) return;
    setLoading(true);
    setLoadError(null);
    superAdminService.getOrganizationUsers(org.id, { per_page: 100 })
      .then((res) => setUsers(res.data?.users?.data ?? []))
      .catch((err) => setLoadError(getErrorMessage(err, { action: 'load', entity: 'users' })))
      .finally(() => setLoading(false));
  }, [org]);

  useEffect(() => { load(); }, [load]);

  return (
    <Modal
      isOpen={!!org}
      onClose={onClose}
      title={org ? t('organizations.usersTitle', { name: org.name }) : t('organizations.usersTitleFallback')}
      placement="right"
      size="md"
    >
      {!org ? null : (
        <div className="-mx-6 -my-4">
          <p className="px-6 pt-4 pb-3 text-xs text-gray-400">
            {t('organizations.totalUsers', { count: org.users_count })}
          </p>
          {loading ? (
            <LoadingState message={t('organizations.loadingUsers')} className="py-12" spinnerClassName="h-8 w-8" />
          ) : loadError ? (
            <div className="px-6 py-8"><ErrorState message={loadError} onRetry={load} /></div>
          ) : users.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">{t('organizations.noUsersInOrg')}</div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.user')}</th>
                  <th className="px-6 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.role')}</th>
                  <th className="px-6 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={{ name: u.name, avatar_url: u.avatar_url }} size={32} className="flex-shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3 text-xs font-medium text-slate-600">{u.role?.name ?? '—'}</td>
                    <td className="px-6 py-3"><StatusBadge active={u.is_active} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && !loadError && (
            <div className="border-t border-slate-100 px-6 py-3 text-center">
              <button
                type="button"
                onClick={() => onViewAll?.(org)}
                className="text-xs font-medium text-primary-600 hover:underline"
              >
                {t('organizations.viewAllUsers')}
              </button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

const statusFilterOptions = (t) => [
  { value: '', label: t('shared.allStatuses') },
  { value: 'active', label: t('shared.active') },
  { value: 'disabled', label: t('shared.disabled') },
];

export default function OrganizationsList() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [orgs, setOrgs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [allPlans, setAllPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [page, setPage] = useState(1);
  const [toggling, setToggling] = useState(null);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [assignPlanOrg, setAssignPlanOrg] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]);

  const statusFilter = filterValues.status || '';

  useEffect(() => {
    // Super-admin context: fetch ALL plans (incl. inactive) so a current
    // assignment to a retired plan still resolves in the picker.
    planService.getAll({ per_page: 100 })
      .then((res) => {
        const payload = res.data;
        const list = Array.isArray(payload) ? payload : payload?.items ?? payload?.plans ?? payload?.data ?? [];
        setAllPlans(list);
      })
      .catch((err) => toast.error(getErrorMessage(err, { action: 'load', entity: 'plans' })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchOrgs = useCallback((params = {}) => {
    setLoading(true);
    setError(null);
    superAdminService.getOrganizations(params)
      .then((res) => {
        setOrgs(res.data?.data ?? []);
        setMeta(res.data);
      })
      .catch((err) => setError(getErrorMessage(err, { action: 'load', entity: 'organizations' })))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => fetchOrgs({ search, status: statusFilter, page }), 300);
    return () => clearTimeout(t);
  }, [fetchOrgs, search, statusFilter, page]);

  const handleToggle = async (org) => {
    if (toggling) return;
    const ok = await confirm({
      title: org.is_active ? t('organizations.disableOrg') : t('organizations.activateOrg'),
      message: org.is_active
        ? t('organizations.disableMessage', { name: org.name, count: org.users_count })
        : t('organizations.activateMessage', { name: org.name }),
      confirmLabel: org.is_active ? t('organizations.yesDisable') : t('organizations.yesActivate'),
      variant: org.is_active ? 'danger' : 'info',
      requireText: false,
    });
    if (!ok) return;
    setToggling(org.id);
    try {
      await superAdminService.toggleOrganization(org.id);
      toast.success(org.is_active ? t('organizations.disabledToast', { name: org.name }) : t('organizations.activatedToast', { name: org.name }));
      // Refetch so the Active/Disabled metric cards (server summary) stay true.
      fetchOrgs({ search, status: statusFilter, page });
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'organization' }));
    } finally {
      setToggling(null);
    }
  };

  const handleAssignPlan = async (org, planId, trialDaysOverride) => {
    try {
      const res = await superAdminService.assignPlan(org.id, planId, trialDaysOverride);
      toast.success(res?.message || t('organizations.planUpdated'));
      setAssignPlanOrg(null);
      // Refetch so the With Plan metric card stays true.
      fetchOrgs({ search, status: statusFilter, page });
    } catch (err) {
      // Keep the modal open so the admin can retry.
      toast.error(getErrorMessage(err, { action: 'update', entity: 'plan' }));
    }
  };

  const handleDelete = async (org) => {
    if (deleting) return;
    const ok = await confirm({
      title: t('organizations.deleteOrg'),
      message: t('organizations.deleteMessage', { name: org.name, count: org.users_count }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await superAdminService.deleteOrganization(org.id);
      toast.success(t('organizations.deletedToast', { name: org.name }));
      // Refetch so the metric cards and pagination stay true.
      fetchOrgs({ search, status: statusFilter, page });
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'organization' }));
    } finally {
      setDeleting(false);
    }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchOrgs({ search, status: statusFilter, page }),
    remove: (id) => superAdminService.deleteOrganization(id),
    entityLabel: 'organizations',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const columns = [
    {
      key: 'name', label: t('shared.name'), sortable: false,
      render: (v, org) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); navigate(`/super-admin/organizations/${org.id}`); }}
          className="text-start"
        >
          <p className="text-sm font-semibold text-primary-600 hover:underline">{v}</p>
          <p className="text-xs text-gray-400">{org.slug}</p>
        </button>
      ),
    },
    {
      key: 'owner', label: t('shared.owner'), sortable: false,
      render: (_, org) => (org.owner
        ? <div><p className="text-sm text-gray-700">{org.owner.name}</p><p className="text-xs text-gray-400">{org.owner.email}</p></div>
        : <span className="text-sm text-gray-400">—</span>),
    },
    { key: 'plan', label: t('shared.plan'), sortable: false, render: (_, org) => <PlanBadge plan={org.plan} trialEndsAt={org.trial_ends_at} /> },
    {
      key: 'users_count', label: t('shared.users'), sortable: false,
      render: (v, org) => (
        <Tooltip title={t('organizations.viewUsers')} description={t('organizations.viewUsersDesc')}>
          <button onClick={(e) => { e.stopPropagation(); setSelectedOrg(org); }} className="text-sm font-medium text-primary-600 hover:underline">
            {t('organizations.usersCount', { count: v })}
          </button>
        </Tooltip>
      ),
    },
    { key: 'status', label: t('shared.status'), sortable: false, render: (_, org) => <StatusBadge active={org.is_active} /> },
    { key: 'created_at', label: t('shared.created'), sortable: false, render: (v) => new Date(v).toLocaleDateString() },
    {
      key: 'actions', label: t('shared.actions'), sortable: false,
      render: (_, org) => (
        <div className="flex items-center justify-end gap-2 flex-wrap">
          <Tooltip title={t('organizations.assignPlan')} description={t('organizations.assignPlanDesc')}>
            <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setAssignPlanOrg(org); }}>
              {t('organizations.assignPlan')}
            </Button>
          </Tooltip>
          <Tooltip
            title={org.is_active ? t('organizations.disableOrg') : t('organizations.activateOrg')}
            description={org.is_active ? t('organizations.disableOrgDesc') : t('organizations.activateOrgDesc')}
          >
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => { e.stopPropagation(); handleToggle(org); }}
              disabled={toggling === org.id}
            >
              {toggling === org.id ? t('shared.saving') : org.is_active ? t('organizations.disable') : t('organizations.activate')}
            </Button>
          </Tooltip>
          <Tooltip title={t('organizations.deleteOrg')} description={t('organizations.deleteOrgDesc')}>
            <Button size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); handleDelete(org); }} disabled={deleting}>
              {tc('actions.delete')}
            </Button>
          </Tooltip>
        </div>
      ),
    },
  ];

  const pagination = meta ? { current_page: page, last_page: meta.last_page || 1, per_page: meta.per_page || orgs.length || 20, total: meta.total ?? orgs.length } : null;

  // Whole-dataset, filter-aware totals from the backend `summary` (falls back to
  // the current page only if the API is older). Never "this page" math.
  const summary = meta?.summary;
  const metrics = [
    { label: t('dashboard.totalOrganizations'), value: summary?.total ?? meta?.total ?? (orgs || []).length },
    { label: t('shared.active'), value: summary?.active ?? (orgs || []).filter((o) => o.is_active).length },
    { label: t('shared.disabled'), value: summary?.disabled ?? (orgs || []).filter((o) => !o.is_active).length },
    { label: t('organizations.withPlan'), value: summary?.with_plan ?? (orgs || []).filter((o) => o.plan).length },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordsView
          moduleLabel={t('organizations.moduleLabel')}
          storageKey="super-admin-organizations"
          columns={columns}
          data={orgs}
          metrics={metrics}
          loading={loading}
          error={error}
          onRetry={() => fetchOrgs({ search, status: statusFilter, page })}
          emptyMessage={t('organizations.emptyMessage')}
          pagination={pagination}
          onPageChange={(p) => setPage(p)}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder={t('organizations.searchPlaceholder')}
          filters={[{ key: 'status', label: t('shared.status'), options: statusFilterOptions(t) }]}
          filterValues={filterValues}
          onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
          allowedViewTypes={['table']}
          onRowClick={(org) => navigate(`/super-admin/organizations/${org.id}`)}
          selectable
          selectedRows={selectedRows}
          onSelectionChange={setSelectedRows}
          bulkActions={bulkActions}
        />
      </div>

      <OrgUsersDrawer
        org={selectedOrg}
        onClose={() => setSelectedOrg(null)}
        onViewAll={(org) => navigate(`/super-admin/users?organization_id=${org.id}`)}
      />

      <AssignPlanModal
        org={assignPlanOrg}
        plans={allPlans}
        onConfirm={handleAssignPlan}
        onCancel={() => setAssignPlanOrg(null)}
      />

      <ConfirmDialogEl />
    </>
  );
}
