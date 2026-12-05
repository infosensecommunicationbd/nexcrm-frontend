import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Modal, RecordsView } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { ROUTES } from '../../constants/routes';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { summaryMoney, countLabel, CurrencyCell, CountCell, EngagementCell, localTimeIn } from '../../components/records/CrmListCells';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';
import { CompanyAvatar, formatPhoneNumber, getDomain, normalizeWebsiteUrl, relativeTime } from '../../components/company';
import CompanyLogoUploader from '../../components/company/CompanyLogoUploader';
import {
  COMPANY_INDUSTRY_OPTIONS,
  COMPANY_TYPE_OPTIONS,
  COMPANY_EMPLOYEE_COUNT_OPTIONS,
  LIFECYCLE_STAGE_OPTIONS,
  withAllOption,
  withBlankOption,
} from '../../constants/crmOptions';
import { COUNTRY_OPTIONS } from '../../constants/countries';
import { US_STATE_OPTIONS } from '../../constants/usStates';
import { computeDurationRange } from '../../components/records/DurationFilterDropdown';
import { created, updated, deleted } from '../../constants/messages';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../hooks/useDebouncedValue';

const industryFilterOptions = withAllOption(COMPANY_INDUSTRY_OPTIONS, i18n.t('crm:fields.allIndustries'));
const industryFormOptions = withBlankOption(COMPANY_INDUSTRY_OPTIONS, i18n.t('crm:fields.selectIndustry'));
const companyTypeOptions = withBlankOption(COMPANY_TYPE_OPTIONS, i18n.t('crm:fields.selectType'));
const employeeCountOptions = withBlankOption(COMPANY_EMPLOYEE_COUNT_OPTIONS, i18n.t('crm:fields.selectSize'));

// Column key -> backend sort_by alias (the UI key stays stable for column-order storage).
const SORT_KEY_MAP = { owner: 'owner_id' };

function ExternalIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
    </svg>
  );
}

function WebsiteCell({ value }) {
  if (!value) return <span className="text-slate-300">--</span>;
  const href = normalizeWebsiteUrl(value);
  const domain = getDomain(value);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="inline-flex max-w-[15rem] items-center gap-1 truncate font-medium text-primary-600 hover:underline"
      title={href}
    >
      <span className="truncate">{domain || value}</span>
      <ExternalIcon />
    </a>
  );
}

function PhoneCell({ value, country, onCopy }) {
  if (!value) return <span className="text-slate-300">--</span>;
  return (
    <span className="group/phone inline-flex items-center gap-1">
      <span>{formatPhoneNumber(value, country)}</span>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onCopy?.(value);
        }}
        className="opacity-0 text-slate-300 transition-opacity hover:text-primary-600 group-hover/phone:opacity-100 focus:opacity-100"
        title={i18n.t('crm:shared.copyPhoneNumber')}
        aria-label={i18n.t('crm:shared.copyPhoneNumber')}
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      </button>
    </span>
  );
}

const CompanyList = () => {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { definitions: fieldDefs } = useFieldDefinitions('company');
  const sys = useSystemFieldConfig('company', ['name']);
  const isFieldRequired = useCallback(
    (key) => {
      const def = fieldDefs.find((d) => d.field_key === key);
      return def?.is_required || false;
    },
    [fieldDefs]
  );
  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ industry: '', company_owner: '', last_activity_date: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  // Whole-dataset, filter-aware aggregates for the metric cards (from the API's
  // `summary` block) — NOT reduced over the current page, which would be wrong past page 1.
  const [summary, setSummary] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [form, setForm] = useState({
    name: '', industry: '', website: '', phone: '', email: '',
    address: '', city: '', state: '', country: '', zip_code: '', notes: '',
    logo_url: '', logo_hidden: false, company_type: '', annual_revenue: '', number_of_employees: '',
    founded_year: '', description: '', linkedin_url: '', owner_id: '',
    custom_fields: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Logo picked before the company exists (create form) — uploaded right after create.
  const [logoFile, setLogoFile] = useState(null);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchCompanies = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: SORT_KEY_MAP[sortBy] || sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.industry) params.industry = filterValues.industry;
      if (filterValues.company_owner) params.company_owner = filterValues.company_owner;
      if (filterValues.last_activity_date) {
        // DurationFilterDropdown emits a preset (e.g. 'last_30_days') or 'custom:from:to'.
        // Resolve to an explicit from/to range so every preset works regardless of the
        // backend's match() arms (it only special-cases 'custom' for the range params).
        const { from, to } = computeDurationRange(filterValues.last_activity_date);
        if (from || to) {
          params.last_activity_date = 'custom';
          if (from) params.last_activity_from = from;
          if (to) params.last_activity_to = to;
        }
      }
      const response = await companyService.getAll(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      const items = response.data?.items || [];
      setCompanies(items.map((company) => ({
        ...company,
        // Companies with no industry fall into the canonical "Other" bucket — use the
        // exact option value so the board/report don't render a second "Other" column.
        industry_key: company.industry || 'Other',
        industry_name: company.industry || t('crm:fields.other'),
      })));
      if (response.data?.pagination) setPagination(response.data.pagination);
      if (response.data?.summary) setSummary(response.data.summary);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'companies' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Employee list (owner dropdown / assignee) isn't needed for the first table
  // paint — defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' })
        .then((response) => { if (!cancelled) setEmployees(response.data?.items || []); })
        .catch((e) => { console.error('Failed to load employees', e); setOptionsError(true); });
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { cancelled = true; if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchCompanies already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchCompanies(1); }, [fetchCompanies]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setFormErrors({ ...formErrors, [e.target.name]: '' });
  };

  const openAddModal = () => {
    setSelectedCompany(null);
    setForm({
      name: '', industry: '', website: '', phone: '', email: '', address: '', city: '', state: '',
      country: '', zip_code: '', notes: '', logo_url: '', logo_hidden: false, company_type: '', annual_revenue: '',
      number_of_employees: '', founded_year: '', description: '', linkedin_url: '', owner_id: '',
      custom_fields: {},
    });
    setLogoFile(null);
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (company) => {
    setSelectedCompany(company);
    setForm({
      name: company.name || '', industry: company.industry || '', website: company.website || '',
      phone: company.phone || '', email: company.email || '', address: company.address || '',
      city: company.city || '', state: company.state || '', country: company.country || '',
      zip_code: company.zip_code || '', notes: company.notes || '',
      logo_url: company.logo_url || '', logo_hidden: !!company.logo_hidden, company_type: company.company_type || '',
      annual_revenue: company.annual_revenue || '', number_of_employees: company.number_of_employees || '',
      founded_year: company.founded_year || '', description: company.description || '',
      linkedin_url: company.linkedin_url || '', owner_id: company.owner_id || '',
      custom_fields: company.custom_fields || {},
    });
    setLogoFile(null);
    setFormErrors({});
    setShowModal(true);
  };

  const createAction = searchParams.get('action');

  useEffect(() => {
    if (createAction === 'create') {
      openAddModal();
      navigate(ROUTES.COMPANIES, { replace: true });
    }
  }, [createAction, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = { ...sys.missingRequired(form) };
    if (!form.name.trim()) errors.name = t('crm:shared.companyNameRequired');
    if (sys.isRequired('website') && !form.website.trim()) errors.website = t('crm:shared.websiteRequired');
    if (!isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        owner_id: form.owner_id || null,
        annual_revenue: form.annual_revenue || null,
        founded_year: form.founded_year || null,
      };
      if (selectedCompany) {
        await companyService.update(selectedCompany.id, payload);
        toast.success(updated('Company'));
      } else {
        const res = await companyService.create(payload);
        toast.success(created('Company'));
        // The logo endpoint needs the new company id, so upload the picked file now.
        // A logo failure must not undo the created company — surface it, keep going.
        const newId = res?.data?.id;
        if (logoFile && newId) {
          try {
            await companyService.uploadLogo(newId, logoFile);
          } catch (uploadErr) {
            toast.error(getErrorMessage(uploadErr, { action: 'upload', entity: 'logo' }));
          }
        }
      }
      setShowModal(false);
      fetchCompanies(pagination.current_page);
    } catch (err) {
      // In-form failure shows inline (general + per-field); no toast (the modal is open).
      setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'company' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (company) => {
    if (!company) return;
    const ok = await confirm({
      title: t('crm:companies.delete'),
      message: `${t('crm:shared.confirmDeleteItem')} (${company.name})`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await companyService.delete(company.id);
      toast.success(deleted('Company'));
      fetchCompanies(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'company' }));
    } finally {
      setSaving(false);
    }
  };

  const copyValue = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('crm:shared.copied'));
    } catch {
      toast.error(t('crm:shared.couldNotCopy'));
    }
  };

  // Inline cell edit (table) — partial PUT with optimistic update + revert on failure.
  const handleCellSave = async (row, key, value) => {
    const prev = { [key]: row[key] };
    setCompanies((list) => list.map((c) => (c.id === row.id ? { ...c, [key]: value } : c)));
    try {
      await companyService.update(row.id, { [key]: value });
    } catch (err) {
      setCompanies((list) => list.map((c) => (c.id === row.id ? { ...c, ...prev } : c)));
      throw err;
    }
  };

  // Board drag-to-move persistence. The Companies board groups by industry; the
  // target column value is the industry to assign. Optimistic, with revert + rethrow
  // so BoardView reverts its own move and surfaces the failure.
  const handleMoveCompany = async (company, nextStage) => {
    const nextIndustry = (nextStage === '__unassigned__' || nextStage === 'unassigned') ? null : nextStage;
    const nextKey = nextIndustry || t('crm:fields.other');
    const prev = { industry: company.industry, industry_key: company.industry_key, industry_name: company.industry_name };
    setCompanies((cur) => cur.map((c) => (c.id === company.id
      ? { ...c, industry: nextIndustry, industry_key: nextKey, industry_name: nextKey }
      : c)));
    try {
      await companyService.update(company.id, { industry: nextIndustry });
    } catch (err) {
      setCompanies((cur) => cur.map((c) => (c.id === company.id ? { ...c, ...prev } : c)));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'company' }));
      throw err;
    }
  };

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/companies/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  const filters = [
    { key: 'industry', label: t('crm:fields.industry'), options: industryFilterOptions },
  ];

  const ownerFilterOptions = useMemo(() => {
    const map = new Map();
    employees.forEach((employee) => map.set(String(employee.id), employee.name));
    companies.forEach((company) => {
      if (company.owner?.name) map.set(String(company.owner.id), company.owner.name);
      if (!company.owner?.name && company.creator?.name) map.set(String(company.creator.id), company.creator.name);
    });
    return [
      { value: '', label: t('crm:fields.allOwners') },
      ...Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [companies, employees]);

  const companyOwnerFormOptions = useMemo(() => [
    { value: '', label: t('crm:fields.selectOwner') },
    ...employees.map((employee) => ({ value: employee.id, label: employee.name })),
  ], [employees]);

  const enhancedFilters = [
    ...filters,
    { key: 'company_owner', label: t('crm:fields.companyOwner'), options: ownerFilterOptions },
    { key: 'last_activity_date', label: t('crm:fields.lastActivityDate'), type: 'duration' },
  ];

  const enhancedColumns = [
    {
      key: 'name',
      label: t('crm:fields.companyName'),
      editable: true,
      editType: 'text',
      render: (_, row) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            navigate(`/companies/${row.id}`);
          }}
          className="inline-flex max-w-[18rem] items-center gap-2 rounded-md text-start hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
        >
          <CompanyAvatar company={row} size={32} />
          <span className="truncate font-semibold text-slate-800">{row.name || '--'}</span>
        </button>
      ),
    },
    { key: 'website', label: t('crm:fields.websiteUrl'), render: (value) => <WebsiteCell value={value} /> },
    { key: 'phone', label: t('crm:fields.phoneNumber'), editable: true, editType: 'tel', render: (value, row) => <PhoneCell value={value} country={row.country} onCopy={copyValue} /> },
    { key: 'city', label: t('crm:fields.city'), render: (value) => value || '--' },
    { key: 'country', label: t('crm:fields.countryRegion'), render: (value) => value || '--' },
    { key: 'industry', label: t('crm:fields.industry'), editable: true, editType: 'select', editOptions: COMPANY_INDUSTRY_OPTIONS, render: (value) => value || '--' },
    { key: 'contacts_count', label: t('crm:fields.contacts'), render: (value) => <CountCell value={value ?? 0} /> },
    { key: 'leads_count', label: t('crm:fields.leads'), render: (value) => <CountCell value={value ?? 0} /> },
    { key: 'deals_count', label: t('crm:fields.deals'), render: (value) => <CountCell value={value ?? 0} /> },
    // Server-aggregated "decision" columns (see CrmListCells) — sortable by their API keys.
    { key: 'due_tasks_count', label: t('crm:fields.dueTasks'), render: (value) => <CountCell value={value} tone={Number(value) > 0 ? 'alert' : 'neutral'} /> },
    { key: 'open_projects_count', label: t('crm:fields.openProjects'), render: (value) => <CountCell value={value} /> },
    { key: 'open_deal_value', label: t('crm:fields.openDeals'), render: (value, row) => <CurrencyCell value={value} hint={countLabel(row.deals_count, 'deal')} /> },
    { key: 'won_deal_value', label: t('crm:fields.wonDealValue'), render: (value) => <CurrencyCell value={value} /> },
    { key: 'engagement_score', label: t('crm:fields.engagement'), render: (value) => <EngagementCell value={value} /> },
    { key: 'created_at', label: t('crm:fields.createdAt'), render: (value) => formatDate(value) },
    { key: 'timezone', label: t('crm:fields.timezone'), hidden: true, render: (value) => value || '--' },
    { key: 'local_time', label: t('crm:fields.localTime'), hidden: true, sortable: false, render: (_, row) => localTimeIn(row.timezone) || '--' },
    { key: 'owner', label: t('crm:fields.companyOwner'), hidden: true, render: (_, row) => row.owner?.name || row.creator?.name || '--', sortable: false },
    { key: 'last_activity_at', label: t('crm:fields.lastActivityDate'), hidden: true, render: (value) => relativeTime(value), sortable: true },
    { key: 'lead_status', label: t('crm:fields.leadStatus'), hidden: true, render: (value) => value || '--' },
    { key: 'annual_revenue', label: t('crm:fields.annualRevenue'), hidden: true, render: (value) => value ? formatCurrency(value) : '--' },
    { key: 'number_of_employees', label: t('crm:fields.numberOfEmployees'), hidden: true, render: (value) => value || '--' },
    { key: 'company_type', label: t('crm:fields.companyType'), hidden: true, render: (value) => value || '--' },
    { key: 'description', label: t('crm:fields.description'), hidden: true, render: (value) => value || '--' },
    { key: 'linkedin_url', label: t('crm:fields.linkedinUrl'), hidden: true, render: (value) => <WebsiteCell value={value} /> },
    { key: 'updated_at', label: t('crm:fields.updatedAt'), hidden: true, render: (value) => formatDate(value) },
    { key: 'email', label: t('crm:fields.email'), hidden: true, editable: true, editType: 'text', render: (value) => value || '--' },
  ];

  // Bulk edit/delete for selected rows. companyService.update accepts owner_id directly
  // (no dedicated reassign endpoint), so the patch is applied as-is.
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchCompanies(pagination.current_page),
    remove: (id) => companyService.delete(id),
    update: (id, patch) => companyService.update(id, patch),
    entityLabel: t('crm:fields.companies'),
    confirm,
    toast,
  });

  // Fields offered in the Bulk Edit modal. Owner reuses the assignable-employee list.
  const ownerEditOptions = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('crm:fields.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees]
  );
  const bulkEditFields = [
    { key: 'industry', label: t('crm:fields.industry'), options: COMPANY_INDUSTRY_OPTIONS },
    { key: 'lifecycle_stage', label: t('crm:fields.lifecycleStage'), options: LIFECYCLE_STAGE_OPTIONS },
    { key: 'owner_id', label: t('crm:fields.companyOwner'), options: ownerEditOptions },
  ];

  // RecordsView auto-prepends "Export selected"; these add Edit + Delete.
  const bulkActions = [
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Fed from the server's filter-aware `summary` aggregate (whole dataset), not the
  // current page — otherwise every count but "Companies" is wrong past page 1.
  const metrics = [
    { label: t('crm:fields.companies'), value: summary?.total ?? pagination.total },
    { label: t('crm:lists.missingPhone'), value: summary?.missing_phone ?? '—' },
    { label: t('crm:lists.missingEmail'), value: summary?.missing_email ?? '—' },
    { label: t('crm:lists.withContacts'), value: summary?.with_contacts ?? '—' },
    { label: t('crm:fields.pipeline'), value: summaryMoney(summary?.pipeline_value) },
    { label: t('crm:fields.dueTasks'), value: summary?.due_tasks ?? '—' },
  ];

  // COMPANY_INDUSTRY_OPTIONS already includes an "Other" entry, so it doubles as the
  // catch-all bucket for companies with no industry — don't append a second one.
  const industryStages = COMPANY_INDUSTRY_OPTIONS.map((option) => ({ value: option.value, label: option.label }));

  const boardConfig = {
    stages: industryStages,
    stageKey: 'industry_key',
    cardTitle: 'name',
    cardSubtitle: (company) => company.email || company.phone || company.industry_name || '',
    cardAvatar: (company) => <CompanyAvatar company={company} size={32} />,
    badgeColors: {},
  };

  const reportConfig = {
    stages: industryStages,
    stageKey: 'industry_key',
    stageColors: {},
    dimensionLabel: t('crm:lists.industriesUnit'),
  };

  const calendarConfig = {
    dateKey: 'created_at',
    titleKey: 'name',
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        columns={enhancedColumns}
        data={companies}
        loading={loading}
        error={error}
        onRetry={() => fetchCompanies(pagination.current_page)}
        emptyMessage={t('crm:lists.companiesEmpty')}
        moduleLabel={t('crm:fields.companies')}
        primaryAction={{ label: t('crm:companies.addNew'), onClick: openAddModal }}
        importConfig={{
          target: 'company',
          label: t('crm:lists.importLabelCompanies'),
          onImported: () => fetchCompanies(pagination.current_page),
        }}
        pagination={pagination}
        onPageChange={(page) => fetchCompanies(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('crm:lists.searchCompanies')}
        filters={enhancedFilters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={enhancedFilters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/companies/${row.id}`)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onCellSave={handleCellSave}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        onMoveCard={handleMoveCompany}
        reportConfig={reportConfig}
        calendarConfig={calendarConfig}
        storageKey="companies"
        availableFields={[
          { key: 'name', label: t('crm:fields.companyName') },
          { key: 'website', label: t('crm:fields.websiteUrl') },
          { key: 'phone', label: t('crm:fields.phoneNumber') },
          { key: 'city', label: t('crm:fields.city') },
          { key: 'country', label: t('crm:fields.countryRegion') },
          { key: 'industry', label: t('crm:fields.industry') },
          { key: 'email', label: t('crm:fields.email') },
          { key: 'owner', label: t('crm:fields.companyOwner') },
          { key: 'last_activity_at', label: t('crm:fields.lastActivityDate') },
          { key: 'lead_status', label: t('crm:fields.leadStatus') },
          { key: 'annual_revenue', label: t('crm:fields.annualRevenue') },
          { key: 'number_of_employees', label: t('crm:fields.numberOfEmployees') },
          { key: 'company_type', label: t('crm:fields.companyType') },
          { key: 'description', label: t('crm:fields.description') },
          { key: 'linkedin_url', label: t('crm:fields.linkedinUrl') },
          { key: 'timezone', label: t('crm:fields.timezone') },
          { key: 'due_tasks_count', label: t('crm:fields.dueTasks') },
          { key: 'open_projects_count', label: t('crm:fields.openProjects') },
          { key: 'open_deal_value', label: t('crm:fields.openDeals') },
          { key: 'won_deal_value', label: t('crm:fields.wonDealValue') },
          { key: 'engagement_score', label: t('crm:fields.engagement') },
          { key: 'created_at', label: t('crm:fields.createdAt') },
          { key: 'updated_at', label: t('crm:fields.updatedAt') },
        ]}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('crm:fields.companies')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedCompany ? t('crm:companies.edit') : t('crm:companies.addNew')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedCompany ? t('crm:shared.saveChanges') : t('crm:companies.add'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          {optionsError && <p className="text-amber-600 text-xs mb-4">{t('crm:lists.optionsLoadFailedShort')}</p>}
          <div className="space-y-4">
            <Input label={t('crm:fields.name')} id="name" name="name" value={form.name} onChange={handleChange} error={formErrors.name} required />
            {sys.isVisible('owner_id') && (
              <Select label={t('crm:fields.companyOwner')} id="owner_id" name="owner_id" options={companyOwnerFormOptions} value={form.owner_id} onChange={handleChange} required={sys.isRequired('owner_id')} />
            )}
            {sys.isVisible('industry') && (
              <Select label={t('crm:fields.industry')} id="industry" name="industry" options={industryFormOptions} value={form.industry} onChange={handleChange} required={sys.isRequired('industry')} />
            )}
            {sys.isVisible('company_type') && (
              <Select label={t('crm:fields.companyType')} id="company_type" name="company_type" options={companyTypeOptions} value={form.company_type} onChange={handleChange} required={sys.isRequired('company_type')} />
            )}
            {sys.isVisible('website') && (
              <Input label={t('crm:fields.website')} id="website" name="website" value={form.website} onChange={handleChange} required={sys.isRequired('website')} />
            )}
            <CompanyLogoUploader
              companyId={selectedCompany?.id}
              value={form.logo_url}
              hidden={form.logo_hidden}
              website={form.website}
              onChange={(url) => setForm((f) => ({ ...f, logo_url: url }))}
              onHiddenChange={(v) => setForm((f) => ({ ...f, logo_hidden: v }))}
              onFileChange={setLogoFile}
            />
            {sys.isVisible('phone') && (
              <Input label={t('crm:fields.phone')} id="phone" name="phone" type="tel" placeholder="+1 (555) 000-0000" value={form.phone} onChange={handleChange} error={formErrors.phone} required={sys.isRequired('phone')} />
            )}
            {sys.isVisible('email') && (
              <Input label={t('crm:fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} required={sys.isRequired('email')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('annual_revenue') && (
                <Input label={t('crm:fields.annualRevenue')} id="annual_revenue" name="annual_revenue" type="number" value={form.annual_revenue} onChange={handleChange} required={sys.isRequired('annual_revenue')} />
              )}
              {sys.isVisible('number_of_employees') && (
                <Select label={t('crm:fields.employees')} id="number_of_employees" name="number_of_employees" options={employeeCountOptions} value={form.number_of_employees} onChange={handleChange} required={sys.isRequired('number_of_employees')} />
              )}
            </div>
            {sys.isVisible('founded_year') && (
              <Input label={t('crm:fields.foundedYear')} id="founded_year" name="founded_year" type="number" value={form.founded_year} onChange={handleChange} required={sys.isRequired('founded_year')} />
            )}
            {sys.isVisible('address') && (
              <Input label={t('crm:fields.address')} id="address" name="address" value={form.address} onChange={handleChange} required={sys.isRequired('address')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('city') && (
                <Input label={t('crm:fields.city')} id="city" name="city" value={form.city} onChange={handleChange} required={sys.isRequired('city')} />
              )}
              {sys.isVisible('state') && (
                form.country === 'United States' ? (
                  <Select label={t('crm:fields.state')} id="state" name="state" options={US_STATE_OPTIONS} value={form.state} onChange={handleChange} searchable placeholder={t('crm:fields.selectState')} required={sys.isRequired('state')} />
                ) : (
                  <Input label={t('crm:fields.state')} id="state" name="state" value={form.state} onChange={handleChange} placeholder={t('crm:fields.stateRegion')} required={sys.isRequired('state')} />
                )
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('country') && (
                <Select label={t('crm:fields.country')} id="country" name="country" options={COUNTRY_OPTIONS} value={form.country} onChange={handleChange} searchable placeholder={t('crm:fields.selectCountry')} required={sys.isRequired('country')} />
              )}
              {sys.isVisible('zip_code') && (
                <Input label={t('crm:fields.zipCode')} id="zip_code" name="zip_code" value={form.zip_code} onChange={handleChange} required={sys.isRequired('zip_code')} />
              )}
            </div>
            {sys.isVisible('notes') && (
              <Input label={t('crm:fields.notes')} id="notes" name="notes" value={form.notes} onChange={handleChange} required={sys.isRequired('notes')} />
            )}
            {sys.isVisible('description') && (
              <Input label={t('crm:fields.description')} id="description" name="description" value={form.description} onChange={handleChange} required={sys.isRequired('description')} />
            )}
            {sys.isVisible('linkedin_url') && (
              <Input label={t('crm:fields.linkedinUrl')} id="linkedin_url" name="linkedin_url" value={form.linkedin_url} onChange={handleChange} required={sys.isRequired('linkedin_url')} />
            )}
          </div>

          <div className="mt-6">
            <DynamicFormFields
              entityType="company"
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

export default CompanyList;
