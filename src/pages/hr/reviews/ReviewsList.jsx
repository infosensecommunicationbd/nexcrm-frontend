import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Modal, Badge, LoadingState, Textarea, Checkbox } from '../../../components';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import UserAvatar from '../../../components/ui/UserAvatar';
import StarRating from '../../../components/ui/StarRating';
import reviewService from '../../../services/reviewService';
import goalService from '../../../services/goalService';
import hrService from '../../../services/hrService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import {
  REVIEW_TYPE_OPTIONS,
  HR_ASSIGNMENT_STATUS_BADGE_COLOR,
  REVIEW_BEHAVIOR_OPTIONS,
  REVIEW_BEHAVIOR_STYLE,
  REVIEW_SOFT_SKILLS_CATALOG,
  REVIEW_KEY_STRENGTHS_CATALOG,
  REVIEW_IMPROVEMENT_CATALOG,
  REVIEW_PROMOTION_OPTIONS,
} from '../../../constants/crmOptions';
import { starsToRating } from '../../../utils/reviewRating';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import useDebouncedValue from '../../../hooks/useDebouncedValue';

/* -------------------------------------------------------------------------- */
/*  Constants — shared with the Add Review modal                              */
/* -------------------------------------------------------------------------- */

// Review type enum is centralized in constants/crmOptions.js.
// EMPLOYEE_STATUS_COLORS is the per-employee aggregate-row status
// (Active/Pending/Overdue/Completed/Archived) → HR_ASSIGNMENT_STATUS_BADGE_COLOR.
const TYPE_OPTIONS = REVIEW_TYPE_OPTIONS;
const EMPLOYEE_STATUS_COLORS = HR_ASSIGNMENT_STATUS_BADGE_COLOR;

const CRITERIA = [
  { key: 'communication', labelKey: 'reviews.communication' },
  { key: 'technical', labelKey: 'reviews.technical' },
  { key: 'teamwork', labelKey: 'reviews.teamwork' },
  { key: 'problem_solving', labelKey: 'reviews.problemSolving' },
  { key: 'leadership', labelKey: 'reviews.leadership' },
  { key: 'time_management', labelKey: 'reviews.timeManagement' },
  { key: 'customer_focus', labelKey: 'reviews.customerFocus' },
  { key: 'overall', labelKey: 'reviews.overallPerformance' },
];

const initialForm = {
  title: '',
  review_type: 'Annual Review',
  employee_id: '',
  reviewer_id: '',
  period_start: '',
  period_end: '',
  due_date: '',
  description: '',
  criteria_ratings: {},
  linked_goal_ids: [],
  // Rich performance fields (people-level)
  goal_achievement_score: 0,
  behavior_rating: '',
  soft_skills: [],
  key_strengths: [],
  areas_of_improvement: [],
  manager_feedback: '',
  next_steps: '',
  promotion_readiness: '',
  salary_adjustment: '',
  increment_amount: '',
};

function computeOverall(ratings) {
  const values = Object.values(ratings || {})
    .map((r) => Number(r?.rating))
    .filter((n) => n > 0);
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

function ratingTier(rating) {
  if (rating == null) return null;
  if (rating >= 4.5) return { labelKey: 'reviews.tierOutstanding', color: 'green' };
  if (rating >= 3.5) return { labelKey: 'reviews.tierExceeds', color: 'blue' };
  if (rating >= 2.5) return { labelKey: 'reviews.tierMeets', color: 'yellow' };
  return { labelKey: 'reviews.needsImprovement', color: 'red' };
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

export default function ReviewsList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();

  // Lookups
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);

  // Filters / search
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({
    department_id: '', designation_id: '', reviewer_id: '', status: '',
  });

  // Sorting
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');

  // Data
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const toast = useToast();

  // Add/Edit review modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeTab, setActiveTab] = useState('details');
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);

  const [employeeGoals, setEmployeeGoals] = useState([]);
  const [employeeGoalsLoading, setEmployeeGoalsLoading] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
      const res = await reviewService.byEmployee(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setRows(res.data?.items || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'reviews' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalYear, debouncedSearch, filterValues, sortBy, sortOrder]);

  // Aux dropdown data (employees/departments/designations) isn't needed for the first
  // table paint — defer to idle so the records request wins the initial connection slots.
  useEffect(() => {
    const run = () => {
      fetchAllPages(hrService.getEmployees).then(setEmployees).catch((e) => { console.error('Failed to load employees', e); });
      hrService.getDepartments({ per_page: 100 }).then((r) => setDepartments(r.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
      hrService.getDesignations?.({ per_page: 100 }).then?.((r) => setDesignations(r.data?.items || [])).catch?.((e) => { console.error('Failed to load designations', e); });
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, []);

  // Records fetch. fetchRows already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchRows(1); }, [fetchRows]);

  // Load goals for the selected employee when entering the Linked Goals tab.
  useEffect(() => {
    if (activeTab !== 'goals' || !form.employee_id) return;
    setEmployeeGoalsLoading(true);
    goalService
      .list({ employee_id: form.employee_id, per_page: 100 })
      .then((r) => setEmployeeGoals(r.data?.items || []))
      .catch(() => setEmployeeGoals([]))
      .finally(() => setEmployeeGoalsLoading(false));
  }, [activeTab, form.employee_id]);

  /* --------------------------- Derived options ---------------------------- */

  const employeeFormOptions = useMemo(
    () => [{ value: '', label: t('goals.selectEmployee') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const reviewerFormOptions = useMemo(
    () => [{ value: '', label: t('reviews.selectReviewer') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const departmentOptions = useMemo(() => buildNamedOptions(departments, 'All Departments'), [departments]);
  const designationOptions = useMemo(() => buildNamedOptions(designations, 'All Designations'), [designations]);
  const reviewerFilterOptions = useMemo(
    () => [{ value: '', label: t('reviews.anyReviewer') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const statusFilterOptions = [{ value: '', label: t('reviews.anyStatus') }, ...['Active', 'Pending', 'Overdue', 'Completed', 'Archived'].map((s) => ({ value: s, label: t(`status.${s.charAt(0).toLowerCase() + s.slice(1)}`) }))];

  /* ----------------------------- Modal helpers ---------------------------- */

  const openCreate = (preselectEmployeeId = '') => {
    setEditing(null);
    setForm({ ...initialForm, employee_id: preselectEmployeeId });
    setFormErrors({});
    setActiveTab('details');
    setShowModal(true);
  };

  const openEditByEmployee = async (employeeId) => {
    // Fetch the employee's most recent review and edit it. If none exists,
    // fall back to create flow pre-filled with this employee.
    try {
      const profile = await reviewService.employeeProfile(employeeId);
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

  const openEdit = (review) => {
    setEditing(review);
    setForm({
      ...initialForm,
      title: review.title || '',
      review_type: review.review_type || 'Annual Review',
      employee_id: review.employee_id || '',
      reviewer_id: review.reviewer_id || '',
      period_start: review.period_start || '',
      period_end: review.period_end || '',
      due_date: review.due_date || '',
      description: review.description || '',
      criteria_ratings: review.criteria_ratings || {},
      linked_goal_ids: review.linked_goal_ids || [],
      goal_achievement_score: review.goal_achievement_score || 0,
      behavior_rating: review.behavior_rating || '',
      soft_skills: review.soft_skills || [],
      key_strengths: review.key_strengths || [],
      areas_of_improvement: review.areas_of_improvement || [],
      manager_feedback: review.manager_feedback || '',
      next_steps: review.next_steps || '',
      promotion_readiness: review.promotion_readiness || '',
      salary_adjustment: review.salary_adjustment || '',
      increment_amount: review.increment_amount ?? '',
    });
    setFormErrors({});
    setActiveTab('details');
    setShowModal(true);
  };

  const updateField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (formErrors[key]) setFormErrors((e) => ({ ...e, [key]: undefined }));
  };

  const updateCriterion = (key, patch) => {
    setForm((f) => {
      const current = f.criteria_ratings?.[key] || { rating: 0, comment: '' };
      const next = { ...f.criteria_ratings, [key]: { ...current, ...patch } };
      return { ...f, criteria_ratings: next };
    });
  };

  const toggleLinkedGoal = (goalId) => {
    setForm((f) => {
      const present = (f.linked_goal_ids || []).includes(goalId);
      const next = present
        ? f.linked_goal_ids.filter((id) => id !== goalId)
        : [...(f.linked_goal_ids || []), goalId];
      return { ...f, linked_goal_ids: next };
    });
  };

  const validateForm = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Required';
    if (!form.review_type) errs.review_type = 'Required';
    if (!form.employee_id) errs.employee_id = 'Required';
    if (!form.reviewer_id) errs.reviewer_id = 'Required';
    if (!form.due_date) errs.due_date = 'Required';
    if (form.period_start && form.period_end && form.period_end < form.period_start) {
      errs.period_end = 'Period end must be on or after period start';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildPayload = () => {
    const overall = computeOverall(form.criteria_ratings);
    return {
      title: form.title,
      review_type: form.review_type,
      employee_id: form.employee_id,
      reviewer_id: form.reviewer_id,
      period_start: form.period_start || null,
      period_end: form.period_end || null,
      due_date: form.due_date,
      description: form.description,
      criteria_ratings: form.criteria_ratings,
      linked_goal_ids: form.linked_goal_ids,
      overall_score: overall,
      goal_achievement_score: Number(form.goal_achievement_score) || 0,
      behavior_rating: form.behavior_rating || null,
      soft_skills: form.soft_skills || [],
      key_strengths: form.key_strengths || [],
      areas_of_improvement: form.areas_of_improvement || [],
      manager_feedback: form.manager_feedback || null,
      next_steps: form.next_steps || null,
      promotion_readiness: form.promotion_readiness || null,
      salary_adjustment: form.salary_adjustment || null,
      increment_amount: form.increment_amount === '' ? null : Number(form.increment_amount),
    };
  };

  const handleSave = async ({ sendForReview = false } = {}) => {
    if (saving || sending) return;
    if (!validateForm()) {
      setActiveTab('details');
      return;
    }
    const busy = sendForReview ? setSending : setSaving;
    busy(true);
    try {
      const payload = buildPayload();
      let saved;
      if (editing) {
        const res = await reviewService.update(editing.id, payload);
        saved = res.data;
      } else {
        const res = await reviewService.create(payload);
        saved = res.data;
      }
      if (sendForReview && saved?.id) {
        await reviewService.sendForReview(saved.id);
        toast.success(t('reviews.sentForReview'));
      } else {
        toast.success(editing ? t('reviews.updatedToast') : t('reviews.savedDraft'));
      }
      setShowModal(false);
      fetchRows(pagination.current_page);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (fieldErrors && Object.keys(fieldErrors).length) {
        setFormErrors(fieldErrors);
        setActiveTab('details');
      } else {
        toast.error(getErrorMessage(err, { action: 'save', entity: 'review' }));
      }
    } finally {
      busy(false);
    }
  };

  const handleDeleteLatest = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const profile = await reviewService.employeeProfile(deleteTarget.id);
      const latest = profile.data?.timeline?.[0];
      if (!latest) {
        toast.error(t('reviews.noReviewToDelete'));
      } else {
        await reviewService.remove(latest.id);
        toast.success(t('reviews.deletedToast'));
      }
      setDeleteTarget(null);
      fetchRows(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'review' }));
    } finally {
      setDeleting(false);
    }
  };

  /* ------------------------------ Export ---------------------------------- */

  const handleExport = () => {
    const header = ['#', t('status.employee'), t('status.department'), t('status.designation'), t('reviews.goalScore'), t('reviews.goals'), t('reviews.lastReview'), t('reviews.lastRating'), t('reviews.goalReviews'), t('reviews.personalReviews'), t('goals.statusLabel')];
    const escape = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvRows = rows.map((r, idx) => [
      idx + 1,
      r.name,
      r.department || '',
      r.designation || '',
      `${r.goal_score}%`,
      `${r.goals_completed}/${r.goals_total}`,
      r.last_review_at || '',
      r.last_rating ?? '',
      r.goal_reviews_count,
      r.personal_reviews_count,
      r.status,
    ]);
    const csv = [header, ...csvRows].map((row) => row.map(escape).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reviews-${fiscalYear}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  /* ---------------------------- RecordsView config ------------------------ */

  const columns = [
    { key: 'name', label: t('status.employee'), sortable: false, render: (_, r) => <div className="flex items-center gap-3"><UserAvatar user={{ name: r.name, avatar_url: r.profile_picture }} size={36} /><div className="min-w-0"><div className="truncate text-sm font-medium text-slate-900">{r.name}</div><div className="truncate text-[11px] text-slate-500">{[r.department, r.designation].filter(Boolean).join(' · ') || '—'}</div></div></div> },
    { key: 'goal_score', label: t('reviews.goalScore'), sortable: false, render: (_, r) => <GoalScoreBar score={r.goal_score} /> },
    { key: 'goals_total', label: t('reviews.goals'), sortable: false, render: (_, r) => <span title={t('reviews.goalsCompletedOf', { completed: r.goals_completed, total: r.goals_total })}><span className="font-medium text-slate-900">{r.goals_completed}</span><span className="text-slate-400">/{r.goals_total}</span></span> },
    { key: 'last_review_at', label: t('reviews.lastReview'), sortable: false, render: (v) => (v ? <div><div className="text-sm text-slate-700">{v}</div><div className="text-[11px] text-slate-400">{timeAgo(v)}</div></div> : <span className="text-sm text-slate-400">—</span>) },
    { key: 'last_rating', label: t('reviews.lastRating'), sortable: false, render: (v) => { const tier = ratingTier(v); return tier ? <div className="inline-flex flex-col gap-1"><Badge color={tier.color}>{t(tier.labelKey)}</Badge><StarRating value={v} readOnly size={12} showValue /></div> : <span className="text-sm text-slate-400">{t('reviews.noReviewYet')}</span>; } },
    { key: 'goal_reviews_count', label: t('reviews.goalReviews'), sortable: false, render: (v) => <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-full bg-primary-50 px-2 text-xs font-semibold text-primary-700">{v}</span> },
    { key: 'personal_reviews_count', label: t('reviews.personalReviews'), sortable: false, render: (v) => <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-700">{v}</span> },
    { key: 'status', label: t('goals.statusLabel'), sortable: false, render: (v) => <Badge color={EMPLOYEE_STATUS_COLORS[v] || 'gray'}>{v}</Badge> },
  ];

  const filters = [
    { key: 'department_id', label: t('status.department'), options: departmentOptions },
    { key: 'designation_id', label: t('status.designation'), options: designationOptions },
    { key: 'reviewer_id', label: t('reviews.reviewer'), options: reviewerFilterOptions },
    { key: 'status', label: t('goals.statusLabel'), options: statusFilterOptions },
  ];

  const actions = [
    { label: t('reviews.viewAll'), onClick: (r) => navigate(`/hr/reviews/employee/${r.id}`) },
    { label: t('reviews.startReview'), onClick: (r) => openCreate(r.id) },
    { label: t('reviews.editLatest'), onClick: (r) => openEditByEmployee(r.id) },
    {
      label: t('reviews.sendReminder'),
      onClick: async (r) => {
        const reviewId = r.latest_review_id || r.last_review_id;
        if (!reviewId) {
          toast.info(t('reviews.noOpenReviewReminder'));
          return;
        }
        try {
          await reviewService.sendReminder(reviewId);
          toast.success(t('reviews.reminderSent'));
        } catch (err) {
          toast.error(getErrorMessage(err, { action: 'send', entity: 'reminder' }));
        }
      },
      hidden: (r) => !['Pending', 'In Progress', 'Overdue'].includes(r.status),
    },
    { label: t('reviews.deleteLatest'), variant: 'danger', onClick: (r) => setDeleteTarget(r) },
  ];

  // No fake "coming soon" menu — keep the toolbar clean until real tools ship.
  const menuActions = [];

  const fyTrailing = (
    <Select
      value={fiscalYear}
      onChange={(e) => setFiscalYear(e.target.value)}
      options={fiscalYearOptions()}
      className="w-32"
    />
  );

  // Page-local counts (rollup API is employee-paginated). Label clearly so KPIs
  // aren't mistaken for workspace-wide totals.
  const pageCompleted = (rows || []).filter((r) => r.status === 'Completed').length;
  const pagePending = (rows || []).filter((r) => r.status === 'Pending').length;
  const pageOverdue = (rows || []).filter((r) => r.status === 'Overdue').length;
  const metrics = [
    { label: t('reviews.employees'), value: pagination.total },
    { label: t('reviews.completedPage'), value: pageCompleted },
    { label: t('reviews.pendingPage'), value: pagePending },
    { label: t('reviews.overduePage'), value: pageOverdue },
  ];

  /* ------------------------------- Render --------------------------------- */

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('reviews.title')}
        storageKey="hr-reviews"
        primaryAction={{ label: t('reviews.addReview'), onClick: () => openCreate() }}
        menuActions={menuActions}
        columns={columns}
        data={rows}
        metrics={metrics}
        loading={loading}
        error={error}
        onRetry={() => fetchRows(1)}
        emptyMessage={t('reviews.emptyEmployees')}
        pagination={pagination}
        onPageChange={(p) => fetchRows(p, pagination.per_page)}
        onPerPageChange={(pp) => fetchRows(1, pp)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('reviews.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={[
          { key: 'name', label: t('status.employee') },
          { key: 'status', label: t('goals.statusLabel') },
        ]}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        onRowClick={(r) => navigate(`/hr/reviews/employee/${r.id}`)}
        onExport={handleExport}
        quickFiltersTrailingContent={fyTrailing}
      />

      {/* Add / Edit modal */}
      <Modal
        isOpen={showModal}
        onClose={() => (saving || sending ? null : setShowModal(false))}
        title={editing ? t('reviews.editReview') : t('reviews.addReview')}
        size="xl"
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving || sending}>{tc('actions.cancel')}</Button>
            <Button variant="secondary" onClick={() => handleSave({ sendForReview: false })} disabled={saving || sending}>
              {saving ? t('goals.saving') : t('reviews.saveDraft')}
            </Button>
            <Button onClick={() => handleSave({ sendForReview: true })} disabled={saving || sending}>
              {sending ? t('reviews.sending') : t('reviews.sendForReview')}
            </Button>
          </>
        }
      >
        <div className="-mx-6 -mt-4 mb-4 flex items-center gap-1 overflow-x-auto border-b border-slate-200 px-6">
          <TabButton label={t('reviews.reviewDetails')} active={activeTab === 'details'} onClick={() => setActiveTab('details')} />
          <TabButton label={t('reviews.ratingCriteria')} active={activeTab === 'criteria'} onClick={() => setActiveTab('criteria')} />
          <TabButton label={t('reviews.performance')} active={activeTab === 'performance'} onClick={() => setActiveTab('performance')} />
          <TabButton label={t('reviews.goalsLinked')} active={activeTab === 'goals'} onClick={() => setActiveTab('goals')} disabled={!form.employee_id} hint={!form.employee_id ? t('reviews.pickEmployeeFirst') : null} />
        </div>

        {activeTab === 'details' ? (
          <ReviewDetailsTab form={form} updateField={updateField} formErrors={formErrors} employeeFormOptions={employeeFormOptions} reviewerFormOptions={reviewerFormOptions} />
        ) : null}
        {activeTab === 'criteria' ? (
          <CriteriaTab form={form} updateCriterion={updateCriterion} />
        ) : null}
        {activeTab === 'performance' ? (
          <PerformanceTab form={form} updateField={updateField} />
        ) : null}
        {activeTab === 'goals' ? (
          <LinkedGoalsTab employeeGoals={employeeGoals} loading={employeeGoalsLoading} selectedIds={form.linked_goal_ids || []} onToggle={toggleLinkedGoal} />
        ) : null}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        variant="danger"
        title={t('reviews.deleteLatestTitle')}
        message={deleteTarget ? t('reviews.deleteLatestMessage', { name: deleteTarget.name }) : ''}
        confirmLabel={deleting ? tc('actions.deleting') : t('shared.yesDelete')}
        onConfirm={handleDeleteLatest}
        onCancel={() => (deleting ? null : setDeleteTarget(null))}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-components                                                            */
/* -------------------------------------------------------------------------- */

function GoalScoreBar({ score }) {
  const v = Math.max(0, Math.min(100, Number(score) || 0));
  let color = 'bg-emerald-500';
  if (v < 50) color = 'bg-red-500';
  else if (v < 80) color = 'bg-amber-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${v}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-700">{v}%</span>
    </div>
  );
}

function TabButton({ label, active, onClick, disabled, hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? hint || '' : undefined}
      className={`relative -mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
        active ? 'border-primary-600 text-primary-700'
          : disabled ? 'border-transparent text-slate-300'
          : 'border-transparent text-slate-600 hover:text-slate-900'
      }`}
    >
      {label}
    </button>
  );
}

function ReviewDetailsTab({ form, updateField, formErrors, employeeFormOptions, reviewerFormOptions }) {
  const { t } = useTranslation('hrTime');
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Input
          label={t('reviews.reviewTitle')}
          required
          value={form.title}
          onChange={(e) => updateField('title', e.target.value)}
          error={formErrors.title}
          placeholder={t('reviews.reviewTitlePlaceholder')}
        />
      </div>
      <Select label={t('reviews.reviewType')} required value={form.review_type} onChange={(e) => updateField('review_type', e.target.value)} options={TYPE_OPTIONS} error={formErrors.review_type} />
      <Input
        label={t('reviews.dueDate')}
        required
        type="date"
        value={form.due_date}
        onChange={(e) => updateField('due_date', e.target.value)}
        error={formErrors.due_date}
      />
      <Select label={t('status.employee')} required value={form.employee_id} onChange={(e) => updateField('employee_id', e.target.value)} options={employeeFormOptions} error={formErrors.employee_id} searchable />
      <Select label={t('reviews.reviewer')} required value={form.reviewer_id} onChange={(e) => updateField('reviewer_id', e.target.value)} options={reviewerFormOptions} error={formErrors.reviewer_id} searchable />
      <Input label={t('reviews.periodStart')} type="date" value={form.period_start} onChange={(e) => updateField('period_start', e.target.value)} />
      <Input label={t('reviews.periodEnd')} type="date" value={form.period_end} onChange={(e) => updateField('period_end', e.target.value)} error={formErrors.period_end} />
      <Textarea
        className="md:col-span-2"
        label={t('goals.description')}
        value={form.description}
        onChange={(e) => updateField('description', e.target.value)}
        rows={3}
        placeholder={t('reviews.descriptionPlaceholder')}
      />
    </div>
  );
}

function CriteriaTab({ form, updateCriterion }) {
  const { t } = useTranslation('hrTime');
  const overall = computeOverall(form.criteria_ratings);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-primary-100 bg-primary-50 px-4 py-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="font-medium text-primary-800">{t('reviews.overallScore')}</span>
          {overall ? (
            <StarRating value={overall} readOnly showValue size={18} />
          ) : (
            <span className="text-xs text-primary-700">{t('reviews.rateCriteriaNote')}</span>
          )}
        </div>
      </div>
      <div className="space-y-3">
        {CRITERIA.map((c) => {
          const data = form.criteria_ratings?.[c.key] || { rating: 0, comment: '' };
          return (
            <div key={c.key} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-medium text-slate-900">{t(c.labelKey)}</h4>
                <StarRating value={data.rating} onChange={(rating) => updateCriterion(c.key, { rating })} />
              </div>
              <Textarea
                value={data.comment || ''}
                onChange={(e) => updateCriterion(c.key, { comment: e.target.value })}
                rows={2}
                className="mt-2"
                placeholder={t('reviews.criterionCommentsPlaceholder')}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChipMultiSelect({ label, value = [], catalog = [], onChange, placeholder }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const ph = placeholder ?? t('reviews.addCustomTag');
  const [custom, setCustom] = useState('');
  const toggle = (item) => onChange(value.includes(item) ? value.filter((v) => v !== item) : [...value, item]);
  const addCustom = () => {
    const v = custom.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setCustom('');
  };
  const customSelected = value.filter((v) => !catalog.includes(v));
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-900">{label}</label>
      <div className="flex flex-wrap gap-1.5">
        {catalog.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => toggle(item)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${value.includes(item) ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
          >
            {item}
          </button>
        ))}
        {customSelected.map((item) => (
          <span key={item} className="inline-flex items-center gap-1 rounded-full bg-primary-600 px-2.5 py-1 text-xs font-medium text-white">
            {item}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== item))} className="opacity-70 hover:opacity-100">×</button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
          placeholder={ph}
          className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        <button type="button" onClick={addCustom} className="whitespace-nowrap text-sm font-medium text-primary-600 hover:underline">{tc('actions.add')}</button>
      </div>
    </div>
  );
}

function PerformanceTab({ form, updateField }) {
  const { t } = useTranslation('hrTime');
  const ratingLabel = starsToRating(form.goal_achievement_score);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <label className="mb-1.5 block text-sm font-medium text-slate-900">{t('reviews.goalAchievement')}</label>
          <div className="flex items-center gap-3">
            <StarRating value={form.goal_achievement_score} onChange={(n) => updateField('goal_achievement_score', n)} />
            {form.goal_achievement_score ? <Badge color="blue">{ratingLabel}</Badge> : <span className="text-xs text-slate-400">{t('reviews.notRated')}</span>}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <label className="mb-1.5 block text-sm font-medium text-slate-900">{t('reviews.behaviourRating')}</label>
          <div className="flex flex-wrap gap-1.5">
            {REVIEW_BEHAVIOR_OPTIONS.map((b) => {
              const active = form.behavior_rating === b.value;
              const style = active ? { background: b.bg, color: b.text } : { background: '#F1F5F9', color: '#475569' };
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => updateField('behavior_rating', active ? '' : b.value)}
                  style={style}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${active ? '' : 'hover:opacity-80'}`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <ChipMultiSelect label={t('reviews.softSkills')} value={form.soft_skills} catalog={REVIEW_SOFT_SKILLS_CATALOG} onChange={(v) => updateField('soft_skills', v)} />
      <ChipMultiSelect label={t('reviews.keyStrengths')} value={form.key_strengths} catalog={REVIEW_KEY_STRENGTHS_CATALOG} onChange={(v) => updateField('key_strengths', v)} />
      <ChipMultiSelect label={t('reviews.areasImprovement')} value={form.areas_of_improvement} catalog={REVIEW_IMPROVEMENT_CATALOG} onChange={(v) => updateField('areas_of_improvement', v)} />

      <Textarea label={t('reviews.managerFeedback')} value={form.manager_feedback} onChange={(e) => updateField('manager_feedback', e.target.value)} rows={3} placeholder={t('reviews.managerFeedbackPlaceholder')} />
      <Textarea label={t('reviews.nextSteps')} value={form.next_steps} onChange={(e) => updateField('next_steps', e.target.value)} rows={2} placeholder={t('reviews.nextStepsPlaceholder')} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Select label={t('reviews.promotionReadiness')} value={form.promotion_readiness} onChange={(e) => updateField('promotion_readiness', e.target.value)} options={REVIEW_PROMOTION_OPTIONS} />
        <Input label={t('reviews.salaryAdjustment')} value={form.salary_adjustment} onChange={(e) => updateField('salary_adjustment', e.target.value)} placeholder={t('reviews.salaryPlaceholder')} />
        <Input label={t('reviews.incrementAmount')} type="number" min={0} step="0.01" value={form.increment_amount} onChange={(e) => updateField('increment_amount', e.target.value)} placeholder="0.00" />
      </div>
    </div>
  );
}

function LinkedGoalsTab({ employeeGoals, loading, selectedIds, onToggle }) {
  const { t } = useTranslation('hrTime');
  if (loading) return <LoadingState message={t('reviews.loadingGoals')} className="py-8" spinnerClassName="h-8 w-8" />;
  if (employeeGoals.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        {t('reviews.noGoalsForEmployee')}
      </div>
    );
  }
  return (
    <div>
      <p className="mb-3 text-xs text-slate-500">{t('reviews.selectGoalsNote')}</p>
      <div className="space-y-2">
        {employeeGoals.map((g) => {
          const checked = selectedIds.includes(g.id);
          return (
            <label
              key={g.id}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${
                checked ? 'border-primary-300 bg-primary-50' : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <Checkbox
                checked={checked}
                onChange={() => onToggle(g.id)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-900">{g.title}</span>
                  <Badge color="gray">{g.status}</Badge>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                  <span>{g.type}</span>
                  <span>·</span>
                  <span>{t('reviews.percentComplete', { progress: g.progress || 0 })}</span>
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
