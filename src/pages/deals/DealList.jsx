import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Badge, Modal, RecordsView } from '../../components';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { ROUTES } from '../../constants/routes';
import {
  DEAL_STAGE_OPTIONS, DEAL_STAGE_LABELS, DEAL_STAGE_BADGE_COLOR,
  DEAL_PIPELINE_OPTIONS, DEAL_PIPELINE_LABELS,
  DEAL_LIFECYCLE_OPTIONS, DEAL_LIFECYCLE_LABELS, DEAL_LIFECYCLE_BADGE_COLOR,
  DEAL_PRIORITY_OPTIONS,
  withAllOption, withBlankOption,
} from '../../constants/crmOptions';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { summaryMoney } from '../../components/records/CrmListCells';
import dealService from '../../services/dealService';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import employeeService from '../../services/employeeService';
import useAuth from '../../hooks/useAuth';
import { CompanyLink } from '../../components/company';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const stageFilterOptions = withAllOption(DEAL_STAGE_OPTIONS, i18n.t('crm:fields.allStages'));
const lifecycleFilterOptions = withAllOption(DEAL_LIFECYCLE_OPTIONS, i18n.t('crm:fields.allLifecycle'));
const pipelineFilterOptions = withAllOption(DEAL_PIPELINE_OPTIONS, i18n.t('crm:fields.allPipelines'));

const stageFormOptions = DEAL_STAGE_OPTIONS;
const pipelineFormOptions = DEAL_PIPELINE_OPTIONS;
const priorityFormOptions = withBlankOption(DEAL_PRIORITY_OPTIONS, i18n.t('crm:fields.noPriority'));

const stageBadgeColor = DEAL_STAGE_BADGE_COLOR;
const stageLabels = DEAL_STAGE_LABELS;
const pipelineLabels = DEAL_PIPELINE_LABELS;
const lifecycleBadgeColor = DEAL_LIFECYCLE_BADGE_COLOR;
const lifecycleLabels = DEAL_LIFECYCLE_LABELS;

const DealList = () => {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sys = useSystemFieldConfig('deal', ['title']);
  const [deals, setDeals] = useState([]);
  // Whole-dataset stage breakdown for the metric cards (server aggregate, filter-aware).
  const [summary, setSummary] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  // Seed filters from the URL so drill-through links (e.g. dashboard "/deals?stage=won",
  // reporting "/deals?assigned_to=5") land pre-filtered instead of on the full list.
  const [filterValues, setFilterValues] = useState(() => ({
    stage: searchParams.get('stage') || '',
    pipeline: searchParams.get('pipeline') || '',
    lifecycle_status: searchParams.get('lifecycle_status') || '',
    assigned_to: searchParams.get('assigned_to') || '',
  }));
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [selectedDeal, setSelectedDeal] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({
    title: '', value: '', stage: 'discovery', pipeline: 'default',
    priority: '', expected_close_date: '', description: '', company_id: '', contact_id: '', assigned_to: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchDeals = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.stage) params.stage = filterValues.stage;
      if (filterValues.pipeline) params.pipeline = filterValues.pipeline;
      if (filterValues.lifecycle_status) params.lifecycle_status = filterValues.lifecycle_status;
      if (filterValues.assigned_to) params.assigned_to = filterValues.assigned_to;
      const response = await dealService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setDeals(response.data?.items || []);
      setSummary(response.data?.summary || null);
      if (response.data?.pagination) setPagination(response.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'deals' }));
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

  // Records fetch. fetchDeals already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchDeals(1); }, [fetchDeals]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openAddModal = (stage = 'discovery') => {
    setSelectedDeal(null);
    setForm({ title: '', value: '', stage: stage || 'discovery', pipeline: 'default', priority: '', expected_close_date: '', description: '', company_id: '', contact_id: '', assigned_to: user?.id ? String(user.id) : '', custom_fields: {} });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (deal) => {
    setSelectedDeal(deal);
    setForm({
      title: deal.title || '', value: deal.value || '', stage: deal.stage || 'discovery',
      pipeline: deal.pipeline || 'default', priority: deal.priority || '', expected_close_date: deal.expected_close_date || '',
      description: deal.description || '', company_id: deal.company_id || '', contact_id: deal.contact_id || '',
      assigned_to: deal.assigned_to || '',
      custom_fields: deal.custom_fields || {},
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
      navigate(ROUTES.DEALS, { replace: true });
    }
  }, [createAction, prefillContactId, prefillCompanyId, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = { ...sys.missingRequired(form) };
    if (!form.title.trim()) errors.title = t('crm:shared.titleRequired');
    if (sys.isRequired('value') && (form.value === '' || form.value == null)) errors.value = t('crm:shared.valueRequired');
    if (sys.isRequired('stage') && !String(form.stage || '').trim()) errors.stage = t('crm:shared.stageRequired');
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form, value: form.value || 0,
        company_id: form.company_id || null, contact_id: form.contact_id || null,
        priority: form.priority || null,
        expected_close_date: form.expected_close_date || null,
        assigned_to: form.assigned_to || null,
      };
      if (selectedDeal) {
        await dealService.update(selectedDeal.id, payload);
        toast.success(t('crm:deals.updatedToast'));
      } else {
        await dealService.create(payload);
        toast.success(t('crm:deals.createdToast'));
      }
      setShowModal(false);
      fetchDeals(pagination.current_page);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'deal' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (deal) => {
    const ok = await confirm({
      title: t('crm:deals.delete'),
      message: `${t('crm:shared.confirmDeleteItem')}${deal?.title ? ` (${deal.title})` : ''}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await dealService.delete(deal.id);
      setSelectedDeal(null);
      toast.success(t('crm:deals.deletedToast'));
      fetchDeals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'deal' }));
    } finally {
      setSaving(false);
    }
  };

  // Bulk edit/delete for selected rows. Plain update for assigned_to (owner) + the
  // other deal fields; delete removes the record.
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchDeals(pagination.current_page),
    remove: (id) => dealService.delete(id),
    update: (id, patch) => dealService.update(id, patch),
    entityLabel: 'deals',
    confirm,
    toast,
  });

  const handleMoveDeal = async (deal, nextStage, previousStage = deal.stage) => {
    setDeals((current) =>
      current.map((item) => (item.id === deal.id ? { ...item, stage: nextStage } : item))
    );

    try {
      // Reflect the server's derived fields (a stage->won transition auto-sets
      // lifecycle_status + won_date) so the card doesn't show a stale lifecycle.
      const res = await dealService.update(deal.id, { stage: nextStage });
      if (res?.data) {
        setDeals((current) =>
          current.map((item) => (item.id === deal.id ? { ...item, ...res.data } : item))
        );
      }
    } catch (err) {
      setDeals((current) =>
        current.map((item) => (item.id === deal.id ? { ...item, stage: previousStage } : item))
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

  const handleCellSave = async (row, key, value) => {
    let v = value;
    if (['value'].includes(key)) { v = (value === '' || value == null) ? null : Number(value); if (Number.isNaN(v)) throw new Error(t('crm:shared.validNumber')); }
    const prev = { [key]: row[key] };
    setDeals((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try {
      // Apply the returned resource so server-derived fields (e.g. a stage->won edit
      // auto-sets lifecycle_status + won_date) are reflected, not just the edited cell.
      const res = await dealService.update(row.id, { [key]: v });
      if (res?.data) setDeals((list) => list.map((r) => (r.id === row.id ? { ...r, ...res.data } : r)));
    }
    catch (err) { setDeals((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    { key: 'title', label: t('crm:fields.title'), editable: true, editType: 'text' },
    { key: 'value', label: t('crm:fields.value'), render: (value) => formatCurrency(value), editable: true, editType: 'text' },
    {
      key: 'stage', label: t('crm:fields.stage'),
      render: (value) => <Badge color={stageBadgeColor[value] || 'gray'}>{stageLabels[value] || value}</Badge>,
      editable: true, editType: 'select', editOptions: DEAL_STAGE_OPTIONS,
    },
    {
      key: 'pipeline', label: t('crm:fields.pipeline'),
      render: (value) => <Badge color="gray">{pipelineLabels[value] || value}</Badge>,
      editable: true, editType: 'select', editOptions: DEAL_PIPELINE_OPTIONS,
    },
    {
      // Read-only in the list: lifecycle transitions (completed/paid) enforce financial
      // gates + date stamping via the dedicated POST /deals/{id}/lifecycle endpoint, which
      // a generic inline PUT bypasses — change lifecycle from the deal detail page instead.
      key: 'lifecycle_status', label: t('crm:fields.lifecycle'),
      render: (value) => <Badge color={lifecycleBadgeColor[value] || 'gray'}>{lifecycleLabels[value] || value || t('crm:sections.lifecycleOpen')}</Badge>,
    },
    { key: 'contact', label: t('crm:fields.contact'), render: (_, row) => row.contact?.full_name || '—', sortable: false },
    { key: 'company', label: t('crm:fields.company'), render: (_, row) => row.company?.name || '—', sortable: false },
    { key: 'expected_close_date', label: t('crm:fields.expectedCloseDate'), render: (value) => value ? formatDate(value) : '—' },
    { key: 'created_at', label: t('crm:fields.createdAt'), render: (value) => formatDate(value), hidden: true },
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
    { label: t('common:actions.view'), onClick: (row) => navigate(`/deals/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const ownerFilterOptions = useMemo(
    () => [{ value: '', label: t('crm:fields.allOwners') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const filters = [
    { key: 'stage', label: t('crm:fields.stage'), options: stageFilterOptions },
    { key: 'pipeline', label: t('crm:fields.pipeline'), options: pipelineFilterOptions },
    { key: 'lifecycle_status', label: t('crm:fields.lifecycle'), options: lifecycleFilterOptions },
    { key: 'assigned_to', label: t('crm:fields.owner'), options: ownerFilterOptions },
  ];

  // Fields offered in the Bulk Edit modal. Owner reuses the assignable-employee list.
  const ownerEditOptions = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const bulkEditFields = [
    { key: 'stage', label: t('crm:fields.stage'), options: DEAL_STAGE_OPTIONS },
    { key: 'pipeline', label: t('crm:fields.pipeline'), options: DEAL_PIPELINE_OPTIONS },
    { key: 'priority', label: t('crm:fields.priority'), options: DEAL_PRIORITY_OPTIONS },
    { key: 'assigned_to', label: t('crm:fields.owner'), options: ownerEditOptions },
  ];

  // RecordsView auto-prepends "Export selected"; these add Edit + Delete.
  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Whole-dataset money + stage totals from the server `summary` — never page math;
  // money cards read "—" until the API supplies the key.
  const openCount = summary?.open_count;
  const wonCount = summary?.by_stage?.won;
  const metrics = [
    { label: t('crm:fields.deals'), value: summary?.total ?? pagination.total },
    {
      label: t('crm:fields.pipeline'), value: summaryMoney(summary?.pipeline_value),
      hint: openCount != null ? t('crm:lists.openHint', { count: Number(openCount) }) : undefined,
    },
    {
      label: t('crm:lists.won'), value: summaryMoney(summary?.won_value),
      hint: wonCount != null ? t('crm:lists.wonHint', { count: Number(wonCount) }) : undefined,
    },
    { label: t('crm:lists.lost'), value: summary?.by_stage?.lost ?? 0 },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        columns={enhancedColumns}
        data={deals}
        loading={loading}
        error={error}
        onRetry={() => fetchDeals(pagination.current_page)}
        emptyMessage={t('crm:lists.dealsEmpty')}
        moduleLabel={t('crm:fields.deals')}
        primaryAction={{ label: t('crm:deals.addNew'), onClick: () => openAddModal() }}
        importConfig={{
          target: 'deal',
          label: t('crm:lists.importLabelDeals'),
          onImported: () => fetchDeals(pagination.current_page, pagination.per_page),
        }}
        pagination={pagination}
        onPageChange={(page) => fetchDeals(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('crm:lists.searchDeals')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onCellSave={handleCellSave}
        onRowClick={(row) => navigate(`/deals/${row.id}`)}
        onRelatedRecordClick={(type, record) => {
          if (type === 'company') navigate(`/companies/${record.id}`);
          if (type === 'contact') navigate(`/contacts/${record.id}`);
        }}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        storageKey="deals"
        availableFields={[
          { key: 'title', label: t('crm:fields.title') },
          { key: 'value', label: t('crm:fields.value') },
          { key: 'stage', label: t('crm:fields.stage') },
          { key: 'pipeline', label: t('crm:fields.pipeline') },
          { key: 'priority', label: t('crm:fields.priority') },
          { key: 'expected_close_date', label: t('crm:fields.expectedCloseDate') },
          { key: 'created_at', label: t('crm:fields.createdAt') },
        ]}
        boardConfig={{
          cardType: 'deal',
          stages: stageFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'stage',
          cardTitle: 'title',
          cardSubtitle: (r) => formatCurrency(r.value),
          badgeColors: stageBadgeColor,
          onCardEdit: openEditModal,
        }}
        reportConfig={{
          stages: stageFilterOptions.filter((s) => s.value !== ''),
          stageKey: 'stage',
          stageColors: stageBadgeColor,
          valueKey: 'value',
        }}
        calendarConfig={{ dateKey: 'expected_close_date', titleKey: 'title' }}
        onMoveCard={handleMoveDeal}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('crm:fields.deals')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedDeal ? t('crm:deals.edit') : t('crm:deals.addNew')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedDeal ? t('crm:shared.saveChanges') : t('crm:deals.add'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          {optionsError && <p className="text-amber-600 text-xs mb-4">{t('crm:lists.optionsLoadFailedShort')}</p>}
          <div className="space-y-4">
            <Input label={t('crm:fields.title')} id="title" name="title" value={form.title} onChange={handleChange} error={formErrors.title} required />
            {sys.isVisible('value') && (
              <Input label={t('crm:fields.value')} id="value" name="value" type="number" value={form.value} onChange={handleChange} error={formErrors.value} required={sys.isRequired('value')} />
            )}
            {sys.isVisible('stage') && (
              <Select label={t('crm:fields.stage')} id="stage" name="stage" options={stageFormOptions} value={form.stage} onChange={handleChange} error={formErrors.stage} required={sys.isRequired('stage')} />
            )}
            {sys.isVisible('pipeline') && (
              <Select label={t('crm:fields.pipeline')} id="pipeline" name="pipeline" options={pipelineFormOptions} value={form.pipeline} onChange={handleChange} required={sys.isRequired('pipeline')} />
            )}
            {sys.isVisible('priority') && (
              <Select label={t('crm:fields.priority')} id="priority" name="priority" options={priorityFormOptions} value={form.priority} onChange={handleChange} required={sys.isRequired('priority')} />
            )}
            {sys.isVisible('expected_close_date') && (
              <Input label={t('crm:fields.expectedCloseDate')} id="expected_close_date" name="expected_close_date" type="date" value={form.expected_close_date} onChange={handleChange} required={sys.isRequired('expected_close_date')} />
            )}
            {sys.isVisible('description') && (
              <Input label={t('crm:fields.description')} id="description" name="description" value={form.description} onChange={handleChange} required={sys.isRequired('description')} />
            )}
            {sys.isVisible('company_id') && (
              <Select label={t('crm:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={form.company_id} onChange={handleChange} required={sys.isRequired('company_id')} />
            )}
            {sys.isVisible('contact_id') && (
              <Select label={t('crm:fields.contact')} id="contact_id" name="contact_id" options={contactFormOptions} value={form.contact_id} onChange={handleChange} required={sys.isRequired('contact_id')} />
            )}
            {sys.isVisible('assigned_to') && (
              <Select label={t('crm:fields.assignedTo')} id="assigned_to" name="assigned_to" options={[{ value: '', label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))]} value={form.assigned_to} onChange={handleChange} required={sys.isRequired('assigned_to')} />
            )}
          </div>

          <div className="mt-6">
            <DynamicFormFields
              entityType="deal"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default DealList;
