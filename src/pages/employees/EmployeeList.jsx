import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Select, Badge, Modal, RecordsView } from '../../components';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../utils/formatters';
import employeeService from '../../services/employeeService';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const roleFilterOptions = [
  { value: '', label: 'All Roles' },
  { value: 'super-admin', label: 'System Admin' },
  { value: 'organization', label: 'Organization' },
  { value: 'sales', label: 'Sales' },
  { value: 'support-agent', label: 'Support Agent' },
  { value: 'employee', label: 'Employee' },
];

const roleFormOptions = [
  { value: 1, label: 'System Admin' },
  { value: 2, label: 'Organization' },
  { value: 3, label: 'Sales' },
  { value: 4, label: 'Support Agent' },
  { value: 5, label: 'Employee' },
];

const ROLE_KEY = { 'super-admin': 'systemAdmin', organization: 'organization', sales: 'sales', 'support-agent': 'supportAgent', employee: 'employee' };
const ROLE_KEY_BY_ID = { 1: 'systemAdmin', 2: 'organization', 3: 'sales', 4: 'supportAgent', 5: 'employee' };

const roleBadgeColor = {
  'super-admin': 'red',
  organization: 'blue',
  sales: 'green',
  'support-agent': 'yellow',
  employee: 'gray',
};

const EmployeeList = () => {
  const { t } = useTranslation('hr');
  const navigate = useNavigate();
  const roleFilterOptionsT = roleFilterOptions.map((o) => ({ ...o, label: o.value === '' ? t('employees.allRoles') : t(`roles.${ROLE_KEY[o.value] || 'employee'}`) }));
  const roleFormOptionsT = roleFormOptions.map((o) => ({ ...o, label: t(`roles.${ROLE_KEY_BY_ID[o.value] || 'employee'}`) }));
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ role: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role_id: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchEmployees = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = {
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_order: sortOrder,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.role) params.role = filterValues.role;

      const response = await employeeService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      const items = response.data?.items || [];
      setEmployees(items.map((employee) => ({
        ...employee,
        role_slug: employee.role?.slug || 'employee',
        role_name: employee.role?.name || employee.role?.slug || t('roles.employee'),
      })));
      if (response.data?.pagination) setPagination(response.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(err.message || t('employees.loadFailed'));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [filterValues.role, pagination.per_page, debouncedSearch, sortBy, sortOrder]);

  // Records fetch. fetchEmployees already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchEmployees(1); }, [fetchEmployees]);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    setFormErrors({ ...formErrors, [event.target.name]: '' });
  };

  const openAddModal = () => {
    setSelectedEmployee(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role_id: '',
    });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (employee) => {
    setSelectedEmployee(employee);
    setForm({
      name: employee.name || '',
      email: employee.email || '',
      password: '',
      role_id: employee.role_id || '',
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};

    if (!form.name.trim()) errors.name = t('validation.nameRequired');
    if (!form.email.trim()) errors.email = t('validation.emailRequired');
    if (!selectedEmployee && !form.password.trim()) errors.password = t('validation.passwordRequired');
    if (!form.role_id) errors.role_id = t('validation.roleRequired');

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    try {
      setSaving(true);
      const payload = {
        name: form.name,
        email: form.email,
        role_id: form.role_id,
      };

      if (!selectedEmployee) {
        payload.password = form.password;
      }

      if (selectedEmployee) {
        await employeeService.update(selectedEmployee.id, payload);
      } else {
        await employeeService.create(payload);
      }

      setShowModal(false);
      fetchEmployees(pagination.current_page, pagination.per_page);
    } catch (err) {
      setFormErrors({ general: err.message || t('employees.saveFailed') });
    } finally {
      setSaving(false);
    }
  };

  const handleCellSave = async (row, key, value) => {
    const v = value;
    const prev = { [key]: row[key] };
    setEmployees((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await employeeService.update(row.id, { [key]: v }); }
    catch (err) { setEmployees((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    { key: 'name', label: t('fields.name'), editable: true, editType: 'text' },
    { key: 'email', label: t('fields.email'), editable: true, editType: 'text' },
    {
      key: 'role',
      label: t('fields.role'),
      render: (_, row) => <Badge color={roleBadgeColor[row.role_slug] || 'gray'}>{row.role_name}</Badge>,
    },
    {
      key: 'created_at',
      label: t('misc.createdAt'),
      render: (value) => (value ? formatDate(value) : '-'),
    },
    {
      key: 'actions',
      label: t('common:actions.actions'),
      render: (_, row) => (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={(event) => { event.stopPropagation(); navigate(`/users/${row.id}`); }}>
            {t('misc.viewDetails')}
          </Button>
          <Button size="sm" variant="secondary" onClick={(event) => { event.stopPropagation(); openEditModal(row); }}>
            {t('common:actions.edit')}
          </Button>
        </div>
      ),
    },
  ];

  const metrics = [
    { label: t('employees.totalEmployees'), value: employees.length },
    { label: t('employees.admins'), value: employees.filter((employee) => employee.role_slug === 'organization').length },
    { label: t('roles.sales'), value: employees.filter((employee) => employee.role_slug === 'sales').length },
    { label: t('employees.support'), value: employees.filter((employee) => employee.role_slug === 'support-agent').length },
  ];

  const viewStages = roleFilterOptionsT
    .filter((option) => option.value)
    .map((option) => ({ value: option.value, label: option.label }));

  const boardConfig = {
    stages: viewStages,
    stageKey: 'role_slug',
    cardTitle: 'name',
    cardSubtitle: 'email',
    badgeColors: roleBadgeColor,
  };

  const reportConfig = {
    stages: viewStages,
    stageKey: 'role_slug',
    stageColors: roleBadgeColor,
  };

  const calendarConfig = {
    dateKey: 'created_at',
    titleKey: 'name',
  };

  const availableFields = [
    { key: 'name', label: t('fields.name') },
    { key: 'email', label: t('fields.email') },
    { key: 'role', label: t('fields.role') },
    { key: 'created_at', label: t('misc.createdAt') },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('employees.organizationAdmin')}
        storageKey="organization_admin"
        primaryAction={{ label: t('employees.addOrganizationAdmin'), onClick: openAddModal }}
        importConfig={{
          target: 'employee',
          label: t('employees.title'),
          onImported: () => fetchEmployees(pagination.current_page, pagination.per_page),
        }}
        columns={columns}
        data={employees}
        loading={loading}
        error={error}
        onRetry={() => fetchEmployees(pagination.current_page, pagination.per_page)}
        emptyMessage={t('employees.noAdmins')}
        pagination={pagination}
        onPageChange={(page) => fetchEmployees(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('employees.searchAdminsPlaceholder')}
        filters={[
          { key: 'role', label: t('fields.role'), options: roleFilterOptionsT },
        ]}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={[
          { key: 'role', label: t('fields.role'), options: roleFilterOptionsT },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => {
          setSortBy(key);
          setSortOrder(order);
        }}
        actions={[
          { label: t('misc.viewDetails'), onClick: (row) => navigate(`/users/${row.id}`) },
          { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
        ]}
        onRowClick={(row) => navigate(`/users/${row.id}`)}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        metrics={metrics}
        boardConfig={boardConfig}
        reportConfig={reportConfig}
        calendarConfig={calendarConfig}
        availableFields={availableFields}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedEmployee ? t('employees.editOrganizationAdmin') : t('employees.addOrganizationAdmin')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : t('misc.saveChanges')}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('fields.name')} id="name" name="name" value={form.name} onChange={handleChange} error={formErrors.name} required />
            <Input label={t('fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} error={formErrors.email} required />
            {!selectedEmployee ? (
              <Input label={t('fields.password')} id="password" name="password" type="password" value={form.password} onChange={handleChange} error={formErrors.password} required />
            ) : null}
            <Select label={t('fields.role')} id="role_id" name="role_id" options={[{ value: '', label: t('employees.selectRole') }, ...roleFormOptionsT]} value={form.role_id} onChange={handleChange} error={formErrors.role_id} required />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default EmployeeList;
