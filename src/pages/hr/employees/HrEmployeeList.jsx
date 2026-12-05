import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Button, Badge, Modal, Select } from '../../../components';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import { formatDate } from '../../../utils/formatters';
import hrService from '../../../services/hrService';
import useAuth from '../../../hooks/useAuth';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import {
  HR_EMPLOYEE_STATUS_OPTIONS,
  HR_EMPLOYEE_STATUS_BADGE_COLOR,
  hrEmployeeStatusBadge,
} from '../../../constants/crmOptions';
import InviteEmployeeModal from './InviteEmployeeModal';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import useBulkRecordActions from '../../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../../hooks/useDebouncedValue';
import { getErrorMessage } from '../../../utils/apiError';

// Muted login/account-state markers shown under the employment status. "active"
// (the person has signed in) is intentionally absent — no marker needed.
const LOGIN_INDICATOR = {
  invited: { labelKey: 'employees.loginInvited', className: 'text-amber-600' },
  invite_expired: { labelKey: 'employees.loginInviteExpired', className: 'text-red-600' },
  not_logged_in: { labelKey: 'employees.loginNotLoggedIn', className: 'text-slate-400' },
  not_invited: { labelKey: 'employees.loginNoLogin', className: 'text-slate-400' },
};

export default function HrEmployeeList() {
  const { t } = useTranslation('hr');
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [assignableRoles, setAssignableRoles] = useState([]);
  const [updatingRoleId, setUpdatingRoleId] = useState(null);
  const [roleError, setRoleError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ department_id: '', designation_id: '', status: '' });
  // Default to Employee ID ascending so the list always reads 1, 2, 3, 4, 5, 6…
  // (the backend sorts employee_id by its embedded number, not lexically).
  const [sortBy, setSortBy] = useState('employee_id');
  const [sortOrder, setSortOrder] = useState('asc');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [statusCounts, setStatusCounts] = useState({});
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteDefaultEmail, setInviteDefaultEmail] = useState('');
  const [passwordResetResult, setPasswordResetResult] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const importInputRef = useRef(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const openInviteFor = useCallback((employee) => {
    setInviteDefaultEmail(employee?.email || '');
    setShowInviteModal(true);
  }, []);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchEmployees = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.department_id) params.department_id = filterValues.department_id;
      if (filterValues.designation_id) params.designation_id = filterValues.designation_id;
      if (filterValues.status) params.status = filterValues.status;
      const res = await hrService.getEmployees(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setEmployees(res.data?.items || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
      setStatusCounts(res.data?.status_counts || {});
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'employees' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  const fetchOptions = useCallback(async () => {
    try {
      const [deptRes, desigRes, rolesRes] = await Promise.all([
        hrService.getDepartments({ per_page: 100 }),
        hrService.getDesignations({ per_page: 100 }),
        hrService.getAssignableRoles(),
      ]);
      setDepartments(deptRes.data?.items || []);
      setDesignations(desigRes.data?.items || []);
      setAssignableRoles(rolesRes.data || []);
    } catch (e) { console.error('Failed to load employee filter options', e); }
  }, []);

  const handleUserRoleChange = useCallback(async (employee, nextRole) => {
    if (!employee?.id || !nextRole) return;
    // The effective role is the assigned user role once a login exists, else the
    // intended role pinned to the employee record (works before they log in).
    const current = employee.user_permission_role || employee.user_role || '';
    if (String(current) === String(nextRole)) return;

    const previous = {
      user_permission_role: employee.user_permission_role,
      user_role: employee.user_role,
    };
    setUpdatingRoleId(employee.id);
    setRoleError(null);

    // Optimistic update — set both so the dropdown reflects the choice whether or
    // not the employee has a login yet.
    setEmployees((current) =>
      current.map((e) =>
        e.id === employee.id ? { ...e, user_permission_role: nextRole, user_role: nextRole } : e
      )
    );

    try {
      const res = await hrService.updateEmployeeUserRole(employee.id, nextRole);
      const updated = res.data;
      setEmployees((current) =>
        current.map((e) => (e.id === employee.id ? { ...e, ...updated } : e))
      );
    } catch (err) {
      setRoleError(getErrorMessage(err, { action: 'update', entity: 'user role' }));
      // Rollback
      setEmployees((current) =>
        current.map((e) =>
          e.id === employee.id ? { ...e, ...previous } : e
        )
      );
    } finally {
      setUpdatingRoleId(null);
    }
  }, []);

  // Options come from the org's Role & Permission matrix (Settings), keyed by
  // slug — so renamed/custom roles show up here automatically.
  const roleOptions = useMemo(
    () => assignableRoles.map((r) => ({ value: r.slug, label: r.name })),
    [assignableRoles]
  );

  // Aux dropdown data (departments/designations/roles) isn't needed for the first
  // table paint — defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    const run = () => { fetchOptions(); };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, [fetchOptions]);

  // Records fetch. fetchEmployees already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchEmployees(1); }, [fetchEmployees]);

  const handleDelete = async (employee) => {
    if (!employee?.id) return;
    const ok = await confirm({
      title: t('employees.deleteTitle'),
      message: `${t('employees.deleteMessage', { name: employee.name })}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteEmployee(employee.id);
      toast.success(t('employees.deleted'));
      fetchEmployees(pagination.current_page);
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for list-load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'employee' }));
    }
  };

  const handleSendPasswordReset = async (employee) => {
    if (!employee?.id) return;
    if (!employee.user_id) {
      setRoleError(t('employees.noLoginAccount'));
      return;
    }
    const ok = await confirm({
      title: t('employees.sendPasswordReset'),
      message: t('employees.resetPasswordMessage', { name: employee.name }),
      confirmLabel: t('employees.sendPasswordReset'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      const res = await hrService.sendEmployeePasswordReset(employee.id);
      setPasswordResetResult({
        name: employee.name,
        email: res.data?.email,
        password: res.data?.temporary_password,
      });
    } catch (err) {
      setRoleError(getErrorMessage(err, { action: 'update', entity: 'password', fallback: t('employees.resetPasswordFailed') }));
    }
  };

  const handleImportFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const res = await hrService.importEmployees(file);
      setImportResult(res.data);
      fetchEmployees(1);
    } catch (err) {
      setImportResult({ error: getErrorMessage(err, { action: 'create', entity: 'employees', fallback: t('employees.importFailed') }) });
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const departmentFilterOptions = buildNamedOptions(departments, t('employees.allDepartments'));
  const designationFilterOptions = buildNamedOptions(designations, t('employees.allDesignations'));

  const statusFilterOptions = [
    { value: '', label: t('misc.allStatus') },
    ...HR_EMPLOYEE_STATUS_OPTIONS,
  ];

  const columns = [
    { key: 'employee_id', label: t('fields.employeeId') },
    {
      key: 'name',
      label: t('fields.name'),
      render: (_, row) => (
        <div className="flex items-center gap-3">
          <UserAvatar user={{ name: row.name, avatar_url: row.profile_picture_thumb || row.profile_picture }} size={36} className="flex-shrink-0" />
          <div>
            <div className="text-sm font-medium text-slate-900">{row.name}</div>
            <div className="text-xs text-slate-500">{row.designation?.name || '-'}</div>
            {row.status === 'probation' && (
              <Badge color="blue">{t('employees.newHire')}</Badge>
            )}
          </div>
        </div>
      ),
    },
    { key: 'email', label: t('fields.email') },
    {
      key: 'department',
      label: t('fields.department'),
      render: (_, row) => row.department?.name || '—',
    },
    {
      key: 'designation',
      label: t('fields.designation'),
      render: (_, row) => row.designation?.name || '—',
    },
    {
      key: 'reporting_to',
      label: t('fields.reportingTo'),
      render: (_, row) => row.reporting_to_employee?.name || '—',
    },
    {
      key: 'user_role_id',
      label: t('fields.userRole'),
      render: (_, row) => {
        // The role is editable regardless of login state: before an account
        // exists it's stored as the employee's intended role and applied when
        // they accept their invite; after, it's the live user role.
        const isSelf = currentUser?.id && row.user_id === currentUser.id;
        return (
          <div className="min-w-[170px]" onClick={(e) => e.stopPropagation()}>
            <Select
              id={`role-${row.id}`}
              name={`role-${row.id}`}
              value={row.user_permission_role || row.user_role || ''}
              options={roleOptions}
              placeholder={t('employees.selectRole')}
              disabled={isSelf || updatingRoleId === row.id || roleOptions.length === 0}
              onChange={(e) => handleUserRoleChange(row, e.target.value)}
            />
            {isSelf ? (
              <p className="mt-1 text-[10px] text-slate-400">{t('employees.ownRoleLocked')}</p>
            ) : !row.user_id ? (
              <button
                type="button"
                onClick={() => openInviteFor(row)}
                className="mt-1 text-[11px] font-medium text-primary-600 hover:underline"
                title={row.account_status === 'invite_expired'
                  ? t('employees.inviteExpiredHint')
                  : t('employees.inviteHint')}
              >
                {row.account_status === 'invite_expired' ? t('employees.resendInvite') : t('employees.inviteToLogIn')}
              </button>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: t('fields.status'),
      render: (value, row) => {
        // A small, muted login indicator sits under the employment status until
        // the person has actually signed in. "active" (signed in) shows nothing.
        // An active hire who hasn't accepted their invite shows "Invited" /
        // "Invite expired" as the badge itself, so the note would repeat it.
        const badge = hrEmployeeStatusBadge(row);
        const login = badge.replaced ? null : LOGIN_INDICATOR[row.account_status];
        return (
          <div className="space-y-1">
            <Badge color={badge.color}>{badge.label}</Badge>
            {login ? (
              <div className={`text-[10px] font-medium ${login.className}`}>{t(login.labelKey)}</div>
            ) : null}
          </div>
        );
      },
    },
  ];

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/hr/employees/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => navigate(`/hr/employees/${row.id}?edit=true`) },
    { label: t('employees.sendPasswordReset'), onClick: (row) => handleSendPasswordReset(row) },
    {
      label: t('common:actions.delete'),
      variant: 'danger',
      onClick: (row) => handleDelete(row),
    },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchEmployees(pagination.current_page),
    remove: (id) => hrService.deleteEmployee(id),
    entityLabel: 'employees',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const filters = [
    { key: 'department_id', label: t('fields.department'), options: departmentFilterOptions },
    { key: 'designation_id', label: t('fields.designation'), options: designationFilterOptions },
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  // The toolbar shows quickFilters in place of `filters`, so every filter the
  // list supports must be listed here or it can't be reached.
  const quickFilters = [
    { key: 'department_id', label: t('fields.department'), options: departmentFilterOptions },
    { key: 'designation_id', label: t('fields.designation'), options: designationFilterOptions },
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  // Metrics reflect the whole filtered dataset (server-provided), not just the
  // current page: total comes from pagination.total and the per-status breakdown
  // from the backend status_counts aggregate.
  const metrics = [
    { label: t('employees.totalEmployees'), value: pagination.total ?? 0 },
    { label: t('status.active'), value: statusCounts.active ?? 0 },
    { label: t('status.onLeave'), value: statusCounts.on_leave ?? 0 },
    { label: t('status.probation'), value: statusCounts.probation ?? 0 },
  ];

  const availableFields = [
    { key: 'employee_id', label: t('fields.employeeId') },
    { key: 'name', label: t('fields.name') },
    { key: 'email', label: t('fields.email') },
    { key: 'department', label: t('fields.department') },
    { key: 'designation', label: t('fields.designation') },
    { key: 'reporting_to', label: t('fields.reportingTo') },
    { key: 'user_role_id', label: t('fields.userRole') },
    { key: 'status', label: t('fields.status') },
    { key: 'joining_date', label: t('fields.joiningDate') },
  ];

  const boardConfig = {
    stages: HR_EMPLOYEE_STATUS_OPTIONS,
    stageKey: 'status',
    cardTitle: (emp) => emp.name,
    cardSubtitle: (emp) => emp.designation?.name || emp.email || '',
    badgeColors: HR_EMPLOYEE_STATUS_BADGE_COLOR,
  };

  const calendarConfig = {
    dateKey: 'joining_date',
    titleKey: 'name',
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {roleError ? (
        <div className="mb-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {roleError}
        </div>
      ) : null}

      <RecordsView
        moduleLabel={t('employees.title')}
        storageKey="hr-employees"
        primaryAction={{ label: t('employees.addEmployee'), onClick: () => navigate(ROUTES.HR_EMPLOYEE_ADD) }}
        menuActions={[
          { label: t('employees.inviteEmployee'), onClick: () => setShowInviteModal(true) },
          { label: t('employees.importCsv'), onClick: () => importInputRef.current?.click() },
        ]}
        columns={columns}
        data={employees}
        loading={loading}
        error={error}
        onRetry={() => fetchEmployees(pagination.current_page, pagination.per_page)}
        emptyMessage={t('employees.noEmployees')}
        pagination={pagination}
        onPageChange={(page) => fetchEmployees(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('employees.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={quickFilters}
        availableFields={availableFields}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(row) => navigate(`/hr/employees/${row.id}`)}
        metrics={metrics}
        boardConfig={boardConfig}
        calendarConfig={calendarConfig}
      />

      {/* Hidden file input for CSV import */}
      <input
        ref={importInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleImportFileChange}
      />

      {/* Password Reset result modal */}
      <Modal
        isOpen={!!passwordResetResult}
        onClose={() => setPasswordResetResult(null)}
        title={t('employees.tempPasswordTitle')}
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setPasswordResetResult(null)}>{t('common:actions.close')}</Button>
          </div>
        }
      >
        {passwordResetResult ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {t('employees.tempPasswordBody', { name: passwordResetResult.name })}
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wider text-slate-500">{t('fields.email')}</p>
              <p className="text-sm font-medium text-slate-900">{passwordResetResult.email}</p>
              <p className="mt-2 text-xs uppercase tracking-wider text-slate-500">{t('employees.tempPassword')}</p>
              <p className="font-mono text-base font-semibold text-primary-700">{passwordResetResult.password}</p>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Import result modal */}
      <Modal
        isOpen={!!importResult}
        onClose={() => setImportResult(null)}
        title={t('employees.importResult')}
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setImportResult(null)}>{t('common:actions.close')}</Button>
          </div>
        }
      >
        {importResult?.error ? (
          <p className="text-sm text-red-600">{importResult.error}</p>
        ) : importResult ? (
          <div className="space-y-2 text-sm text-slate-700">
            <p>
              {t('employees.importSummary', { imported: importResult.imported, skipped: importResult.skipped })}
            </p>
            {importResult.errors?.length ? (
              <div className="max-h-48 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-xs">
                {importResult.errors.map((e, i) => (
                  <div key={i} className="text-slate-600">{e}</div>
                ))}
              </div>
            ) : null}
            <p className="text-xs text-slate-500">
              {t('employees.importExpectedColumns')}
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Invite Modal */}
      <InviteEmployeeModal
        isOpen={showInviteModal}
        onClose={() => {
          setShowInviteModal(false);
          setInviteDefaultEmail('');
          fetchEmployees(pagination.current_page);
        }}
        defaultEmail={inviteDefaultEmail}
        assignableRoles={assignableRoles}
      />

      <ConfirmDialogEl />
    </div>
  );
}
