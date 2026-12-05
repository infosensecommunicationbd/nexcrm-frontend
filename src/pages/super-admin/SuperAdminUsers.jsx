import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Modal, RecordsView, Select } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import UserAvatar from '../../components/ui/UserAvatar';
import useAuth from '../../hooks/useAuth';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import superAdminService from '../../services/superAdminService';
import { resetUserTwoFactor } from '../../services/authService';
import { getErrorMessage } from '../../utils/apiError';
import { startImpersonation } from '../../utils/impersonation';
import { useTranslation } from 'react-i18next';
import ResetUserPasswordModal from './ResetUserPasswordModal';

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

const ROLE_COLORS = {
  'super-admin': 'bg-amber-50 text-amber-700 border-amber-200',
  organization: 'bg-primary-50 text-primary-700 border-primary-200',
  sales: 'bg-purple-50 text-purple-700 border-purple-200',
  'support-agent': 'bg-teal-50 text-teal-700 border-teal-200',
  employee: 'bg-gray-100 text-gray-700 border-gray-200',
  client: 'bg-orange-50 text-orange-700 border-orange-200',
};

const statusFilterOptions = (t) => [
  { value: '', label: t('shared.allStatuses') },
  { value: 'active', label: t('shared.active') },
  { value: 'disabled', label: t('shared.disabled') },
];

const roleFilterOptions = (t) => [
  { value: '', label: t('shared.roles.allRoles') },
  { value: 'super-admin', label: t('shared.roles.superAdmin') },
  { value: 'organization', label: t('shared.roles.organization') },
  { value: 'sales', label: t('shared.roles.sales') },
  { value: 'support-agent', label: t('shared.roles.supportAgent') },
  { value: 'employee', label: t('shared.roles.employee') },
  { value: 'client', label: t('shared.roles.client') },
];

// Assignable roles for Change Role — super-admin is excluded (backend 422s it).
const assignableRoleOptions = (t) => [
  { value: 'organization', label: t('shared.roles.organization') },
  { value: 'sales', label: t('shared.roles.sales') },
  { value: 'support-agent', label: t('shared.roles.supportAgent') },
  { value: 'employee', label: t('shared.roles.employee') },
  { value: 'client', label: t('shared.roles.client') },
];

export default function SuperAdminUsers() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', role: '' });
  // Deep-link filter from the Organization detail page: ?organization_id=N
  const orgIdFilter = searchParams.get('organization_id') || '';
  const [page, setPage] = useState(1);
  const [toggling, setToggling] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [resetting2fa, setResetting2fa] = useState(null);
  const [resending, setResending] = useState(null);
  const [impersonating, setImpersonating] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  // Change-role modal: { user, role } | null
  const [roleModal, setRoleModal] = useState(null);
  const [savingRole, setSavingRole] = useState(false);
  // Reset-password dialog: the user row being reset | null
  const [passwordUser, setPasswordUser] = useState(null);

  const statusFilter = filterValues.status || '';
  const roleFilter = filterValues.role || '';

  const fetchUsers = useCallback((params = {}) => {
    setLoading(true);
    setError(null);
    superAdminService.getUsers(params)
      .then((res) => {
        setUsers(res.data?.data ?? []);
        setMeta(res.data);
      })
      .catch((err) => setError(getErrorMessage(err, { action: 'load', entity: 'users' })))
      .finally(() => setLoading(false));
  }, []);

  const currentParams = useCallback(() => ({
    search,
    status: statusFilter,
    role: roleFilter,
    page,
    ...(orgIdFilter ? { organization_id: orgIdFilter } : {}),
  }), [search, statusFilter, roleFilter, page, orgIdFilter]);

  useEffect(() => {
    const t = setTimeout(() => fetchUsers(currentParams()), 300);
    return () => clearTimeout(t);
  }, [fetchUsers, currentParams]);

  const handleToggle = async (user) => {
    if (!user || toggling) return;
    const ok = await confirm({
      title: user.is_active ? t('users.disableUser') : t('users.activateUser'),
      message: user.is_active
        ? t('users.disableUserMessage', { name: user.name })
        : t('users.activateUserMessage', { name: user.name }),
      confirmLabel: user.is_active ? t('organizations.yesDisable') : t('organizations.yesActivate'),
      variant: user.is_active ? 'danger' : 'info',
      requireText: false,
    });
    if (!ok) return;
    setToggling(user.id);
    try {
      await superAdminService.toggleUser(user.id);
      toast.success(user.is_active ? t('organizations.disabledToast', { name: user.name }) : t('organizations.activatedToast', { name: user.name }));
      // Refetch so the Active/Disabled metric cards (server summary) stay true.
      fetchUsers(currentParams());
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setToggling(null);
    }
  };

  const handleReset2fa = async (user) => {
    if (!user || resetting2fa) return;
    const ok = await confirm({
      title: t('users.reset2faTitle'),
      message: t('users.reset2faMessage', { name: user.name, email: user.email }),
      confirmLabel: t('users.reset2faConfirm'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setResetting2fa(user.id);
    try {
      await resetUserTwoFactor(user.id);
      toast.success(t('users.reset2faToast', { name: user.name }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResetting2fa(null);
    }
  };

  // Open the Change Role modal pre-selected to the user's current role (or the
  // first assignable role when they're currently a super-admin).
  const openRoleModal = (user) => {
    const assignable = assignableRoleOptions(t);
    const current = assignable.some((r) => r.value === user.role?.slug)
      ? user.role.slug
      : assignable[0].value;
    setRoleModal({ user, role: current });
  };

  const handleSaveRole = async () => {
    if (!roleModal || savingRole) return;
    const { user, role } = roleModal;
    setSavingRole(true);
    try {
      await superAdminService.changeUserRole(user.id, role);
      toast.success(t('users.roleUpdatedToast', { name: user.name }));
      setRoleModal(null);
      // Refetch so an active Role filter and the summary cards stay accurate.
      fetchUsers(currentParams());
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingRole(false);
    }
  };

  const handleResendVerification = async (user) => {
    if (!user || resending) return;
    setResending(user.id);
    try {
      await superAdminService.resendVerification(user.id);
      toast.success(t('users.verificationSentToast', { email: user.email }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResending(null);
    }
  };

  const handleImpersonate = async (user) => {
    if (!user || impersonating) return;
    const ok = await confirm({
      title: t('users.impersonateTitle'),
      message: t('users.impersonateMessage', { name: user.name, email: user.email }),
      confirmLabel: t('users.impersonateConfirm'),
      variant: 'info',
    });
    if (!ok) return;
    setImpersonating(user.id);
    try {
      const res = await superAdminService.impersonateUser(user.id);
      // startImpersonation backs up the admin token, swaps in the impersonation
      // token, and hard-navigates to /dashboard.
      startImpersonation({ token: res.data?.token, user: res.data?.user });
    } catch (err) {
      toast.error(getErrorMessage(err));
      setImpersonating(null);
    }
  };

  const handleDelete = async (user) => {
    if (!user || deleting) return;
    const ok = await confirm({
      title: t('users.deleteUserTitle'),
      message: t('users.deleteUserMessage', { name: user.name, email: user.email }),
      confirmLabel: t('users.deletePermanently'),
      variant: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await superAdminService.deleteUser(user.id);
      toast.success(t('users.userDeletedToast', { name: user.name }));
      // Refetch so the metric cards and pagination stay true.
      fetchUsers(currentParams());
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  // The backend refuses self-deletion (422). Strip the acting admin's own id so a
  // bulk delete that happens to include their row doesn't surface as a spurious
  // partial failure — every other selected row is deleted exactly as before.
  const bulkSelectedRows = selectedRows.filter((id) => id !== currentUser?.id);

  const bulk = useBulkRecordActions({
    selectedRows: bulkSelectedRows,
    setSelectedRows,
    refetch: () => fetchUsers(currentParams()),
    remove: (id) => superAdminService.deleteUser(id),
    entityLabel: 'users',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const columns = [
    {
      key: 'name', label: t('shared.user'), sortable: false,
      render: (_, u) => {
        const isSelf = u.id === currentUser?.id;
        return (
          <div className="flex items-center gap-3">
            <UserAvatar user={{ name: u.name, avatar_url: u.avatar_url }} size={32} className="flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-gray-900">{u.name}{isSelf && <span className="ms-1.5 text-xs text-primary-500">{t('shared.you')}</span>}</p>
              <p className="text-xs text-gray-400">{u.email}</p>
              {u.must_change_password && (
                <span
                  title={t('users.mustChangePasswordTooltip')}
                  className="mt-1 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700"
                >
                  {t('users.mustChangePasswordBadge')}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'role', label: t('shared.role'), sortable: false,
      render: (_, u) => (u.role
        ? <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium border ${ROLE_COLORS[u.role?.slug] ?? 'bg-gray-100 text-gray-700 border-gray-200'}`}>{u.role.name}</span>
        : <span className="text-sm text-gray-400">—</span>),
    },
    {
      key: 'organization', label: t('shared.organization'), sortable: false,
      render: (_, u) => (u.organization?.id
        ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); navigate(`/super-admin/organizations/${u.organization.id}`); }}
            className="text-sm text-primary-600 hover:underline"
          >
            {u.organization.name}
          </button>
        )
        : u.organization?.name ?? <span className="text-gray-400">—</span>),
    },
    { key: 'created_at', label: t('shared.created'), sortable: false, render: (v) => (v ? new Date(v).toLocaleDateString() : <span className="text-gray-400">—</span>) },
    { key: 'last_login_at', label: t('shared.lastLogin'), sortable: false, render: (v) => (v ? new Date(v).toLocaleDateString() : <span className="text-gray-400">{t('shared.never')}</span>) },
    { key: 'status', label: t('shared.status'), sortable: false, render: (_, u) => <StatusBadge active={u.is_active} /> },
    {
      key: 'actions', label: t('shared.actions'), sortable: false,
      render: (_, u) => {
        const isSelf = u.id === currentUser?.id;
        const isSuperAdmin = u.role?.slug === 'super-admin';
        return (
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => { e.stopPropagation(); if (!isSelf && !isSuperAdmin) handleToggle(u); }}
              disabled={toggling === u.id || isSelf || isSuperAdmin}
              title={isSelf ? t('users.cannotModifySelf') : isSuperAdmin ? t('users.cannotDisableSuperAdmin') : undefined}
            >
              {toggling === u.id ? t('shared.saving') : u.is_active ? t('organizations.disable') : t('organizations.activate')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => { e.stopPropagation(); if (!isSelf && !isSuperAdmin) openRoleModal(u); }}
              disabled={isSelf || isSuperAdmin}
              title={isSelf ? t('users.cannotChangeOwnRole') : isSuperAdmin ? t('users.cannotChangeSuperAdminRole') : t('users.changeRoleTooltip')}
            >
              {t('users.changeRole')}
            </Button>
            {!u.email_verified_at && (
              <Button
                size="sm"
                variant="secondary"
                onClick={(e) => { e.stopPropagation(); handleResendVerification(u); }}
                disabled={resending === u.id}
                title={t('users.resendTooltip')}
              >
                {resending === u.id ? t('users.sending') : t('users.resendVerification')}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => { e.stopPropagation(); if (!isSelf && !isSuperAdmin && u.is_active) handleImpersonate(u); }}
              disabled={impersonating === u.id || isSelf || isSuperAdmin || !u.is_active}
              title={isSelf ? t('users.cannotImpersonateSelf') : isSuperAdmin ? t('users.cannotImpersonateSuperAdmin') : !u.is_active ? t('users.cannotImpersonateDisabled') : t('users.impersonateTooltip')}
            >
              {impersonating === u.id ? t('users.impersonateLoading') : t('users.impersonateButton')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => { e.stopPropagation(); if (!isSelf && !isSuperAdmin) setPasswordUser(u); }}
              disabled={isSelf || isSuperAdmin}
              title={isSelf ? t('users.cannotResetOwnPassword') : isSuperAdmin ? t('users.cannotResetSuperAdminPassword') : t('users.resetPasswordTooltip')}
            >
              {t('users.resetPasswordButton')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => { e.stopPropagation(); handleReset2fa(u); }}
              disabled={resetting2fa === u.id}
              title={t('users.reset2faTooltip')}
            >
              {resetting2fa === u.id ? t('users.resetting') : t('users.reset2faButton')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={(e) => { e.stopPropagation(); if (!isSelf && !isSuperAdmin) handleDelete(u); }}
              disabled={isSelf || isSuperAdmin || deleting}
              title={isSelf ? t('users.cannotDeleteSelf') : isSuperAdmin ? t('users.cannotDeleteSuperAdmin') : t('users.deleteUserTooltip')}
            >
              {tc('actions.delete')}
            </Button>
          </div>
        );
      },
    },
  ];

  const pagination = meta ? { current_page: page, last_page: meta.last_page || 1, per_page: meta.per_page || users.length || 20, total: meta.total ?? users.length } : null;

  // Whole-dataset, filter-aware totals from the backend `summary`; never page-only math.
  const summary = meta?.summary;
  const metrics = [
    { label: t('users.totalUsers'), value: summary?.total ?? pagination?.total ?? (users || []).length },
    { label: t('shared.active'), value: summary?.active ?? (users || []).filter((u) => u.is_active).length },
    { label: t('shared.disabled'), value: summary?.disabled ?? (users || []).filter((u) => !u.is_active).length },
    { label: t('users.unverified'), value: summary?.unverified ?? (users || []).filter((u) => !u.email_verified_at).length },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {orgIdFilter && (
          <div className="mb-3 flex items-center gap-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700">
              {users[0]?.organization?.name ? t('users.orgFilterWithName', { id: orgIdFilter, name: users[0].organization.name }) : t('users.orgFilter', { id: orgIdFilter })}
              <button
                type="button"
                aria-label={t('users.clearOrgFilter')}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('organization_id');
                  setSearchParams(next, { replace: true });
                  setPage(1);
                }}
                className="ms-1 text-primary-500 hover:text-primary-700"
              >
                ×
              </button>
            </span>
          </div>
        )}
        <RecordsView
          moduleLabel={t('users.moduleLabel')}
          storageKey="super-admin-users"
          columns={columns}
          data={users}
          loading={loading}
          error={error}
          onRetry={() => fetchUsers(currentParams())}
          emptyMessage={t('users.emptyMessage')}
          metrics={metrics}
          pagination={pagination}
          onPageChange={(p) => setPage(p)}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder={t('users.searchPlaceholder')}
          filters={[
            { key: 'status', label: t('shared.status'), options: statusFilterOptions(t) },
            { key: 'role', label: t('shared.role'), options: roleFilterOptions(t) },
          ]}
          filterValues={filterValues}
          onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
          allowedViewTypes={['table']}
          selectable
          selectedRows={selectedRows}
          onSelectionChange={setSelectedRows}
          bulkActions={bulkActions}
        />
      </div>

      <Modal
        isOpen={!!roleModal}
        onClose={() => setRoleModal(null)}
        title={t('users.changeRole')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleModal(null)} disabled={savingRole}>
              {tc('actions.cancel')}
            </Button>
            <Button onClick={handleSaveRole} disabled={savingRole}>
              {savingRole ? t('shared.saving') : tc('actions.save')}
            </Button>
          </>
        }
      >
        {roleModal && (
          <>
            <p className="mb-4 text-sm text-slate-600">
              {t('users.setRoleFor', { name: roleModal.user.name, email: roleModal.user.email })}
            </p>
            <Select
              label={t('shared.role')}
              name="role"
              options={assignableRoleOptions(t)}
              value={roleModal.role}
              onChange={(e) => setRoleModal((m) => ({ ...m, role: e.target.value }))}
            />
          </>
        )}
      </Modal>

      <ResetUserPasswordModal
        user={passwordUser}
        onClose={() => setPasswordUser(null)}
        // Refetch so the "Temporary Password" badge reflects the reset.
        onDone={() => fetchUsers(currentParams())}
      />

      <ConfirmDialogEl />
    </>
  );
}
