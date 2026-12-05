import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Textarea, Badge, Modal, RecordsView } from '../../components';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import {
  LEAD_SOURCE_OPTIONS,
  LEAD_STAGE_OPTIONS,
  LEAD_STAGE_LABELS,
  LEAD_STAGE_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';
import { ROUTES } from '../../constants/routes';
import { deleted } from '../../constants/messages';
import { formatDate } from '../../utils/formatters';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import { summaryMoney, CurrencyCell } from '../../components/records/CrmListCells';
import leadService from '../../services/leadService';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import employeeService from '../../services/employeeService';
import useAuth from '../../hooks/useAuth';
import { CompanyLink } from '../../components/company';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const sourceFilterOptions = withAllOption(LEAD_SOURCE_OPTIONS, i18n.t('crm:fields.allSources'));
const stageFilterOptions = withAllOption(LEAD_STAGE_OPTIONS, i18n.t('crm:fields.allStages'));
const sourceFormOptions = LEAD_SOURCE_OPTIONS;
const stageFormOptions = LEAD_STAGE_OPTIONS;
const stageBadgeColor = LEAD_STAGE_BADGE_COLOR;

const LeadList = () => {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  // SYSTEM (mandatory) field Required/Visible toggles from Settings → Custom Fields.
  // title is essential — always visible + required regardless of toggles.
  const sys = useSystemFieldConfig('lead', ['title']);
  const [leads, setLeads] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  // Seed filters from the URL so drill-through links (e.g. dashboard "/leads?source=referral",
  // "/leads?stage=qualified") land pre-filtered instead of on the full list.
  const [filterValues, setFilterValues] = useState(() => ({
    stage: searchParams.get('stage') || '',
    source: searchParams.get('source') || '',
    assigned_to: searchParams.get('assigned_to') || '',
  }));
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  // Whole-dataset, filter-aware stage aggregate from the server ({ total, by_stage:{...} }).
  // Drives the metric cards so they aren't reduced over just the current page.
  const [summary, setSummary] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [form, setForm] = useState({
    title: '', source: 'other', stage: 'new', description: '', estimated_value: '', company_id: '', contact_id: '', assigned_to: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchLeads = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.stage) params.stage = filterValues.stage;
      if (filterValues.source) params.source = filterValues.source;
      if (filterValues.assigned_to) params.assigned_to = filterValues.assigned_to;
      const response = await leadService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setLeads(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
      setSummary(response.data?.summary || null);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'leads' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  const fetchRelatedData = async () => {
    try {
      const [compRes, contRes, empRes] = await Promise.all([
        companyService.getAll({ per_page: 100 }),
        contactService.getAll({ per_page: 100 }),
        employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' }),
      ]);
      setCompanies(compRes.data?.items || []);
      setContacts(contRes.data?.items || []);
      setEmployees(empRes.data?.items || empRes.data || []);
    } catch (err) { console.error('Failed to load companies, contacts, or employees', err); setOptionsError(true); }
  };

  // Aux dropdown data (companies/contacts/employees) isn't needed for the first
  // table paint — defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    const run = () => { fetchRelatedData(); };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchLeads already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchLeads(1); }, [fetchLeads]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openAddModal = () => {
    setSelectedLead(null);
    setForm({ title: '', source: 'other', stage: 'new', description: '', estimated_value: '', company_id: '', contact_id: '', assigned_to: user?.id ? String(user.id) : '', custom_fields: {} });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (lead) => {
    setSelectedLead(lead);
    setForm({
      title: lead.title || '', source: lead.source || 'other', stage: lead.stage || 'new',
      description: lead.description || '',
      estimated_value: lead.estimated_value === null || lead.estimated_value === undefined ? '' : String(lead.estimated_value),
      company_id: lead.company_id || '', contact_id: lead.contact_id || '',
      assigned_to: lead.assigned_to || '',
      custom_fields: lead.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const createAction = searchParams.get('action');
  const prefillContactId = searchParams.get('contact_id');
  const prefillCompanyId = searchParams.get('company_id');

  useEffect(() => {
    if (createAction === 'create') {
      openAddModal();
      if (prefillContactId || prefillCompanyId) {
        setForm((current) => ({
          ...current,
          contact_id: prefillContactId || current.contact_id || '',
          company_id: prefillCompanyId || current.company_id || '',
        }));
      }
      navigate(ROUTES.LEADS, { replace: true });
    }
  }, [createAction, prefillContactId, prefillCompanyId, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const sysErrors = sys.missingRequired(form);
    const errors = { ...sysErrors };
    if (!form.title.trim()) errors.title = t('crm:shared.titleRequired');
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        // Blank → null so an untouched field never posts an empty string to a numeric rule.
        estimated_value: form.estimated_value === '' || form.estimated_value === null ? null : Number(form.estimated_value),
        company_id: form.company_id || null,
        contact_id: form.contact_id || null,
        assigned_to: form.assigned_to || null,
      };
      if (selectedLead) {
        await leadService.update(selectedLead.id, payload);
        toast.success(t('crm:leads.updatedToast'));
      } else {
        await leadService.create(payload);
        toast.success(t('crm:leads.createdToast'));
      }
      setShowModal(false);
      fetchLeads(pagination.current_page);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'lead' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (lead) => {
    const ok = await confirm({
      title: t('crm:leads.delete'),
      message: `${t('crm:shared.confirmDeleteItem')}${lead?.title ? `\n\n${lead.title}` : ''}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await leadService.delete(lead.id);
      setSelectedLead(null);
      toast.success(deleted('Lead'));
      fetchLeads(pagination.current_page);
    } catch (err) {
      // A per-row delete failure is transient — surface a toast, never blank the
      // whole list with a page-level ErrorState (reserved for load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'lead' }));
    } finally {
      setSaving(false);
    }
  };

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchLeads(pagination.current_page),
    remove: (id) => leadService.delete(id),
    update: (id, patch) => leadService.update(id, patch),
    entityLabel: t('crm:fields.leads'),
    confirm,
    toast,
  });

  const handleMoveLead = async (lead, nextStage, previousStage = lead.stage) => {
    setLeads((current) =>
      current.map((item) => (item.id === lead.id ? { ...item, stage: nextStage } : item))
    );

    try {
      await leadService.update(lead.id, { stage: nextStage });
      // Resync from the server after a stage move so status-guard-dependent flows
      // (e.g. a 'won' lead's convert eligibility) reflect the canonical state.
      fetchLeads(pagination.current_page);
    } catch (err) {
      setLeads((current) =>
        current.map((item) => (item.id === lead.id ? { ...item, stage: previousStage } : item))
      );
      throw err;
    }
  };

  const companyFormOptions = [
    { value: '', label: t('crm:fields.selectCompany') },
    ...companies.map(c => ({ value: c.id, label: c.name }))
  ];

  const contactFormOptions = [
    { value: '', label: t('crm:fields.selectContact') },
    ...contacts.map(c => ({ value: c.id, label: c.full_name || `${c.first_name} ${c.last_name}` }))
  ];

  // Inline cell edit (table) — partial PUT with optimistic update + revert on failure.
  const handleCellSave = async (row, key, value) => {
    const prev = { [key]: row[key] };
    setLeads((list) => list.map((l) => (l.id === row.id ? { ...l, [key]: value } : l)));
    try {
      await leadService.update(row.id, { [key]: value });
      // A stage change can flip server-side status guards (e.g. convert eligibility);
      // resync so the list mirrors the canonical state.
      if (key === 'stage') fetchLeads(pagination.current_page);
    } catch (err) {
      setLeads((list) => list.map((l) => (l.id === row.id ? { ...l, ...prev } : l)));
      throw err;
    }
  };

  const columns = [
    { key: 'title', label: t('crm:fields.leadName'), editable: true, editType: 'text' },
    { key: 'estimated_value', label: t('crm:fields.value'), render: (value) => <CurrencyCell value={value} /> },
    { key: 'email', label: t('crm:fields.email'), render: (_, row) => row.contact?.email || '—', hidden: true },
    { key: 'phone', label: t('crm:fields.phone'), render: (_, row) => formatPhoneDisplay(row.contact?.phone, { country: row.contact?.country, defaultCountry: user?.country }) || '—', hidden: true },
    {
      key: 'source', label: t('crm:fields.source'),
      render: (value) => value ? value.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : '—',
      editable: true, editType: 'select', editOptions: LEAD_SOURCE_OPTIONS,
    },
    {
      key: 'stage', label: t('crm:fields.stage'),
      render: (value) => <Badge color={stageBadgeColor[value] || 'gray'}>{LEAD_STAGE_LABELS[value] || value}</Badge>,
      editable: true, editType: 'select', editOptions: LEAD_STAGE_OPTIONS,
    },
    { key: 'assignee', label: t('crm:fields.assignedTo'), render: (_, row) => row.assignee?.name || '—', sortable: false },
    { key: 'company', label: t('crm:fields.company'), render: (_, row) => row.company?.name || '—', sortable: false },
    { key: 'contact', label: t('crm:fields.contact'), render: (_, row) => row.contact?.full_name || '—', sortable: false },
    { key: 'created_at', label: t('crm:fields.createdAt'), render: (value) => formatDate(value) },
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
    { label: t('common:actions.view'), onClick: (row) => navigate(`/leads/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const filters = [
    { key: 'stage', label: t('crm:fields.stage'), options: stageFilterOptions },
    { key: 'source', label: t('crm:fields.source'), options: sourceFilterOptions },
  ];

  // Fields offered in the Bulk Edit modal. Owner reuses the assignable-employee list.
  const ownerEditOptions = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const bulkEditFields = [
    { key: 'stage', label: t('crm:fields.stage'), options: LEAD_STAGE_OPTIONS },
    { key: 'source', label: t('crm:fields.source'), options: LEAD_SOURCE_OPTIONS },
    { key: 'assigned_to', label: t('crm:fields.owner'), options: ownerEditOptions },
  ];

  // RecordsView auto-prepends "Export selected"; these add Edit + Delete.
  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Whole-dataset totals from the server summary — never reduced over the current page.
  const metrics = [
    { label: t('crm:fields.leads'), value: summary?.total ?? pagination.total },
    { label: t('crm:lists.newMetric'), value: summary?.by_stage?.new ?? 0 },
    { label: t('crm:lists.qualified'), value: summary?.by_stage?.qualified ?? 0 },
    { label: t('crm:lists.won'), value: summary?.by_stage?.won ?? 0 },
    {
      label: t('crm:fields.pipeline'), value: summaryMoney(summary?.pipeline_value),
      hint: summary?.open_count != null ? t('crm:lists.openHint', { count: Number(summary.open_count) }) : undefined,
    },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        columns={enhancedColumns}
        data={leads}
        loading={loading}
        error={error}
        onRetry={() => fetchLeads(pagination.current_page)}
        emptyMessage={t('crm:lists.leadsEmpty')}
        moduleLabel={t('crm:fields.leads')}
        primaryAction={{ label: t('crm:leads.addNew'), onClick: openAddModal }}
        importConfig={{
          target: 'lead',
          label: t('crm:lists.importLabelLeads'),
          onImported: () => fetchLeads(pagination.current_page, pagination.per_page),
        }}
        pagination={pagination}
        onPageChange={(page) => fetchLeads(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('crm:lists.searchLeads')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/leads/${row.id}`)}
        onRelatedRecordClick={(type, record) => {
          if (type === 'company') navigate(`/companies/${record.id}`);
        }}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onCellSave={handleCellSave}
        bulkActions={bulkActions}
        metrics={metrics}
        storageKey="leads"
        availableFields={[
          { key: 'title', label: t('crm:fields.title') },
          { key: 'estimated_value', label: t('crm:fields.estimatedValue') },
          { key: 'source', label: t('crm:fields.source') },
          { key: 'stage', label: t('crm:fields.stage') },
          { key: 'company', label: t('crm:fields.company') },
          { key: 'contact', label: t('crm:fields.contact') },
          { key: 'created_at', label: t('crm:fields.createdAt') },
        ]}
        boardConfig={{
          stages: stageFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'stage',
          cardTitle: 'title',
          cardSubtitle: (r) => r.company?.name || r.contact?.full_name || '',
          badgeColors: stageBadgeColor,
        }}
        reportConfig={{
          stages: stageFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'stage',
          stageColors: stageBadgeColor,
        }}
        calendarConfig={{ dateKey: 'created_at', titleKey: 'title' }}
        onMoveCard={handleMoveLead}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('crm:fields.leads')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedLead ? t('crm:leads.edit') : t('crm:leads.addNew')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedLead ? t('crm:shared.saveChanges') : t('crm:leads.add'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          {optionsError && <p className="text-amber-600 text-xs mb-4">{t('crm:lists.optionsLoadFailedShort')}</p>}
          <div className="space-y-4">
            <Input label={t('crm:fields.title')} id="title" name="title" value={form.title} onChange={handleChange} error={formErrors.title} required />
            {sys.isVisible('source') && (
              <Select label={t('crm:fields.source')} id="source" name="source" options={sourceFormOptions} value={form.source} onChange={handleChange} error={formErrors.source} required={sys.isRequired('source')} />
            )}
            {sys.isVisible('stage') && (
              <Select label={t('crm:fields.stage')} id="stage" name="stage" options={stageFormOptions} value={form.stage} onChange={handleChange} error={formErrors.stage} required={sys.isRequired('stage')} />
            )}
            {sys.isVisible('description') && (
              <Textarea label={t('crm:fields.description')} id="description" name="description" rows={4} value={form.description} onChange={handleChange} error={formErrors.description} required={sys.isRequired('description')} />
            )}
            {sys.isVisible('estimated_value') && (
              <Input label={t('crm:fields.estimatedValue')} id="estimated_value" name="estimated_value" type="number" min="0" step="0.01" value={form.estimated_value} onChange={handleChange} error={formErrors.estimated_value} required={sys.isRequired('estimated_value')} />
            )}
            {sys.isVisible('company_id') && (
              <Select label={t('crm:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} error={formErrors.company_id} required={sys.isRequired('company_id')} />
            )}
            {sys.isVisible('contact_id') && (
              <Select label={t('crm:fields.contact')} id="contact_id" name="contact_id" options={contactFormOptions} value={form.contact_id} onChange={handleChange} error={formErrors.contact_id} required={sys.isRequired('contact_id')} />
            )}
            {sys.isVisible('assigned_to') && (
              <Select label={t('crm:fields.assignedTo')} id="assigned_to" name="assigned_to" options={[{ value: '', label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))]} value={form.assigned_to} onChange={handleChange} error={formErrors.assigned_to} required={sys.isRequired('assigned_to')} />
            )}
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="lead"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>

          {/* Create new property link — navigates to settings */}
          <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5 text-xs"
              title={t('crm:lists.createPropertyLeads')}
              onClick={() => {
                setShowModal(false);
                navigate('/settings?tab=custom_fields&entity=lead');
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

      <ConfirmDialogEl />
    </div>
  );
};

export default LeadList;
