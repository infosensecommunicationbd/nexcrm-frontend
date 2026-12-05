import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Textarea, Checkbox, Badge, Modal, RecordsView } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import { LABELS } from '../../constants/labels';
import { ROUTES } from '../../constants/routes';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { PROJECT_HEALTH_OPTIONS } from '../../constants/projectHealth';
import ProjectHealthBadge from '../../components/projects/ProjectHealthBadge';
import {
  PROJECT_STATUS_OPTIONS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_BADGE_COLOR,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_PRIORITY_LABELS,
  PROJECT_PRIORITY_BADGE_COLOR,
  PROJECT_VISIBILITY_OPTIONS,
  PROJECT_CLIENT_PERMISSION_OPTIONS,
  withAllOption,
} from '../../constants/crmOptions';
import projectService from '../../services/projectService';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import { created, updated, deleted } from '../../constants/messages';
import ProjectTreeView from './ProjectTreeView';
import PriorityIndicator, { withPriorityIcons } from '../../components/ui/PriorityIndicator';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const statusFilterOptions = withAllOption(PROJECT_STATUS_OPTIONS, 'All Statuses');
const statusFormOptions = PROJECT_STATUS_OPTIONS;
const priorityFilterOptions = withAllOption(PROJECT_PRIORITY_OPTIONS, 'All Priorities');
const priorityFormOptions = PROJECT_PRIORITY_OPTIONS;
const healthFilterOptions = withAllOption(PROJECT_HEALTH_OPTIONS, 'All Health');
const projectPriorityEditOptions = withPriorityIcons(PROJECT_PRIORITY_OPTIONS.filter((o) => o.value !== ''));
const visibilityFormOptions = PROJECT_VISIBILITY_OPTIONS;
const clientPermissionOptions = PROJECT_CLIENT_PERMISSION_OPTIONS;
const budgetCurrencyOptions = ['USD', 'EUR', 'GBP', 'AED', 'INR', 'CAD', 'AUD'].map((c) => ({ value: c, label: c }));

// One blank form for Add + the reset after Edit, so both paths carry the same
// fields (Budget / Currency / Estimated Hours included — the detail page's edit
// form has them, and the list form must not silently lack them).
const EMPTY_FORM = {
  name: '', description: '', status: 'not_started', priority: 'medium', progress: 0,
  visibility: 'internal', client_access_enabled: false, client_permission_level: 'view_only',
  category: '', start_date: '', due_date: '', company_id: '', manager_id: '', deal_id: '',
  budget: '', budget_currency: 'USD', estimated_hours: '',
  custom_fields: {},
};

const ProjectList = () => {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { definitions: fieldDefs } = useFieldDefinitions('project');
  const isFieldRequired = useCallback(
    (key) => fieldDefs.find((d) => d.field_key === key)?.is_required || false,
    [fieldDefs]
  );
  const sys = useSystemFieldConfig('project', ['name']);
  const [projects, setProjects] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', priority: '', health: '', manager_id: '' });
  // Whole-dataset rollup from the API (`summary`) — metric cards must never do page math.
  const [summary, setSummary] = useState(null);
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const filterCompanyId = searchParams.get('company_id') || '';
  const filterDealId = searchParams.get('deal_id') || '';

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchProjects = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.status) params.status = filterValues.status;
      if (filterValues.priority) params.priority = filterValues.priority;
      if (filterValues.health) params.health = filterValues.health;
      if (filterValues.manager_id) params.manager_id = filterValues.manager_id;
      if (filterCompanyId) params.company_id = filterCompanyId;
      if (filterDealId) params.deal_id = filterDealId;
      const response = await projectService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setProjects(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
      setSummary(response.data?.summary || null);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'projects' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page, filterCompanyId, filterDealId]);

  // Aux dropdown data (companies/employees) isn't needed for the first table paint —
  // defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    const run = () => {
      // Page through the full lists (per_page caps at 100) and load each on its
      // own so one failure can't blank the other picker. Assignable staff come
      // from /crm-employees — /employees is org-admin only and 403'd for the
      // sales/employee roles, which left the Manager picker + filter empty.
      fetchAllPages(companyService.getAll).then(setCompanies).catch((e) => { console.error('Failed to load companies', e); });
      fetchAllPages(employeeService.getCrmAssignable).then(setEmployees).catch((e) => { console.error('Failed to load assignable employees', e); });
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchProjects already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchProjects(1); }, [fetchProjects]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === 'checkbox' ? checked : value });
    setFormErrors({ ...formErrors, [name]: '' });
  };

  const openAddModal = (prefills = {}) => {
    // Accept only known form keys. A click event handed in by a button (the
    // header's Add New Project used to do this) would otherwise spread DOM
    // nodes into the form, and JSON-serialising the save payload then threw a
    // circular-structure error before the request was ever sent — surfaced to
    // the user as "Couldn't reach the NexCRM server".
    const safe = Object.fromEntries(
      Object.entries(prefills && typeof prefills === 'object' ? prefills : {}).filter(([k]) => k in EMPTY_FORM),
    );
    setSelectedProject(null);
    setForm({ ...EMPTY_FORM, ...safe });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (project) => {
    setSelectedProject(project);
    setForm({
      name: project.name || '', description: project.description || '',
      status: project.status || 'not_started', priority: project.priority || 'medium',
      progress: project.progress ?? 0, visibility: project.visibility || 'internal',
      client_access_enabled: project.client_access_enabled || false,
      client_permission_level: project.client_permission_level || 'view_only',
      category: project.category || '', start_date: project.start_date || '',
      due_date: project.due_date || '', company_id: project.company_id || '',
      manager_id: project.manager_id || '', deal_id: project.deal_id || '',
      budget: project.budget ?? '', budget_currency: project.budget_currency || 'USD',
      estimated_hours: project.estimated_hours ?? '',
      custom_fields: project.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const createAction = searchParams.get('action');
  useEffect(() => {
    if (createAction === 'create') {
      openAddModal({
        company_id: filterCompanyId || '',
        deal_id: filterDealId || '',
      });
      // Keep company/deal query params so list stays filtered after create modal closes.
      const next = new URLSearchParams();
      if (filterCompanyId) next.set('company_id', filterCompanyId);
      if (filterDealId) next.set('deal_id', filterDealId);
      const qs = next.toString();
      navigate(qs ? `${ROUTES.PROJECTS}?${qs}` : ROUTES.PROJECTS, { replace: true });
    }
  }, [createAction, navigate, filterCompanyId, filterDealId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const sysErrors = sys.missingRequired(form);
    if (!form.name.trim()) sysErrors.name = 'Name is required';
    if (Object.keys(sysErrors).length > 0) { setFormErrors(sysErrors); return; }
    if (sys.isRequired('status') && !form.status) { setFormErrors({ status: `${t('projects:fields.status')} is required` }); return; }
    if (sys.isRequired('priority') && !form.priority) { setFormErrors({ priority: `${t('projects:fields.priority')} is required` }); return; }
    try {
      setSaving(true);
      const payload = {
        ...form, progress: form.progress || 0,
        company_id: form.company_id || null, manager_id: form.manager_id || null,
        deal_id: form.deal_id || null,
        start_date: form.start_date || null, due_date: form.due_date || null,
        category: form.category || null,
        budget: form.budget === '' || form.budget == null ? null : Number(form.budget),
        budget_currency: form.budget_currency || null,
        estimated_hours: form.estimated_hours === '' || form.estimated_hours == null ? null : Number(form.estimated_hours),
      };
      if (selectedProject) {
        await projectService.update(selectedProject.id, payload);
        toast.success(updated('Project'));
      } else {
        await projectService.create(payload);
        toast.success(created('Project'));
      }
      setShowModal(false);
      fetchProjects(pagination.current_page);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'project' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (project) => {
    const ok = await confirm({
      title: t('projects:confirm.deleteProjectTitle'),
      message: `${t('projects:confirm.areYouSureDelete')} "${project.name}" This cannot be undone.`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await projectService.delete(project.id);
      setSelectedProject(null);
      toast.success(deleted('Project'));
      fetchProjects(pagination.current_page);
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for list-load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'project' }));
    } finally {
      setSaving(false);
    }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchProjects(pagination.current_page),
    remove: (id) => projectService.delete(id),
    update: (id, patch) => projectService.update(id, patch),
    entityLabel: 'projects',
    confirm,
    toast,
  });

  const handleMoveProject = async (project, nextStatus, previousStatus = project.status) => {
    setProjects((current) => current.map((item) => (item.id === project.id ? { ...item, status: nextStatus } : item)));
    try {
      await projectService.update(project.id, { status: nextStatus });
    } catch (err) {
      setProjects((current) => current.map((item) => (item.id === project.id ? { ...item, status: previousStatus } : item)));
      throw err;
    }
  };

  const companyFormOptions = [{ value: '', label: 'Select Company' }, ...companies.map(c => ({ value: c.id, label: c.name }))];
  const managerOptions = [{ value: '', label: 'Select Manager' }, ...employees.map(e => ({ value: e.id, label: e.name }))];

  const handleCellSave = async (row, key, value) => {
    // Manager is relational: persist manager_id but optimistically refresh the
    // displayed manager object too (the column renders row.manager.name).
    if (key === 'manager_id') {
      const id = value === '' || value == null ? null : value;
      const emp = employees.find((e) => String(e.id) === String(id));
      const prev = { manager_id: row.manager_id, manager: row.manager };
      setProjects((list) => list.map((r) => (r.id === row.id
        ? { ...r, manager_id: id, manager: emp ? { id: emp.id, name: emp.name, avatar_url: emp.avatar_url } : null }
        : r)));
      try { await projectService.update(row.id, { manager_id: id == null ? null : Number(id) }); }
      catch (err) { setProjects((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
      return;
    }
    const v = value;
    const prev = { [key]: row[key] };
    setProjects((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await projectService.update(row.id, { [key]: v }); }
    catch (err) { setProjects((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    { key: 'name', label: t('projects:fields.name'), editable: true, editType: 'text' },
    {
      key: 'status', label: t('projects:fields.status'),
      editable: true, editType: 'select', editOptions: PROJECT_STATUS_OPTIONS.filter((o) => o.value !== ''),
      render: (value) => <Badge color={PROJECT_STATUS_BADGE_COLOR[value] || 'gray'}>{PROJECT_STATUS_LABELS[value] || value}</Badge>,
    },
    {
      key: 'priority', label: t('projects:fields.priority'),
      editable: true, editType: 'select', editOptions: projectPriorityEditOptions,
      render: (value) => <PriorityIndicator priority={value} />,
    },
    {
      key: 'progress', label: t('projects:fields.progress'),
      render: (value, row) => {
        const total = row.tasks_count ?? 0;
        const done = row.completed_tasks_count ?? 0;
        const title = total > 0 ? `${done}/${total} tasks completed` : 'No tasks — manual progress';
        return (
          <div className="flex items-center gap-2" title={title}>
            <div className="w-16 bg-slate-100 rounded-full h-1.5">
              <div className="bg-primary-500 h-1.5 rounded-full" style={{ width: `${value ?? 0}%` }} />
            </div>
            <span className="text-xs text-slate-600">{value ?? 0}%</span>
          </div>
        );
      },
    },
    { key: 'health_score', label: 'Health', render: (_, row) => <ProjectHealthBadge health={row.health} /> },
    { key: 'company', label: t('projects:fields.company'), render: (_, row) => row.company?.name || '—', sortable: false },
    {
      key: 'manager_id', label: t('projects:fields.manager'), sortable: false,
      render: (_, row) => row.manager?.name || '—',
      editable: true, editType: 'select', editOptions: managerOptions,
    },
    { key: 'tasks_count', label: t('projects:tabs.tasks'), render: (value) => value ?? 0, sortable: false },
    { key: 'budget', label: t('projects:fields.budget'), render: (value, row) => (value != null ? formatCurrency(value, row.budget_currency) : '—') },
    {
      key: 'budget_used', label: 'Spent',
      render: (value, row) => {
        if (value == null) return '—';
        const pct = row.budget_pct;
        const tone = pct == null ? 'text-slate-400' : pct > 100 ? 'text-rose-600' : pct > 85 ? 'text-amber-600' : 'text-slate-400';
        return (
          <div className="flex flex-col leading-tight">
            <span>{formatCurrency(value, row.budget_currency)}</span>
            {pct != null && <span className={`text-[11px] ${tone}`}>{pct}% of budget</span>}
          </div>
        );
      },
    },
    { key: 'invoiced_amount', label: t('projects:finance.invoiced'), render: (value, row) => (value != null ? formatCurrency(value, row.budget_currency) : '—') },
    { key: 'estimated_hours', label: 'Est. Hours', render: (value) => (value != null ? `${Number(value)}h` : '—'), hidden: true },
    { key: 'overdue_tasks_count', label: 'Overdue Tasks', render: (value) => value ?? 0, hidden: true },
    { key: 'open_tickets_count', label: 'Open Tickets', render: (value) => value ?? 0, sortable: false, hidden: true },
    { key: 'start_date', label: t('projects:fields.startDate'), render: (value) => value ? formatDate(value) : '—', editable: true, editType: 'date' },
    { key: 'due_date', label: t('projects:fields.dueDate'), render: (value) => value ? formatDate(value) : '—', editable: true, editType: 'date' },
    { key: 'updated_at', label: t('projects:fields.updatedAt'), render: (value) => formatDate(value), hidden: true },
  ];

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/projects/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const managerFilterOptions = [{ value: '', label: 'All Managers' }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))];
  const filters = [
    { key: 'status', label: t('projects:fields.status'), options: statusFilterOptions },
    { key: 'priority', label: t('projects:fields.priority'), options: priorityFilterOptions },
    { key: 'health', label: 'Health', options: healthFilterOptions },
    { key: 'manager_id', label: t('projects:fields.manager'), options: managerFilterOptions },
  ];

  // Fields offered in the Bulk Edit modal. Manager reuses the employee list.
  const managerEditOptions = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('projects:tasks.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const bulkEditFields = [
    { key: 'status', label: t('projects:fields.status'), options: PROJECT_STATUS_OPTIONS },
    { key: 'priority', label: t('projects:fields.priority'), options: PROJECT_PRIORITY_OPTIONS },
    { key: 'manager_id', label: t('projects:fields.manager'), options: managerEditOptions },
    { key: 'visibility', label: t('projects:fields.visibility'), options: PROJECT_VISIBILITY_OPTIONS },
  ];

  // RecordsView auto-prepends "Export selected"; these add Edit + Delete.
  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Metric cards read the server-side, filter-aware `summary` (whole dataset, not the page).
  const metrics = summary
    ? [
        { label: t('projects:list.title'), value: summary.total ?? 0 },
        { label: t('projects:milestones.inProgress'), value: summary.by_status?.in_progress ?? 0 },
        {
          label: t('projects:tasks.atRisk'),
          value: (summary.by_health?.at_risk ?? 0) + (summary.by_health?.critical ?? 0),
          hint: `${summary.by_health?.critical ?? 0} critical`,
        },
        { label: t('projects:milestones.overdue'), value: summary.overdue ?? 0 },
        {
          label: 'Spent',
          value: formatCurrency(summary.total_spent ?? 0),
          hint: Number(summary.total_budget) > 0 ? `of ${formatCurrency(summary.total_budget)} budget` : undefined,
        },
      ]
    : [];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        defaultViewType="tree"
        columns={columns}
        data={projects}
        loading={loading}
        error={error}
        onRetry={() => fetchProjects(pagination.current_page)}
        emptyMessage="No projects found. Try adjusting your filters or add a new project."
        moduleLabel={t('projects:list.title')}
        primaryAction={{ label: t('projects:actions.addNewProject'), onClick: () => openAddModal() }}
        importConfig={{
          target: 'project',
          label: t('projects:list.title'),
          onImported: () => fetchProjects(pagination.current_page, pagination.per_page),
        }}
        pagination={pagination}
        onPageChange={(page) => fetchProjects(page, pagination.per_page)}
        onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search projects..."
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/projects/${row.id}`)}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        storageKey="projects"
        availableFields={[
          { key: 'name', label: t('projects:fields.name') },
          { key: 'status', label: t('projects:fields.status') },
          { key: 'priority', label: t('projects:fields.priority') },
          { key: 'progress', label: t('projects:fields.progress') },
          { key: 'health_score', label: 'Health' },
          { key: 'company', label: t('projects:fields.company') },
          { key: 'manager_id', label: t('projects:fields.manager') },
          { key: 'tasks_count', label: t('projects:tabs.tasks') },
          { key: 'budget', label: t('projects:fields.budget') },
          { key: 'budget_used', label: 'Spent' },
          { key: 'invoiced_amount', label: t('projects:finance.invoiced') },
          { key: 'estimated_hours', label: 'Est. Hours' },
          { key: 'overdue_tasks_count', label: 'Overdue Tasks' },
          { key: 'open_tickets_count', label: 'Open Tickets' },
          { key: 'start_date', label: t('projects:fields.startDate') },
          { key: 'due_date', label: t('projects:fields.dueDate') },
        ]}
        boardConfig={{
          stages: PROJECT_STATUS_OPTIONS,
          stageKey: 'status',
          cardTitle: 'name',
          cardSubtitle: (r) => r.company?.name || '',
          badgeColors: PROJECT_STATUS_BADGE_COLOR,
        }}
        reportConfig={{
          stages: PROJECT_STATUS_OPTIONS,
          stageKey: 'status',
          stageColors: PROJECT_STATUS_BADGE_COLOR,
        }}
        calendarConfig={{ dateKey: 'due_date', titleKey: 'name' }}
        treeConfig={{
          render: ({ data, reload, pagination: viewPagination }) => (
            <ProjectTreeView
              projects={data}
              employees={employees}
              onChanged={reload}
              loading={loading}
              pagination={viewPagination ?? pagination}
              onPageChange={(page) => fetchProjects(page, pagination.per_page)}
              onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
            />
          ),
        }}
        onMoveCard={handleMoveProject}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel="projects"
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      {/* Add/Edit Project Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedProject ? t('projects:actions.editProject') : t('projects:actions.addNewProject')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedProject ? t('projects:actions.saveChanges') : t('projects:actions.addProject'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('projects:fields.projectName')} id="name" name="name" value={form.name} onChange={handleChange} error={formErrors.name} required />
            {sys.isVisible('description') && (
              <Textarea label={t('projects:fields.description')} id="proj-desc" name="description" rows={3} value={form.description} onChange={handleChange} error={formErrors.description} required={sys.isRequired('description')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('status') && (
                <Select label={t('projects:fields.status')} id="status" name="status" options={statusFormOptions} value={form.status} onChange={handleChange} error={formErrors.status} required={sys.isRequired('status')} />
              )}
              {sys.isVisible('priority') && (
                <Select label={t('projects:fields.priority')} id="priority" name="priority" options={priorityFormOptions} value={form.priority} onChange={handleChange} error={formErrors.priority} required={sys.isRequired('priority')} />
              )}
            </div>
            {sys.isVisible('progress') && (
              <div>
                <Input label={t('projects:fields.progress')} id="progress" name="progress" type="number" min="0" max="100" value={form.progress} onChange={handleChange} error={formErrors.progress} required={sys.isRequired('progress')} />
                <p className="mt-1 text-xs text-slate-500">Used only when the project has no tasks. Once tasks exist, progress is calculated automatically from completed tasks.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('start_date') && (
                <Input label={t('projects:fields.startDate')} id="start_date" name="start_date" type="date" value={form.start_date} onChange={handleChange} error={formErrors.start_date} required={sys.isRequired('start_date')} />
              )}
              {sys.isVisible('due_date') && (
                <Input label={t('projects:fields.dueDate')} id="due_date" name="due_date" type="date" value={form.due_date} onChange={handleChange} error={formErrors.due_date} required={sys.isRequired('due_date')} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('company_id') && (
                <Select label={t('projects:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} error={formErrors.company_id} required={sys.isRequired('company_id')} />
              )}
              {sys.isVisible('manager_id') && (
                <Select label={t('projects:fields.projectManager')} id="manager_id" name="manager_id" options={managerOptions} value={form.manager_id} onChange={handleChange} error={formErrors.manager_id} required={sys.isRequired('manager_id')} />
              )}
            </div>
            {sys.isVisible('visibility') && (
              <Select label={t('projects:fields.visibility')} id="visibility" name="visibility" options={visibilityFormOptions} value={form.visibility} onChange={handleChange} error={formErrors.visibility} required={sys.isRequired('visibility')} />
            )}
            {sys.isVisible('client_access_enabled') && (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <Checkbox
                  aria-label={t('projects:fields.clientAccessEnabled')}
                  checked={form.client_access_enabled}
                  onChange={(e) => setForm((f) => ({ ...f, client_access_enabled: e.target.checked }))}
                />
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, client_access_enabled: !f.client_access_enabled }))}
                  className="flex-1 text-start"
                >
                  <span className="text-sm font-medium text-slate-700">{t('projects:fields.clientAccessEnabled')}</span>
                  <p className="text-xs text-slate-500">{t('projects:form.allowClientAccess')}</p>
                </button>
              </div>
            )}
            {form.client_access_enabled && sys.isVisible('client_permission_level') && (
              <Select label={t('projects:fields.clientPermission')} id="client_permission_level" name="client_permission_level"
                options={clientPermissionOptions} value={form.client_permission_level} onChange={handleChange} error={formErrors.client_permission_level} required={sys.isRequired('client_permission_level')} />
            )}
            {sys.isVisible('category') && (
              <Input label={t('projects:fields.category')} id="category" name="category" value={form.category} onChange={handleChange} error={formErrors.category} required={sys.isRequired('category')} placeholder={t('projects:form.categoryPlaceholder')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              <Input label={t('projects:fields.budget')} id="budget" name="budget" type="number" min="0" step="0.01" value={form.budget} onChange={handleChange} error={formErrors.budget} placeholder={t('projects:placeholders.budgetExample')} />
              <Select label={t('projects:fields.budgetCurrency')} id="budget_currency" name="budget_currency" options={budgetCurrencyOptions} value={form.budget_currency} onChange={handleChange} error={formErrors.budget_currency} />
            </div>
            <Input label={t('projects:fields.estimatedHours')} id="estimated_hours" name="estimated_hours" type="number" min="0" step="0.25" value={form.estimated_hours} onChange={handleChange} error={formErrors.estimated_hours} placeholder={t('projects:placeholders.hoursExample')} />
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="project"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>

          {/* Create new property link — navigates to settings */}
          <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              title="Create a new custom property for projects in settings"
              onClick={() => {
                setShowModal(false);
                navigate('/settings?tab=custom_fields&entity=project');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-primary-600 transition-colors hover:border-primary-200 hover:bg-primary-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>{t('projects:fields.createNewProperty')}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default ProjectList;
