import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Modal, Badge, Checkbox, Textarea } from '../../../components';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import UserAvatar from '../../../components/ui/UserAvatar';
import IncentiveInvoice from './IncentiveInvoice';
import incentiveService from '../../../services/incentiveService';
import reviewService from '../../../services/reviewService';
import goalService from '../../../services/goalService';
import hrService from '../../../services/hrService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import {
  INCENTIVE_TYPE_OPTIONS,
  INCENTIVE_TYPE_BADGE_COLOR,
  INCENTIVE_STATUS_OPTIONS,
  HR_ASSIGNMENT_STATUS_BADGE_COLOR,
} from '../../../constants/crmOptions';
import { todayInput } from '../../../utils/formatters';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import useDebouncedValue from '../../../hooks/useDebouncedValue';

/* -------------------------------------------------------------------------- */
/*  Constants                                                                 */
/* -------------------------------------------------------------------------- */

// Incentive type/status enums + badge colors are centralized in
// constants/crmOptions.js. EMPLOYEE_STATUS_COLORS is the per-employee
// aggregate-row status (Active/Pending/Paid/Overdue/Archived), distinct from
// the per-incentive status — it maps to HR_ASSIGNMENT_STATUS_BADGE_COLOR.
const TYPE_OPTIONS = INCENTIVE_TYPE_OPTIONS;
const EMPLOYEE_STATUS_COLORS = HR_ASSIGNMENT_STATUS_BADGE_COLOR;
const TYPE_COLORS = INCENTIVE_TYPE_BADGE_COLOR;

const initialForm = {
  title: '',
  incentive_type: 'Bonus',
  amount: '',
  period: '',
  payment_date: '',
  approved_by_user_id: '',
  linked_review_id: '',
  linked_goal_id: '',
  notes: '',
  status: 'Pending',
  employeeIds: [],
  splitMode: 'same',
  individualAmounts: {},
};

function formatCurrency(value) {
  if (value == null || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return new Intl.NumberFormat(i18n.language || 'en-US', { style: 'currency', currency: 'USD' }).format(num);
}

function timeAgo(dateStr) {
  if (!dateStr) return null;
  const then = new Date(dateStr);
  if (Number.isNaN(then.getTime())) return null;
  const diffMs = Date.now() - then.getTime();
  const day = 86400000;
  if (diffMs < day) return i18n.t('hrTime:reviews.todayAgo');
  const days = Math.floor(diffMs / day);
  if (days < 7) return i18n.t('hrTime:reviews.timeDays', { count: days });
  if (days < 30) return i18n.t('hrTime:reviews.timeWeeks', { count: Math.floor(days / 7) });
  if (days < 365) return i18n.t('hrTime:reviews.timeMonths', { count: Math.floor(days / 30) });
  return i18n.t('hrTime:reviews.timeYears', { count: Math.floor(days / 365) });
}

function fiscalYearOptions() {
  const current = new Date().getFullYear();
  return [
    { value: String(current), label: i18n.t('hrTime:goals.fy', { year: current }) },
    { value: String(current - 1), label: i18n.t('hrTime:goals.fy', { year: current - 1 }) },
    { value: String(current - 2), label: i18n.t('hrTime:goals.fy', { year: current - 2 }) },
  ];
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default function IncentivesList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();

  // Lookups
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [goals, setGoals] = useState([]);

  // Filters / search
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({
    department_id: '', designation_id: '', incentive_type: '', status: '',
  });

  // Sorting
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');

  // Data
  const [rows, setRows] = useState([]);
  const [workspaceTotals, setWorkspaceTotals] = useState({ configured_amount: 0, earned_amount: 0, paid_amount: 0, outstanding_amount: 0 });
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const toast = useToast();

  // Add/Edit incentive modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Delete + paid modals
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [paidTarget, setPaidTarget] = useState(null);
  const [paidDate, setPaidDate] = useState(todayInput());

  // Invoice + workspace settings
  const [invoiceEmployee, setInvoiceEmployee] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState({ incentives_enabled: true, auto_pay_completed_goals: false });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [marking, setMarking] = useState(false);

  /* ----------------------------- Data fetching ---------------------------- */

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchRows = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = {
        page,
        per_page: perPage,
        fiscal_year: fiscalYear,
        sort_by: sortBy,
        sort_order: sortOrder,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      Object.entries(filterValues).forEach(([k, v]) => {
        if (v !== '' && v != null) params[k] = v;
      });
      const res = await incentiveService.byEmployee(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setRows(res.data?.items || []);
      if (res.data?.workspace_totals) setWorkspaceTotals(res.data.workspace_totals);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'incentives' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalYear, debouncedSearch, filterValues, sortBy, sortOrder]);

  // Aux dropdown data (employees/departments/designations/reviews/goals) isn't needed
  // for the first table paint — defer to idle so the records request wins the slots.
  useEffect(() => {
    const run = () => {
      fetchAllPages(hrService.getEmployees).then(setEmployees).catch((e) => { console.error('Failed to load employees', e); });
      hrService.getDepartments({ per_page: 100 }).then((r) => setDepartments(r.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
      hrService.getDesignations?.({ per_page: 100 }).then?.((r) => setDesignations(r.data?.items || [])).catch?.((e) => { console.error('Failed to load designations', e); });
      reviewService.list({ per_page: 100 }).then((r) => setReviews(r.data?.items || [])).catch((e) => { console.error('Failed to load reviews', e); });
      goalService.list({ per_page: 100 }).then((r) => setGoals(r.data?.items || [])).catch((e) => { console.error('Failed to load goals', e); });
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchRows already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchRows(1); }, [fetchRows]);

  /* --------------------------- Derived options ---------------------------- */

  const userOptions = useMemo(
    () => [{ value: '', label: t('incentives.noApprover') }, ...employees
      .filter((e) => e.user_id)
      .map((e) => ({ value: e.user_id, label: e.name }))],
    [employees]
  );
  const departmentOptions = useMemo(() => buildNamedOptions(departments, 'All Departments'), [departments]);
  const designationOptions = useMemo(() => buildNamedOptions(designations, 'All Designations'), [designations]);
  const typeFilterOptions = [{ value: '', label: t('goals.allTypes') }, ...TYPE_OPTIONS];
  const statusFilterOptions = [{ value: '', label: t('reviews.anyStatus') }, ...['Active', 'Pending', 'Paid', 'Overdue', 'Archived'].map((s) => ({ value: s, label: t(`status.${s.charAt(0).toLowerCase() + s.slice(1)}`) }))];
  const reviewFormOptions = useMemo(
    () => [{ value: '', label: t('incentives.notLinked') }, ...reviews.map((r) => ({ value: r.id, label: r.title }))],
    [reviews]
  );
  const goalFormOptions = useMemo(
    () => [{ value: '', label: t('incentives.notLinked') }, ...goals.map((g) => ({ value: g.id, label: g.title }))],
    [goals]
  );

  /* ----------------------------- Modal helpers ---------------------------- */

  const openCreate = (preselectEmployeeId = '') => {
    setEditing(null);
    setForm({ ...initialForm, employeeIds: preselectEmployeeId ? [preselectEmployeeId] : [] });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditByEmployee = async (employeeId) => {
    try {
      const profile = await incentiveService.employeeProfile(employeeId);
      const latest = profile.data?.timeline?.[0];
      if (latest) {
        openEdit(latest);
      } else {
        openCreate(employeeId);
      }
    } catch {
      openCreate(employeeId);
    }
  };

  const openEdit = (incentive) => {
    setEditing(incentive);
    const empIds = (incentive.employees || []).map((e) => e.id);
    const individualAmounts = {};
    let mixed = false;
    (incentive.employees || []).forEach((e) => {
      if (e.individual_amount != null) {
        individualAmounts[e.id] = e.individual_amount;
        mixed = true;
      }
    });
    setForm({
      title: incentive.title || '',
      incentive_type: incentive.incentive_type || 'Bonus',
      amount: incentive.amount ?? '',
      period: incentive.period || '',
      payment_date: incentive.payment_date || '',
      approved_by_user_id: incentive.approved_by_user_id || '',
      linked_review_id: incentive.linked_review_id || '',
      linked_goal_id: incentive.linked_goal_id || '',
      notes: incentive.notes || '',
      status: incentive.status || 'Pending',
      employeeIds: empIds,
      splitMode: mixed ? 'individual' : 'same',
      individualAmounts,
    });
    setFormErrors({});
    setShowModal(true);
  };

  const updateField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (formErrors[key]) setFormErrors((e) => ({ ...e, [key]: undefined }));
  };

  const toggleEmployee = (employeeId) => {
    setForm((f) => {
      const present = f.employeeIds.includes(employeeId);
      const next = present ? f.employeeIds.filter((id) => id !== employeeId) : [...f.employeeIds, employeeId];
      const nextAmounts = { ...f.individualAmounts };
      if (present) delete nextAmounts[employeeId];
      return { ...f, employeeIds: next, individualAmounts: nextAmounts };
    });
  };

  const setIndividualAmount = (employeeId, amount) => {
    setForm((f) => ({
      ...f,
      individualAmounts: { ...f.individualAmounts, [employeeId]: amount },
    }));
  };

  const validateForm = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Required';
    if (!form.incentive_type) errs.incentive_type = 'Required';
    if (form.amount === '' || form.amount == null || Number(form.amount) < 0) errs.amount = 'Required';
    if (!form.employeeIds.length) errs.employees = 'Pick at least one employee';
    // When using individual split amounts, the per-employee allocations must not
    // exceed the configured total (otherwise earned > configured silently).
    if (form.splitMode === 'individual' && form.employeeIds.length > 1) {
      const total = Number(form.amount) || 0;
      const sum = form.employeeIds.reduce((acc, id) => acc + (Number(form.individualAmounts[id]) || 0), 0);
      // Compare with a small epsilon to tolerate floating-point cents.
      if (sum - total > 0.005) {
        errs.individualAmounts = `Individual amounts (${formatCurrency(sum)}) exceed the total amount (${formatCurrency(total)}).`;
      }
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildPayload = () => ({
    title: form.title,
    incentive_type: form.incentive_type,
    amount: Number(form.amount) || 0,
    period: form.period || null,
    payment_date: form.payment_date || null,
    status: form.status,
    approved_by_user_id: form.approved_by_user_id || null,
    linked_review_id: form.linked_review_id || null,
    linked_goal_id: form.linked_goal_id || null,
    notes: form.notes,
    employees: form.employeeIds.map((id) => ({
      hr_employee_id: id,
      individual_amount: form.splitMode === 'individual' ? (form.individualAmounts[id] ?? null) : null,
    })),
  });

  const handleSave = async ({ submit = false } = {}) => {
    if (saving || submitting) return;
    if (!validateForm()) return;
    const busy = submit ? setSubmitting : setSaving;
    busy(true);
    try {
      const payload = buildPayload();
      let saved;
      if (editing) {
        const res = await incentiveService.update(editing.id, payload);
        saved = res.data;
      } else {
        const res = await incentiveService.create(payload);
        saved = res.data;
      }
      if (submit && saved?.id) {
        await incentiveService.submit(saved.id);
        toast.success(t('incentives.submitted'));
      } else {
        toast.success(editing ? t('incentives.updatedToast') : t('incentives.savedDraft'));
      }
      setShowModal(false);
      fetchRows(pagination.current_page);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (fieldErrors && Object.keys(fieldErrors).length) {
        setFormErrors(fieldErrors);
      } else {
        toast.error(getErrorMessage(err, { action: 'save', entity: 'incentive' }));
      }
    } finally {
      busy(false);
    }
  };

  const handleDeleteLatest = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const profile = await incentiveService.employeeProfile(deleteTarget.id);
      const latest = profile.data?.timeline?.[0];
      if (!latest) {
        toast.error(t('incentives.noIncentiveToDelete'));
      } else {
        await incentiveService.remove(latest.id);
        toast.success(t('incentives.deletedToast'));
      }
      setDeleteTarget(null);
      fetchRows(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'incentive' }));
    } finally {
      setDeleting(false);
    }
  };

  const handleMarkPaidLatest = async () => {
    if (!paidTarget || marking) return;
    setMarking(true);
    try {
      const profile = await incentiveService.employeeProfile(paidTarget.id);
      const candidate = (profile.data?.timeline || []).find((i) => i.status === 'Approved');
      if (!candidate) {
        toast.error(t('incentives.noApprovedToPay'));
      } else {
        await incentiveService.markPaid(candidate.id, paidDate);
        toast.success(t('incentives.markedPaid'));
      }
      setPaidTarget(null);
      setPaidDate(todayInput());
      fetchRows(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'incentive', fallback: t('incentives.failedMarkPaid') }));
    } finally {
      setMarking(false);
    }
  };

  /* ------------------------------ Export ---------------------------------- */

  const handleExport = () => {
    const header = ['#', t('status.employee'), t('status.department'), t('status.designation'), t('reviews.goals'), t('incentives.done'), t('incentives.earned'), t('incentives.paid'), t('incentives.outstanding'), t('incentives.incentiveType'), t('incentives.lastIncentive'), t('incentives.statusLabel')];
    const escape = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvRows = rows.map((r, idx) => [
      idx + 1,
      r.name,
      r.department || '',
      r.designation || '',
      r.goals_total,
      `${r.goals_completed}/${r.goals_total}`,
      r.earned_amount,
      r.paid_amount,
      r.outstanding_amount,
      r.incentive_type || '',
      r.last_incentive_at || '',
      r.status,
    ]);
    const csv = [header, ...csvRows].map((row) => row.map(escape).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `incentives-${fiscalYear}-${todayInput()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const openSettings = async () => {
    setSettingsOpen(true);
    try {
      const res = await incentiveService.settings();
      if (res.data) setSettings(res.data);
    } catch (e) { /* keep defaults */ console.error('Failed to load incentive settings', e); }
  };

  const saveSettings = async () => {
    if (settingsSaving) return;
    setSettingsSaving(true);
    try {
      await incentiveService.updateSettings(settings);
      toast.success(t('incentives.settingsSaved'));
      setSettingsOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'incentive settings' }));
    } finally {
      setSettingsSaving(false);
    }
  };

  /* ---------------------------- RecordsView config ------------------------ */

  const columns = [
    { key: 'name', label: t('status.employee'), sortable: false, render: (_, r) => <div className="flex items-center gap-3"><UserAvatar user={{ name: r.name, avatar_url: r.profile_picture }} size={36} /><div className="min-w-0"><div className="truncate text-sm font-medium text-slate-900">{r.name}</div><div className="truncate text-[11px] text-slate-500">{[r.department, r.designation].filter(Boolean).join(' · ') || '—'}</div></div></div> },
    { key: 'goals_total', label: t('reviews.goals'), sortable: false, render: (v) => <span className="font-medium text-slate-900">{v}</span> },
    { key: 'done', label: t('incentives.done'), sortable: false, render: (_, r) => <DoneBar completed={r.goals_completed} total={r.goals_total} /> },
    { key: 'earned_amount', label: t('incentives.earned'), sortable: false, render: (v) => (v > 0 ? <span className="text-sm font-semibold text-emerald-600">{formatCurrency(v)}</span> : <span className="text-slate-300">—</span>) },
    { key: 'paid_amount', label: t('incentives.paid'), sortable: false, render: (v) => (v > 0 ? <span className="text-sm font-semibold text-primary-700">{formatCurrency(v)}</span> : <span className="text-slate-300">—</span>) },
    { key: 'outstanding_amount', label: t('incentives.outstanding'), sortable: false, render: (v) => (v > 0 ? <span className="text-sm font-semibold text-amber-600">{formatCurrency(v)}</span> : <span className="text-slate-300">—</span>) },
    { key: 'incentive_type', label: t('incentives.incentiveType'), sortable: false, render: (v) => (v ? <Badge color={TYPE_COLORS[v] || 'gray'}>{v}</Badge> : <span className="text-sm text-slate-300">—</span>) },
    { key: 'last_incentive_at', label: t('incentives.lastIncentive'), sortable: false, render: (v) => (v ? <div><div className="text-sm text-slate-700">{v}</div><div className="text-[11px] text-slate-400">{timeAgo(v)}</div></div> : <span className="text-sm text-slate-400">—</span>) },
    { key: 'status', label: t('incentives.statusLabel'), sortable: false, render: (v) => <Badge color={EMPLOYEE_STATUS_COLORS[v] || 'gray'}>{v}</Badge> },
  ];

  const filters = [
    { key: 'department_id', label: t('status.department'), options: departmentOptions },
    { key: 'designation_id', label: t('status.designation'), options: designationOptions },
    { key: 'incentive_type', label: t('incentives.incentiveType'), options: typeFilterOptions },
    { key: 'status', label: t('incentives.statusLabel'), options: statusFilterOptions },
  ];

  const actions = [
    { label: t('incentives.viewIncentives'), onClick: (r) => navigate(`/hr/incentives/employee/${r.id}`) },
    { label: t('incentives.generateInvoice'), onClick: (r) => setInvoiceEmployee(r) },
    { label: t('incentives.markAsPaid'), onClick: (r) => { setPaidTarget(r); setPaidDate(todayInput()); } },
    { label: tc('actions.edit'), onClick: (r) => openEditByEmployee(r.id) },
    { label: t('incentives.deleteLatest'), variant: 'danger', onClick: (r) => setDeleteTarget(r) },
  ];

  const menuActions = [
    { label: t('incentives.settings'), onClick: () => openSettings() },
  ];

  const metrics = [
    { label: t('incentives.configuredLabel', { year: fiscalYear }), value: formatCurrency(workspaceTotals.configured_amount) },
    { label: t('incentives.earned'), value: formatCurrency(workspaceTotals.earned_amount) },
    { label: t('incentives.paid'), value: formatCurrency(workspaceTotals.paid_amount) },
    { label: t('incentives.outstanding'), value: formatCurrency(workspaceTotals.outstanding_amount) },
  ];

  const fyTrailing = (
    <Select
      value={fiscalYear}
      onChange={(e) => setFiscalYear(e.target.value)}
      options={fiscalYearOptions()}
      className="w-32"
    />
  );

  /* ------------------------------- Render --------------------------------- */

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('incentives.title')}
        storageKey="hr-incentives"
        primaryAction={{ label: t('incentives.addIncentive'), onClick: () => openCreate() }}
        menuActions={menuActions}
        columns={columns}
        data={rows}
        loading={loading}
        error={error}
        onRetry={() => fetchRows(1)}
        emptyMessage={t('incentives.emptyEmployees')}
        pagination={pagination}
        onPageChange={(p) => fetchRows(p, pagination.per_page)}
        onPerPageChange={(pp) => fetchRows(1, pp)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('incentives.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={[
          { key: 'name', label: t('status.employee') },
          { key: 'incentive_type', label: t('incentives.incentiveType') },
          { key: 'status', label: t('incentives.statusLabel') },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onRowClick={(r) => navigate(`/hr/incentives/employee/${r.id}`)}
        onExport={handleExport}
        metrics={metrics}
        quickFiltersTrailingContent={fyTrailing}
      />

      {/* Add / Edit modal */}
      <Modal
        isOpen={showModal}
        onClose={() => (saving || submitting ? null : setShowModal(false))}
        title={editing ? t('incentives.editIncentive') : t('incentives.addIncentive')}
        size="xl"
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving || submitting}>{tc('actions.cancel')}</Button>
            <Button variant="secondary" onClick={() => handleSave({ submit: false })} disabled={saving || submitting}>
              {saving ? t('goals.saving') : t('incentives.saveAsDraft')}
            </Button>
            <Button onClick={() => handleSave({ submit: true })} disabled={saving || submitting}>
              {submitting ? t('incentives.submitting') : t('incentives.submitApproval')}
            </Button>
          </>
        }
      >
        <IncentiveForm
          form={form}
          updateField={updateField}
          formErrors={formErrors}
          employees={employees}
          toggleEmployee={toggleEmployee}
          setIndividualAmount={setIndividualAmount}
          userOptions={userOptions}
          reviewFormOptions={reviewFormOptions}
          goalFormOptions={goalFormOptions}
        />
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        variant="danger"
        title={t('incentives.deleteLatestTitle')}
        message={deleteTarget ? t('incentives.deleteLatestMessage', { name: deleteTarget.name }) : ''}
        confirmLabel={deleting ? tc('actions.deleting') : t('shared.yesDelete')}
        onConfirm={handleDeleteLatest}
        onCancel={() => (deleting ? null : setDeleteTarget(null))}
      />

      {/* Mark paid modal */}
      <Modal
        isOpen={!!paidTarget}
        onClose={() => (marking ? null : setPaidTarget(null))}
        title={t('incentives.markAsPaid')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPaidTarget(null)} disabled={marking}>{tc('actions.cancel')}</Button>
            <Button onClick={handleMarkPaidLatest} disabled={marking}>
              {marking ? t('goals.saving') : tc('actions.confirm')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
{t('incentives.markPaidIntro', { name: paidTarget?.name })}
        </p>
        <Input
          type="date"
          value={paidDate}
          onChange={(e) => setPaidDate(e.target.value)}
        />
      </Modal>

      {/* Incentive workspace settings */}
      <Modal
        isOpen={settingsOpen}
        onClose={() => (settingsSaving ? null : setSettingsOpen(false))}
        title={t('incentives.settingsTitle')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSettingsOpen(false)} disabled={settingsSaving}>{tc('actions.cancel')}</Button>
            <Button onClick={saveSettings} disabled={settingsSaving}>{settingsSaving ? t('goals.saving') : tc('actions.save')}</Button>
          </>
        }
      >
        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
          <Checkbox checked={!!settings.incentives_enabled} onChange={(e) => setSettings((s) => ({ ...s, incentives_enabled: e.target.checked }))} className="mt-1" />
          <span>
            <span className="block text-sm font-medium text-slate-900">{t('incentives.enabled')}</span>
            <span className="block text-xs text-slate-500">{t('incentives.enabledNote')}</span>
          </span>
        </label>
        <label className="mt-3 flex items-start gap-3 rounded-lg border border-slate-200 p-3">
          <Checkbox checked={!!settings.auto_pay_completed_goals} onChange={(e) => setSettings((s) => ({ ...s, auto_pay_completed_goals: e.target.checked }))} className="mt-1" />
          <span>
            <span className="block text-sm font-medium text-slate-900">{t('incentives.autoApprove')}</span>
            <span className="block text-xs leading-relaxed text-slate-500">
{t('incentives.autoApproveNote')}
            </span>
          </span>
        </label>
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
{t('incentives.totalsNote')}
        </p>
      </Modal>

      {/* Printable per-employee invoice */}
      <IncentiveInvoice
        open={!!invoiceEmployee}
        employeeId={invoiceEmployee?.id}
        fiscalYear={fiscalYear}
        onClose={() => setInvoiceEmployee(null)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-components                                                            */
/* -------------------------------------------------------------------------- */

function DoneBar({ completed, total }) {
  if (!total) return <span className="text-sm text-slate-400">—</span>;
  const pct = Math.round((completed / total) * 100);
  let color = 'bg-emerald-500';
  if (pct < 50) color = 'bg-red-500';
  else if (pct < 80) color = 'bg-amber-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-700">
        {completed}<span className="text-slate-400">/{total}</span>
      </span>
    </div>
  );
}

function IncentiveForm({
  form, updateField, formErrors, employees, toggleEmployee, setIndividualAmount,
  userOptions, reviewFormOptions, goalFormOptions,
}) {
  const { t } = useTranslation('hrTime');
  const totalIndividual = form.employeeIds.reduce(
    (sum, id) => sum + (Number(form.individualAmounts[id]) || 0),
    0
  );
  const overAllocated = form.splitMode === 'individual'
    && totalIndividual - (Number(form.amount) || 0) > 0.005;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Input
          label={t('incentives.incentiveTitle')}
          required
          value={form.title}
          onChange={(e) => updateField('title', e.target.value)}
          error={formErrors.title}
          placeholder={t('incentives.incentiveTitlePlaceholder')}
        />
      </div>
      <Select
        label={t('goals.type')}
        required
        value={form.incentive_type}
        onChange={(e) => updateField('incentive_type', e.target.value)}
        options={TYPE_OPTIONS}
        error={formErrors.incentive_type}
      />
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-900">{t('incentives.totalAmount')} <span className="text-red-500">*</span></label>
        <div className="relative">
          <span className="absolute start-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.amount}
            onChange={(e) => updateField('amount', e.target.value)}
            className={`block w-full rounded-lg border bg-white ps-7 pe-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${formErrors.amount ? 'border-red-500 focus:ring-red-500' : 'border-slate-200 focus:border-primary-500 focus:ring-primary-100'}`}
            placeholder="1500.00"
          />
        </div>
        {formErrors.amount ? <p className="mt-1 text-sm text-red-600">{formErrors.amount}</p> : null}
      </div>
      <div className="md:col-span-2">
        <label className="mb-1 block text-sm font-medium text-slate-900">
          {t('incentives.employeesLabel')} <span className="text-red-500">*</span>
        </label>
        <div className={`rounded-lg border ${formErrors.employees ? 'border-red-500' : 'border-slate-200'} bg-white p-2`}>
          <div className="max-h-44 overflow-y-auto">
            {employees.length === 0 ? (
              <p className="px-2 py-4 text-center text-sm text-slate-500">{t('incentives.noEmployeesAvailable')}</p>
            ) : (
              employees.map((e) => {
                const checked = form.employeeIds.includes(e.id);
                return (
                  <label
                    key={e.id}
                    className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1 transition-colors ${
                      checked ? 'bg-primary-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <Checkbox
                      checked={checked}
                      onChange={() => toggleEmployee(e.id)}
                    />
                    <span className="text-sm text-slate-700">{e.name}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
        {formErrors.employees ? <p className="mt-1 text-sm text-red-600">{formErrors.employees}</p> : null}
      </div>

      {form.employeeIds.length > 1 ? (
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-slate-900">{t('incentives.amountSplit')}</label>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => updateField('splitMode', 'same')}
              className={`px-3 py-1.5 text-sm font-medium ${form.splitMode === 'same' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              {t('incentives.sameForAll')}
            </button>
            <button
              type="button"
              onClick={() => updateField('splitMode', 'individual')}
              className={`border-l border-slate-200 px-3 py-1.5 text-sm font-medium ${form.splitMode === 'individual' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              {t('incentives.individualAmounts')}
            </button>
          </div>
          {form.splitMode === 'individual' ? (
            <div className="mt-2 space-y-1.5">
              {form.employeeIds.map((id) => {
                const emp = employees.find((e) => e.id === id);
                return (
                  <div key={id} className="flex items-center gap-2">
                    <span className="w-40 truncate text-sm text-slate-700">{emp?.name || `#${id}`}</span>
                    <div className="relative flex-1 max-w-[180px]">
                      <span className="absolute start-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.individualAmounts[id] ?? ''}
                        onChange={(e) => setIndividualAmount(id, e.target.value)}
                        className="block w-full rounded-lg border border-slate-200 bg-white ps-7 pe-3 py-1.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                );
              })}
              <p className={`text-xs ${overAllocated ? 'text-red-600' : 'text-slate-500'}`}>
{t('incentives.individualSum', { sum: formatCurrency(totalIndividual), total: formatCurrency(Number(form.amount) || 0) })}
              </p>
              {formErrors.individualAmounts ? (
                <p className="mt-1 text-sm text-red-600">{formErrors.individualAmounts}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <Input
        label={t('incentives.period')}
        value={form.period}
        onChange={(e) => updateField('period', e.target.value)}
        placeholder={t('incentives.periodPlaceholder')}
      />
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-900">{t('incentives.paymentDateLabel')}</label>
        <input
          type="date"
          value={form.payment_date}
          onChange={(e) => updateField('payment_date', e.target.value)}
          className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
      </div>
      <Select
        label={t('incentives.approvedBy')}
        value={form.approved_by_user_id}
        onChange={(e) => updateField('approved_by_user_id', e.target.value)}
        options={userOptions}
        searchable
      />
      <Select
        label={t('incentives.statusLabel')}
        value={form.status}
        onChange={(e) => updateField('status', e.target.value)}
        options={INCENTIVE_STATUS_OPTIONS}
      />
      <Select
        label={t('incentives.linkedReview')}
        value={form.linked_review_id}
        onChange={(e) => updateField('linked_review_id', e.target.value)}
        options={reviewFormOptions}
        searchable
      />
      <Select
        label={t('incentives.linkedGoal')}
        value={form.linked_goal_id}
        onChange={(e) => updateField('linked_goal_id', e.target.value)}
        options={goalFormOptions}
        searchable
      />
      <Textarea
        className="md:col-span-2"
        label={t('incentives.notesReason')}
        value={form.notes}
        onChange={(e) => updateField('notes', e.target.value)}
        rows={3}
        placeholder={t('incentives.notesPlaceholder')}
      />
    </div>
  );
}
