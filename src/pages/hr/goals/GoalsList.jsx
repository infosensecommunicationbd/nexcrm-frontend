import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Modal, Badge, LoadingState, Textarea, Checkbox } from '../../../components';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../../components/custom-fields/useSystemFieldConfig';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import UserAvatar from '../../../components/ui/UserAvatar';
import goalService from '../../../services/goalService';
import hrService from '../../../services/hrService';
import projectService from '../../../services/projectService';
import taskService from '../../../services/taskService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import {
  GOAL_STATUS_OPTIONS,
  GOAL_STATUS_BADGE_COLOR,
  GOAL_KEY_RESULT_STATUS_OPTIONS,
  GOAL_TYPE_OPTIONS,
  GOAL_PRIORITY_OPTIONS,
  GOAL_PRIORITY_BADGE_COLOR,
  GOAL_CATEGORY_OPTIONS,
  GOAL_APPROVAL_OPTIONS,
  GOAL_METRIC_TYPE_OPTIONS,
  GOAL_VISIBILITY_OPTIONS,
  GOAL_REMINDER_OPTIONS,
  GOAL_REVIEW_ACHIEVED_OPTIONS,
  GOAL_REVIEW_ACHIEVED_BADGE_COLOR,
} from '../../../constants/crmOptions';
import { starsToRating } from '../../../utils/reviewRating';
import useBulkRecordActions from '../../../hooks/useBulkRecordActions';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';

const BOARD_COLUMNS = [
  { status: 'Not Started' },
  { status: 'In Progress' },
  { status: 'On Track' },
  { status: 'At Risk' },
  { status: 'On Hold' },
  { status: 'Completed' },
  { status: 'Not met' },
  { status: 'Cancelled' },
  { status: 'Failed' },
];

const METRIC_LABEL_KEYS = {
  percentage: 'goals.manualPercent',
  checklist: 'goals.checklist',
  yes_no: 'goals.yesNo',
  key_results: 'goals.keyResults',
  linked: 'goals.linkedWork',
};

function fiscalYearOptions() {
  const current = new Date().getFullYear();
  return [
    { value: '', label: i18n.t('hrTime:goals.allYears') },
    { value: String(current), label: i18n.t('hrTime:goals.fy', { year: current }) },
    { value: String(current - 1), label: i18n.t('hrTime:goals.fy', { year: current - 1 }) },
    { value: String(current - 2), label: i18n.t('hrTime:goals.fy', { year: current - 2 }) },
  ];
}

const archiveOptions = () => [
  { value: 'active', label: i18n.t('hrTime:status.active') },
  { value: 'archived', label: i18n.t('hrTime:status.archived') },
  { value: 'all', label: i18n.t('hrTime:status.all') },
];

// Goal status/type/priority/category enums + badge colors are centralized in
// constants/crmOptions.js (GOAL_*). Aliased locally for readability below.
const CATEGORY_OPTIONS = GOAL_CATEGORY_OPTIONS;
const TYPE_OPTIONS = GOAL_TYPE_OPTIONS;
const PRIORITY_OPTIONS = GOAL_PRIORITY_OPTIONS;
const STATUS_OPTIONS = GOAL_STATUS_OPTIONS;
const KR_STATUS_OPTIONS = GOAL_KEY_RESULT_STATUS_OPTIONS;
const STATUS_COLORS = GOAL_STATUS_BADGE_COLOR;
const PRIORITY_COLORS = GOAL_PRIORITY_BADGE_COLOR;

const initialForm = {
  title: '',
  description: '',
  category: 'Performance',
  type: 'Monthly',
  priority: 'Medium',
  metric_type: 'percentage',
  start_date: '',
  due_date: '',
  employee_id: '',
  manager_id: '',
  weight: 100,
  visibility: 'Private',
  incentive_amount: '',
  reminder_frequency: '',
  reminder_date: '',
  progress: 0,
  // linkage (metric_type = 'linked')
  project_id: '',
  milestone_id: '',
  linked_task_ids: [],
  // inline checklist (metric_type = 'checklist', create only)
  milestones: [],
  // department fan-out (create only)
  assign_to_department: '',
  custom_fields: {},
};

export default function GoalsList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const goalStatusLabel = (v) => t(({ 'Not Started': 'status.notStarted', 'In Progress': 'status.inProgress', 'On Track': 'goals.onTrack', 'At Risk': 'goals.atRisk', 'On Hold': 'status.onHold', Completed: 'status.completed', 'Not met': 'goals.notMet', Cancelled: 'status.cancelled', Failed: 'status.failed' })[v] || v);
  // Lookups
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectMilestones, setProjectMilestones] = useState([]);
  const [projectTasks, setProjectTasks] = useState([]);
  const [assignMode, setAssignMode] = useState('employee'); // 'employee' | 'department'

  // Not-met modal
  const [notMetTarget, setNotMetTarget] = useState(null);
  const [notMetReason, setNotMetReason] = useState('');
  const [notMetAlt, setNotMetAlt] = useState('');
  const [notMetSaving, setNotMetSaving] = useState(false);

  // CSV import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState([]);

  // Filters / search
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({
    employee_id: '', department_id: '', type: '', status: '', priority: '', approval_status: '', due_window: '',
  });
  const [fiscalYear, setFiscalYear] = useState('');
  const [archiveState, setArchiveState] = useState('active'); // 'active' | 'archived' | 'all'

  // Sorting (server doesn't sort goals; kept for RecordsView wiring)
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  // Data
  const [goals, setGoals] = useState([]);
  const [summary, setSummary] = useState({ total: 0, on_track: 0, at_risk: 0, completed: 0, avg_progress: 0 });
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal — tabs
  const [showModal, setShowModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [editing, setEditing] = useState(null); // current goal being edited (null = new)
  const [activeTab, setActiveTab] = useState('details');
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Admin-controlled Required/Visible toggles for built-in goal fields
  // (Settings → Custom Fields). Essential keys always render + stay required.
  const sys = useSystemFieldConfig('goal', ['title', 'type', 'priority', 'start_date', 'due_date']);

  // Sub-resources for editing modal
  const [keyResults, setKeyResults] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [comments, setComments] = useState([]);
  const [subLoading, setSubLoading] = useState(false);

  // Delete modal
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const buildListParams = useCallback(() => {
    const params = {};
    if (search) params.search = search;
    const { employee_id, department_id, type, status, priority, approval_status, due_window } = filterValues;
    if (employee_id) params.employee_id = employee_id;
    if (department_id) params.department_id = department_id;
    if (type) params.type = type;
    if (status) params.status = status;
    if (priority) params.priority = priority;
    if (approval_status) params.approval_status = approval_status;
    if (fiscalYear) params.fiscal_year = fiscalYear;
    if (archiveState && archiveState !== 'all') params.archive_state = archiveState;
    if (due_window) params.due_window = due_window;
    return params;
  }, [search, filterValues, fiscalYear, archiveState]);

  const fetchGoals = useCallback(async (page = 1, perPage = pagination.per_page) => {
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, ...buildListParams() };
      const res = await goalService.list(params);
      setGoals(res.data?.items || []);
      if (res.data?.summary) setSummary(res.data.summary);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'goals' }));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildListParams]);

  useEffect(() => {
    // Employee/project pickers page through the full lists (the API caps per_page at 100).
    fetchAllPages(hrService.getEmployees).then(setEmployees).catch((e) => { console.error('Failed to load employees', e); });
    hrService.getDepartments({ per_page: 100 }).then((r) => setDepartments(r.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
    fetchAllPages(projectService.getAll).then(setProjects).catch((e) => { console.error('Failed to load projects', e); });
  }, []);

  // When a project is chosen for a linked goal, load its milestones + tasks so
  // HR can attach the goal to a milestone or specific tasks.
  useEffect(() => {
    if (form.metric_type !== 'linked' || !form.project_id) {
      setProjectMilestones([]);
      setProjectTasks([]);
      return;
    }
    let cancelled = false;
    projectService.getMilestones(form.project_id)
      .then((r) => { if (!cancelled) setProjectMilestones(r.data?.items || r.data || []); })
      .catch(() => { if (!cancelled) setProjectMilestones([]); });
    fetchAllPages(taskService.getAll, { project_id: form.project_id })
      .then((items) => {
        if (cancelled) return;
        setProjectTasks(items.filter((t) => String(t.project_id) === String(form.project_id)));
      })
      .catch(() => { if (!cancelled) setProjectTasks([]); });
    return () => { cancelled = true; };
  }, [form.metric_type, form.project_id]);

  useEffect(() => {
    const t = setTimeout(() => fetchGoals(1), 250);
    return () => clearTimeout(t);
  }, [fetchGoals]);

  const employeeOptions = useMemo(
    () => [{ value: '', label: t('goals.allEmployees') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const employeeFormOptions = useMemo(
    () => [{ value: '', label: t('goals.selectEmployee') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const managerFormOptions = useMemo(
    () => [{ value: '', label: t('goals.noManager') }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  const departmentOptions = useMemo(() => buildNamedOptions(departments, 'All Departments'), [departments]);
  const departmentFormOptions = useMemo(
    () => [{ value: '', label: t('goals.selectDepartment') }, ...departments.map((d) => ({ value: d.id, label: d.name }))],
    [departments]
  );
  const projectFormOptions = useMemo(
    () => [{ value: '', label: t('goals.selectProject') }, ...projects.map((p) => ({ value: p.id, label: p.name }))],
    [projects]
  );
  const milestoneFormOptions = useMemo(
    () => [{ value: '', label: t('goals.wholeProject') }, ...projectMilestones.map((m) => ({ value: m.id, label: m.name }))],
    [projectMilestones]
  );

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setAssignMode('employee');
    setFormErrors({});
    setKeyResults([]);
    setAssessments([]);
    setComments([]);
    setActiveTab('details');
    setShowModal(true);
  };

  // Deep link from an employee's Goals tab: ?employee_id= seeds the Employee
  // filter once on mount, then the param is stripped so clearing the filter sticks.
  useEffect(() => {
    const employeeId = searchParams.get('employee_id');
    if (!employeeId) return;
    setFilterValues((prev) => ({ ...prev, employee_id: employeeId }));
    const next = new URLSearchParams(searchParams);
    next.delete('employee_id');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep links into this page (Quick Add and notifications). ?action=create opens
  // a blank goal (optionally pre-assigning ?employee_id=); ?goal=ID opens that
  // goal's detail modal. Flags are stripped after handling so refresh/back won't reopen.
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openCreate();
      const seedEmployee = searchParams.get('employee_id');
      if (seedEmployee) {
        setForm((f) => ({ ...f, employee_id: seedEmployee }));
        setAssignMode('employee');
      }
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      next.delete('employee_id');
      setSearchParams(next, { replace: true });
      return;
    }
    const goalId = searchParams.get('goal');
    if (goalId) {
      (async () => {
        try {
          const res = await goalService.get(goalId);
          const goal = res?.data || res;
          if (goal?.id) openEdit(goal);
        } catch (e) {
          toast.error(getErrorMessage(e, { action: 'load', entity: 'the goal' }));
        } finally {
          const next = new URLSearchParams(searchParams);
          next.delete('goal');
          setSearchParams(next, { replace: true });
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEdit = async (goal) => {
    setEditing(goal);
    setAssignMode('employee');
    setForm({
      ...initialForm,
      title: goal.title || '',
      description: goal.description || '',
      category: goal.category || 'Performance',
      type: goal.type || 'Monthly',
      priority: goal.priority || 'Medium',
      metric_type: goal.metric_type || 'percentage',
      start_date: goal.start_date || '',
      due_date: goal.due_date || '',
      employee_id: goal.employee_id || '',
      manager_id: goal.manager_id || '',
      weight: goal.weight ?? 100,
      visibility: goal.visibility || 'Private',
      incentive_amount: goal.incentive_amount ?? '',
      reminder_frequency: goal.reminder_frequency || '',
      reminder_date: goal.reminder_date || '',
      progress: goal.progress ?? 0,
      project_id: goal.project_id || '',
      milestone_id: goal.milestone_id || '',
      linked_task_ids: goal.linked_task_ids || [],
      milestones: [],
      custom_fields: goal.custom_fields || {},
    });
    setFormErrors({});
    setActiveTab('details');
    setShowModal(true);
    await loadSubResources(goal.id);
  };

  const loadSubResources = async (goalId) => {
    setSubLoading(true);
    try {
      const [kr, as, cm] = await Promise.all([
        goalService.keyResultsList(goalId),
        goalService.assessmentsList(goalId),
        goalService.commentsList(goalId),
      ]);
      setKeyResults(kr.data || []);
      setAssessments(as.data || []);
      setComments(cm.data || []);
    } catch (e) {
      // tabs will show their own empty/loading states
      console.error('Failed to load goal sub-resources', e);
    } finally {
      setSubLoading(false);
    }
  };

  const updateField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (formErrors[key]) setFormErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validateForm = () => {
    const errs = { ...sys.missingRequired(form) };
    if (!form.title.trim()) errs.title = 'Required';
    if (assignMode === 'department') {
      if (!form.assign_to_department) errs.assign_to_department = 'Required';
    } else if (!form.employee_id) {
      errs.employee_id = 'Required';
    }
    if (!form.start_date) errs.start_date = 'Required';
    if (!form.due_date) errs.due_date = 'Required';
    if (form.start_date && form.due_date && form.due_date < form.start_date) {
      errs.due_date = t('goals.dueDateAfterStart');
    }
    // Linked goals need a project so progress can auto-update from work.
    if (form.metric_type === 'linked' && !form.project_id) {
      errs.project_id = t('goals.selectProjectToLink');
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const buildSavePayload = () => {
    const payload = {
      title: form.title,
      description: form.description || null,
      category: form.category || null,
      type: form.type,
      priority: form.priority,
      metric_type: form.metric_type,
      start_date: form.start_date,
      due_date: form.due_date,
      visibility: form.visibility,
      weight: Number(form.weight) || 100,
      custom_fields: form.custom_fields || {},
    };
    if (form.manager_id) payload.manager_id = form.manager_id;
    if (form.incentive_amount !== '' && form.incentive_amount !== null) payload.incentive_amount = Number(form.incentive_amount);
    if (form.reminder_frequency) payload.reminder_frequency = form.reminder_frequency;
    if (form.reminder_frequency === 'Custom' && form.reminder_date) payload.reminder_date = form.reminder_date;

    // Manual progress only matters for percentage / yes_no metrics.
    if (form.metric_type === 'percentage' || form.metric_type === 'yes_no') {
      payload.progress = Number(form.progress) || 0;
    }
    // Linkage
    if (form.metric_type === 'linked') {
      payload.project_id = form.project_id || null;
      payload.milestone_id = form.milestone_id || null;
      payload.linked_task_ids = form.linked_task_ids || [];
    }
    return payload;
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validateForm()) {
      setActiveTab('details');
      return;
    }
    setSaving(true);
    try {
      const payload = buildSavePayload();
      if (editing) {
        payload.employee_id = form.employee_id;
        await goalService.update(editing.id, payload);
        toast.success(t('goals.updatedToast'));
      } else {
        // create — add assignment + checklist milestones
        if (assignMode === 'department') {
          payload.assign_to_department = form.assign_to_department;
        } else {
          payload.employee_id = form.employee_id;
        }
        if (form.metric_type === 'checklist' && form.milestones.length) {
          payload.milestones = form.milestones.filter((m) => m.label?.trim()).map((m) => ({ label: m.label, description: m.description?.trim() ? m.description.trim() : null, done: !!m.done }));
        }
        await goalService.create(payload);
        toast.success(assignMode === 'department' ? t('goals.departmentGoals') : t('goals.createdToast'));
      }
      setShowModal(false);
      fetchGoals(pagination.current_page);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (fieldErrors && Object.keys(fieldErrors).length) {
        setFormErrors(fieldErrors);
        setActiveTab('details');
      } else {
        toast.error(getErrorMessage(err, { action: 'save', entity: 'goal' }));
      }
    } finally {
      setSaving(false);
    }
  };

  const deleteGoal = async (g) => {
    if (!g || deleting) return;
    const ok = await confirm({
      title: t('goals.deleteTitle'),
      message: t('goals.deleteMessage', { name: g.title }),
      confirmLabel: tc('actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await goalService.remove(g.id);
      toast.success(t('goals.deletedToast'));
      fetchGoals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'goal' }));
    } finally {
      setDeleting(false);
    }
  };

  const handleArchive = async (goal) => {
    const archiving = !goal.is_archived;
    const ok = await confirm(archiving ? {
      title: t('goals.archiveTitle'),
      message: t('goals.archiveMessage', { name: goal.title }),
      confirmLabel: t('goals.archive'),
      variant: 'danger',
      requireText: false,
    } : {
      title: t('goals.restoreTitle'),
      message: t('goals.restoreMessage', { name: goal.title }),
      confirmLabel: t('goals.restore'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      if (archiving) {
        await goalService.archive(goal.id);
      } else {
        await goalService.restore(goal.id);
      }
      toast.success(archiving ? t('goals.archived') : t('goals.restored'));
      fetchGoals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal' }));
    }
  };

  const handleNotMet = async () => {
    if (!notMetTarget || notMetSaving) return;
    if (!notMetReason.trim()) return;
    setNotMetSaving(true);
    try {
      await goalService.update(notMetTarget.id, {
        status: 'Not met',
        not_met_explanation: { reason: notMetReason.trim(), alternatives: notMetAlt.trim() || null },
      });
      toast.success(t('goals.markedNotMet'));
      setNotMetTarget(null);
      setNotMetReason('');
      setNotMetAlt('');
      fetchGoals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal' }));
    } finally {
      setNotMetSaving(false);
    }
  };

  const handleImport = async () => {
    if (!importFile || importing) return;
    setImporting(true);
    setImportErrors([]);
    try {
      const res = await goalService.import(importFile);
      toast.success(res?.message || t('goals.imported'));
      setImportOpen(false);
      setImportFile(null);
      fetchGoals(1);
    } catch (err) {
      const rows = err?.data?.errors?.rows;
      if (Array.isArray(rows)) setImportErrors(rows);
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goals', fallback: t('goals.importFailed') }));
    } finally {
      setImporting(false);
    }
  };

  const handleApprove = async (goal) => {
    const ok = await confirm({
      title: t('goals.acceptTitle'),
      message: t('goals.acceptMessage', { name: goal.title }),
      confirmLabel: t('goals.accept'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      await goalService.approve(goal.id);
      toast.success(t('goals.accepted'));
      fetchGoals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal', fallback: t('goals.failedAccept') }));
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || rejecting) return;
    setRejecting(true);
    try {
      await goalService.reject(rejectTarget.id, rejectReason || null);
      toast.success(t('goals.rejected'));
      setRejectTarget(null);
      setRejectReason('');
      fetchGoals(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal', fallback: t('goals.failedReject') }));
    } finally {
      setRejecting(false);
    }
  };

  const handleExport = async () => {
    const header = [t('goals.title2'), t('goals.employeeLabel'), t('goals.type'), t('goals.metric'), t('goals.project'), t('goals.priority'), t('goals.progress'), t('goals.statusLabel'), t('goals.approval'), t('goals.startDateLabel'), t('goals.dueDateLabel'), t('goals.incentive')];
    const escape = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    try {
      // Full filtered dataset — not just the current page.
      const all = await fetchAllPages(goalService.list, buildListParams());
      const rows = all.map((g) => [
        g.title,
        g.employee?.name || '',
        g.type,
        METRIC_LABEL_KEYS[g.metric_type] ? t(METRIC_LABEL_KEYS[g.metric_type]) : (g.metric_type || ''),
        g.project?.name || '',
        g.priority,
        `${g.progress || 0}%`,
        goalStatusLabel(g.status),
        g.approval_status || '',
        g.start_date || '',
        g.due_date || '',
        g.incentive_amount ?? '',
      ]);
      const csv = [header, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `goals-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t('goals.exported', { count: all.length }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'export', entity: 'goals' }));
    }
  };

  // Board drag: persist the new status. "Not met" needs a reason — open the modal instead.
  const handleBoardMove = async (goal, toStatus) => {
    if (!goal?.id || !toStatus || goal.status === toStatus) return;
    if (toStatus === 'Not met') {
      setNotMetTarget(goal);
      setNotMetReason('');
      setNotMetAlt('');
      fetchGoals(pagination.current_page);
      return;
    }
    const prev = goal.status;
    setGoals((list) => list.map((g) => (g.id === goal.id ? { ...g, status: toStatus } : g)));
    try {
      await goalService.update(goal.id, { status: toStatus });
      toast.success(t('goals.movedTo', { status: goalStatusLabel(toStatus) }));
      fetchGoals(pagination.current_page);
    } catch (err) {
      setGoals((list) => list.map((g) => (g.id === goal.id ? { ...g, status: prev } : g)));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'goal' }));
    }
  };

  const isOverdue = (goal) => {
    if (goal.status === 'Completed' || goal.status === 'Cancelled' || goal.status === 'Failed') return false;
    if (!goal.due_date) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(goal.due_date) < today;
  };

  /* ---------------------------- RecordsView config ------------------------ */

  const columns = [
    {
      key: 'title',
      label: t('goals.goalLabel'),
      sortable: false,
      render: (v, g) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-900">{v}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            {g.category ? (
              <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">{g.category}</span>
            ) : null}
            {g.metric_type === 'linked' && g.project?.name ? (
              <span className="inline-flex max-w-[10rem] truncate rounded bg-primary-50 px-1.5 py-0.5 text-[10px] font-medium text-primary-700" title={g.project.name}>
                {g.project.name}
              </span>
            ) : null}
            {g.incentive_amount > 0 ? (
              <span className="inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                {t('goals.incentive')}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    { key: 'employee', label: t('goals.employeeLabel'), sortable: false, render: (_, g) => <div className="flex items-center gap-2"><UserAvatar user={{ name: g.employee?.name, avatar_url: g.employee?.profile_picture }} size={28} className="flex-shrink-0" /><div className="text-sm text-slate-700">{g.employee?.name || '—'}</div></div> },
    { key: 'type', label: t('goals.type'), sortable: false, render: (v) => <Badge color="gray">{v}</Badge> },
    {
      key: 'metric_type',
      label: t('goals.metric'),
      sortable: false,
      render: (v) => <span className="text-xs text-slate-600">{METRIC_LABEL_KEYS[v] ? t(METRIC_LABEL_KEYS[v]) : (v || '—')}</span>,
    },
    { key: 'priority', label: t('goals.priority'), sortable: false, render: (v) => <Badge color={PRIORITY_COLORS[v] || 'gray'}>{v}</Badge> },
    { key: 'progress', label: t('goals.progress'), sortable: false, render: (_, g) => <ProgressBar value={g.progress || 0} status={g.status} /> },
    { key: 'status', label: t('goals.statusLabel'), sortable: false, render: (v) => <Badge color={STATUS_COLORS[v] || 'gray'}>{goalStatusLabel(v)}</Badge> },
    { key: 'approval_status', label: t('goals.approval'), sortable: false, render: (_, g) => <ApprovalBadge status={g.approval_status} reason={g.rejection_reason} /> },
    { key: 'due_date', label: t('goals.dueDateLabel'), sortable: false, render: (_, g) => <span className={`text-sm ${isOverdue(g) ? 'font-semibold text-red-600' : 'text-slate-700'}`}>{g.due_date || '—'}</span> },
  ];

  const filters = [
    { key: 'employee_id', label: t('goals.employeeLabel'), options: employeeOptions },
    { key: 'department_id', label: t('goals.departmentLabel'), options: departmentOptions },
    { key: 'type', label: t('goals.type'), options: [{ value: '', label: t('goals.allTypes') }, ...TYPE_OPTIONS] },
    { key: 'status', label: t('goals.statusLabel'), options: [{ value: '', label: t('goals.allStatuses') }, ...STATUS_OPTIONS] },
    { key: 'priority', label: t('goals.priority'), options: [{ value: '', label: t('goals.allPriorities') }, ...PRIORITY_OPTIONS] },
    { key: 'approval_status', label: t('goals.approval'), options: [{ value: '', label: t('goals.anyApproval') }, ...GOAL_APPROVAL_OPTIONS] },
    { key: 'due_window', label: t('goals.due'), options: [
      { value: '', label: t('goals.anyDue') },
      { value: 'overdue', label: t('status.overdue') },
      { value: 'due_this_week', label: t('goals.dueThisWeek') },
      { value: 'mine', label: t('goals.myGoals') },
    ] },
  ];

  const actions = [
    { label: tc('actions.edit'), onClick: (g) => openEdit(g) },
    { label: t('goals.accept'), onClick: (g) => handleApprove(g), hidden: (g) => ['Accepted', 'Approved'].includes(g.approval_status) },
    { label: t('goals.reject'), onClick: (g) => { setRejectTarget(g); setRejectReason(''); }, hidden: (g) => g.approval_status === 'Rejected' },
    { label: t('goals.markNotMet'), onClick: (g) => { setNotMetTarget(g); setNotMetReason(''); setNotMetAlt(''); }, hidden: (g) => ['Completed', 'Not met', 'Cancelled', 'Failed'].includes(g.status) },
    { label: t('goals.archive'), onClick: (g) => handleArchive(g), hidden: (g) => g.is_archived },
    { label: t('goals.restoreFromArchive'), onClick: (g) => handleArchive(g), hidden: (g) => !g.is_archived },
    { label: tc('actions.delete'), variant: 'danger', onClick: (g) => deleteGoal(g) },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchGoals(pagination.current_page),
    remove: (id) => goalService.remove(id),
    entityLabel: 'goals',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  const menuActions = [
    { label: t('goals.importGoals'), onClick: () => { setImportFile(null); setImportErrors([]); setImportOpen(true); } },
    { label: t('goals.archivedGoals'), onClick: () => setArchiveState('archived') },
  ];

  const metrics = [
    { label: t('goals.totalGoals'), value: summary.total },
    { label: t('goals.onTrack'), value: summary.on_track },
    { label: t('goals.atRisk'), value: summary.at_risk },
    { label: t('status.completed'), value: summary.completed },
    { label: t('goals.notMet'), value: summary.not_met ?? 0 },
    { label: t('goals.overallProgress'), value: `${summary.avg_progress}%` },
  ];

  const boardConfig = {
    stages: BOARD_COLUMNS.map((c) => ({ value: c.status, label: goalStatusLabel(c.status) })),
    stageKey: 'status',
    cardTitle: (g) => g.title,
    cardSubtitle: (g) => {
      const bits = [g.employee?.name, g.project?.name].filter(Boolean);
      return bits.join(' · ') || '';
    },
    badgeColors: STATUS_COLORS,
  };

  const reportConfig = {
    stages: BOARD_COLUMNS.map((c) => ({ value: c.status, label: goalStatusLabel(c.status) })),
    stageKey: 'status',
    stageColors: {},
  };

  const calendarConfig = {
    dateKey: 'due_date',
    titleKey: (g) => g.title,
  };

  const availableFields = [
    { key: 'title', label: t('goals.goalLabel') },
    { key: 'employee', label: t('goals.employeeLabel') },
    { key: 'type', label: t('goals.type') },
    { key: 'metric_type', label: t('goals.metric') },
    { key: 'priority', label: t('goals.priority') },
    { key: 'status', label: t('goals.statusLabel') },
    { key: 'approval_status', label: t('goals.approval') },
    { key: 'category', label: t('goals.category') },
    { key: 'due_date', label: t('goals.dueDateLabel') },
  ];

  const trailing = (
    <>
      <Select
        value={fiscalYear}
        onChange={(e) => setFiscalYear(e.target.value)}
        options={fiscalYearOptions()}
        className="w-32"
      />
      <Select
        value={archiveState}
        onChange={(e) => setArchiveState(e.target.value)}
        options={archiveOptions()}
        className="w-28"
      />
    </>
  );

  /* ------------------------------- Render --------------------------------- */

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('goals.title')}
        storageKey="hr-goals"
        primaryAction={{ label: t('goals.addGoal'), onClick: openCreate }}
        menuActions={menuActions}
        columns={columns}
        data={goals}
        loading={loading}
        error={error}
        onRetry={() => fetchGoals(1)}
        emptyMessage={t('goals.empty')}
        pagination={pagination}
        onPageChange={(p) => fetchGoals(p, pagination.per_page)}
        onPerPageChange={(pp) => fetchGoals(1, pp)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('goals.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={availableFields}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(g) => openEdit(g)}
        onExport={handleExport}
        metrics={metrics}
        boardConfig={boardConfig}
        onMoveCard={handleBoardMove}
        reportConfig={reportConfig}
        calendarConfig={calendarConfig}
        quickFiltersTrailingContent={trailing}
      />

      {/* Create / Edit modal */}
      <Modal
        isOpen={showModal}
        onClose={() => (saving ? null : setShowModal(false))}
        title={editing ? t('goals.editGoal') : t('goals.addNewGoal')}
        size="xl"
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>{tc('actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('goals.saving') : (editing ? t('shared.saveChanges') : t('goals.addGoal'))}</Button>
          </>
        }
      >
        <div className="-mx-6 -mt-4 mb-4 flex items-center gap-1 overflow-x-auto border-b border-slate-200 px-6">
          <TabButton label={t('goals.goalDetails')} active={activeTab === 'details'} onClick={() => setActiveTab('details')} />
          {form.metric_type === 'key_results' ? (
            <TabButton label={t('goals.keyResults')} active={activeTab === 'kr'} onClick={() => setActiveTab('kr')} disabled={!editing} hint={!editing ? t('goals.saveFirstKeyResults') : null} />
          ) : null}
          {form.metric_type === 'checklist' ? (
            <TabButton label={t('goals.checklist')} active={activeTab === 'checklist'} onClick={() => setActiveTab('checklist')} disabled={!editing} hint={!editing ? t('goals.saveFirstChecklist') : null} />
          ) : null}
          {form.metric_type === 'linked' ? (
            <TabButton label={t('goals.linkedWork')} active={activeTab === 'linked'} onClick={() => setActiveTab('linked')} disabled={!editing} hint={!editing ? t('goals.saveFirstLinkedWork') : null} />
          ) : null}
          <TabButton label={t('goals.assessment')} active={activeTab === 'assessment'} onClick={() => setActiveTab('assessment')} disabled={!editing} hint={!editing ? t('goals.saveFirstAssess') : null} />
          <TabButton label={t('goals.goalReview')} active={activeTab === 'goalreview'} onClick={() => setActiveTab('goalreview')} disabled={!editing} hint={!editing ? t('goals.saveFirstReview') : null} />
          <TabButton label={t('goals.comments')} active={activeTab === 'comments'} onClick={() => setActiveTab('comments')} disabled={!editing} hint={!editing ? t('goals.saveFirstComment') : null} />
          <TabButton label={t('goals.history')} active={activeTab === 'history'} onClick={() => setActiveTab('history')} disabled={!editing} hint={!editing ? t('goals.saveFirstHistory') : null} />
        </div>

        {!editing ? (
          <div className="mb-4 rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-xs text-primary-700">
            {t('goals.fillDetailsNote')}
          </div>
        ) : null}

        {activeTab === 'details' ? (
          <DetailsTab
            form={form}
            setForm={setForm}
            updateField={updateField}
            formErrors={formErrors}
            sys={sys}
            editing={!!editing}
            assignMode={assignMode}
            setAssignMode={setAssignMode}
            employeeFormOptions={employeeFormOptions}
            managerFormOptions={managerFormOptions}
            departmentFormOptions={departmentFormOptions}
            projectFormOptions={projectFormOptions}
            milestoneFormOptions={milestoneFormOptions}
            projectTasks={projectTasks}
          />
        ) : null}

        {activeTab === 'kr' && editing ? (
          <KeyResultsTab
            goalId={editing.id}
            keyResults={keyResults}
            setKeyResults={setKeyResults}
            loading={subLoading}
            onChanged={() => { fetchGoals(pagination.current_page); }}
          />
        ) : null}

        {activeTab === 'checklist' && editing ? (
          <MilestonesTab goalId={editing.id} onChanged={() => fetchGoals(pagination.current_page)} />
        ) : null}

        {activeTab === 'linked' && editing ? (
          <LinkedTab goal={editing} />
        ) : null}

        {activeTab === 'assessment' && editing ? (
          <AssessmentTab
            goalId={editing.id}
            assessments={assessments}
            setAssessments={setAssessments}
            loading={subLoading}
          />
        ) : null}

        {activeTab === 'goalreview' && editing ? (
          <GoalReviewTab goal={editing} />
        ) : null}

        {activeTab === 'comments' && editing ? (
          <CommentsTab
            goalId={editing.id}
            comments={comments}
            setComments={setComments}
            loading={subLoading}
          />
        ) : null}

        {activeTab === 'history' && editing ? (
          <HistoryTab goalId={editing.id} />
        ) : null}
      </Modal>

      <ConfirmDialogEl />

      {/* Reject modal */}
      <Modal
        isOpen={!!rejectTarget}
        onClose={() => (rejecting ? null : setRejectTarget(null))}
        title={t('goals.rejectGoal')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)} disabled={rejecting}>Cancel</Button>
            <Button variant="danger" onClick={handleReject} disabled={rejecting}>
              {rejecting ? t('goals.rejecting') : t('goals.reject')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
{t('goals.rejectReasonIntro', { title: rejectTarget?.title })}
        </p>
        <Textarea
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          rows={3}
          placeholder={t('goals.rejectPlaceholder')}
        />
      </Modal>

      {/* Not-met modal — reason required */}
      <Modal
        isOpen={!!notMetTarget}
        onClose={() => (notMetSaving ? null : setNotMetTarget(null))}
        title={t('goals.markGoalNotMet')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNotMetTarget(null)} disabled={notMetSaving}>Cancel</Button>
            <Button variant="danger" onClick={handleNotMet} disabled={notMetSaving || !notMetReason.trim()}>
              {notMetSaving ? t('goals.saving') : t('goals.markNotMet')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
{t('goals.notMetFinalNote', { title: notMetTarget?.title })}
        </p>
        <Textarea
          label={t('goals.reason')}
          required
          value={notMetReason}
          onChange={(e) => setNotMetReason(e.target.value)}
          rows={3}
          className="mb-3"
          placeholder={t('goals.whyNotMet')}
        />
        <Textarea
          label={t('goals.alternatives')}
          value={notMetAlt}
          onChange={(e) => setNotMetAlt(e.target.value)}
          rows={2}
          placeholder={t('goals.alternativesPlaceholder')}
        />
      </Modal>

      {/* CSV import modal */}
      <Modal
        isOpen={importOpen}
        onClose={() => (importing ? null : setImportOpen(false))}
        title={t('goals.importGoals')}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importing}>Cancel</Button>
            <Button onClick={handleImport} disabled={importing || !importFile}>
              {importing ? t('goals.importing') : tc('actions.import')}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
{t('goals.importInstructions')}
        </p>
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => { setImportFile(e.target.files?.[0] || null); setImportErrors([]); }}
          className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
        />
        {importErrors.length ? (
          <div className="mt-3 max-h-40 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {importErrors.map((e, i) => <div key={i}>{e}</div>)}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

/* ----------------------- Sub-components ----------------------- */

function ProgressBar({ value, status }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  let color = 'bg-primary-500';
  if (status === 'On Track') color = 'bg-emerald-500';
  else if (status === 'At Risk') color = 'bg-amber-500';
  else if (status === 'Completed') color = 'bg-primary-600';
  else if (status === 'On Hold') color = 'bg-amber-400';
  else if (status === 'Failed') color = 'bg-red-400';
  else if (status === 'Not Started' || status === 'Cancelled') color = 'bg-slate-300';
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${v}%` }} />
      </div>
      <span className="text-xs font-medium text-slate-700">{v}%</span>
    </div>
  );
}

function ApprovalBadge({ status, reason }) {
  const { t } = useTranslation('hrTime');
  // 'Approved' is the pre-rename spelling of 'Accepted' (legacy rows).
  if (status === 'Accepted' || status === 'Approved') return <Badge color="green">{t('status.accepted')}</Badge>;
  if (status === 'Rejected') {
    return (
      <span title={reason || ''}>
        <Badge color="red">{t('status.rejected')}</Badge>
      </span>
    );
  }
  return <Badge color="yellow">{t('status.pending')}</Badge>;
}

function TabButton({ label, active, onClick, disabled, hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={disabled ? hint || '' : undefined}
      className={`relative -mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
        active
          ? 'border-primary-600 text-primary-700'
          : disabled
          ? 'border-transparent text-slate-300'
          : 'border-transparent text-slate-600 hover:text-slate-900'
      }`}
    >
      {label}
    </button>
  );
}

function DetailsTab({
  form, setForm, updateField, formErrors, sys, editing, assignMode, setAssignMode,
  employeeFormOptions, managerFormOptions, departmentFormOptions,
  projectFormOptions, milestoneFormOptions, projectTasks,
}) {
  const { t } = useTranslation('hrTime');
  const toggleTask = (taskId) => {
    const id = String(taskId);
    const ids = (form.linked_task_ids || []).map(String);
    updateField(
      'linked_task_ids',
      ids.includes(id) ? ids.filter((x) => x !== id).map((x) => (Number.isNaN(Number(x)) ? x : Number(x))) : [...ids.map((x) => (Number.isNaN(Number(x)) ? x : Number(x))), Number(taskId) || taskId],
    );
  };
  const taskChecked = (taskId) => (form.linked_task_ids || []).map(String).includes(String(taskId));
  const setChecklist = (next) => updateField('milestones', next);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Input
          label={t('goals.goalTitle')}
          required
          value={form.title}
          onChange={(e) => updateField('title', e.target.value)}
          error={formErrors.title}
          placeholder={t('goals.goalTitlePlaceholder')}
        />
      </div>
      {sys.isVisible('description') && (
        <Textarea
          className="md:col-span-2"
          label={t('goals.description')}
          required={sys.isRequired('description')}
          value={form.description}
          onChange={(e) => updateField('description', e.target.value)}
          rows={3}
          error={formErrors.description}
          placeholder={t('goals.goalDescriptionPlaceholder')}
        />
      )}
      {sys.isVisible('category') && (
        <Select label={t('goals.category')} required={sys.isRequired('category')} value={form.category} onChange={(e) => updateField('category', e.target.value)} options={CATEGORY_OPTIONS} error={formErrors.category} searchable creatable />
      )}
      <Select label={t('goals.goalType')} required value={form.type} onChange={(e) => updateField('type', e.target.value)} options={TYPE_OPTIONS} error={formErrors.type} />
      <Select label={t('goals.priority')} required value={form.priority} onChange={(e) => updateField('priority', e.target.value)} options={PRIORITY_OPTIONS} error={formErrors.priority} />
      {sys.isVisible('visibility') && (
        <Select label={t('goals.visibility')} required={sys.isRequired('visibility')} value={form.visibility} onChange={(e) => updateField('visibility', e.target.value)} options={GOAL_VISIBILITY_OPTIONS} error={formErrors.visibility} />
      )}

      {/* Assignment — single employee or whole department (create only) */}
      {!editing ? (
        <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-2 flex items-center gap-4 text-sm">
            <label className="inline-flex items-center gap-1.5">
              <input type="radio" checked={assignMode === 'employee'} onChange={() => setAssignMode('employee')} /> {t('goals.oneEmployee')}
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="radio" checked={assignMode === 'department'} onChange={() => setAssignMode('department')} /> {t('goals.entireDepartment')}
            </label>
          </div>
          {assignMode === 'department' ? (
            <Select label={t('goals.departmentLabel')} required value={form.assign_to_department} onChange={(e) => updateField('assign_to_department', e.target.value)} options={departmentFormOptions} error={formErrors.assign_to_department} searchable />
          ) : (
            sys.isVisible('employee_id') && (
              <Select label={t('goals.assignTo')} required={sys.isRequired('employee_id')} value={form.employee_id} onChange={(e) => updateField('employee_id', e.target.value)} options={employeeFormOptions} error={formErrors.employee_id} searchable />
            )
          )}
        </div>
      ) : (
        sys.isVisible('employee_id') && (
          <Select label={t('goals.assignTo')} required={sys.isRequired('employee_id')} value={form.employee_id} onChange={(e) => updateField('employee_id', e.target.value)} options={employeeFormOptions} error={formErrors.employee_id} searchable />
        )
      )}

      <Input
        label={t('goals.startDateLabel')}
        required
        type="date"
        value={form.start_date}
        onChange={(e) => updateField('start_date', e.target.value)}
        error={formErrors.start_date}
      />
      <Input
        label={t('goals.dueDateLabel')}
        required
        type="date"
        value={form.due_date}
        onChange={(e) => updateField('due_date', e.target.value)}
        error={formErrors.due_date}
      />

      {sys.isVisible('manager_id') && (
        <Select label={t('goals.reportingManager')} required={sys.isRequired('manager_id')} value={form.manager_id} onChange={(e) => updateField('manager_id', e.target.value)} options={managerFormOptions} error={formErrors.manager_id} searchable />
      )}
      {sys.isVisible('weight') && (
        <Input label={t('goals.weight')} required={sys.isRequired('weight')} type="number" min={0} max={100} value={form.weight} onChange={(e) => updateField('weight', e.target.value)} error={formErrors.weight} placeholder="100" />
      )}
      {sys.isVisible('incentive_amount') && (
        <Input label={t('goals.incentiveAmount')} required={sys.isRequired('incentive_amount')} type="number" min={0} step="0.01" value={form.incentive_amount} onChange={(e) => updateField('incentive_amount', e.target.value)} error={formErrors.incentive_amount} placeholder={t('goals.incentiveAmountHint')} />
      )}
      <div className="grid grid-cols-2 gap-2">
        {sys.isVisible('reminder_frequency') && (
          <Select label={t('goals.reminders')} required={sys.isRequired('reminder_frequency')} value={form.reminder_frequency} onChange={(e) => updateField('reminder_frequency', e.target.value)} options={GOAL_REMINDER_OPTIONS} error={formErrors.reminder_frequency} />
        )}
        {form.reminder_frequency === 'Custom' && sys.isVisible('reminder_date') ? (
          <Input
            label={t('goals.onDate')}
            required={sys.isRequired('reminder_date')}
            type="date"
            value={form.reminder_date}
            onChange={(e) => updateField('reminder_date', e.target.value)}
            error={formErrors.reminder_date}
          />
        ) : null}
      </div>

      {/* Measurement — how progress is tracked */}
      <div className="md:col-span-2 rounded-lg border border-slate-200 p-3">
        {sys.isVisible('metric_type') && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-900">
              {t('goals.howMeasured')}{sys.isRequired('metric_type') ? <span className="text-red-500"> *</span> : null}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_METRIC_TYPE_OPTIONS.map((opt) => {
                const val = opt.value ?? opt;
                const label = METRIC_LABEL_KEYS[val] ? t(METRIC_LABEL_KEYS[val]) : (opt.label ?? val);
                const active = form.metric_type === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      updateField('metric_type', val);
                      if (val !== 'linked') {
                        updateField('project_id', '');
                        updateField('milestone_id', '');
                        updateField('linked_task_ids', []);
                      }
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary-600 bg-primary-50 text-primary-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {formErrors.metric_type ? <p className="mt-1 text-sm text-red-600">{formErrors.metric_type}</p> : null}
          </div>
        )}

        {form.metric_type === 'percentage' ? (
          <div className="mt-3">
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('goals.progressLabel', { progress: form.progress || 0 })}</label>
            <input type="range" min={0} max={100} value={form.progress || 0} onChange={(e) => updateField('progress', Number(e.target.value))} className="w-full accent-primary-600" />
          </div>
        ) : null}

        {form.metric_type === 'yes_no' ? (
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={Number(form.progress) >= 100} onChange={(e) => updateField('progress', e.target.checked ? 100 : 0)} />
            {t('goals.markDone')}
          </label>
        ) : null}

        {form.metric_type === 'checklist' ? (
          editing ? (
            <p className="mt-3 text-sm text-slate-500">{t('goals.manageChecklistNote')}</p>
          ) : (
            <ChecklistEditor items={form.milestones} onChange={setChecklist} />
          )
        ) : null}

        {form.metric_type === 'key_results' ? (
          <p className="mt-3 text-sm text-slate-500">{editing ? t('goals.manageKeyResultsHint') : t('goals.saveThenKeyResults')}</p>
        ) : null}

        {form.metric_type === 'linked' ? (
          <div className="mt-3 space-y-3">
            <p className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs leading-relaxed text-slate-600">
{t('goals.linkedNote')}
            </p>
            {sys.isVisible('project_id') && (
              <Select
                label={t('goals.project')}
                required
                value={form.project_id}
                onChange={(e) => { updateField('project_id', e.target.value); updateField('milestone_id', ''); updateField('linked_task_ids', []); }}
                options={projectFormOptions}
                error={formErrors.project_id}
                searchable
              />
            )}
            {form.project_id ? (
              <div>
                <Select
                  label={t('goals.milestoneOptional')}
                  value={form.milestone_id}
                  onChange={(e) => {
                    updateField('milestone_id', e.target.value);
                    // Milestone owns its tasks — clear explicit task pick.
                    if (e.target.value) updateField('linked_task_ids', []);
                  }}
                  options={milestoneFormOptions}
                />
                {form.milestone_id ? (
                  <p className="mt-1 text-xs text-slate-500">{t('goals.milestoneTracksNote')}</p>
                ) : null}
              </div>
            ) : null}
            {form.project_id && !form.milestone_id ? (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-900">{t('goals.specificTasks')}</label>
                <p className="mb-2 text-xs text-slate-500">{t('goals.specificTasksNote')}</p>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 p-2">
                  {projectTasks.length === 0 ? (
                    <p className="px-1 py-2 text-xs text-slate-400">{t('goals.noTasks')}</p>
                  ) : projectTasks.map((task) => (
                    <label key={task.id} className="flex items-center gap-2 px-1 py-1 text-sm text-slate-700">
                      <Checkbox checked={taskChecked(task.id)} onChange={() => toggleTask(task.id)} />
                      <span className="truncate">{task.title}</span>
                      {task.completed || ['completed', 'done', 'closed'].includes(task.status) ? <Badge color="green">{t('goals.done')}</Badge> : null}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="md:col-span-2">
        <DynamicFormFields entityType="goal" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
      </div>
    </div>
  );
}

function ChecklistEditor({ items, onChange }) {
  const { t } = useTranslation('hrTime');
  const update = (i, patch) => onChange(items.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i));
  const add = () => onChange([...items, { label: '', description: '', done: false }]);
  return (
    <div className="mt-3 space-y-2">
      {items.map((m, i) => (
        <div key={i} className="space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              value={m.label}
              onChange={(e) => update(i, { label: e.target.value })}
              placeholder={t('goals.checklistItem', { number: i + 1 })}
              className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            <button type="button" onClick={() => remove(i)} className="text-xs font-medium text-red-600 hover:underline">{t('goals.removeItem')}</button>
          </div>
          <input
            value={m.description || ''}
            onChange={(e) => update(i, { description: e.target.value })}
            placeholder={t('goals.itemDescriptionPlaceholder')}
            className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
        </div>
      ))}
      <button type="button" onClick={add} className="text-sm font-medium text-primary-600 hover:underline">+ Add checklist item</button>
    </div>
  );
}

function KeyResultsTab({ goalId, keyResults, setKeyResults, loading, onChanged }) {
  const { t } = useTranslation('hrTime');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const addBlank = async () => {
    if (keyResults.length >= 10) return;
    setAdding(true);
    try {
      const res = await goalService.keyResultsCreate(goalId, {
        title: t('goals.newKeyResult'),
        target_value: 100,
        current_value: 0,
        unit: '%',
        status: 'Not Started',
      });
      setKeyResults((prev) => [...prev, res.data]);
      onChanged?.();
    } finally {
      setAdding(false);
    }
  };

  const updateKr = async (kr, patch) => {
    setBusyId(kr.id);
    try {
      const res = await goalService.keyResultsUpdate(goalId, kr.id, patch);
      setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? res.data : x)));
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  const removeKr = async (kr) => {
    setBusyId(kr.id);
    try {
      await goalService.keyResultsRemove(goalId, kr.id);
      setKeyResults((prev) => prev.filter((x) => x.id !== kr.id));
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingState message={t('goals.loadingKeyResults')} className="py-8" spinnerClassName="h-8 w-8" />;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{t('goals.keyResults')}</h4>
          <p className="text-xs text-slate-500">{t('goals.keyResultsNote')}</p>
        </div>
        <Button onClick={addBlank} disabled={adding || keyResults.length >= 10}>
          {t('goals.addKeyResult')}
        </Button>
      </div>

      {keyResults.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          {t('goals.noKeyResults')}
        </div>
      ) : (
        <div className="space-y-3">
          {keyResults.map((kr) => (
            <div key={kr.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
                <div className="md:col-span-5">
                  <Input
                    value={kr.title}
                    onChange={(e) => setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? { ...x, title: e.target.value } : x)))}
                    onBlur={() => updateKr(kr, { title: kr.title })}
                    placeholder={t('goals.keyResultsTitle')}
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    value={kr.current_value}
                    onChange={(e) => setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? { ...x, current_value: Number(e.target.value) } : x)))}
                    onBlur={() => updateKr(kr, { current_value: kr.current_value })}
                    placeholder={t('goals.current')}
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    type="number"
                    value={kr.target_value}
                    onChange={(e) => setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? { ...x, target_value: Number(e.target.value) } : x)))}
                    onBlur={() => updateKr(kr, { target_value: kr.target_value })}
                    placeholder={t('goals.target')}
                  />
                </div>
                <div className="md:col-span-1">
                  <Input
                    value={kr.unit || ''}
                    onChange={(e) => setKeyResults((prev) => prev.map((x) => (x.id === kr.id ? { ...x, unit: e.target.value } : x)))}
                    onBlur={() => updateKr(kr, { unit: kr.unit })}
                    placeholder={t('goals.unit')}
                  />
                </div>
                <div className="md:col-span-2">
                  <Select
                    value={kr.status}
                    onChange={(e) => updateKr(kr, { status: e.target.value })}
                    options={KR_STATUS_OPTIONS}
                  />
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{Math.round(((Number(kr.current_value) || 0) / Math.max(1, Number(kr.target_value) || 0)) * 100)}% {t('goals.complete')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeKr(kr)}
                  disabled={busyId === kr.id}
                  className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                >
                  {t('goals.removeItem')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StarRating({ value, onChange, readonly = false }) {
  const { t } = useTranslation('hrTime');
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => !readonly && onChange?.(n)}
          disabled={readonly}
          aria-label={t('goals.stars', { count: n })}
          className={`text-xl ${readonly ? 'cursor-default' : 'cursor-pointer'} ${n <= value ? 'text-amber-400' : 'text-slate-300'}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function AssessmentTab({ goalId, assessments, setAssessments, loading }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const [selfRating, setSelfRating] = useState(0);
  const [selfComments, setSelfComments] = useState('');
  const [mgrRating, setMgrRating] = useState(0);
  const [mgrComments, setMgrComments] = useState('');
  const [submittingType, setSubmittingType] = useState(null);

  const submit = async (type) => {
    const rating = type === 'Self Assessment' ? selfRating : mgrRating;
    const comments = type === 'Self Assessment' ? selfComments : mgrComments;
    if (rating < 1) return;
    setSubmittingType(type);
    try {
      const res = await goalService.assessmentsCreate(goalId, {
        assessment_type: type,
        rating,
        comments,
        assessment_period: new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
      });
      setAssessments((prev) => [res.data, ...prev]);
      if (type === 'Self Assessment') { setSelfRating(0); setSelfComments(''); }
      else { setMgrRating(0); setMgrComments(''); }
    } finally {
      setSubmittingType(null);
    }
  };

  if (loading) return <LoadingState message={t('goals.loadingAssessments')} className="py-8" spinnerClassName="h-8 w-8" />;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.selfAssessment')}</h4>
          <StarRating value={selfRating} onChange={setSelfRating} />
          <Textarea
            value={selfComments}
            onChange={(e) => setSelfComments(e.target.value)}
            rows={3}
            placeholder={t('goals.selfAssessmentPlaceholder')}
            className="mt-3"
          />
          <div className="mt-3 flex justify-end">
            <Button onClick={() => submit('Self Assessment')} disabled={submittingType !== null || selfRating < 1}>
              {submittingType === 'Self Assessment' ? t('goals.submitting') : tc('actions.submit')}
            </Button>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.managerAssessment')}</h4>
          <StarRating value={mgrRating} onChange={setMgrRating} />
          <Textarea
            value={mgrComments}
            onChange={(e) => setMgrComments(e.target.value)}
            rows={3}
            placeholder={t('goals.managerFeedback')}
            className="mt-3"
          />
          <div className="mt-3 flex justify-end">
            <Button onClick={() => submit('Manager Assessment')} disabled={submittingType !== null || mgrRating < 1}>
              {submittingType === 'Manager Assessment' ? t('goals.submitting') : tc('actions.submit')}
            </Button>
          </div>
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.assessmentHistory')}</h4>
        {assessments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.noAssessments')}</p>
        ) : (
          <div className="space-y-2">
            {assessments.map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge color={a.assessment_type === 'Self Assessment' ? 'blue' : 'green'}>{a.assessment_type}</Badge>
                    <span className="text-xs text-slate-500">{a.assessment_period}</span>
                  </div>
                  <StarRating value={a.rating} readonly />
                </div>
                {a.comments ? <p className="mt-2 text-sm text-slate-700">{a.comments}</p> : null}
                <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                  by {a.assessor?.name || 'Unknown'} · {a.submitted_at ? new Date(a.submitted_at).toLocaleString() : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CommentsTab({ goalId, comments, setComments, loading }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);

  const post = async () => {
    if (!text.trim() || posting) return;
    setPosting(true);
    try {
      const res = await goalService.commentsCreate(goalId, text.trim());
      setComments((prev) => [...prev, res.data]);
      setText('');
    } finally {
      setPosting(false);
    }
  };

  if (loading) return <LoadingState message={t('goals.loadingComments')} className="py-8" spinnerClassName="h-8 w-8" />;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {comments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.noComments')}</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
              <UserAvatar user={{ name: c.author?.name, avatar_url: c.author?.avatar_url }} size={32} className="flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-900">{c.author?.name || 'Unknown'}</span>
                  <span className="text-xs text-slate-400">{c.created_at ? new Date(c.created_at).toLocaleString() : ''}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{c.comment}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <div className="flex items-start gap-2">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder={t('goals.addComment')}
          className="flex-1"
        />
        <Button onClick={post} disabled={posting || !text.trim()}>
          {posting ? t('goals.posting') : t('goals.post')}
        </Button>
      </div>
    </div>
  );
}

function MilestonesTab({ goalId, onChanged }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newLabel, setNewLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [busy, setBusy] = useState(false);
  // Which item's description editor is expanded, plus its draft text.
  const [expandedId, setExpandedId] = useState(null);
  const [descDraft, setDescDraft] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await goalService.milestonesList(goalId); setItems(r.data || []); }
    finally { setLoading(false); }
  }, [goalId]);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!newLabel.trim() || busy) return;
    setBusy(true);
    try {
      await goalService.milestonesCreate(goalId, {
        label: newLabel.trim(),
        description: newDescription.trim() ? newDescription.trim() : null,
      });
      setNewLabel(''); setNewDescription(''); await load(); onChanged?.();
    }
    finally { setBusy(false); }
  };
  const toggleDescription = (m) => {
    if (expandedId === m.id) { setExpandedId(null); return; }
    setExpandedId(m.id);
    setDescDraft(m.description || '');
  };
  const saveDescription = async (m) => {
    setBusy(true);
    try {
      await goalService.milestonesUpdate(goalId, m.id, { description: descDraft.trim() ? descDraft.trim() : null });
      setExpandedId(null); await load(); onChanged?.();
    }
    finally { setBusy(false); }
  };
  const toggle = async (m) => {
    setBusy(true);
    try { await goalService.milestonesUpdate(goalId, m.id, { done: !m.done }); await load(); onChanged?.(); }
    finally { setBusy(false); }
  };
  const remove = async (m) => {
    setBusy(true);
    try { await goalService.milestonesRemove(goalId, m.id); await load(); onChanged?.(); }
    finally { setBusy(false); }
  };
  const step = async (direction) => {
    setBusy(true);
    try { await goalService.milestonesToggle(goalId, direction); await load(); onChanged?.(); }
    finally { setBusy(false); }
  };

  const done = items.filter((m) => m.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  if (loading) return <LoadingState message={t('goals.loadingChecklist')} className="py-8" spinnerClassName="h-8 w-8" />;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{t('goals.checklist')}</h4>
          <p className="text-xs text-slate-500">{done}/{items.length} done · {pct}% — progress derives from these.</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => step('undo')} disabled={busy || done === 0} title={t('goals.undoLast')} className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-semibold disabled:opacity-40">−</button>
          <button type="button" onClick={() => step('advance')} disabled={busy || done === items.length} title={t('goals.advanceNext')} className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-semibold disabled:opacity-40">+</button>
        </div>
      </div>
      <div className="space-y-2">
        {items.map((m) => (
          <div key={m.id} className="rounded-lg border border-slate-200 bg-white p-2">
            <div className="flex items-center gap-2">
              <Checkbox checked={m.done} onChange={() => toggle(m)} disabled={busy} />
              <span className={`flex-1 text-sm ${m.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{m.label}</span>
              <button type="button" onClick={() => toggleDescription(m)} aria-expanded={expandedId === m.id} className="text-xs font-medium text-primary-600 hover:underline">{t('goals.itemDescription')}</button>
              <button type="button" onClick={() => remove(m)} className="text-xs font-medium text-red-600 hover:underline">{t('goals.removeItem')}</button>
            </div>
            {m.description && expandedId !== m.id ? (
              <p className="mt-1 whitespace-pre-wrap pl-7 text-xs text-slate-500">{m.description}</p>
            ) : null}
            {expandedId === m.id ? (
              <div className="mt-2 pl-7">
                <textarea value={descDraft} onChange={(e) => setDescDraft(e.target.value)} rows={3} placeholder={t('goals.itemDescriptionPlaceholder')} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100" />
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => saveDescription(m)} disabled={busy}>{tc('actions.save')}</Button>
                  <Button size="sm" variant="secondary" onClick={() => setExpandedId(null)}>{tc('actions.cancel')}</Button>
                </div>
              </div>
            ) : null}
          </div>
        ))}
        {items.length === 0 ? <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.noChecklistItems')}</p> : null}
      </div>
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-2">
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={t('goals.addChecklistItem')} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100" />
          <Button onClick={add} disabled={busy || !newLabel.trim()}>{tc('actions.add')}</Button>
        </div>
        <input value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder={t('goals.itemDescriptionPlaceholder')} className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100" />
      </div>
    </div>
  );
}

function LinkedTab({ goal }) {
  const { t } = useTranslation('hrTime');
  const [data, setData] = useState(goal);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    goalService.get(goal.id)
      .then((r) => { if (!cancelled) setData(r.data || goal); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [goal.id]);

  if (loading) return <LoadingState message={t('goals.loadingLinkedWork')} className="py-8" spinnerClassName="h-8 w-8" />;
  const hasLink = data.project || data.milestone || (data.linked_tasks?.length);
  const projectHref = data.project?.id ? `/projects/${data.project.id}` : null;
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-900">{t('goals.derivedProgress')}</h4>
          <span className="text-lg font-bold text-primary-700">{data.progress || 0}%</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">{t('goals.derivedNote')}</p>
      </div>
      {data.project ? (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">{t('goals.project')}</p>
          {projectHref ? (
            <a href={projectHref} className="text-sm font-medium text-primary-700 hover:underline">{data.project.name}</a>
          ) : (
            <p className="text-sm font-medium text-slate-900">{data.project.name}</p>
          )}
          <p className="text-xs text-slate-500">{t('goals.projectProgress', { progress: data.project.progress ?? 0, status: data.project.status })}</p>
        </div>
      ) : null}
      {data.milestone ? (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">{t('goals.milestone')}</p>
          <p className="text-sm font-medium text-slate-900">{data.milestone.name}</p>
        </div>
      ) : null}
      {data.linked_tasks?.length ? (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-[10px] uppercase tracking-wide text-slate-400">{t('goals.linkedTasks')}</p>
          <div className="space-y-1.5">
            {data.linked_tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-2 text-sm">
                <Badge color={t.completed ? 'green' : 'gray'}>{t.completed ? 'Done' : t.status}</Badge>
                {projectHref ? (
                  <a href={`${projectHref}?task=${t.id}`} className="truncate text-primary-700 hover:underline">{t.title}</a>
                ) : (
                  <span className="truncate text-slate-700">{t.title}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {!hasLink ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.nothingLinked')}</p>
      ) : null}
    </div>
  );
}

function HistoryTab({ goalId }) {
  const { t } = useTranslation('hrTime');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    goalService.activities(goalId)
      .then((r) => { if (!cancelled) setItems(r.data || []); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [goalId]);

  if (loading) return <LoadingState message={t('goals.loadingHistory')} className="py-8" spinnerClassName="h-8 w-8" />;
  if (!items.length) return <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.noActivity')}</p>;
  return (
    <div className="space-y-2">
      {items.map((a) => (
        <div key={a.id} className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
          <UserAvatar user={{ name: a.user?.name, avatar_url: a.user?.avatar_url }} size={28} className="flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-700">{a.change}</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">{a.user?.name || 'System'} · {a.created_at ? new Date(a.created_at).toLocaleString() : ''}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ReviewStars({ value, onChange }) {
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange?.(n)} className={`text-xl ${n <= value ? 'text-amber-400' : 'text-slate-300'}`}>★</button>
      ))}
    </div>
  );
}

function GoalReviewTab({ goal }) {
  const { t } = useTranslation('hrTime');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [achieved, setAchieved] = useState('Partially achieved');
  const [summary, setSummary] = useState('');
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await goalService.reviewsList(goal.id); setItems(r.data || []); }
    finally { setLoading(false); }
  }, [goal.id]);
  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await goalService.reviewsCreate(goal.id, {
        achieved,
        summary: summary.trim() || null,
        goal_achievement_score: score || null,
        manager_feedback: feedback.trim() || null,
        cycle: goal.type,
      });
      setAchieved('Partially achieved'); setSummary(''); setScore(0); setFeedback('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message={t('goals.loadingGoalReviews')} className="py-8" spinnerClassName="h-8 w-8" />;
  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h4 className="mb-3 text-sm font-semibold text-slate-900">{t('goals.addGoalReview')}</h4>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Select label={t('goals.achieved')} value={achieved} onChange={(e) => setAchieved(e.target.value)} options={GOAL_REVIEW_ACHIEVED_OPTIONS} />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('goals.score')}</label>
            <div className="flex items-center gap-2">
              <ReviewStars value={score} onChange={setScore} />
              {score ? <Badge color="blue">{starsToRating(score)}</Badge> : null}
            </div>
          </div>
        </div>
        <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} placeholder={t('goals.summaryPlaceholder')} className="mt-3" />
        <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={2} placeholder={t('goals.commentsOptionalPlaceholder')} className="mt-2" />
        <div className="mt-3 flex justify-end">
          <Button onClick={submit} disabled={saving}>{saving ? 'Saving…' : 'Add Review'}</Button>
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-900">{t('goals.goalReviews')}</h4>
        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{t('goals.noGoalReviews')}</p>
        ) : (
          <div className="space-y-2">
            {items.map((gr) => (
              <div key={gr.id} className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <Badge color={GOAL_REVIEW_ACHIEVED_BADGE_COLOR[gr.achieved] || 'gray'}>{gr.achieved}</Badge>
                  {gr.goal_achievement_score ? <ReviewStars value={gr.goal_achievement_score} onChange={() => {}} /> : null}
                </div>
                {gr.summary ? <p className="mt-2 text-sm text-slate-700">{gr.summary}</p> : null}
                {gr.manager_feedback ? <p className="mt-1 text-xs text-slate-500">{gr.manager_feedback}</p> : null}
                <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                  {gr.reviewer?.name ? `by ${gr.reviewer.name} · ` : ''}{gr.created_at ? new Date(gr.created_at).toLocaleDateString() : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
