import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Textarea, Badge, Modal, RecordsView } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import useAuth from '../../hooks/useAuth';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import { ROUTES } from '../../constants/routes';
import {
  TICKET_STATUS_OPTIONS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_VISIBILITY_SCOPE_OPTIONS,
  TICKET_VISIBILITY_SCOPE_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';
import { formatDate } from '../../utils/formatters';
import ticketService from '../../services/ticketService';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import clientService from '../../services/clientService';
import projectService from '../../services/projectService';
import employeeService from '../../services/employeeService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import BulkEditModal, { BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { useTranslation } from 'react-i18next';


const TicketList = () => {
  const { t } = useTranslation('support');
  const statusOptions = TICKET_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`status.${o.value}`) }));
  const priorityOptions = TICKET_PRIORITY_OPTIONS.map((o) => ({ ...o, label: t(`priority.${o.value}`) }));
  const visibilityOptions = TICKET_VISIBILITY_SCOPE_OPTIONS.map((o) => ({ ...o, label: t(`visibility.${o.value}`) }));
  const statusFilterOptions = withAllOption(statusOptions, t('status.allStatuses'));
  const priorityFilterOptions = withAllOption(priorityOptions, t('priority.allPriorities'));
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const currentUserId = user?.id ? String(user.id) : '';
  const { definitions: fieldDefs } = useFieldDefinitions('ticket');
  const sys = useSystemFieldConfig('ticket', ['title']);
  const isFieldRequired = useCallback(
    (key) => fieldDefs.find((d) => d.field_key === key)?.is_required || false,
    [fieldDefs]
  );
  const [tickets, setTickets] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [agents, setAgents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', priority: '', assigned_to: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [form, setForm] = useState({
    title: '', description: '', status: 'open', priority: 'medium', due_date: '',
    contact_id: '', company_id: '', project_id: '', client_user_id: '',
    visibility_scope: 'assigned_client_only', internal_notes: '', client_update: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchTickets = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.status) params.status = filterValues.status;
      if (filterValues.priority) params.priority = filterValues.priority;
      if (filterValues.assigned_to) params.assigned_to = filterValues.assigned_to;
      const response = await ticketService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setTickets(response.data?.items || []);
      setSummary(response.data?.summary || null);
      if (response.data?.pagination) setPagination(response.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: t('entities.tickets') }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Aux dropdown data (companies/contacts/clients/projects) isn't needed for the first
  // table paint — defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    const run = () => {
      Promise.all([
        companyService.getAll({ per_page: 100 }).then(r => setCompanies(r.data?.items || [])),
        contactService.getAll({ per_page: 100 }).then(r => setContacts(r.data?.items || [])),
        clientService.getAll({ per_page: 100 }).then(r => setClients(r.data?.items || [])).catch((e) => { console.error('Failed to load clients', e); }),
        projectService.getAll({ per_page: 100 }).then(r => setProjects(r.data?.items || [])).catch((e) => { console.error('Failed to load projects', e); }),
        employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' }).then(r => setAgents(r.data?.items || r.data || [])).catch((e) => { console.error('Failed to load agents', e); }),
      ]).catch((e) => { console.error('Failed to load ticket form options', e); });
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchTickets already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchTickets(1); }, [fetchTickets]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openAddModal = () => {
    setSelectedTicket(null);
    setForm({ title: '', description: '', status: 'open', priority: 'medium', due_date: '', contact_id: '', company_id: '', project_id: '', client_user_id: '', visibility_scope: 'assigned_client_only', internal_notes: '', client_update: '', custom_fields: {} });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (ticket) => {
    setSelectedTicket(ticket);
    setForm({
      title: ticket.title || '', description: ticket.description || '',
      status: ticket.status || 'open', priority: ticket.priority || 'medium',
      due_date: ticket.due_date || '',
      contact_id: ticket.contact_id || '', company_id: ticket.company_id || '',
      project_id: ticket.project_id || '', client_user_id: ticket.client_user_id || '',
      visibility_scope: ticket.visibility_scope || 'assigned_client_only',
      internal_notes: ticket.internal_notes || '', client_update: ticket.client_update || '',
      custom_fields: ticket.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const createAction = searchParams.get('action');
  const prefillContactId = searchParams.get('contact_id');
  const prefillCompanyId = searchParams.get('company_id');
  const prefillProjectId = searchParams.get('project_id');

  useEffect(() => {
    if (createAction === 'create') {
      openAddModal();
      if (prefillContactId || prefillCompanyId || prefillProjectId) {
        setForm((current) => ({
          ...current,
          contact_id: prefillContactId || current.contact_id || '',
          company_id: prefillCompanyId || current.company_id || '',
          project_id: prefillProjectId || current.project_id || '',
        }));
      }
      navigate(ROUTES.TICKETS, { replace: true });
    }
  }, [createAction, prefillContactId, prefillCompanyId, prefillProjectId, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const sysErrors = sys.missingRequired(form);
    Object.assign(errors, sysErrors);
    if (!form.title.trim()) errors.title = t('tickets.titleRequired');
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = { ...form, contact_id: form.contact_id || null, company_id: form.company_id || null, project_id: form.project_id || null, client_user_id: form.client_user_id || null };
      if (selectedTicket) {
        await ticketService.update(selectedTicket.id, payload);
        toast.success(t('tickets.updatedToast'));
      } else {
        await ticketService.create(payload);
        toast.success(t('tickets.createdToast'));
      }
      setShowModal(false);
      fetchTickets(pagination.current_page);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: t('entities.ticket') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ticket) => {
    const ok = await confirm({
      title: t('actions.deleteTicket'),
      message: ticket?.title ? t('tickets.deleteMessage', { title: ticket.title }) : t('tickets.deleteMessageNoTitle'),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await ticketService.delete(ticket.id);
      toast.success(t('tickets.deletedToast'));
      fetchTickets(pagination.current_page);
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for list-load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.ticket') }));
    } finally {
      setSaving(false);
    }
  };

  const handleMoveTicket = async (ticket, nextStatus, previousStatus = ticket.status) => {
    // Resolving/closing from a board drag is consequential — confirm before the
    // optimistic update. A cancelled confirm returns (resolves) so BoardView simply
    // snaps the card back to its original column with no error.
    if (nextStatus === 'resolved' || nextStatus === 'closed') {
      const closing = nextStatus === 'closed';
      const title = ticket.title || t('tickets.fallbackTicket');
      const ok = await confirm({
        title: closing ? t('tickets.closeConfirmTitle') : t('tickets.resolvedConfirmTitle'),
        message: closing
          ? t('tickets.closeConfirmMessage', { title })
          : t('tickets.resolvedConfirmMessage', { title }),
        confirmLabel: closing ? t('actions.closeTicket') : t('actions.markResolved'),
        variant: closing ? 'danger' : 'info',
        ...(closing ? { requireText: false } : {}),
      });
      if (!ok) return;
    }

    setTickets((current) =>
      current.map((item) => (item.id === ticket.id ? { ...item, status: nextStatus } : item))
    );

    try {
      await ticketService.update(ticket.id, { status: nextStatus });
    } catch (err) {
      setTickets((current) =>
        current.map((item) => (item.id === ticket.id ? { ...item, status: previousStatus } : item))
      );
      throw err;
    }
  };

  const contactFormOptions = [
    { value: '', label: t('tickets.selectContact') },
    ...contacts.map(c => ({ value: c.id, label: `${c.first_name} ${c.last_name}` })),
  ];

  const companyFormOptions = [
    { value: '', label: t('tickets.selectCompany') },
    ...companies.map(c => ({ value: c.id, label: c.name })),
  ];

  const clientFormOptions = [
    { value: '', label: t('tickets.noClient') },
    ...clients.map(c => ({ value: c.id, label: c.name || c.email })),
  ];

  const projectFormOptions = [
    { value: '', label: t('tickets.noProject') },
    ...projects.map(p => ({ value: p.id, label: p.name })),
  ];

  const agentFilterOptions = [
    { value: '', label: t('tickets.allAgents') },
    ...agents.map((a) => ({ value: String(a.id), label: a.name })),
  ];

  const viewingMine = currentUserId && filterValues.assigned_to === currentUserId;
  const toggleAssignedToMe = () => {
    setFilterValues((current) => ({
      ...current,
      assigned_to: viewingMine ? '' : currentUserId,
    }));
  };

  const handleCellSave = async (row, key, value) => {
    let v = value;
    const prev = { [key]: row[key] };
    setTickets((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await ticketService.update(row.id, { [key]: v }); }
    catch (err) { setTickets((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchTickets(pagination.current_page),
    remove: (id) => ticketService.delete(id),
    update: (id, patch) => ticketService.update(id, patch),
    entityLabel: t('entities.tickets'),
    confirm,
    toast,
  });

  const bulkEditFields = [
    { key: 'status', label: t('fields.status'), options: statusOptions },
    { key: 'priority', label: t('fields.priority'), options: priorityOptions },
  ];

  const columns = [
    { key: 'title', label: t('fields.title'), editable: true, editType: 'text' },
    {
      key: 'status', label: t('fields.status'), editable: true, editType: 'select', editOptions: statusOptions,
      render: (value) => (
        <Badge color={TICKET_STATUS_BADGE_COLOR[value] || 'gray'}>
          {statusOptions.find(s => s.value === value)?.label || value}
        </Badge>
      ),
    },
    {
      key: 'priority', label: t('fields.priority'), editable: true, editType: 'select', editOptions: priorityOptions,
      render: (value) => (
        <Badge color={TICKET_PRIORITY_BADGE_COLOR[value] || 'gray'}>
          {priorityOptions.find(p => p.value === value)?.label || value}
        </Badge>
      ),
    },
    { key: 'assigned_agent', label: t('fields.assignedAgent'), render: (_, row) => row.assignee_name || row.assignee?.name || t('tickets.unassigned'), sortable: false },
    { key: 'contact', label: t('fields.contact'), render: (_, row) => row.contact ? `${row.contact.first_name} ${row.contact.last_name}` : '—', sortable: false },
    { key: 'company', label: t('fields.company'), render: (_, row) => row.company?.name || '—', sortable: false },
    { key: 'project_name', label: t('fields.project'), render: (value) => value || '—', sortable: false },
    {
      key: 'visibility_scope', label: t('fields.visibility'), sortable: false, editable: true, editType: 'select', editOptions: visibilityOptions,
      render: (value) => (
        <Badge color={TICKET_VISIBILITY_SCOPE_BADGE_COLOR[value] || 'gray'}>
          {visibilityOptions.find(s => s.value === value)?.label || value || '—'}
        </Badge>
      ),
    },
    { key: 'created_at', label: t('fields.createdAt'), render: (value) => formatDate(value) },
    {
      key: 'due_date', label: t('fields.dueDate'), sortable: false,
      render: (value, row) => (
        value
          ? (
            <span className="inline-flex items-center gap-1.5">
              {formatDate(value)}
              {row.is_overdue && <Badge color="red">{t('tickets.overdue')}</Badge>}
            </span>
          )
          : '—'
      ),
    },
  ];

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/tickets/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
    { key: 'priority', label: t('fields.priority'), options: priorityFilterOptions },
    { key: 'assigned_to', label: t('fields.assignedAgent'), options: agentFilterOptions },
  ];

  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Format a nullable "avg hours" number as "Nh" / "—".
  const fmtHours = (h) => (h == null ? '—' : t('tickets.hoursFormat', { value: Number(h).toFixed(1) }));

  const metrics = summary
    ? [
        { label: t('tickets.metrics.tickets'), value: summary.total },
        { label: t('tickets.metrics.open'), value: summary.open },
        { label: t('tickets.metrics.waiting'), value: summary.waiting_on_client },
        { label: t('tickets.metrics.urgent'), value: summary.urgent },
        { label: t('tickets.metrics.overdue'), value: summary.overdue },
        { label: t('tickets.metrics.unassigned'), value: summary.unassigned },
        { label: t('tickets.metrics.avgFirstResponse'), value: fmtHours(summary.avg_first_response_hours) },
        { label: t('tickets.metrics.avgResolution'), value: fmtHours(summary.avg_resolution_hours) },
      ]
    : [
        { label: t('tickets.metrics.tickets'), value: tickets.length },
        { label: t('tickets.metrics.open'), value: tickets.filter((ticket) => ticket.status === 'open').length },
        { label: t('tickets.metrics.waiting'), value: tickets.filter((ticket) => ticket.status === 'waiting_on_client').length },
        { label: t('tickets.metrics.urgent'), value: tickets.filter((ticket) => ticket.priority === 'urgent').length },
      ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        columns={columns}
        data={tickets}
        loading={loading}
        error={error}
        onRetry={() => fetchTickets(pagination.current_page)}
        emptyMessage={t('tickets.emptyMessage')}
        moduleLabel={t('actions.tickets')}
        primaryAction={{ label: t('actions.addNewTicket'), onClick: openAddModal }}
        importConfig={{
          target: 'ticket',
          label: t('actions.tickets'),
          onImported: () => fetchTickets(pagination.current_page, pagination.per_page),
        }}
        pagination={pagination}
        onPageChange={(page) => fetchTickets(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('tickets.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        quickFiltersTrailingContent={
          currentUserId ? (
            <button
              type="button"
              onClick={toggleAssignedToMe}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                viewingMine
                  ? 'border-primary-200 bg-primary-50 text-primary-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700'
              }`}
              title={t('tickets.assignedToMeTitle')}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
              {t('tickets.assignedToMe')}
            </button>
          ) : null
        }
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/tickets/${row.id}`)}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        storageKey="tickets"
        availableFields={[
          { key: 'title', label: t('fields.title') },
          { key: 'status', label: t('fields.status') },
          { key: 'priority', label: t('fields.priority') },
          { key: 'contact', label: t('fields.contact') },
          { key: 'company', label: t('fields.company') },
          { key: 'created_at', label: t('fields.createdAt') },
        ]}
        boardConfig={{
          stages: statusFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'status',
          cardTitle: 'title',
          cardSubtitle: (r) => r.company?.name || '',
          badgeColors: TICKET_STATUS_BADGE_COLOR,
        }}
        reportConfig={{
          stages: statusFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'status',
          stageColors: TICKET_STATUS_BADGE_COLOR,
        }}
        calendarConfig={{ dateKey: 'created_at', titleKey: 'title' }}
        onMoveCard={handleMoveTicket}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('entities.tickets')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedTicket ? t('actions.editTicket') : t('actions.addNewTicket')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedTicket ? t('actions.saveChanges') : t('actions.addTicket'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('fields.title')} id="title" name="title" value={form.title} onChange={handleChange} error={formErrors.title} required />
            {sys.isVisible('description') && (
              <Textarea label={t('fields.description')} id="description" name="description" rows={3} value={form.description} onChange={handleChange} error={formErrors.description} required={sys.isRequired('description')} />
            )}
            {sys.isVisible('status') && (
              <Select label={t('fields.status')} id="status" name="status" options={statusOptions} value={form.status} onChange={handleChange} error={formErrors.status} required={sys.isRequired('status')} />
            )}
            {sys.isVisible('priority') && (
              <Select label={t('fields.priority')} id="priority" name="priority" options={priorityOptions} value={form.priority} onChange={handleChange} error={formErrors.priority} required={sys.isRequired('priority')} />
            )}
            {sys.isVisible('due_date') && (
              <Input label={t('fields.dueDate')} id="due_date" name="due_date" type="date" value={form.due_date} onChange={handleChange} error={formErrors.due_date} required={sys.isRequired('due_date')} />
            )}
            {sys.isVisible('contact_id') && (
              <Select label={t('fields.contact')} id="contact_id" name="contact_id" options={contactFormOptions} value={form.contact_id} onChange={handleChange} error={formErrors.contact_id} required={sys.isRequired('contact_id')} />
            )}
            {sys.isVisible('company_id') && (
              <Select label={t('fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} error={formErrors.company_id} required={sys.isRequired('company_id')} />
            )}
            {sys.isVisible('project_id') && (
              <Select label={t('fields.relatedProject')} id="project_id" name="project_id" options={projectFormOptions} value={form.project_id} onChange={handleChange} error={formErrors.project_id} required={sys.isRequired('project_id')} />
            )}
            {sys.isVisible('client_user_id') && (
              <Select label={t('fields.assignToClient')} id="client_user_id" name="client_user_id" options={clientFormOptions} value={form.client_user_id} onChange={handleChange} error={formErrors.client_user_id} required={sys.isRequired('client_user_id')} />
            )}
            {sys.isVisible('visibility_scope') && (
              <Select label={t('fields.clientVisibility')} id="visibility_scope" name="visibility_scope" options={visibilityOptions} value={form.visibility_scope} onChange={handleChange} error={formErrors.visibility_scope} required={sys.isRequired('visibility_scope')} />
            )}
            {sys.isVisible('internal_notes') && (
              <Input label={t('fields.internalNotes')} id="internal_notes" name="internal_notes" value={form.internal_notes} onChange={handleChange} error={formErrors.internal_notes} required={sys.isRequired('internal_notes')} />
            )}
            {sys.isVisible('client_update') && (
              <Input label={t('fields.clientUpdate')} id="client_update" name="client_update" value={form.client_update} onChange={handleChange} error={formErrors.client_update} required={sys.isRequired('client_update')} />
            )}
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="ticket"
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
              title={t('tickets.createPropertyTitle')}
              onClick={() => {
                setShowModal(false);
                navigate('/settings?tab=custom_fields&entity=ticket');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-primary-600 transition-colors hover:border-primary-200 hover:bg-primary-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {t('tickets.createProperty')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default TicketList;
