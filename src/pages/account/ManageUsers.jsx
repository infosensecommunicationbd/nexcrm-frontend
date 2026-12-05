import { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import { RecordsView, Button, Input, Select, Modal, Badge } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { created, updated, deleted } from '../../constants/messages';
import { resetUserTwoFactor } from '../../services/authService';
import { fetchAllPages } from '../../utils/exportCsv';

export default function ManageUsers() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRows, setSelectedRows] = useState([]);

  // Invite modal
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', role_id: '', password: '' });
  const [inviteErrors, setInviteErrors] = useState({});
  const [inviting, setInviting] = useState(false);

  // Delete confirm
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      // The backend paginates (per_page capped at 100), so page through every
      // page — otherwise orgs with 100+ users silently lose the overflow here,
      // and the Total/Active/Inactive cards only count the first page.
      setUsers(await fetchAllPages((params) => api.get('/employees', { params }).then((r) => r.data), { search }));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchUsers();
    api.get('/hr/employees-assignable-roles').then((r) => setRoles(r.data?.data || [])).catch((e) => { console.error('Failed to load assignable roles', e); });
  }, [fetchUsers]);

  const roleOptions =[{ value: '', label: t('users.selectRole') }, ...roles.map((r) => ({ value: r.id, label: r.name }))];

  const handleInvite = async () => {
    const errs = {};
    if (!inviteForm.name.trim()) errs.name = t('users.required');
    if (!inviteForm.email.trim()) errs.email = t('users.required');
    if (!inviteForm.role_id) errs.role_id = t('users.required');
    if (!inviteForm.password || inviteForm.password.length < 8) errs.password = t('users.minPassword');
    setInviteErrors(errs);
    if (Object.keys(errs).length) return;
    setInviting(true);
    try {
      const res = await api.post('/employees', inviteForm);
      // An email that already has a NexCRM account (in another organization) is
      // invited to join instead of getting a second login — surface that message.
      if (res?.data?.data?.invited) toast.info(res.data.message);
      else toast.success(created(t('users.entity')));
      setShowInvite(false);
      setInviteForm({ name: '', email: '', role_id: '', password: '' });
      fetchUsers();
    } catch (err) {
      const apiErrors = getFieldErrors(err);
      if (Object.keys(apiErrors).length) {
        setInviteErrors(apiErrors);
      } else {
        toast.error(getErrorMessage(err, { action: 'create', entity: 'user' }));
      }
    } finally {
      setInviting(false);
    }
  };

  const toggleStatus = async (user) => {
    const next = user.disabled_at ? 'active' : 'inactive';
    const ok = await confirm({
      title: user.disabled_at ? t('users.activateTitle') : t('users.deactivateTitle'),
      message: user.disabled_at
        ? t('users.activateMessage', { name: user.name })
        : t('users.deactivateMessage', { name: user.name }),
      confirmLabel: user.disabled_at ? t('users.yesActivate') : t('users.yesDeactivate'),
      variant: user.disabled_at ? 'info' : 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await api.post(`/employees/${user.id}/status`, { status: next });
      toast.success(next === 'active' ? t('users.activated') : t('users.deactivated'));
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the user' }));
    }
  };

  const updateRole = async (user, roleId) => {
    const oldRole = roles.find((r) => r.id === (user.role_id || user.role?.id))?.name || user.role?.name || t('users.currentRoleFallback');
    const newRole = roles.find((r) => r.id === roleId)?.name || t('users.selectedRoleFallback');
    const ok = await confirm({
      title: t('users.changeRoleTitle'),
      message: t('users.changeRoleMessage', { name: user.name, oldRole, newRole }),
      confirmLabel: t('users.changeRole'),
      variant: 'danger',
      requireText: false,
    });
    // The Role <Select> is controlled from the server row (u.role_id), so a
    // cancel needs no revert — React snaps it back to the original value.
    if (!ok) return;
    try {
      await api.put(`/employees/${user.id}`, { role_id: roleId });
      toast.success(updated(t('users.role')));
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the role' }));
    }
  };

  const reset2fa = async (user) => {
    const ok = await confirm({
      title: t('users.reset2faTitle'),
      message: t('users.reset2faMessage', { name: user.name }),
      confirmLabel: t('users.reset2fa'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await resetUserTwoFactor(user.id);
      toast.success(t('users.reset2faDone'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the user' }));
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await api.delete(`/employees/${removeTarget.id}`);
      toast.success(deleted(t('users.entity')));
      setRemoveTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the user' }));
    } finally {
      setRemoving(false);
    }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: fetchUsers,
    remove: (id) => api.delete(`/employees/${id}`),
    entityLabel: 'users',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const columns = [
    {
      key: 'name', label: t('users.user'),
      render: (v, u) => (
        <div className="flex items-center gap-3">
          <UserAvatar user={{ name: u.name, avatar_url: u.avatar_url }} size={32} className="flex-shrink-0" />
          <span className="text-sm font-medium text-slate-900">{v}</span>
        </div>
      ),
    },
    { key: 'email', label: t('users.email') },
    {
      key: 'role', label: t('users.role'), sortable: false,
      render: (_, u) => (
        <Select
          value={u.role_id || u.role?.id || ''}
          onChange={(e) => updateRole(u, Number(e.target.value))}
          options={roleOptions}
          className="w-44"
        />
      ),
    },
    {
      key: 'status', label: t('users.status'),
      render: (_, u) => (u.disabled_at ? <Badge color="gray">{t('users.inactive')}</Badge> : <Badge color="green">{t('users.active')}</Badge>),
    },
    { key: 'created_at', label: t('users.joined'), render: (v) => v?.slice(0, 10) || '—' },
    {
      key: 'actions', label: t('common:actions.actions'), sortable: false,
      render: (_, u) => (
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); toggleStatus(u); }} className="text-sm font-medium text-amber-600 hover:underline">
            {u.disabled_at ? t('users.activate') : t('users.deactivate')}
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); reset2fa(u); }} className="text-sm font-medium text-slate-600 hover:underline">
            {t('users.reset2fa')}
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); setRemoveTarget(u); }} className="text-sm font-medium text-red-600 hover:underline">
            {t('common:actions.remove')}
          </button>
        </div>
      ),
    },
  ];

  const metrics = [
    { label: t('users.total'), value: (users || []).length },
    { label: t('users.active'), value: (users || []).filter((u) => !u.disabled_at).length },
    { label: t('users.inactive'), value: (users || []).filter((u) => u.disabled_at).length },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('users.title')}
        storageKey="account-manage-users"
        primaryAction={{ label: t('users.add'), onClick: () => setShowInvite(true) }}
        columns={columns}
        data={users}
        metrics={metrics}
        loading={loading}
        emptyMessage={t('users.empty')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('users.searchPlaceholder')}
        allowedViewTypes={['table']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
      />

      {/* Add User modal */}
      <Modal
        isOpen={showInvite}
        onClose={() => (inviting ? null : setShowInvite(false))}
        title={t('users.addTitle')}
        size="sm"
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowInvite(false)} disabled={inviting}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleInvite} disabled={inviting}>{inviting ? t('users.adding') : t('users.addTitle')}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label={t('users.fullName')} required value={inviteForm.name} onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))} error={inviteErrors.name} />
          <Input label={t('users.email')} type="email" required value={inviteForm.email} onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))} error={inviteErrors.email} />
          <Select label={t('users.role')} required value={inviteForm.role_id} onChange={(e) => setInviteForm((f) => ({ ...f, role_id: e.target.value }))} options={roleOptions} error={inviteErrors.role_id} />
          <Input label={t('users.initialPassword')} type="password" required value={inviteForm.password} onChange={(e) => setInviteForm((f) => ({ ...f, password: e.target.value }))} error={inviteErrors.password} />
          <p className="text-xs text-slate-500">{t('users.inviteNote')}</p>
        </div>
      </Modal>

      {/* Remove confirm */}
      <Modal
        isOpen={!!removeTarget}
        onClose={() => (removing ? null : setRemoveTarget(null))}
        title={t('users.removeTitle')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveTarget(null)} disabled={removing}>{t('common:actions.cancel')}</Button>
            <Button variant="danger" onClick={remove} disabled={removing}>{removing ? t('users.removing') : t('users.yesRemove')}</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {t('users.removeMessage', { name: removeTarget?.name })}
        </p>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
