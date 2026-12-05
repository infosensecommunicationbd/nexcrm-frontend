import { useTranslation } from 'react-i18next';
import { useState, useEffect, useMemo, useRef } from 'react';
import useSubmitLock from '../../../hooks/useSubmitLock';
import { Button, Badge, Modal, Input, Select, Textarea, Checkbox, LoadingState, TaskStatusBadge, PriorityIndicator } from '../../../components';
import { LABELS } from '../../../constants/labels';
import { formatDate, todayInput } from '../../../utils/formatters';
import {
  MILESTONE_STATUS_SELECT_OPTIONS,
  MILESTONE_STATUS_LABELS,
  MILESTONE_STATUS_BADGE_COLOR,
  PROJECT_CONTENT_VISIBILITY_OPTIONS,
  isTaskCompleted,
  isTaskClosed,
  isTaskOverdue,
} from '../../../constants/crmOptions';
import UserAvatar from '../../../components/ui/UserAvatar';
import SearchBar from '../../../components/records/SearchBar';
import MetricsPanel from '../../../components/records/MetricsPanel';
import QuickFilterDropdown from '../../../components/records/QuickFilterDropdown';
import FloatingPopover from '../../../components/ui/FloatingPopover';
import Tooltip from '../../../components/ui/Tooltip';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import projectService from '../../../services/projectService';
import taskService from '../../../services/taskService';
import taskSubtaskService from '../../../services/taskSubtaskService';
import usePagePermissions from '../../../hooks/usePagePermissions';
import TaskModal from './TaskModal';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

// 'overdue' is a derived/computed display state (from due_date), not a user-selectable
// status. The shared MILESTONE_STATUS_SELECT_OPTIONS (overdue-less) is the single source
// for status editors here and in the List view; the badge maps still cover 'overdue'.
const milestoneStatusSelectOptions = MILESTONE_STATUS_SELECT_OPTIONS;

const norm = (v) => (v === null || v === undefined || v === '' ? '' : String(v));
// Milestone due dates arrive as ISO datetimes (…T00:00:00.000000Z). Compare the
// calendar day as a Y-m-d string against local today, so neither a timezone
// shift nor Safari's Date parsing can flag a milestone late on its own due day.
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');
const isMilestoneOverdue = (m, today = todayInput()) => !!m?.due_date && m.status !== 'completed' && dateOnly(m.due_date) < today;

// This tab mirrors the project Tasks tab's chrome (a bordered white toolbar with a
// reusable SearchBar + a primary action button) so the two surfaces feel like one
// system. The body keeps the milestone-grouped layout — Project → Milestone → Task
// → Subtask — with each task expandable to reveal/manage its subtasks, matching the
// hierarchy the global List view (ProjectTreeView) already presents.

const SubtaskCircle = ({ completed, onClick, title }) => {
  const { t } = useTranslation('projects');
  return (
  <Tooltip title={title} description={t('projects:milestones.toggleSubtaskHint')}>
  <button
    type="button"
    onClick={onClick}
    className={`group/sub mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-200 ${
      completed
        ? 'border-primary-600 bg-primary-600 text-white'
        : 'border-slate-300 bg-white text-white hover:border-primary-600 hover:bg-primary-600'
    }`}
  >
    <svg
      className={`h-2.5 w-2.5 transition-opacity ${completed ? 'opacity-100' : 'opacity-0 group-hover/sub:opacity-100'}`}
      fill="none"
      viewBox="0 0 10 10"
    >
      <path d="M1.5 5.5L3.5 7.5L8.5 2.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </button>
  </Tooltip>
  );
};

const MilestonesTab = ({ project, projectId, employees = [], onRefresh, onSilentRefresh }) => {
  const { t } = useTranslation('projects');
  const { canCreate, canEdit, canDelete } = usePagePermissions('project-milestones');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  // Refetches after a mutation dim the list instead of swapping in the spinner.
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showMetrics, setShowMetrics] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersButtonRef = useRef(null);
  const [showModal, setShowModal] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', due_date: '', status: 'pending', visibility: 'internal' });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [expandedTasks, setExpandedTasks] = useState(() => new Set());
  // Optimistic, per-task subtask overrides — cleared whenever a fresh project
  // payload arrives (a silent refresh), so the server stays the source of truth.
  const [subtasksByTask, setSubtasksByTask] = useState({});
  const [subAdder, setSubAdder] = useState({ taskId: null, value: '' });

  // Task modal
  const [taskModal, setTaskModal] = useState({ open: false, task: null, defaultMilestoneId: '' });

  // Prefer the non-blanking refresh for high-frequency interactions (task/subtask
  // toggles) so the page never swaps to a spinner mid-click; fall back to onRefresh.
  const quietRefresh = onSilentRefresh || onRefresh;

  const fetchMilestones = async ({ silent = false } = {}) => {
    try {
      if (silent) setRefreshing(true); else setLoading(true);
      const res = await projectService.getMilestones(projectId);
      // The API is the source of truth: an empty list means no milestones. (The
      // old fallback to the stale project payload resurrected a just-deleted one.)
      setMilestones(res.data || []);
    } catch (err) {
      // Initial load only: show what the project payload already carries. A failed
      // background refetch keeps the current list on screen and says why.
      if (silent) toast.error(getErrorMessage(err, { action: 'load', entity: 'milestones' }));
      else setMilestones(project.milestones || []);
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { fetchMilestones(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [projectId]);
  // A fresh project payload (initial load or silent refresh) supersedes any
  // optimistic subtask edits.
  useEffect(() => { setSubtasksByTask({}); }, [project]);

  const tasks = project.tasks || [];
  const members = project.members || [];
  const knownIds = new Set(milestones.map((m) => norm(m.id)));
  const tasksFor = (m) => tasks.filter((t) => norm(t.milestone_id) === norm(m.id));
  // Tasks with no milestone, or pointing at a milestone that no longer exists.
  const ungroupedTasks = tasks.filter((t) => {
    const key = norm(t.milestone_id);
    return key === '' || !knownIds.has(key);
  });

  /* ── Search (client-side, instant) ── */
  const q = search.trim().toLowerCase();
  const taskMatches = (t) => !q || (t.title || '').toLowerCase().includes(q);
  const milestoneNameMatches = (m) => (m.name || '').toLowerCase().includes(q);

  /* ── Subtask helpers ── */
  const subtasksOf = (task) => {
    const override = subtasksByTask[task.id];
    return override !== undefined ? override : (task.subtasks || []);
  };
  const taskHasSubs = (task) => {
    const override = subtasksByTask[task.id];
    if (override !== undefined) return override.length > 0;
    return (task.subtasks_total ?? (task.subtasks?.length || 0)) > 0;
  };

  /* ── Milestone CRUD ── */
  const openAddModal = () => {
    setEditingMilestone(null);
    setForm({ name: '', description: '', due_date: '', status: 'pending', visibility: 'internal' });
    setFormErrors({});
    setShowModal(true);
  };

  const openEditModal = (m) => {
    setEditingMilestone(m);
    // The API returns an ISO datetime; a date input only accepts YYYY-MM-DD.
    setForm({ name: m.name || '', description: m.description || '', due_date: m.due_date ? String(m.due_date).slice(0, 10) : '', status: m.status || 'pending', visibility: m.visibility || 'internal' });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setFormErrors({ name: 'Name is required' }); return; }
    try {
      setSaving(true);
      const payload = { ...form, due_date: form.due_date || null };
      if (editingMilestone) {
        await projectService.updateMilestone(projectId, editingMilestone.id, payload);
      } else {
        await projectService.createMilestone(projectId, payload);
      }
      setShowModal(false);
      fetchMilestones({ silent: true });
      quietRefresh?.();
    } catch (err) { setFormErrors({ general: getErrorMessage(err, { action: 'save', entity: 'milestone' }), ...getFieldErrors(err) }); }
    finally { setSaving(false); }
  };

  const handleDelete = async (milestone) => {
    const ok = await confirm({
      title: t('projects:confirm.deleteMilestoneTitle'),
      message: t('projects:confirm.deleteMilestoneMoveMessage', { name: milestone.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await projectService.deleteMilestone(projectId, milestone.id);
      fetchMilestones({ silent: true });
      quietRefresh?.();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'milestone' })); }
  };

  /* ── Task actions ── */
  const openAddTask = (milestoneId = '') => setTaskModal({ open: true, task: null, defaultMilestoneId: milestoneId });
  const openEditTask = (task) => setTaskModal({ open: true, task, defaultMilestoneId: '' });
  const closeTaskModal = () => setTaskModal({ open: false, task: null, defaultMilestoneId: '' });

  const toggleTaskComplete = (task) => {
    const next = isTaskCompleted(task.status) ? 'todo' : 'completed';
    // UpdateTaskRequest is partial: send only the status. Echoing the whole
    // TaskResource re-sent progress: 100 (so a reopened task stayed at 100%) and
    // re-validated its custom fields on every toggle.
    taskService
      .update(task.id, { status: next })
      .then(() => quietRefresh?.())
      .catch((err) => toast.error(getErrorMessage(err, { action: 'update', entity: 'task' })));
  };

  const handleDeleteTask = async (task) => {
    const ok = await confirm({
      title: t('projects:tasks.deleteTaskTitle'),
      message: t('projects:confirm.deleteTaskMessage', { name: task.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await taskService.delete(task.id);
      quietRefresh?.();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'task' })); }
  };

  /* ── Subtask actions ── */
  const toggleSubtask = (task, sub) => {
    const next = !sub.completed;
    const current = subtasksOf(task);
    setSubtasksByTask((prev) => ({ ...prev, [task.id]: current.map((s) => (s.id === sub.id ? { ...s, completed: next } : s)) }));
    taskSubtaskService
      .update(task.id, sub.id, { completed: next })
      .then(() => quietRefresh?.())
      .catch((err) => {
        setSubtasksByTask((prev) => ({ ...prev, [task.id]: current }));
        toast.error(getErrorMessage(err, { action: 'update', entity: 'subtask' }));
      });
  };

  const { busy: addingSubtask, guard: guardSubtask } = useSubmitLock();
  const submitSubtask = guardSubtask(async (task) => {
    const title = subAdder.value.trim();
    if (!title) { setSubAdder({ taskId: null, value: '' }); return; }
    try {
      const res = await taskSubtaskService.create(task.id, { title });
      const created = res.data || res;
      const current = subtasksOf(task);
      setSubtasksByTask((prev) => ({ ...prev, [task.id]: [...current, created] }));
      setSubAdder({ taskId: task.id, value: '' });
      quietRefresh?.();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'subtask' })); }
  });

  const handleDeleteSubtask = async (task, sub) => {
    const ok = await confirm({
      title: t('projects:tasks.deleteSubtaskTitle'),
      message: t('projects:confirm.deleteSubtaskMessage', { name: sub.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    const current = subtasksOf(task);
    setSubtasksByTask((prev) => ({ ...prev, [task.id]: current.filter((s) => s.id !== sub.id) }));
    taskSubtaskService
      .delete(task.id, sub.id)
      .then(() => quietRefresh?.())
      .catch((err) => {
        setSubtasksByTask((prev) => ({ ...prev, [task.id]: current }));
        toast.error(getErrorMessage(err, { action: 'delete', entity: 'subtask' }));
      });
  };

  const toggleCollapse = (id) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      const key = norm(id);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const toggleTaskExpand = (id) => {
    setExpandedTasks((prev) => {
      const next = new Set(prev);
      const key = norm(id);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const startAddSubtask = (task) => {
    setExpandedTasks((prev) => new Set(prev).add(norm(task.id)));
    setSubAdder({ taskId: task.id, value: '' });
  };

  /* ── Subtask row ── */
  const renderSubtaskRow = (task, sub) => {
    const done = !!sub.completed;
    return (
      <div key={sub.id} className="group/srow flex items-center gap-2.5 py-1.5 ps-12 pe-4 hover:bg-white/70">
        <SubtaskCircle completed={done} onClick={() => toggleSubtask(task, sub)} title={done ? 'Mark as Open' : 'Mark as Complete'} />
        <span className={`flex-1 min-w-0 truncate text-[13px] ${done ? 'text-slate-400 line-through' : 'text-slate-600'}`}>{sub.title}</span>
        {canDelete && (
          <Tooltip title={t('projects:tasks.deleteSubtaskTitle')} description={t('projects:milestones.deleteSubtaskHint')}>
          <button
            onClick={() => handleDeleteSubtask(task, sub)}
            className="p-1 text-slate-300 hover:text-red-500 opacity-0 group-hover/srow:opacity-100 transition-opacity flex-shrink-0"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          </Tooltip>
        )}
      </div>
    );
  };

  /* ── Task row (+ nested subtasks) ── */
  const renderTaskRow = (task) => {
    const isDone = isTaskCompleted(task.status);
    // Failed / cancelled are terminal too: struck through, never overdue.
    const isClosed = isTaskClosed(task.status);
    const overdue = isTaskOverdue(task);
    const subs = subtasksOf(task);
    const hasSubs = taskHasSubs(task);
    const isExpanded = expandedTasks.has(norm(task.id));
    const doneSubs = subs.filter((s) => s.completed).length;
    const adding = subAdder.taskId === task.id;

    return (
      <div key={task.id}>
        <div className="group flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50 transition-colors">
          {/* expand subtasks (or spacer to keep titles aligned) */}
          {hasSubs ? (
            <Tooltip title={isExpanded ? t('projects:milestones.collapseSubtasks') : t('projects:milestones.expandSubtasks')} description={t('projects:milestones.subtasksHint')}>
            <button
              onClick={() => toggleTaskExpand(task.id)}
              className="flex-shrink-0 p-0.5 text-slate-400 hover:text-slate-600"
            >
              <svg className={`h-3.5 w-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
            </Tooltip>
          ) : (
            <span className="w-[18px] flex-shrink-0" />
          )}
          <Tooltip title={isDone ? t('projects:milestones.markTodo') : t('projects:milestones.markDone')} description={t('projects:milestones.toggleDoneHint')}>
            <Checkbox checked={isDone} onChange={() => toggleTaskComplete(task)} aria-label={isDone ? 'Mark as To-Do' : 'Mark as Done'} />
          </Tooltip>
          {/* Title + subtask-count + client badge live inside one flex-1 group so the
              fixed Priority/Status/Assignee/Due columns line up with the header strip. */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button onClick={() => openEditTask(task)} className={`min-w-0 truncate text-start text-sm ${isClosed ? 'text-slate-400 line-through' : 'text-slate-800 font-medium'}`}>
              {task.title}
            </button>
            {hasSubs && (
              <span className="hidden shrink-0 items-center gap-1 text-[11px] font-medium text-slate-500 md:inline-flex" title={`${doneSubs}/${subs.length} subtasks complete`}>
                <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7l2 2 4-4" />
                </svg>
                {doneSubs}/{subs.length}
              </span>
            )}
            {task.client_visible && (
              <Badge color="green" className="hidden shrink-0 md:inline-flex">{t('projects:fields.client')}</Badge>
            )}
          </div>
          <span className="hidden w-20 sm:inline-flex"><PriorityIndicator priority={task.priority} /></span>
          <span className="hidden w-24 sm:inline-flex"><TaskStatusBadge status={task.status} /></span>
          <div className="hidden md:flex items-center w-28">
            {task.assignee ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <UserAvatar user={task.assignee} size={24} className="flex-shrink-0" />
                <span className="text-xs text-slate-600 truncate">{task.assignee.name}</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400">{t('projects:tasks.unassigned')}</span>
            )}
          </div>
          <span className={`text-xs w-20 text-end ${overdue ? 'text-red-500 font-medium' : 'text-slate-500'}`}>
            {task.due_date ? formatDate(task.due_date) : '—'}
          </span>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {canCreate && (
              <Tooltip title={t('projects:actions.addSubtask')} description={t('projects:milestones.addSubtaskHint')}>
              <button
                onClick={() => startAddSubtask(task)}
                className="p-1 text-slate-300 hover:text-primary-600 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
              </button>
              </Tooltip>
            )}
            {canDelete && (
              <Tooltip title={t('projects:tasks.deleteTaskTitle')} description={t('projects:milestones.deleteTaskHint')}>
              <button
                onClick={() => handleDeleteTask(task)}
                className="p-1 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Subtasks */}
        {(isExpanded || adding) && (hasSubs || adding) && (
          <div className="bg-slate-50/50 border-t border-slate-100">
            {subs.map((sub) => renderSubtaskRow(task, sub))}
            {adding ? (
              <div className="flex items-center gap-2 py-1.5 ps-12 pe-4">
                <Input
                  autoFocus
                  aria-label={t('projects:tasks.subtaskTitle')}
                  value={subAdder.value}
                  onChange={(e) => setSubAdder({ taskId: task.id, value: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitSubtask(task); } if (e.key === 'Escape') setSubAdder({ taskId: null, value: '' }); }}
                  disabled={addingSubtask}
                  placeholder={t('projects:tasks.addSubtaskPlaceholder')}
                  className="min-w-0 flex-1"
                />
                <Button size="sm" onClick={() => submitSubtask(task)} disabled={!subAdder.value.trim()} loading={addingSubtask}>{addingSubtask ? 'Adding…' : 'Add'}</Button>
                <Button size="sm" variant="ghost" onClick={() => setSubAdder({ taskId: null, value: '' })}>{t('common:actions.cancel')}</Button>
              </div>
            ) : (
              canCreate && (
                <button
                  type="button"
                  onClick={() => startAddSubtask(task)}
                  className="flex items-center gap-1.5 py-1.5 ps-12 pe-4 text-xs font-medium text-slate-500 hover:text-primary-700"
                >
                  <svg className="h-3.5 w-3.5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                  Add subtask
                </button>
              )
            )}
          </div>
        )}
      </div>
    );
  };

  /* ── Milestone card ── */
  const renderMilestone = (milestone) => {
    const allMilestoneTasks = tasksFor(milestone);
    // When searching, a milestone whose NAME matches keeps all its tasks; otherwise
    // only its matching tasks show (and a name-less, task-less milestone is hidden).
    const nameHit = milestoneNameMatches(milestone);
    const milestoneTasks = q && !nameHit ? allMilestoneTasks.filter(taskMatches) : allMilestoneTasks;
    if (q && !nameHit && milestoneTasks.length === 0) return null;

    const completedTasks = allMilestoneTasks.filter((t) => isTaskCompleted(t.status));
    const isOverdue = isMilestoneOverdue(milestone);
    const progress = allMilestoneTasks.length > 0 ? Math.round((completedTasks.length / allMilestoneTasks.length) * 100) : 0;
    const isCollapsed = collapsed.has(norm(milestone.id));

    return (
      <div key={milestone.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden hover:shadow-sm transition-shadow">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-100">
          <div className="flex items-start justify-between gap-3">
            <div onClick={() => toggleCollapse(milestone.id)} className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer">
              <svg className={`h-4 w-4 text-slate-400 flex-shrink-0 transition-transform ${isCollapsed ? '-rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`w-3 h-3 rounded-full flex-shrink-0 ${
                    milestone.status === 'completed' ? 'bg-green-500' :
                    isOverdue ? 'bg-red-500' :
                    milestone.status === 'in_progress' ? 'bg-primary-500' : 'bg-slate-300'
                  }`} />
                  <h4 className="text-sm font-semibold text-slate-800 truncate">{milestone.name}</h4>
                  <Badge color={isOverdue ? 'red' : MILESTONE_STATUS_BADGE_COLOR[milestone.status] || 'gray'}>
                    {isOverdue ? MILESTONE_STATUS_LABELS.overdue : MILESTONE_STATUS_LABELS[milestone.status] || milestone.status}
                  </Badge>
                  {milestone.visibility === 'shared_with_client' && (
                    <Badge color="green">{t('projects:fields.client')}</Badge>
                  )}
                </div>
                {milestone.description && <p className="text-sm text-slate-500 mt-1 line-clamp-2">{milestone.description}</p>}
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-1.5">
                  {milestone.due_date && (
                    <span className={isOverdue ? 'text-red-500 font-medium' : ''}>Due: {formatDate(milestone.due_date)}</span>
                  )}
                  <span>{allMilestoneTasks.length} task{allMilestoneTasks.length !== 1 ? 's' : ''}</span>
                  <span>{completedTasks.length} completed</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {/* Progress */}
              <div className="hidden sm:flex items-center gap-2 w-28 me-1">
                <div className="flex-1 bg-slate-100 rounded-full h-1.5">
                  <div className={`h-1.5 rounded-full transition-all duration-500 ${milestone.status === 'completed' ? 'bg-green-500' : 'bg-primary-500'}`} style={{ width: `${progress}%` }} />
                </div>
                <span className="text-[11px] font-semibold text-slate-500 w-8 text-end">{progress}%</span>
              </div>
              {canCreate && (
                <Tooltip title={t('projects:actions.addTask')} description={t('projects:milestones.addTaskHint')}>
                <button onClick={() => openAddTask(milestone.id)} className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 border border-primary-200 rounded-lg px-2 py-1 hover:bg-primary-50">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                  <span className="hidden sm:inline">{t('projects:fields.task')}</span>
                </button>
                </Tooltip>
              )}
              {canEdit && (
                <Tooltip title={t('projects:actions.editMilestone')} description={t('projects:milestones.editHint')}>
                <button onClick={() => openEditModal(milestone)} className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
                </Tooltip>
              )}
              {canDelete && (
                <Tooltip title={t('projects:confirm.deleteMilestoneTitle')} description={t('projects:milestones.deleteHint')}>
                <button onClick={() => handleDelete(milestone)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
                </Tooltip>
              )}
            </div>
          </div>
        </div>

        {/* Tasks */}
        {!isCollapsed && (
          milestoneTasks.length > 0 ? (
            <div>
              {/* Column headers so the task rows' pills/values have a reference */}
              <div className="hidden items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 sm:flex">
                <span className="w-[18px] flex-shrink-0" />
                <span className="w-[18px] flex-shrink-0" />
                <span className="min-w-0 flex-1">{t('projects:fields.task')}</span>
                <span className="w-20">{t('projects:fields.priority')}</span>
                <span className="w-24">{t('projects:fields.status')}</span>
                <span className="hidden w-28 md:block">{t('projects:fields.assignedTo')}</span>
                <span className="w-20 text-end">{t('projects:fields.dueDate')}</span>
                <span className="w-[52px] flex-shrink-0" />
              </div>
              <div className="divide-y divide-slate-100">
                {milestoneTasks.map(renderTaskRow)}
              </div>
            </div>
          ) : (
            <div className="px-4 py-6 text-center">
              <p className="text-xs text-slate-400 mb-2">{t('projects:milestones.noTasksInMilestone')}</p>
              {canCreate && (
                <Button size="sm" variant="secondary" onClick={() => openAddTask(milestone.id)}>{t('projects:actions.addNewTask')}</Button>
              )}
            </div>
          )
        )}
      </div>
    );
  };

  // Status filter (mirrors the Tasks toolbar Filters control). 'overdue' is a
  // derived state, so it's an explicit option alongside the stored statuses.
  const statusMatches = (m) => {
    if (!statusFilter) return true;
    if (statusFilter === 'overdue') return isMilestoneOverdue(m);
    if (statusFilter === 'completed') return m.status === 'completed';
    return m.status === statusFilter && !isMilestoneOverdue(m);
  };
  const milestoneStatusFilterOptions = [
    { value: '', label: t('projects:status.allStatuses') },
    { value: 'pending', label: MILESTONE_STATUS_LABELS.pending || t('projects:milestones.pending') },
    { value: 'in_progress', label: MILESTONE_STATUS_LABELS.in_progress || t('projects:milestones.inProgress') },
    { value: 'completed', label: MILESTONE_STATUS_LABELS.completed || t('projects:tasks.completed') },
    { value: 'overdue', label: MILESTONE_STATUS_LABELS.overdue || t('projects:milestones.overdue') },
  ];
  const milestoneMetrics = useMemo(() => {
    let completed = 0; let inProgress = 0; let overdue = 0;
    milestones.forEach((m) => {
      if (m.status === 'completed') completed += 1;
      else if (isMilestoneOverdue(m)) overdue += 1;
      else if (m.status === 'in_progress') inProgress += 1;
    });
    return [
      { label: 'Total', value: milestones.length },
      { label: t('projects:milestones.inProgress'), value: inProgress },
      { label: t('projects:tasks.completed'), value: completed },
      { label: t('projects:milestones.overdue'), value: overdue },
    ];
  }, [milestones]);

  // The status filter narrows to milestones only — the "No milestone" task group
  // is hidden while filtering by milestone status.
  const visibleMilestones = milestones.filter(statusMatches).map(renderMilestone).filter(Boolean);
  const visibleUngrouped = statusFilter ? [] : (q ? ungroupedTasks.filter(taskMatches) : ungroupedTasks);
  const hasNothing = milestones.length === 0 && ungroupedTasks.length === 0;
  const noSearchResults = (q || statusFilter) && visibleMilestones.length === 0 && visibleUngrouped.length === 0 && !hasNothing;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {/* ===================== TOOLBAR (mirrors the Tasks tab) ===================== */}
      <div className="rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-sm font-semibold text-slate-800">{t('projects:tabs.milestones')}</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{milestones.length}</span>
          </div>

          <div className="min-w-[10rem] flex-1 sm:max-w-xs">
            <SearchBar value={search} onChange={setSearch} placeholder={t('projects:placeholders.searchTree')} />
          </div>

          <div className="ms-auto flex shrink-0 items-center gap-2">
            {/* Filters (status) — mirrors the Tasks toolbar */}
            <div className="shrink-0">
              {/* Tooltip + FloatingPopover need a DOM ref and Button doesn't forward
                  one, so the span is the anchor (same pattern as the Deal invoices toolbar). */}
              <Tooltip title={t('common:actions.filters')} description={t('projects:milestones.filterHint')}>
                <span ref={filtersButtonRef} className="inline-flex">
                  <Button
                    size="sm"
                    variant={statusFilter ? 'secondary' : 'ghost'}
                    className={statusFilter ? '' : 'border border-slate-300'}
                    onClick={() => setFiltersOpen((c) => !c)}
                    aria-expanded={filtersOpen}
                    aria-haspopup="dialog"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" /></svg>
                    <span className="hidden sm:inline">{t('common:actions.filters')}</span>
                    {statusFilter ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-bold text-white">1</span> : null}
                  </Button>
                </span>
              </Tooltip>
              <FloatingPopover
                open={filtersOpen}
                anchorRef={filtersButtonRef}
                onClose={() => setFiltersOpen(false)}
                placement="bottom-end"
                className="w-72 max-w-[90vw] overflow-visible rounded-xl border border-slate-200 bg-white shadow-xl"
                group="milestones-filters"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-sm font-semibold text-slate-900">{t('common:actions.filters')}</p>
                    {statusFilter ? (
                      <button type="button" onClick={() => setStatusFilter('')} className="inline-flex items-center gap-1 text-xs font-medium text-red-600 transition-colors hover:text-red-700">
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>{t('common:actions.clearAll')}</button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-start gap-2 p-4">
                    <QuickFilterDropdown
                      label={t('projects:fields.status')}
                      options={milestoneStatusFilterOptions}
                      value={statusFilter}
                      onChange={setStatusFilter}
                      searchPlaceholder="Search status"
                      popoverGroup="milestones-filters-inner"
                    />
                  </div>
                </div>
              </FloatingPopover>
            </div>

            {/* Metrics toggle — mirrors the Tasks toolbar */}
            <Tooltip title={t('projects:milestones.metrics')} description={t('projects:milestones.metricsHint')}>
              <span className="inline-flex">
                <Button
                  size="sm"
                  variant={showMetrics ? 'secondary' : 'ghost'}
                  className={showMetrics ? '' : 'border border-slate-300'}
                  onClick={() => setShowMetrics((c) => !c)}
                  aria-pressed={showMetrics}
                  aria-label={t('projects:milestones.toggleMetrics')}
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" /></svg>
                </Button>
              </span>
            </Tooltip>

            {canCreate && (
              <Tooltip title={t('projects:actions.addMilestone')} description={t('projects:milestones.createHint2')}>
                <span className="inline-flex">
                  <Button size="sm" onClick={openAddModal}>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    <span className="hidden sm:inline">{t('projects:actions.addMilestone')}</span>
                  </Button>
                </span>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      <MetricsPanel isOpen={showMetrics} metrics={milestoneMetrics} />

      {/* ===================== BODY ===================== */}
      {loading ? (
        <LoadingState message={t('projects:loading.milestones')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : (
        <div className={`space-y-2 transition-opacity ${refreshing ? 'opacity-60' : ''}`} aria-busy={refreshing}>
          {visibleMilestones}

          {/* Tasks not assigned to any milestone */}
          {visibleUngrouped.length > 0 && (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-3 h-3 rounded-full bg-slate-300 flex-shrink-0" />
                  <h4 className="text-sm font-semibold text-slate-600 truncate">{t('projects:milestones.noGroup')}</h4>
                  <span className="text-xs text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full">
                    {visibleUngrouped.length} task{visibleUngrouped.length !== 1 ? 's' : ''}
                  </span>
                </div>
                {canCreate && (
                  <Tooltip title={t('projects:actions.addTask')} description={t('projects:milestones.addTaskNoMilestoneHint')}>
                  <button onClick={() => openAddTask('')} className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 border border-primary-200 rounded-lg px-2 py-1 hover:bg-primary-50">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    <span className="hidden sm:inline">{t('projects:fields.task')}</span>
                  </button>
                  </Tooltip>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {visibleUngrouped.map(renderTaskRow)}
              </div>
            </div>
          )}

          {/* No search results */}
          {noSearchResults && (
            <div className="bg-white border border-slate-200 rounded-xl py-12 text-center">
              <p className="text-sm text-slate-500">{q ? `No milestones or tasks match “${search}”.` : 'No milestones match the selected filters.'}</p>
            </div>
          )}

          {/* Empty state */}
          {hasNothing && (
            <div className="bg-white border border-slate-200 rounded-xl py-12 text-center">
              <svg className="h-12 w-12 text-slate-300 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />
              </svg>
              <p className="text-sm text-slate-500 mb-1">{t('projects:milestones.emptyPeriod')}</p>
              <p className="text-xs text-slate-400 mb-3">{t('projects:milestones.createHint')}</p>
              {canCreate && (
                <Button size="sm" onClick={openAddModal}>{t('projects:actions.addMilestone')}</Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Task Add/Edit Modal (shared) */}
      <TaskModal
        isOpen={taskModal.open}
        onClose={closeTaskModal}
        task={taskModal.task}
        projectId={projectId}
        milestones={milestones}
        employees={employees}
        members={members}
        defaultMilestoneId={taskModal.defaultMilestoneId}
        onSaved={() => { closeTaskModal(); quietRefresh?.(); }}
      />

      {/* Add/Edit Milestone Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingMilestone ? t('projects:actions.editMilestone') : t('projects:actions.addMilestone')}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : t('projects:actions.saveChanges')}</Button></div>}>
        <form onSubmit={handleSubmit}>
          {formErrors.general && <p className="text-red-600 text-sm mb-4">{formErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('projects:fields.milestoneName')} required id="ms-name" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setFormErrors({ ...formErrors, name: '' }); }} error={formErrors.name} />
            <Textarea label={t('projects:fields.description')} id="ms-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-4">
              <Input label={t('projects:fields.dueDate')} id="ms-date" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              <Select label={t('projects:fields.status')} id="ms-status" options={milestoneStatusSelectOptions} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} />
            </div>
            <Select label={t('projects:fields.visibility')} id="ms-vis" options={PROJECT_CONTENT_VISIBILITY_OPTIONS} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
};

export default MilestonesTab;
