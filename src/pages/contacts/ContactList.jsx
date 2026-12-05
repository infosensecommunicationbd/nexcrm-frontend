import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Modal, RecordsView, Badge } from '../../components';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import { LIFECYCLE_STAGE_OPTIONS, LIFECYCLE_STAGE_LABELS, LEAD_STATUS_OPTIONS, LEAD_STATUS_LABELS } from '../../constants/crmOptions';
import { formatDate } from '../../utils/formatters';
import { summaryMoney, countLabel, CurrencyCell, CountCell, EngagementCell } from '../../components/records/CrmListCells';
import contactService from '../../services/contactService';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';
import useAuth from '../../hooks/useAuth';
import { CompanyLink } from '../../components/company';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import FollowUpFormModal from '../../components/follow-ups/FollowUpFormModal';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import { created, updated, deleted } from '../../constants/messages';
import { fetchAllPages } from '../../utils/exportCsv';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const ContactList = () => {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  const { definitions: fieldDefs } = useFieldDefinitions('contact');
  // SYSTEM (mandatory) field Required/Visible toggles from Settings → Custom Fields.
  // first_name/last_name are essential — always visible + required regardless of toggles.
  const sys = useSystemFieldConfig('contact', ['first_name', 'last_name']);
  const isFieldRequired = useCallback(
    (key) => {
      const def = fieldDefs.find((d) => d.field_key === key);
      return def?.is_required || false;
    },
    [fieldDefs]
  );
  const [contacts, setContacts] = useState([]);
  const [allContactsForOptions, setAllContactsForOptions] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ email: '', full_name: '', phone: '', company_id: '', owner: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  // Whole-dataset, filter-aware aggregates for the metric cards (from the API's
  // `summary` block) — NOT reduced over the current page, which would be wrong past page 1.
  const [summary, setSummary] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [selectedContact, setSelectedContact] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [form, setForm] = useState({
    first_name: '', last_name: '', email: '', phone: '', position: '', lifecycle_stage: 'lead', lead_status: 'new', company_id: '', owner_id: '', notes: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Board card quick actions (email / follow-up open the real modals).
  const [emailContact, setEmailContact] = useState(null);
  const [followUpContact, setFollowUpContact] = useState(null);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchContacts = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage };
      if (sortBy) { params.sort_by = sortBy; params.sort_order = sortOrder || 'asc'; }
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.company_id) params.company_id = filterValues.company_id;
      if (filterValues.email) params.email = filterValues.email;
      if (filterValues.full_name) params.full_name = filterValues.full_name;
      if (filterValues.phone) params.phone = filterValues.phone;
      if (filterValues.owner) params.owner = filterValues.owner;
      const response = await contactService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      const items = response.data?.items || [];
      setContacts(items.map((contact) => ({
        ...contact,
        lifecycle_stage: contact.lifecycle_stage || 'lead',
        owner_key: contact.creator?.id ? String(contact.creator.id) : 'unassigned',
        owner_name: contact.creator?.name || t('crm:fields.unassigned'),
      })));
      if (response.data?.pagination) setPagination(response.data.pagination);
      if (response.data?.summary) setSummary(response.data.summary);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'contacts' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Fetch a stable, unfiltered snapshot for building filter option lists.
  // Kept separate from the paginated fetch so applying a filter never collapses
  // the option lists in the dropdowns.
  const fetchAllForOptions = useCallback(async () => {
    try {
      // Page through every contact (the API caps per_page at 100).
      const items = await fetchAllPages(contactService.getAll);
      setAllContactsForOptions(items.map((c) => ({
        ...c,
        owner_key: c.creator?.id ? String(c.creator.id) : 'unassigned',
        owner_name: c.creator?.name || t('crm:fields.unassigned'),
      })));
    } catch (err) { console.error('Failed to load contacts for filter options', err); }
  }, []);

  const fetchCompanies = async () => {
    try {
      const response = await companyService.getAll({ per_page: 100 });
      setCompanies(response.data?.items || []);
    } catch (err) { console.error('Failed to load companies', err); setOptionsError(true); }
  };

  const fetchEmployees = async () => {
    try {
      const response = await employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' });
      setEmployees(response.data?.items || response.data || []);
    } catch (err) { console.error('Failed to load employees', err); setOptionsError(true); }
  };

  // Aux data (company/owner dropdowns + the unfiltered filter-option snapshot) is
  // not needed for the first table paint — defer it to idle so the records request
  // wins the browser's initial connection slots and the table paints sooner.
  useEffect(() => {
    const run = () => { fetchCompanies(); fetchEmployees(); fetchAllForOptions(); };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchAllForOptions]);

  // Records fetch. fetchContacts already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchContacts(1); }, [fetchContacts]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openAddModal = () => {
    setSelectedContact(null);
    setForm({ first_name: '', last_name: '', email: '', phone: '', position: '', lifecycle_stage: 'lead', lead_status: 'new', company_id: '', owner_id: user?.id ? String(user.id) : '', notes: '', custom_fields: {} });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (contact) => {
    setSelectedContact(contact);
    setForm({
      first_name: contact.first_name || '', last_name: contact.last_name || '',
      email: contact.email || '', phone: contact.phone || '',
      position: contact.position || '', lifecycle_stage: contact.lifecycle_stage || 'lead',
      lead_status: contact.lead_status || '',
      company_id: contact.company_id || '', notes: contact.notes || '',
      custom_fields: contact.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const createAction = searchParams.get('action');
  const prefillCompanyId = searchParams.get('company_id');

  useEffect(() => {
    if (createAction === 'create') {
      openAddModal();
      if (prefillCompanyId) {
        setForm((current) => ({
          ...current,
          company_id: prefillCompanyId || current.company_id || '',
        }));
      }
      navigate(ROUTES.CONTACTS, { replace: true });
    }
  }, [createAction, prefillCompanyId, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = { ...sys.missingRequired(form) };
    if (!form.first_name.trim()) errors.first_name = t('crm:shared.firstNameRequired');
    if (!form.last_name.trim()) errors.last_name = t('crm:shared.lastNameRequired');
    if (sys.isRequired('email') && !form.email.trim()) errors.email = t('crm:shared.emailRequired');
    if (sys.isRequired('phone') && !form.phone.trim()) errors.phone = t('crm:shared.phoneRequired');
    else if (!isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = { ...form, company_id: form.company_id || null };
      if (selectedContact) {
        delete payload.owner_id; // owner is changed via Reassign Owner, not the edit form
        await contactService.update(selectedContact.id, payload);
        toast.success(updated('Contact'));
      } else {
        payload.owner_id = form.owner_id || null;
        await contactService.create(payload);
        toast.success(created('Contact'));
      }
      setShowModal(false);
      fetchContacts(pagination.current_page);
      fetchAllForOptions();
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'contact' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (contact) => {
    if (!contact) return;
    const ok = await confirm({
      title: t('crm:contacts.delete'),
      message: `${t('crm:shared.confirmDeleteItem')} ${contact.first_name} ${contact.last_name}`.trim(),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await contactService.delete(contact.id);
      setSelectedContact(null);
      toast.success(deleted('Contact'));
      fetchContacts(pagination.current_page);
      fetchAllForOptions();
    } catch (err) {
      // A failed single-row delete is a transient action failure — surface it as a
      // toast, not the full-page ErrorState (which is reserved for list-load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'contact' }));
    } finally {
      setSaving(false);
    }
  };

  // Bulk edit/delete for selected rows. Owner changes route through the dedicated
  // reassign endpoint (matching the single-record flow); other fields use update.
  const bulkUpdateContact = useCallback((id, patch) => {
    const { owner_id, ...rest } = patch;
    const ops = [];
    if (owner_id !== undefined) ops.push(contactService.reassignOwner(id, owner_id));
    if (Object.keys(rest).length) ops.push(contactService.update(id, rest));
    return Promise.all(ops);
  }, []);

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => { fetchContacts(pagination.current_page); fetchAllForOptions(); },
    remove: (id) => contactService.delete(id),
    update: bulkUpdateContact,
    entityLabel: t('crm:fields.contacts'),
    confirm,
    toast,
  });

  const companyFilterOptions = useMemo(() => [
    { value: '', label: t('crm:fields.all') },
    ...companies.map(c => ({ value: c.id, label: c.name })),
  ], [companies]);

  // All option lists derive from allContactsForOptions — the stable unfiltered
  // snapshot — so that selecting one filter never collapses the others.
  const emailFilterOptions = useMemo(() => {
    const unique = [...new Set(allContactsForOptions.map(c => c.email).filter(Boolean))].sort();
    return [{ value: '', label: t('crm:fields.all') }, ...unique.map(e => ({ value: e, label: e }))];
  }, [allContactsForOptions]);

  const fullNameFilterOptions = useMemo(() => {
    const unique = [...new Set(allContactsForOptions.map(c => `${c.first_name} ${c.last_name}`.trim()).filter(Boolean))].sort();
    return [{ value: '', label: t('crm:fields.all') }, ...unique.map(n => ({ value: n, label: n }))];
  }, [allContactsForOptions]);

  const phoneFilterOptions = useMemo(() => {
    const unique = [...new Set(allContactsForOptions.map(c => c.phone).filter(Boolean))].sort();
    return [{ value: '', label: t('crm:fields.all') }, ...unique.map(p => ({ value: p, label: p }))];
  }, [allContactsForOptions]);

  const ownerFilterOptions = useMemo(() => {
    const map = new Map();
    allContactsForOptions.forEach(c => {
      if (c.creator?.name) map.set(String(c.creator.id), c.creator.name);
    });
    const entries = [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    return [{ value: '', label: t('crm:fields.all') }, ...entries.map(([id, name]) => ({ value: id, label: name }))];
  }, [allContactsForOptions]);

  const companyFormOptions = [
    { value: '', label: t('crm:fields.selectCompany') },
    ...companies.map(c => ({ value: c.id, label: c.name }))
  ];

  // Inline cell edit (table) — partial PUT with optimistic update + revert on failure.
  const handleCellSave = async (row, key, value) => {
    const payload = key === 'full_name' ? value : { [key]: value };
    const prev = key === 'full_name'
      ? { first_name: row.first_name, last_name: row.last_name }
      : { [key]: row[key] };
    setContacts((list) => list.map((c) => (c.id === row.id ? { ...c, ...payload } : c)));
    try {
      await contactService.update(row.id, payload);
    } catch (err) {
      setContacts((list) => list.map((c) => (c.id === row.id ? { ...c, ...prev } : c)));
      throw err;
    }
  };

  // Board drag-to-move persistence. The Contacts board can be grouped by Lifecycle
  // Stage (default) or Owner; the target column value tells us which field moved —
  // a lifecycle enum value → update lifecycle_stage; anything else (a user id or the
  // unassigned sentinel) → reassign the owner. Optimistic, with revert + rethrow so
  // BoardView reverts its own move and surfaces the failure.
  const lifecycleValues = useMemo(() => new Set(LIFECYCLE_STAGE_OPTIONS.map((o) => o.value)), []);
  const handleMoveContact = async (contact, nextStage, previousStage = contact.lifecycle_stage) => {
    if (lifecycleValues.has(nextStage)) {
      setContacts((cur) => cur.map((c) => (c.id === contact.id ? { ...c, lifecycle_stage: nextStage } : c)));
      try {
        await contactService.update(contact.id, { lifecycle_stage: nextStage });
      } catch (err) {
        setContacts((cur) => cur.map((c) => (c.id === contact.id ? { ...c, lifecycle_stage: previousStage } : c)));
        toast.error(getErrorMessage(err, { action: 'update', entity: 'contact' }));
        throw err;
      }
      return;
    }
    // Owner grouping: nextStage is a user id or the unassigned sentinel.
    const isUnassigned = nextStage === 'unassigned' || nextStage === '__unassigned__';
    const ownerId = isUnassigned ? null : Number(nextStage);
    const owner = employees.find((e) => String(e.id) === String(nextStage));
    const prev = { owner_key: contact.owner_key, owner_name: contact.owner_name, creator: contact.creator };
    setContacts((cur) => cur.map((c) => (c.id === contact.id
      ? {
          ...c,
          owner_key: isUnassigned ? 'unassigned' : String(ownerId),
          owner_name: isUnassigned ? t('crm:fields.unassigned') : (owner?.name || c.owner_name),
          creator: isUnassigned ? null : (owner ? { id: ownerId, name: owner.name } : c.creator),
        }
      : c)));
    try {
      await contactService.reassignOwner(contact.id, ownerId);
    } catch (err) {
      setContacts((cur) => cur.map((c) => (c.id === contact.id ? { ...c, ...prev } : c)));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'contact' }));
      throw err;
    }
  };

  const columns = [
    {
      key: 'full_name', label: t('crm:fields.fullName'),
      render: (_, row) => `${row.first_name} ${row.last_name}`,
      editable: true, editType: 'name',
    },
    { key: 'email', label: t('crm:fields.email'), editable: true, editType: 'text' },
    { key: 'phone', label: t('crm:fields.phone'), editable: true, editType: 'tel', render: (value, row) => formatPhoneDisplay(value, { country: row.country, defaultCountry: user?.country }) || '—' },
    { key: 'position', label: t('crm:fields.jobTitle'), editable: true, editType: 'text', render: (value) => value || '—' },
    {
      key: 'lifecycle_stage', label: t('crm:fields.lifecycleStage'),
      render: (value) => LIFECYCLE_STAGE_LABELS[value] || value || '—',
      editable: true, editType: 'select', editOptions: LIFECYCLE_STAGE_OPTIONS,
    },
    {
      key: 'lead_status', label: t('crm:fields.leadStatus'),
      render: (value) => LEAD_STATUS_LABELS[value] || value || '—',
      editable: true, editType: 'select', editOptions: LEAD_STATUS_OPTIONS,
    },
    {
      key: 'company', label: t('crm:fields.company'),
      render: (_, row) => row.company?.name || '—',
    },
    {
      key: 'creator', label: t('crm:fields.owner'),
      render: (_, row) => row.creator?.name || '—',
      sortable: false,
    },
    // Server-aggregated "decision" columns (see CrmListCells) — sortable by their API keys.
    {
      key: 'due_tasks_count', label: t('crm:fields.dueTasks'),
      render: (value) => <CountCell value={value} tone={Number(value) > 0 ? 'alert' : 'neutral'} />,
    },
    {
      key: 'open_deal_value', label: t('crm:fields.openDeals'),
      render: (value, row) => <CurrencyCell value={value} hint={countLabel(row.deals_count, 'deal')} />,
    },
    {
      key: 'won_deal_value', label: t('crm:fields.wonDealValue'),
      render: (value) => <CurrencyCell value={value} />,
    },
    {
      key: 'engagement_score', label: t('crm:fields.engagement'),
      render: (value) => <EngagementCell value={value} />,
    },
    {
      key: 'created_at', label: t('crm:fields.createdAt'),
      render: (value) => formatDate(value),
    },
  ];

  const enhancedColumns = columns.map((column) => (
    column.key === 'company'
      ? {
          ...column,
          render: (_, row) => (
            <CompanyLink
              company={row.company}
              onClick={(company) => navigate(`/companies/${company.id}`)}
            />
          ),
        }
      : column
  ));

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/contacts/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const filters = [
    { key: 'email', label: t('crm:fields.email'), options: emailFilterOptions },
    { key: 'full_name', label: t('crm:fields.fullName'), options: fullNameFilterOptions },
    { key: 'phone', label: t('crm:fields.phone'), options: phoneFilterOptions },
    { key: 'company_id', label: t('crm:fields.company'), options: companyFilterOptions },
    { key: 'owner', label: t('crm:fields.owner'), options: ownerFilterOptions },
  ];

  // Fields offered in the Bulk Edit modal. Owner reuses the assignable-employee list.
  const ownerEditOptions = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const bulkEditFields = [
    { key: 'lifecycle_stage', label: t('crm:fields.lifecycleStage'), options: LIFECYCLE_STAGE_OPTIONS },
    { key: 'lead_status', label: t('crm:fields.leadStatus'), options: LEAD_STATUS_OPTIONS },
    { key: 'owner_id', label: t('crm:fields.owner'), options: ownerEditOptions },
  ];

  // RecordsView auto-prepends "Export selected"; these add Edit + Delete.
  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Fed from the server's filter-aware `summary` aggregate (whole dataset), not the
  // current page — otherwise every count but "Contacts" is wrong past page 1.
  const metrics = [
    { label: t('crm:fields.contacts'), value: summary?.total ?? pagination.total },
    { label: t('crm:lists.missingOwner'), value: summary?.missing_owner ?? 0 },
    { label: t('crm:lists.missingEmail'), value: summary?.missing_email ?? 0 },
    { label: t('crm:lists.withCompany'), value: summary?.with_company ?? 0 },
    { label: t('crm:fields.pipeline'), value: summaryMoney(summary?.pipeline_value) },
    { label: t('crm:fields.dueTasks'), value: summary?.due_tasks ?? '—' },
  ];

  const ownerStages = Array.from(
    new Map(
      contacts.map((contact) => [contact.owner_key, contact.owner_name])
    ).entries()
  ).map(([value, label]) => ({ value, label }));

  const boardConfig = {
    cardType: 'contact',
    columnSummaryLabel: t('crm:lists.contactsUnit'),
    stages: LIFECYCLE_STAGE_OPTIONS,
    stageKey: 'lifecycle_stage',
    cardTitle: (contact) => `${contact.first_name} ${contact.last_name}`,
    cardSubtitle: (contact) => contact.company?.name || contact.email || '',
    badgeColors: {},
    onCardEdit: openEditModal,
    onCardEmail: (contact) => setEmailContact(contact),
    onCardFollowUp: (contact) => setFollowUpContact(contact),
    groupOptions: [
      { value: 'lifecycle_stage', label: t('crm:fields.lifecycleStage'), stageKey: 'lifecycle_stage', stages: LIFECYCLE_STAGE_OPTIONS },
      { value: 'owner_key', label: t('crm:fields.owner'), stageKey: 'owner_key', stages: ownerStages },
    ],
  };

  const reportConfig = {
    stages: ownerStages,
    stageKey: 'owner_key',
    stageColors: {},
  };

  const calendarConfig = {
    dateKey: 'created_at',
    titleKey: (contact) => `${contact.first_name} ${contact.last_name}`,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('crm:fields.contacts')}
        storageKey="contacts"
        primaryAction={{ label: t('crm:contacts.addNew'), onClick: openAddModal }}
        importConfig={{
          target: 'contact',
          label: t('crm:lists.importLabelContacts'),
          onImported: () => fetchContacts(pagination.current_page, pagination.per_page),
        }}
        columns={enhancedColumns}
        data={contacts}
        loading={loading}
        error={error}
        onRetry={() => fetchContacts(pagination.current_page, pagination.per_page)}
        emptyMessage={t('crm:lists.contactsEmpty')}
        pagination={pagination}
        onPageChange={(page) => fetchContacts(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('crm:lists.searchContacts')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={[
          { key: 'first_name', label: t('crm:fields.firstName') },
          { key: 'last_name', label: t('crm:fields.lastName') },
          { key: 'email', label: t('crm:fields.email') },
          { key: 'phone', label: t('crm:fields.phone') },
          { key: 'position', label: t('crm:fields.jobTitle') },
          { key: 'company', label: t('crm:fields.company') },
          { key: 'due_tasks_count', label: t('crm:fields.dueTasks') },
          { key: 'open_deal_value', label: t('crm:fields.openDeals') },
          { key: 'won_deal_value', label: t('crm:fields.wonDealValue') },
          { key: 'engagement_score', label: t('crm:fields.engagement') },
          { key: 'created_at', label: t('crm:fields.createdAt') },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/contacts/${row.id}`)}
        onRelatedRecordClick={(type, record) => {
          if (type === 'company') navigate(`/companies/${record.id}`);
        }}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onCellSave={handleCellSave}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        onMoveCard={handleMoveContact}
        reportConfig={reportConfig}
        calendarConfig={calendarConfig}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('crm:fields.contacts')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedContact ? t('crm:contacts.edit') : t('crm:contacts.addNew')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? t('common:actions.loading') : (selectedContact ? t('crm:shared.saveChanges') : t('crm:contacts.add'))}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          {optionsError && <p className="text-amber-600 text-xs mb-4">{t('crm:lists.optionsLoadFailedShort')}</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('crm:fields.firstName')} id="first_name" name="first_name" value={form.first_name} onChange={handleChange} error={formErrors.first_name} required />
            <Input label={t('crm:fields.lastName')} id="last_name" name="last_name" value={form.last_name} onChange={handleChange} error={formErrors.last_name} required />
            {sys.isVisible('email') && (
              <Input label={t('crm:fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} error={formErrors.email} required={sys.isRequired('email')} />
            )}
            {sys.isVisible('phone') && (
              <Input label={t('crm:fields.phone')} id="phone" name="phone" type="tel" placeholder="+1 (555) 000-0000" value={form.phone} onChange={handleChange} error={formErrors.phone} required={sys.isRequired('phone')} />
            )}
            {sys.isVisible('position') && (
              <Input label={t('crm:fields.position')} id="position" name="position" value={form.position} onChange={handleChange} error={formErrors.position} required={sys.isRequired('position')} />
            )}
            {sys.isVisible('lifecycle_stage') && (
              <Select label={t('crm:fields.lifecycleStage')} id="lifecycle_stage" name="lifecycle_stage" options={LIFECYCLE_STAGE_OPTIONS} value={form.lifecycle_stage} onChange={handleChange} required={sys.isRequired('lifecycle_stage')} />
            )}
            {sys.isVisible('lead_status') && (
              <Select label={t('crm:fields.leadStatus')} id="lead_status" name="lead_status" options={[{ value: '', label: t('crm:fields.selectLeadStatus') }, ...LEAD_STATUS_OPTIONS]} value={form.lead_status} onChange={handleChange} required={sys.isRequired('lead_status')} />
            )}
            {sys.isVisible('company_id') && (
              <Select label={t('crm:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} required={sys.isRequired('company_id')} />
            )}
            {!selectedContact && sys.isVisible('owner_id') && (
              <Select label={t('crm:fields.contactOwner')} id="owner_id" name="owner_id" options={[{ value: '', label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))]} value={form.owner_id} onChange={handleChange} required={sys.isRequired('owner_id')} />
            )}
            <Input className="sm:col-span-2" label={t('crm:fields.notes')} id="notes" name="notes" value={form.notes} onChange={handleChange} required={isFieldRequired('notes')} />
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="contact"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>

          {/* Create New Property link — navigates to settings */}
          <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
            <Button
              variant="secondary"
              size="sm"
              className="gap-1.5 text-xs"
              title={t('crm:lists.createPropertyContacts')}
              onClick={() => {
                setShowModal(false);
                navigate('/settings?tab=custom_fields&entity=contact');
              }}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {t('crm:shared.createNewProperty')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Board card quick actions */}
      <GmailComposeModal
        open={!!emailContact}
        onClose={() => setEmailContact(null)}
        to={emailContact?.email || ''}
        entityType="contact"
        entityId={emailContact?.id}
        onSent={() => setEmailContact(null)}
      />
      <FollowUpFormModal
        open={!!followUpContact}
        onClose={() => setFollowUpContact(null)}
        entityType="contact"
        entityId={followUpContact?.id}
        entityLabel={followUpContact ? `${followUpContact.first_name} ${followUpContact.last_name}` : ''}
        onCreated={() => setFollowUpContact(null)}
      />
      <ConfirmDialogEl />
    </div>
  );
};

export default ContactList;
