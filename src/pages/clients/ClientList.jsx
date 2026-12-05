/**
 * ClientList — CRM client management page for internal users.
 * Lists all client-role users with search, filters, and CRUD actions.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Button, Modal, Input, Select, Textarea, Checkbox, MultiSelect, RecordsView } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { ROUTES } from '../../constants/routes';
import { updated } from '../../constants/messages';
import { formatDate } from '../../utils/formatters';
import { CountCell } from '../../components/records/CrmListCells';
import clientService from '../../services/clientService';
import { resetUserTwoFactor } from '../../services/authService';
import contactService from '../../services/contactService';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';
import ticketService from '../../services/ticketService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import useAuth from '../../hooks/useAuth';

const statusFilterOptions = [
  { value: '', label: i18n.t('crm:fields.allStatuses') },
  { value: 'active', label: i18n.t('crm:fields.active') },
  { value: 'disabled', label: i18n.t('crm:fields.disabled') },
];

const deliveryOptions = [
  { value: 'invite', label: i18n.t('crm:clients.deliveryInvite') },
  { value: 'manual', label: i18n.t('crm:clients.deliveryManual') },
];

// Generate a copy-friendly strong password (mixed case + digits, no symbols).
function generatePassword(length = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const pick = (set) => set[Math.floor(Math.random() * set.length)];
  let out = pick(upper) + pick(lower) + pick(digits);
  for (let i = out.length; i < length; i += 1) out += pick(all);
  return out.split('').sort(() => Math.random() - 0.5).join('');
}

/**
 * The "Link existing work" block shared by the Add and Edit client modals:
 * Projects + Tickets (org lists passed in) and Tasks (loaded here, scoped to the
 * chosen projects). `value` is { project_ids, task_ids, ticket_ids }.
 */
function ClientWorkPicker({ projectOptions, ticketOptions, value, onChange }) {
  const { t } = useTranslation('crm');
  const [taskOptions, setTaskOptions] = useState([]);
  const projectIdsKey = value.project_ids.join(',');

  useEffect(() => {
    if (value.project_ids.length === 0) {
      setTaskOptions([]);
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const results = await Promise.all(
          value.project_ids.map((pid) =>
            taskService.getAll({ project_id: pid, per_page: 100, archived: 'all' }).then((r) => ({ pid, items: r.data?.items || [] }))
          )
        );
        if (!active) return;
        const opts = results.flatMap(({ pid, items }) =>
          items
            .filter((t) => String(t.project_id) === String(pid))
            .map((tk) => ({ value: tk.id, label: tk.title || t('crm:clients.taskFallback', { id: tk.id }) }))
        );
        setTaskOptions(opts);
        const valid = value.task_ids.filter((tid) => opts.some((o) => o.value === tid));
        if (valid.length !== value.task_ids.length) onChange({ task_ids: valid });
      } catch (e) {
        console.error('Failed to load tasks', e);
        if (active) setTaskOptions([]);
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectIdsKey]);

  return (
    <div className="border-t border-slate-100 pt-4 space-y-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('crm:clients.linkExistingWork')}</p>
      <MultiSelect
        label={t('crm:clients.projectsLabel')}
        id="project_ids"
        searchable
        placeholder={t('crm:clients.attachProjects')}
        options={projectOptions}
        value={value.project_ids}
        onChange={(next) => onChange({ project_ids: next })}
      />
      <div>
        <MultiSelect
          label={t('crm:clients.tasksLabel')}
          id="task_ids"
          searchable
          placeholder={value.project_ids.length === 0 ? t('crm:clients.attachProjectsFirst') : t('crm:clients.makeTasksVisible')}
          options={taskOptions}
          value={value.task_ids}
          onChange={(next) => onChange({ task_ids: next })}
        />
        <p className="mt-1 text-xs text-slate-400">
          {t('crm:clients.tasksPickerHint')}
        </p>
      </div>
      <MultiSelect
        label={t('crm:clients.supportTicketsLabel')}
        id="ticket_ids"
        searchable
        placeholder={t('crm:clients.attachTickets')}
        options={ticketOptions}
        value={value.ticket_ids}
        onChange={(next) => onChange({ ticket_ids: next })}
      />
    </div>
  );
}

export default function ClientList() {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const sys = useSystemFieldConfig('client', ['name', 'email']);

  // The Reset 2FA endpoint is gated to org-admin/super-admin, so hide the action
  // from other roles instead of showing them a guaranteed 403.
  const isAdmin = ['organization', 'super-admin'].includes(user?.role?.slug || user?.role || '');

  const handleReset2fa = async (row) => {
    const ok = await confirm({
      title: t('crm:clients.reset2faTitle'),
      message: t('crm:clients.reset2faMessage', { name: row.name }),
      confirmLabel: t('crm:clients.reset2fa'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await resetUserTwoFactor(row.id);
      toast.success(t('crm:clients.reset2faToast'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the client' }));
    }
  };

  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  // Whole-dataset counts from the server so metric cards stay correct past page 1.
  const [summary, setSummary] = useState(null);

  // Create modal
  const emptyCreateForm = {
    name: '', email: '', phone: '', company_name: '', notes: '', contact_id: '',
    delivery: 'invite', password: '', send_login_link: false,
    project_ids: [], task_ids: [], ticket_ids: [], custom_fields: {},
  };
  const [showCreateModal, setShowCreateModal] = useState(searchParams.get('action') === 'create');
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [createErrors, setCreateErrors] = useState({});
  const [createSaving, setCreateSaving] = useState(false);
  // After a successful create, surface the credentials / invite outcome once.
  const [createdResult, setCreatedResult] = useState(null);
  // Existing CRM contacts that can be turned into a client.
  const [contacts, setContacts] = useState([]);
  // Existing work that can be linked to a client (shared by add + edit).
  const [projectOptions, setProjectOptions] = useState([]);
  const [ticketOptions, setTicketOptions] = useState([]);

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editClient, setEditClient] = useState(null);
  const emptyEditForm = { name: '', email: '', phone: '', company_name: '', notes: '', project_ids: [], task_ids: [], ticket_ids: [], custom_fields: {} };
  const [editForm, setEditForm] = useState(emptyEditForm);
  const [editErrors, setEditErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);

  // Disable confirm
  const [toggleClient, setToggleClient] = useState(null);
  const [toggleSaving, setToggleSaving] = useState(false);

  // Reset password
  const [resetClient, setResetClient] = useState(null);
  const [resetForm, setResetForm] = useState({ password: '', confirm: '' });
  const [resetErrors, setResetErrors] = useState({});
  const [resetSaving, setResetSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchClients = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.status) params.status = filterValues.status;
      const response = await clientService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setClients(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
      setSummary(response.data?.summary || null);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'clients' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchClients already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchClients(1); }, [fetchClients]);

  const handleCreate = async (e) => {
    e?.preventDefault?.();
    const errors = { ...sys.missingRequired(createForm) };
    if (!createForm.name.trim()) errors.name = t('crm:clients.nameRequired');
    if (!createForm.email.trim()) errors.email = t('crm:clients.emailRequired');
    if (!isValidPhone(createForm.phone)) errors.phone = PHONE_ERROR;
    if (createForm.delivery === 'manual') {
      const pw = createForm.password;
      if (!pw) errors.password = t('crm:clients.passwordRequired');
      else if (pw.length < 8) errors.password = t('crm:clients.passwordMin');
      else if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) errors.password = t('crm:clients.passwordCaseShort');
      else if (!/[0-9]/.test(pw)) errors.password = t('crm:clients.passwordNumber');
    }
    if (Object.keys(errors).length > 0) { setCreateErrors(errors); return; }

    const payload = {
      name: createForm.name,
      email: createForm.email,
      phone: createForm.phone || null,
      company_name: createForm.company_name || null,
      notes: createForm.notes || null,
      contact_id: createForm.contact_id || null,
      delivery: createForm.delivery,
      project_ids: createForm.project_ids,
      task_ids: createForm.task_ids,
      ticket_ids: createForm.ticket_ids,
      custom_fields: createForm.custom_fields,
    };
    if (createForm.delivery === 'manual') {
      payload.password = createForm.password;
      payload.send_login_link = createForm.send_login_link;
    }

    try {
      setCreateSaving(true);
      setCreateErrors({});
      const response = await clientService.create(payload);
      // An email that already had a NexCRM login was given this organization's
      // portal as a second membership — no new password, no set-password invite.
      const joinedExisting = !!response.data?.joined_existing;
      toast.success(joinedExisting ? t('crm:clients.clientAdded') : t('crm:clients.clientCreated'));
      setShowCreateModal(false);
      setCreatedResult({
        name: response.data?.name || createForm.name,
        email: response.data?.email || createForm.email,
        delivery: createForm.delivery,
        joinedExisting,
        inviteSent: !joinedExisting && (response.data?.invite_sent || createForm.delivery === 'invite'),
        // Prefer the server-generated password; otherwise show what staff set.
        password: joinedExisting ? null : (response.data?.temp_password || (createForm.delivery === 'manual' ? createForm.password : null)),
        loginLinkSent: !joinedExisting && createForm.delivery === 'manual' && createForm.send_login_link,
        linked: response.data?.linked || null,
      });
      setCreateForm(emptyCreateForm);
      fetchClients(1);
    } catch (err) {
      const flat = getFieldErrors(err);
      if (Object.keys(flat).length === 0) {
        flat.general = getErrorMessage(err, { action: 'create', entity: 'client' });
      }
      setCreateErrors(flat);
    } finally {
      setCreateSaving(false);
    }
  };

  const openEditModal = async (client) => {
    setEditClient(client);
    setEditForm({
      ...emptyEditForm,
      name: client.name || '',
      email: client.email || '',
      phone: client.phone || '',
      company_name: client.company_name || '',
      notes: client.notes || '',
      custom_fields: client.custom_fields || {},
    });
    setEditErrors({});
    setShowEditModal(true);
    loadAttachOptions();
    // Pre-fill the current project/ticket links (tasks are additive, not pre-filled).
    try {
      const res = await clientService.getById(client.id);
      const d = res.data || {};
      setEditForm((f) => ({ ...f, project_ids: d.project_ids || [], ticket_ids: d.ticket_ids || [], custom_fields: d.custom_fields || f.custom_fields }));
    } catch (e) {
      // keep the form usable even if detail fetch fails
      console.error('Failed to load client links', e);
    }
  };

  const handleEdit = async (e) => {
    e?.preventDefault?.();
    const errors = { ...sys.missingRequired(editForm) };
    if (!editForm.name.trim()) errors.name = t('crm:clients.nameRequired');
    if (!editForm.email.trim()) errors.email = t('crm:clients.emailRequired');
    if (!isValidPhone(editForm.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setEditErrors(errors); return; }

    try {
      setEditSaving(true);
      setEditErrors({});
      await clientService.update(editClient.id, editForm);
      toast.success(updated('Client'));
      setShowEditModal(false);
      setEditClient(null);
      fetchClients(pagination.current_page);
    } catch (err) {
      setEditErrors({ general: getErrorMessage(err, { action: 'update', entity: 'client' }), ...getFieldErrors(err) });
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleDisable = async () => {
    if (!toggleClient) return;
    const wasDisabled = !!toggleClient.disabled_at;
    try {
      setToggleSaving(true);
      await clientService.toggleDisable(toggleClient.id);
      toast.success(wasDisabled ? t('crm:clients.clientEnabled') : t('crm:clients.clientDisabled'));
      setToggleClient(null);
      fetchClients(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'client' }));
    } finally {
      setToggleSaving(false);
    }
  };

  const openResetPassword = (client) => {
    setResetClient(client);
    setResetForm({ password: '', confirm: '' });
    setResetErrors({});
  };

  const handleResetPassword = async (e) => {
    e?.preventDefault?.();
    if (!resetClient) return;
    const errors = {};
    if (!resetForm.password) errors.password = t('crm:clients.passwordRequired');
    else if (resetForm.password.length < 8) errors.password = t('crm:clients.passwordMin');
    else if (!/[a-z]/.test(resetForm.password) || !/[A-Z]/.test(resetForm.password)) errors.password = t('crm:clients.passwordCaseFull');
    else if (!/[0-9]/.test(resetForm.password)) errors.password = t('crm:clients.passwordNumber');
    if (resetForm.password !== resetForm.confirm) errors.confirm = t('crm:clients.passwordsMismatch');
    if (Object.keys(errors).length > 0) { setResetErrors(errors); return; }

    try {
      setResetSaving(true);
      setResetErrors({});
      await clientService.resetPassword(resetClient.id, resetForm.password);
      toast.success(t('crm:clients.clientPasswordReset'));
      setResetClient(null);
    } catch (err) {
      const flat = getFieldErrors(err);
      setResetErrors(Object.keys(flat).length ? flat : { general: getErrorMessage(err, { action: 'update', entity: 'password' }) });
    } finally {
      setResetSaving(false);
    }
  };

  const loadContacts = async () => {
    try {
      const res = await contactService.getAll({ per_page: 100, sort_by: 'first_name', sort_order: 'asc' });
      setContacts(res.data?.items || []);
    } catch (e) {
      console.error('Failed to load contacts', e);
      setContacts([]);
    }
  };

  // Projects + tickets that can be linked to a client (shared by add + edit).
  // Tasks load inside <ClientWorkPicker>, scoped to the chosen projects.
  const loadAttachOptions = async () => {
    try {
      const [pj, tk] = await Promise.all([
        projectService.getAll({ per_page: 100 }),
        ticketService.getAll({ per_page: 100 }),
      ]);
      setProjectOptions((pj.data?.items || []).map((p) => ({ value: p.id, label: p.name || t('crm:clients.projectFallback', { id: p.id }) })));
      setTicketOptions((tk.data?.items || []).map((tk) => ({ value: tk.id, label: `#${tk.id} — ${tk.title || t('crm:clients.ticketFallback')}` })));
    } catch (e) {
      console.error('Failed to load projects and tickets', e);
      setProjectOptions([]);
      setTicketOptions([]);
    }
  };

  // Prefill the form from a chosen contact (or clear the link when deselected).
  const handleSelectContact = (contactId) => {
    if (!contactId) {
      setCreateForm((f) => ({ ...f, contact_id: '' }));
      return;
    }
    const c = contacts.find((ct) => String(ct.id) === String(contactId));
    if (!c) return;
    setCreateForm((f) => ({
      ...f,
      contact_id: contactId,
      name: c.full_name?.trim() || f.name,
      email: c.email || f.email,
      phone: c.phone || c.mobile_phone || f.phone,
      company_name: c.company?.name || f.company_name,
    }));
    setCreateErrors({});
  };

  const openAddModal = () => {
    setCreateForm(emptyCreateForm);
    setCreateErrors({});
    setShowCreateModal(true);
    loadContacts();
    loadAttachOptions();
  };

  const createAction = searchParams.get('action');
  useEffect(() => {
    if (createAction === 'create') {
      openAddModal();
      navigate(ROUTES.CLIENTS, { replace: true });
    }
  }, [createAction, navigate]);

  const handleCellSave = async (row, key, value) => {
    const v = value;
    const prev = { [key]: row[key] };
    setClients((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await clientService.update(row.id, { [key]: v }); }
    catch (err) { setClients((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    {
      key: 'name',
      label: t('crm:fields.name'),
      editable: true,
      editType: 'text',
      render: (value) => <span className="font-medium text-slate-900">{value}</span>,
    },
    { key: 'email', label: t('crm:fields.email'), editable: true, editType: 'text' },
    {
      key: 'status',
      label: t('crm:fields.status'),
      render: (_, row) => (
        <Badge color={row.disabled_at ? 'red' : 'green'} size="sm">
          {row.disabled_at ? t('crm:fields.disabled') : t('crm:fields.active')}
        </Badge>
      ),
      sortable: false,
    },
    {
      key: 'assigned_projects_count',
      label: t('crm:clients.projectsLabel'),
      render: (value) => <span className="text-slate-700">{value || 0}</span>,
      sortable: false,
    },
    {
      // Server-aggregated (this client's tickets not yet resolved/closed); renders "—"
      // until the API supplies the key. No server sort key exists for it yet.
      key: 'open_tickets_count',
      label: t('crm:fields.openTickets'),
      render: (value) => <CountCell value={value} />,
      sortable: false,
    },
    {
      key: 'created_at',
      label: t('crm:fields.createdAt'),
      render: (value) => formatDate(value),
    },
  ];

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/clients/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('crm:clients.resetPassword'), onClick: (row) => openResetPassword(row) },
    { label: t('crm:clients.reset2fa'), hidden: () => !isAdmin, onClick: (row) => handleReset2fa(row) },
    {
      label: t('crm:clients.disableBtn'),
      variant: 'danger',
      hidden: (row) => !!row.disabled_at,
      onClick: (row) => setToggleClient(row),
    },
    {
      label: t('crm:clients.enableBtn'),
      hidden: (row) => !row.disabled_at,
      onClick: (row) => setToggleClient(row),
    },
  ];

  const filters = [
    { key: 'status', label: t('crm:fields.status'), options: statusFilterOptions },
  ];

  // Fed from the server-computed whole-dataset summary so the cards stay correct
  // past page 1; fall back to pagination.total / page counts before it loads.
  const metrics = [
    { label: t('crm:lists.totalClients'), value: summary?.total ?? pagination.total },
    { label: t('crm:fields.active'), value: summary?.active ?? clients.filter((c) => !c.disabled_at).length },
    { label: t('crm:fields.disabled'), value: summary?.disabled ?? clients.filter((c) => c.disabled_at).length },
    { label: t('crm:lists.openTicketsMetric'), value: summary?.open_tickets ?? '—' },
  ];

  // Dragging a card between Active/Disabled is destructive (it changes portal
  // access), so route the drop through the same confirm modal as the row action
  // instead of silently faking a move. Returning here lets BoardView drop its
  // optimistic override, so the card reverts until the toggle is confirmed.
  const handleBoardMove = (row) => { setToggleClient(row); };

  const boardConfig = {
    stages: [
      { value: 'active', label: t('crm:fields.active') },
      { value: 'disabled', label: t('crm:fields.disabled') },
    ],
    stageKey: (row) => row.disabled_at ? 'disabled' : 'active',
    cardTitle: (client) => client.name,
    cardSubtitle: (client) => client.email || '',
    badgeColors: { active: 'green', disabled: 'red' },
  };

  const calendarConfig = {
    dateKey: 'created_at',
    titleKey: 'name',
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('crm:fields.clients')}
        storageKey="clients"
        primaryAction={{ label: t('crm:clients.addNew'), onClick: openAddModal }}
        importConfig={{
          target: 'client',
          label: t('crm:fields.clients'),
          onImported: () => fetchClients(pagination.current_page, pagination.per_page),
        }}
        columns={columns}
        data={clients}
        loading={loading}
        error={error}
        onRetry={() => fetchClients(pagination.current_page, pagination.per_page)}
        emptyMessage={t('crm:lists.clientsEmpty')}
        pagination={pagination}
        onPageChange={(page) => fetchClients(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('crm:lists.searchClients')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={[
          { key: 'name', label: t('crm:fields.name') },
          { key: 'email', label: t('crm:fields.email') },
          { key: 'status', label: t('crm:fields.status') },
          { key: 'assigned_projects_count', label: t('crm:clients.projectsLabel') },
          { key: 'open_tickets_count', label: t('crm:fields.openTickets') },
          { key: 'created_at', label: t('crm:fields.createdAt') },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/clients/${row.id}`)}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        metrics={metrics}
        boardConfig={boardConfig}
        onMoveCard={handleBoardMove}
        calendarConfig={calendarConfig}
      />

      {/* Create Client Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={t('crm:clients.addNew')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowCreateModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleCreate} disabled={createSaving}>
              {createSaving ? t('common:actions.loading') : t('crm:clients.add')}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleCreate}>
          <div className="space-y-4">
            {createErrors.general && (
              <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{createErrors.general}</div>
            )}
            {sys.isVisible('contact_id') && (
              <div>
                <Select
                  label={t('crm:clients.linkContactLabel')}
                  id="contact_id"
                  name="contact_id"
                  searchable
                  required={sys.isRequired('contact_id')}
                  placeholder={t('crm:clients.searchContactsPlaceholder')}
                  options={[
                    { value: '', label: t('crm:clients.newClientNoContact') },
                    ...contacts.map((c) => ({
                      value: c.id,
                      label: `${(c.full_name || '').trim() || t('crm:clients.unnamed')}${c.email ? ` — ${c.email}` : ''}`,
                    })),
                  ]}
                  value={createForm.contact_id}
                  onChange={(e) => handleSelectContact(e.target.value)}
                  error={createErrors.contact_id}
                />
                {createForm.contact_id && (
<p className="mt-1 text-xs text-slate-500">{t('crm:clients.contactPrefillHint')}</p>
                )}
              </div>
            )}
            <Input
              label={t('crm:fields.name')}
              name="name"
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
              error={createErrors.name}
              required
            />
            <Input
              label={t('crm:fields.email')}
              name="email"
              type="email"
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              error={createErrors.email}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              {sys.isVisible('phone') && (
                <Input
                  label={t('crm:fields.phone')}
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  name="phone"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  required={sys.isRequired('phone')}
                  error={createErrors.phone}
                />
              )}
              {sys.isVisible('company_name') && (
                <Input
                  label={t('crm:fields.company')}
                  name="company_name"
                  value={createForm.company_name}
                  onChange={(e) => setCreateForm({ ...createForm, company_name: e.target.value })}
                  required={sys.isRequired('company_name')}
                  error={createErrors.company_name}
                />
              )}
            </div>
            {sys.isVisible('notes') && (
              <Textarea
                label={t('crm:fields.notes')}
                name="notes"
                rows={2}
                value={createForm.notes}
                onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                required={sys.isRequired('notes')}
                error={createErrors.notes}
              />
            )}

            <ClientWorkPicker
              projectOptions={projectOptions}
              ticketOptions={ticketOptions}
              value={{ project_ids: createForm.project_ids, task_ids: createForm.task_ids, ticket_ids: createForm.ticket_ids }}
              onChange={(v) => setCreateForm((f) => ({ ...f, ...v }))}
            />

            <div className="border-t border-slate-100 pt-4">
              <Select
                label={t('crm:clients.loginDetails')}
                id="delivery"
                name="delivery"
                options={deliveryOptions}
                value={createForm.delivery}
                onChange={(e) => setCreateForm({ ...createForm, delivery: e.target.value })}
              />
              {createForm.delivery === 'invite' ? (
                <p className="mt-2 text-xs text-slate-500">
                  {t('crm:clients.inviteHint', { email: createForm.email || t('crm:clients.inviteHintFallback') })}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex items-end gap-2">
                    <Input
                      label={t('crm:fields.password')}
                      name="password"
                      type="text"
                      value={createForm.password}
                      onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                      error={createErrors.password}
                      placeholder={t('crm:clients.passwordHint')}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setCreateForm({ ...createForm, password: generatePassword() })}
                    >
                      {t('crm:clients.generate')}
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <Checkbox
                      checked={createForm.send_login_link}
                      onChange={(e) => setCreateForm({ ...createForm, send_login_link: e.target.checked })}
                    />
                    {t('crm:clients.sendLoginLink')}
                  </label>
                </div>
              )}
            </div>

            <div className="mt-6">
              <DynamicFormFields entityType="client" values={createForm} onChange={setCreateForm} errors={createErrors || {}} customOnly />
            </div>
          </div>
        </form>
      </Modal>

      {/* Created-client result (credentials / invite outcome, shown once) */}
      <Modal
        isOpen={!!createdResult}
        onClose={() => setCreatedResult(null)}
        title={createdResult?.joinedExisting ? t('crm:clients.clientAdded') : t('crm:clients.clientCreated')}
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setCreatedResult(null)}>{t('crm:clients.done')}</Button>
          </div>
        }
      >
        {createdResult && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {t('crm:clients.createdResultAdded', { name: createdResult.name, email: createdResult.email })}
            </p>
            {createdResult.joinedExisting && (
              <div className="rounded-lg border border-primary-100 bg-primary-50 p-3 text-sm text-primary-700">
                {t('crm:clients.joinedExistingNote')}
              </div>
            )}
            {createdResult.inviteSent && (
              <div className="rounded-lg bg-green-50 border border-green-100 p-3 text-sm text-green-700">
                {t('crm:clients.inviteSentNote', { email: createdResult.email })}
              </div>
            )}
            {createdResult.linked && (createdResult.linked.projects || createdResult.linked.tasks || createdResult.linked.tickets) ? (
              <p className="text-xs text-slate-500">
                {t('crm:clients.linkedSummary', { projects: createdResult.linked.projects, tasks: createdResult.linked.tasks, tickets: createdResult.linked.tickets })}
              </p>
            ) : null}
            {createdResult.password && (
              <div className="rounded-lg bg-amber-50 border border-amber-100 p-3">
<p className="text-xs font-semibold uppercase tracking-wide text-amber-700">{t('crm:clients.tempPassword')}</p>
                <p className="mt-1 text-xs text-amber-700">{t('crm:clients.tempPasswordHint')}</p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="flex-1 rounded bg-white border border-amber-200 px-3 py-2 text-sm font-mono text-slate-900 break-all">
                    {createdResult.password}
                  </code>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => navigator.clipboard?.writeText(createdResult.password)}
                  >
                    {t('crm:clients.copy')}
                  </Button>
                </div>
                {createdResult.loginLinkSent && (
<p className="mt-2 text-xs text-amber-700">{t('crm:clients.loginLinkSentNote')}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Client Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={t('crm:clients.edit')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleEdit} disabled={editSaving}>
              {editSaving ? t('common:actions.loading') : t('crm:shared.saveChanges')}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleEdit}>
          <div className="space-y-4">
            {editErrors.general && (
              <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{editErrors.general}</div>
            )}
            <Input
              label={t('crm:fields.name')}
              name="name"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              error={editErrors.name}
              required
            />
            <Input
              label={t('crm:fields.email')}
              name="email"
              type="email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              error={editErrors.email}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              {sys.isVisible('phone') && (
                <Input
                  label={t('crm:fields.phone')}
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  name="phone"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  required={sys.isRequired('phone')}
                  error={editErrors.phone}
                />
              )}
              {sys.isVisible('company_name') && (
                <Input
                  label={t('crm:fields.company')}
                  name="company_name"
                  value={editForm.company_name}
                  onChange={(e) => setEditForm({ ...editForm, company_name: e.target.value })}
                  required={sys.isRequired('company_name')}
                  error={editErrors.company_name}
                />
              )}
            </div>
            {sys.isVisible('notes') && (
              <Textarea
                label={t('crm:fields.notes')}
                name="notes"
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                required={sys.isRequired('notes')}
                error={editErrors.notes}
              />
            )}

            <ClientWorkPicker
              projectOptions={projectOptions}
              ticketOptions={ticketOptions}
              value={{ project_ids: editForm.project_ids, task_ids: editForm.task_ids, ticket_ids: editForm.ticket_ids }}
              onChange={(v) => setEditForm((f) => ({ ...f, ...v }))}
            />

            <div className="mt-6">
              <DynamicFormFields entityType="client" values={editForm} onChange={setEditForm} errors={editErrors || {}} customOnly />
            </div>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={!!resetClient}
        onClose={() => setResetClient(null)}
        title={t('crm:clients.resetPasswordTitle')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setResetClient(null)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleResetPassword} disabled={resetSaving}>
              {resetSaving ? t('common:actions.loading') : t('crm:clients.resetPasswordAction')}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleResetPassword}>
          <div className="space-y-4">
            {resetErrors.general && (
              <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">{resetErrors.general}</div>
            )}
            <p className="text-sm text-slate-600">
              {t('crm:clients.resetPasswordIntro', { name: resetClient?.name, email: resetClient?.email })}
            </p>
            <Input
              label={t('crm:fields.newPassword')}
              name="password"
              type="password"
              value={resetForm.password}
              onChange={(e) => setResetForm({ ...resetForm, password: e.target.value })}
              error={resetErrors.password}
              placeholder={t('crm:clients.passwordHint')}
              required
            />
            <Input
              label={t('crm:fields.confirmPassword')}
              name="confirm"
              type="password"
              value={resetForm.confirm}
              onChange={(e) => setResetForm({ ...resetForm, confirm: e.target.value })}
              error={resetErrors.confirm}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Toggle Disable Modal */}
      <Modal
        isOpen={!!toggleClient}
        onClose={() => setToggleClient(null)}
        title={toggleClient?.disabled_at ? t('crm:clients.enableClient') : t('crm:clients.disableClient')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setToggleClient(null)}>{t('common:actions.cancel')}</Button>
            <Button
              variant={toggleClient?.disabled_at ? 'primary' : 'danger'}
              onClick={handleToggleDisable}
              disabled={toggleSaving}
            >
              {toggleSaving ? t('common:actions.loading') : toggleClient?.disabled_at ? t('crm:clients.enableBtn') : t('crm:clients.disableBtn')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          {toggleClient?.disabled_at
            ? t('crm:clients.enableMessage', { name: toggleClient?.name })
            : t('crm:clients.disableMessage', { name: toggleClient?.name })
          }
        </p>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}
