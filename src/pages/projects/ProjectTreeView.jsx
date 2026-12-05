import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, LoadingState, Button, Input, TaskStatusBadge, withStatusDots } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import Checkbox from '../../components/ui/Checkbox';
import PriorityIndicator, { withPriorityIcons } from '../../components/ui/PriorityIndicator';
import CellEditor from '../../components/table/CellEditor';
import FloatingPopover from '../../components/ui/FloatingPopover';
import BulkActionBar from '../../components/records/BulkActionBar';
import TablePagination from '../../components/table/TablePagination';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';
import taskSubtaskService from '../../services/taskSubtaskService';
import {
  PROJECT_STATUS_OPTIONS, PROJECT_STATUS_LABELS, PROJECT_STATUS_BADGE_COLOR,
  PROJECT_PRIORITY_OPTIONS, PROJECT_VISIBILITY_OPTIONS,
  TASK_STATUS_OPTIONS, TASK_STATUS_LABELS,
  TASK_PRIORITY_OPTIONS,
  MILESTONE_STATUS_SELECT_OPTIONS, MILESTONE_STATUS_LABELS, MILESTONE_STATUS_BADGE_COLOR,
  isTaskClosed, isTaskCompleted,
} from '../../constants/crmOptions';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import exportRowsToCsv from '../../utils/exportCsv';
import ProjectHealthBadge from '../../components/projects/ProjectHealthBadge';

// 10-column grid: select · Name · Type · Owner · Status · Priority · Start · Due · Progress · Actions.
// Below `md` the row collapses to 4 columns (select · Name · Status · Actions); the remaining
// cells carry HIDE_SM so the row fits a 390px phone without a horizontal scroller.
const GRID = 'grid grid-cols-[26px_minmax(0,1fr)_92px_32px] items-center md:grid-cols-[40px_minmax(240px,1fr)_88px_150px_132px_120px_104px_104px_128px_52px]';
// Applied to the cells that only exist on tablet and up.
const HIDE_SM = 'hidden md:block';
// Type-badge palette matching the reference (Project=blue, Task=slate, Subtask=violet).
const TYPE_BADGE = { project: 'blue', milestone: 'orange', task: 'gray', subtask: 'violet' };
const TYPE_LABEL = { project: 'Project', milestone: 'Milestone', task: 'Task', subtask: 'Subtask' };
// "Done" for hide/show purposes = any terminal status (completed / failed /
// cancelled): closed work leaves the outline unless "Show closed" is on.
// Progress / completion counts use isTaskCompleted (success only).
const isTaskDone = (t) => isTaskClosed(t?.status);
const isProjectDone = (p) => p?.status === 'completed';
// Synthetic root key for tasks that belong to no project (the "No Project" inbox).
const NO_PROJECT_KEY = 'p-none';
// Status picker options carrying a coloured dot (matches the badge in the cell).
const TASK_STATUS_EDIT_OPTIONS = withStatusDots(TASK_STATUS_OPTIONS);

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'projects', label: i18n.t('projects:list.title') },
  { key: 'tasks', label: i18n.t('projects:tabs.tasks') },
  { key: 'subtasks', label: i18n.t('projects:tasks.subtasks') },
];

// Priority options carrying the icon, for the inline-edit dropdown (CellEditor).
const PROJECT_PRIORITY_EDIT_OPTIONS = withPriorityIcons(PROJECT_PRIORITY_OPTIONS.filter((o) => o.value));
const TASK_PRIORITY_EDIT_OPTIONS = withPriorityIcons(TASK_PRIORITY_OPTIONS);

function DotsIcon() {
  const { t } = useTranslation('projects');
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
      <path d="M10 6a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
    </svg>
  );
}

function Chevron({ open }) {
  const { t } = useTranslation('projects');
  return (
    <svg className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

function ProgressBar({ value }) {
  const { t } = useTranslation('projects');
  const v = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 shrink-0 text-xs tabular-nums text-slate-600">{v}%</span>
      <div className="h-1.5 w-16 rounded-full bg-slate-100">
        <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

const taskProgress = (t) => {
  // Prefer the live subtasks array (so toggling a checkbox moves the bar
  // immediately); fall back to the API counts only when subtasks aren't loaded.
  const subs = t.subtasks;
  if (Array.isArray(subs) && subs.length > 0) {
    return Math.round((subs.filter((s) => s.completed).length / subs.length) * 100);
  }
  const total = t.subtasks_total ?? 0;
  if (total > 0) return Math.round(((t.subtasks_completed ?? 0) / total) * 100);
  if (isTaskCompleted(t?.status)) return 100;
  // Manually-set 0-100 (the API's effective `progress`), else 0.
  return Math.max(0, Math.min(100, Math.round(Number(t?.progress) || 0)));
};

const editCellClass = 'w-full truncate rounded px-1.5 py-1 text-start text-sm transition-colors hover:bg-slate-100';
const dash = <span className="px-1.5 text-sm text-slate-400">—</span>;
const taskHasSubs = (t) => (t.subtasks_total ?? (t.subtasks?.length || 0)) > 0;

export default function ProjectTreeView({
  projects = [], employees = [], onChanged, loading,
  pagination, onPageChange, onPerPageChange,
  scoped = false, defaultExpandedProjectIds = [],
}) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [localProjects, setLocalProjects] = useState(projects);
  // Scoped (single-project) mode hides the All/Projects/Tasks/Subtasks tabs so the
  // global flat tabs never leak another project's tasks into a single-project view.
  const [tab, setTab] = useState('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set([NO_PROJECT_KEY, ...(defaultExpandedProjectIds || []).map((id) => `p-${id}`)]));
  const [childrenByProject, setChildrenByProject] = useState({});
  // Tasks with no project — shown as a "No Project" inbox at the root of the
  // All tab so unfiled work never drops out of the outline.
  const [noProject, setNoProject] = useState({ loading: false, loaded: false, items: [] });
  const [allTasks, setAllTasks] = useState(null); // { loading, items, pagination } for the Tasks tab
  const [allSubtasks, setAllSubtasks] = useState(null); // { loading, items, pagination } for the Subtasks tab
  const [tasksPage, setTasksPage] = useState(1);
  const [tasksPerPage, setTasksPerPage] = useState(25);
  const [subtasksPage, setSubtasksPage] = useState(1);
  const [subtasksPerPage, setSubtasksPerPage] = useState(25);
  const [flatReload, setFlatReload] = useState(0); // bump to refetch the flat tabs after a create
  const [adder, setAdder] = useState(null); // { kind:'task'|'subtask', projectId, taskId }
  const [adderValue, setAdderValue] = useState('');
  const [adderSaving, setAdderSaving] = useState(false); // locks the inline adder while its create is in flight
  const adderBusyRef = useRef(false);
  const [editor, setEditor] = useState(null); // { id, editType, label, options, value, onSave }
  const [menu, setMenu] = useState(null); // { id, items:[{label,danger,onClick}] }
  const [selected, setSelected] = useState(() => new Set()); // composite keys "p-{id}" / "t-{id}"
  const anchorRef = useRef(null); // stable anchor for the inline-edit popover
  const menuAnchorRef = useRef(null); // stable anchor for the ⋮ action menu

  // Re-seed from the (filtered) projects RecordsView hands us. Loaded children +
  // expansion persist across re-seeds since they live in separate state.
  useEffect(() => { setLocalProjects(projects); }, [projects]);

  // Lazy-load the flat task list (server-paginated; completion filtered server-side
  // so the footer total matches the rows). Refetches on page/perPage/show-completed.
  useEffect(() => {
    if (tab !== 'tasks') return undefined;
    let cancelled = false;
    setAllTasks((prev) => ({ loading: true, items: prev?.items || [], pagination: prev?.pagination }));
    taskService.getAll({ per_page: tasksPerPage, page: tasksPage, archived: showCompleted ? 'all' : 'hide', sort_by: 'created_at', sort_order: 'desc' })
      .then((res) => { if (!cancelled) setAllTasks({ loading: false, items: res.data?.items || [], pagination: res.data?.pagination || null }); })
      .catch((err) => { if (!cancelled) { setAllTasks({ loading: false, items: [], pagination: null }); toast.error(getErrorMessage(err, { action: 'load', entity: 'tasks' })); } });
    return () => { cancelled = true; };
  }, [tab, tasksPage, tasksPerPage, showCompleted, flatReload, toast]);

  // Project-less tasks for the All tab (global page only). Refetches when
  // "Show closed" flips or after any create/delete (flatReload).
  useEffect(() => {
    if (scoped || tab !== 'all') return undefined;
    let cancelled = false;
    setNoProject((prev) => ({ ...prev, loading: true }));
    taskService.getAll({ project_id: 'none', per_page: 100, archived: showCompleted ? 'all' : 'hide', sort_by: 'created_at', sort_order: 'desc' })
      .then((res) => { if (!cancelled) setNoProject({ loading: false, loaded: true, items: res.data?.items || [] }); })
      .catch(() => { if (!cancelled) setNoProject({ loading: false, loaded: true, items: [] }); });
    return () => { cancelled = true; };
  }, [scoped, tab, showCompleted, flatReload]);

  // Lazy-load the flat subtask list (server-paginated; completion filtered server-side).
  useEffect(() => {
    if (tab !== 'subtasks') return undefined;
    let cancelled = false;
    setAllSubtasks((prev) => ({ loading: true, items: prev?.items || [], pagination: prev?.pagination }));
    taskSubtaskService.listAll({ per_page: subtasksPerPage, page: subtasksPage, completed: showCompleted ? undefined : 'false', sort_by: 'created_at', sort_order: 'desc' })
      .then((res) => { if (!cancelled) setAllSubtasks({ loading: false, items: res.data?.items || [], pagination: res.data?.pagination || null }); })
      .catch((err) => { if (!cancelled) { setAllSubtasks({ loading: false, items: [], pagination: null }); toast.error(getErrorMessage(err, { action: 'load', entity: 'subtasks' })); } });
    return () => { cancelled = true; };
  }, [tab, subtasksPage, subtasksPerPage, showCompleted, flatReload, toast]);

  const empOptions = useMemo(
    () => [{ value: '', label: t('projects:tasks.unassigned') }, ...employees.map((e) => ({ value: String(e.id), label: e.name }))],
    [employees],
  );
  const findEmp = (id) => employees.find((e) => String(e.id) === String(id));

  /* ── local-state updaters ─────────────────────────────────────── */
  const updateTaskLocal = (taskId, patch) => {
    setChildrenByProject((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((pid) => {
        const node = next[pid];
        if (node?.tasks?.some((t) => t.id === taskId)) {
          next[pid] = { ...node, tasks: node.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) };
        }
      });
      return next;
    });
    setAllTasks((prev) => (prev ? { ...prev, items: prev.items.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) } : prev));
    setNoProject((prev) => ({ ...prev, items: prev.items.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }));
  };
  const updateSubtaskLocal = (taskId, subId, patch) => {
    setChildrenByProject((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((pid) => {
        const node = next[pid];
        if (node?.tasks?.some((t) => t.id === taskId)) {
          next[pid] = {
            ...node,
            tasks: node.tasks.map((t) => (t.id === taskId
              ? { ...t, subtasks: (t.subtasks || []).map((s) => (s.id === subId ? { ...s, ...patch } : s)) }
              : t)),
          };
        }
      });
      return next;
    });
    setAllSubtasks((prev) => (prev ? { ...prev, items: prev.items.map((s) => (s.id === subId ? { ...s, ...patch } : s)) } : prev));
  };
  const removeSubtaskLocal = (taskId, subId) => {
    setChildrenByProject((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((pid) => {
        const node = next[pid];
        if (node?.tasks?.some((t) => t.id === taskId)) {
          next[pid] = { ...node, tasks: node.tasks.map((t) => (t.id === taskId
            ? { ...t, subtasks: (t.subtasks || []).filter((x) => x.id !== subId), subtasks_total: Math.max(0, (t.subtasks_total ?? 1) - 1) }
            : t)) };
        }
      });
      return next;
    });
    setAllSubtasks((prev) => (prev ? { ...prev, items: prev.items.filter((s) => s.id !== subId) } : prev));
  };

  const loadProjectChildren = async (pid) => {
    setChildrenByProject((prev) => ({ ...prev, [pid]: { loading: true, tasks: prev[pid]?.tasks || [] } }));
    try {
      const res = await projectService.getById(pid);
      const ms = res.data?.milestones || [];
      setChildrenByProject((prev) => ({ ...prev, [pid]: { loading: false, tasks: res.data?.tasks || [], milestones: ms } }));
      // Milestones open by default so their tasks stay visible. This runs once per
      // project (toggleProject won't reload an already-loaded one), so a later
      // user collapse of a milestone persists.
      if (ms.length) setExpanded((prev) => new Set([...prev, ...ms.map((m) => `m-${m.id}`)]));
    } catch (err) {
      setChildrenByProject((prev) => ({ ...prev, [pid]: { loading: false, tasks: [], error: getErrorMessage(err, { action: 'load', entity: 'tasks' }) } }));
    }
  };
  // After a change that affects project roll-ups (task add/delete/complete), reload
  // the project's tree + sync its progress/counts onto the project row.
  const refreshProject = async (pid) => {
    try {
      const res = await projectService.getById(pid);
      const proj = res.data || {};
      const tasks = proj.tasks || [];
      // The `show` endpoint returns the tasks but NOT tasks_count/completed_tasks_count
      // (those are withCount-only on `index`), so derive them from the task list.
      // Keep milestones in sync too (dropping them here would erase milestone rows).
      setChildrenByProject((prev) => ({ ...prev, [pid]: { loading: false, tasks, milestones: proj.milestones || [] } }));
      setLocalProjects((prev) => prev.map((x) => (x.id === pid
        ? { ...x, progress: proj.progress, tasks_count: tasks.length, completed_tasks_count: tasks.filter((t) => isTaskCompleted(t.status)).length }
        : x)));
    } catch { /* non-fatal — keep optimistic state */ }
  };

  // Auto-expand the given projects on mount + load their children (used by the
  // scoped single-project Tasks tab so the one project opens expanded).
  useEffect(() => {
    (defaultExpandedProjectIds || []).forEach((id) => { if (!childrenByProject[id]) loadProjectChildren(id); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(defaultExpandedProjectIds || []).join(',')]);

  const toggleKey = (key) => setExpanded((prev) => {
    const n = new Set(prev);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });
  const toggleProject = async (p) => {
    const key = `p-${p.id}`;
    const willExpand = !expanded.has(key);
    toggleKey(key);
    if (willExpand && !childrenByProject[p.id]) await loadProjectChildren(p.id);
  };

  /* ── selection / bulk-delete ──────────────────────────────────── */
  const toggleSelect = (key) => setSelected((prev) => {
    const n = new Set(prev);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });

  /* ── inline editing ───────────────────────────────────────────── */
  const openEditor = (anchorEl, config) => { anchorRef.current = anchorEl; setEditor(config); };
  const closeEditor = () => setEditor(null);
  const openMenu = (anchorEl, config) => { menuAnchorRef.current = anchorEl; setMenu(config); };
  const closeMenu = () => setMenu(null);

  const patchProjectField = (p, key) => async (value) => {
    const v = value === '' ? null : value;
    if (key === 'manager_id') {
      const emp = findEmp(v);
      await projectService.update(p.id, { manager_id: v == null ? null : Number(v) });
      setLocalProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, manager_id: v, manager: emp ? { id: emp.id, name: emp.name, avatar_url: emp.avatar_url } : null } : x)));
    } else {
      await projectService.update(p.id, { [key]: v });
      setLocalProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, [key]: v } : x)));
    }
  };
  const patchTaskField = (t, key, projectId) => async (value) => {
    const v = value === '' ? null : value;
    if (key === 'assigned_to') {
      const emp = findEmp(v);
      await taskService.update(t.id, { assigned_to: v == null ? null : Number(v) });
      updateTaskLocal(t.id, { assigned_to: v, assignee: emp ? { id: emp.id, name: emp.name } : null, assignee_name: emp?.name || null, assignee_avatar_url: emp?.avatar_url || null });
    } else {
      await taskService.update(t.id, { [key]: v });
      updateTaskLocal(t.id, { [key]: v });
      if (key === 'status' && projectId) refreshProject(projectId); // completion changes project progress
      // A project-less task that was just closed/reopened moves in or out of the
      // "No Project" inbox — refetch it (and the flat tabs) so it doesn't linger.
      if (key === 'status' && !projectId) setFlatReload((n) => n + 1);
    }
  };
  const patchMilestoneField = (m, pid, key) => async (value) => {
    const v = value === '' ? null : value;
    // The milestone update endpoint requires `name`, so always send it along.
    await projectService.updateMilestone(pid, m.id, { name: m.name, [key]: v });
    setChildrenByProject((prev) => {
      const node = prev[pid];
      if (!node) return prev;
      return { ...prev, [pid]: { ...node, milestones: (node.milestones || []).map((x) => (x.id === m.id ? { ...x, [key]: v } : x)) } };
    });
  };

  const toggleSubtask = async (taskId, s) => {
    const next = !s.completed;
    updateSubtaskLocal(taskId, s.id, { completed: next });
    try { await taskSubtaskService.update(taskId, s.id, { completed: next }); }
    catch (err) { updateSubtaskLocal(taskId, s.id, { completed: s.completed }); toast.error(getErrorMessage(err, { action: 'update', entity: 'the subtask' })); }
  };

  /* ── delete (single, via ⋮ menu) ──────────────────────────────── */
  const deleteProjectRow = async (p) => {
    const ok = await confirm({ title: t('projects:confirm.deleteProjectTitle'), message: t('projects:confirm.deleteProjectMessage', { name: p.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await projectService.delete(p.id);
      setLocalProjects((prev) => prev.filter((x) => x.id !== p.id));
      setChildrenByProject((prev) => { const n = { ...prev }; delete n[p.id]; return n; });
      setExpanded((prev) => { const n = new Set(prev); n.delete(`p-${p.id}`); return n; });
      setSelected((prev) => { const n = new Set(prev); n.delete(`p-${p.id}`); return n; });
      onChanged?.();
      toast.success(t('projects:toasts.projectDeleted'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the project' })); }
  };
  const deleteTaskRow = async (task, pid) => {
    const ok = await confirm({ title: t('projects:confirm.deleteTaskTitle'), message: t('projects:confirm.deleteTaskMessage', { name: task.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await taskService.delete(task.id);
      setChildrenByProject((prev) => {
        const n = { ...prev };
        Object.keys(n).forEach((k) => { if (n[k]?.tasks?.some((x) => x.id === task.id)) n[k] = { ...n[k], tasks: n[k].tasks.filter((x) => x.id !== task.id) }; });
        return n;
      });
      setAllTasks((prev) => (prev ? { ...prev, items: prev.items.filter((x) => x.id !== task.id) } : prev));
      setNoProject((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== task.id) }));
      setSelected((prev) => { const n = new Set(prev); n.delete(`t-${task.id}`); return n; });
      if (pid) refreshProject(pid);
      toast.success(t('projects:toasts.taskDeleted'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the task' })); }
  };
  const deleteSubtaskRow = async (taskId, s) => {
    const ok = await confirm({ title: t('projects:confirm.deleteSubtaskTitle'), message: t('projects:confirm.deleteSubtaskMessage', { name: s.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    removeSubtaskLocal(taskId, s.id);
    try { await taskSubtaskService.delete(taskId, s.id); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the subtask' })); }
  };
  const deleteMilestoneRow = async (m, pid) => {
    const ok = await confirm({ title: t('projects:confirm.deleteMilestoneTitle'), message: t('projects:confirm.deleteMilestoneMessage', { name: m.name }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await projectService.deleteMilestone(pid, m.id);
      setExpanded((prev) => { const n = new Set(prev); n.delete(`m-${m.id}`); return n; });
      await refreshProject(pid); // re-sync tasks (milestone_id nulled) + remaining milestones
      toast.success(t('projects:toasts.milestoneDeleted'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the milestone' })); }
  };

  const bulkDelete = async (keys) => {
    if (!keys || keys.length === 0) return;
    const projectIds = keys.filter((k) => k.startsWith('p-')).map((k) => Number(k.slice(2)));
    const taskIds = keys.filter((k) => k.startsWith('t-')).map((k) => Number(k.slice(2)));
    const ok = await confirm({
      title: 'Delete selected',
      message: `${t('projects:confirm.bulkDeleteMessage', { count: keys.length })}${projectIds.length ? ` ${t('projects:confirm.bulkDeleteProjectNote')}` : ''}`,
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    // Capture parent projects of deleted tasks before pruning so we can refresh roll-ups.
    const affectedParents = new Set();
    Object.entries(childrenByProject).forEach(([pid, node]) => {
      if (node?.tasks?.some((t) => taskIds.includes(t.id))) affectedParents.add(Number(pid));
    });
    try {
      await Promise.all([
        ...projectIds.map((id) => projectService.delete(id)),
        ...taskIds.map((id) => taskService.delete(id)),
      ]);
      setChildrenByProject((prev) => { const n = { ...prev }; projectIds.forEach((id) => delete n[id]); return n; });
      setExpanded((prev) => { const n = new Set(prev); projectIds.forEach((id) => n.delete(`p-${id}`)); return n; });
      setSelected(new Set());
      // Prune the flat Tasks tab too (it renders from allTasks, not childrenByProject) so
      // deleted rows don't linger as ghosts; bump flatReload to refresh its total/pagination.
      if (taskIds.length) {
        setAllTasks((prev) => (prev ? { ...prev, items: prev.items.filter((x) => !taskIds.includes(x.id)) } : prev));
        setNoProject((prev) => ({ ...prev, items: prev.items.filter((x) => !taskIds.includes(x.id)) }));
        setFlatReload((n) => n + 1);
      }
      affectedParents.forEach((pid) => { if (!projectIds.includes(pid)) refreshProject(pid); });
      onChanged?.();
      toast.success(t('projects:toasts.bulkDeleted', { count: keys.length }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the selected items' }));
      onChanged?.();
    }
  };

  /* ── inline create ────────────────────────────────────────────── */
  const startAddTask = async (p) => {
    if (!expanded.has(`p-${p.id}`)) await toggleProject(p);
    setAdder({ kind: 'task', projectId: p.id });
    setAdderValue('');
  };
  // Add a task straight into the "No Project" inbox (project_id null).
  const startAddTaskNoProject = () => {
    setExpanded((prev) => new Set([...prev, NO_PROJECT_KEY]));
    setAdder({ kind: 'task', projectId: null });
    setAdderValue('');
  };
  const startAddSubtask = (projectId, taskId) => {
    if (!expanded.has(`t-${taskId}`)) toggleKey(`t-${taskId}`);
    setAdder({ kind: 'subtask', projectId, taskId });
    setAdderValue('');
  };
  const startAddTaskInMilestone = (p, m) => {
    if (!expanded.has(`m-${m.id}`)) toggleKey(`m-${m.id}`);
    setAdder({ kind: 'task', projectId: p.id, milestoneId: m.id });
    setAdderValue('');
  };
  const submitAdder = async () => {
    // One create per click: a slow server used to let "Add" (or Enter) fire
    // several identical creates before the first one answered. The ref catches
    // repeats inside the same tick (before React re-renders the disabled state).
    if (adderSaving || adderBusyRef.current) return;
    const title = adderValue.trim();
    if (!title || !adder) { setAdder(null); return; }
    adderBusyRef.current = true;
    setAdderSaving(true);
    try {
      if (adder.kind === 'task') {
        await taskService.create({ project_id: adder.projectId ?? null, milestone_id: adder.milestoneId ?? null, title, status: 'todo', priority: 'medium' });
        if (adder.projectId) await refreshProject(adder.projectId);
        setFlatReload((n) => n + 1); // refetch the flat Tasks tab + the No Project inbox so the new task shows
        onChanged?.();
      } else {
        const res = await taskSubtaskService.create(adder.taskId, { title });
        const created = res.data || res;
        setChildrenByProject((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((pid) => {
            const node = next[pid];
            if (node?.tasks?.some((t) => t.id === adder.taskId)) {
              next[pid] = { ...node, tasks: node.tasks.map((t) => (t.id === adder.taskId
                ? { ...t, subtasks: [...(t.subtasks || []), created], subtasks_total: (t.subtasks_total ?? (t.subtasks?.length || 0)) + 1 }
                : t)) };
            }
          });
          return next;
        });
        setFlatReload((n) => n + 1); // refetch the flat Subtasks tab
      }
      setAdder(null);
      setAdderValue('');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: adder.kind === 'task' ? 'the task' : 'the subtask' }));
    } finally {
      adderBusyRef.current = false;
      setAdderSaving(false);
    }
  };

  /* ── flatten to rows ──────────────────────────────────────────── */
  const rows = useMemo(() => {
    const out = [];
    const visibleProjects = localProjects.filter((p) => showCompleted || !isProjectDone(p));

    if (tab === 'projects') {
      visibleProjects.forEach((p) => out.push({ key: `p-${p.id}`, type: 'project', depth: 0, project: p }));
      return out;
    }
    if (tab === 'tasks') {
      const items = (allTasks?.items || []).filter((t) => showCompleted || !isTaskDone(t));
      items.forEach((t) => out.push({ key: `t-${t.id}`, type: 'task', depth: 0, task: t, projectId: t.project_id, flat: true }));
      return out;
    }
    if (tab === 'subtasks') {
      const items = (allSubtasks?.items || []).filter((s) => showCompleted || !s.completed);
      items.forEach((s) => out.push({ key: `s-${s.id}`, type: 'subtask', depth: 0, subtask: s, taskId: s.task_id, flat: true }));
      return out;
    }

    // Emit a task row + its subtask adder/rows/empty-note, at a milestone- or
    // project-relative depth (subtasks land one level deeper).
    const pushTask = (t, pid, depth) => {
      const tExpanded = expanded.has(`t-${t.id}`);
      const hasSubs = taskHasSubs(t) || (adder?.kind === 'subtask' && adder.taskId === t.id);
      out.push({ key: `t-${t.id}`, type: 'task', depth, task: t, projectId: pid, expandable: hasSubs, expanded: tExpanded });
      if (!tExpanded) return;
      const subs = (t.subtasks || []).filter((s) => showCompleted || !s.completed);
      if (adder?.kind === 'subtask' && adder.taskId === t.id) out.push({ key: `add-s-${t.id}`, type: 'adder', depth: depth + 1 });
      subs.forEach((s) => out.push({ key: `s-${s.id}`, type: 'subtask', depth: depth + 1, subtask: s, taskId: t.id, projectId: pid }));
      if (subs.length === 0 && !(adder?.kind === 'subtask' && adder.taskId === t.id)) out.push({ key: `t-${t.id}-e`, type: 'note', depth: depth + 1, label: 'No subtasks' });
    };

    visibleProjects.forEach((p) => {
      const pExpanded = expanded.has(`p-${p.id}`);
      out.push({ key: `p-${p.id}`, type: 'project', depth: 0, project: p, expandable: true, expanded: pExpanded });
      if (!pExpanded) return;
      const node = childrenByProject[p.id];
      if (!node || node.loading) { out.push({ key: `p-${p.id}-l`, type: 'note', depth: 1, label: t('common:actions.loading') }); return; }
      if (node.error) { out.push({ key: `p-${p.id}-err`, type: 'note', depth: 1, label: node.error }); return; }

      const allTasks = node.tasks || [];
      const visibleTasks = allTasks.filter((t) => showCompleted || !isTaskDone(t));
      const milestones = node.milestones || [];
      const knownMids = new Set(milestones.map((m) => String(m.id)));
      // Tasks with no milestone (or pointing at one that no longer exists) stay under the project.
      const ungrouped = visibleTasks.filter((t) => { const k = String(t.milestone_id ?? ''); return k === '' || !knownMids.has(k); });
      // Unfiltered count so the empty-note can tell "genuinely empty" from "all completed & hidden".
      const ungroupedTotal = allTasks.filter((t) => { const k = String(t.milestone_id ?? ''); return k === '' || !knownMids.has(k); }).length;
      const projectAdding = adder?.kind === 'task' && adder.projectId === p.id && !adder.milestoneId;

      // Milestones first — each groups its own tasks. Counts/progress are derived from
      // the SAME task list the rows render from (node.tasks), so the header updates
      // optimistically on inline edits and can never disagree with the visible rows.
      milestones.forEach((m) => {
        const mExpanded = expanded.has(`m-${m.id}`);
        const mAll = allTasks.filter((t) => String(t.milestone_id ?? '') === String(m.id));
        const total = mAll.length;
        const done = mAll.filter((t) => isTaskCompleted(t.status)).length;
        const progress = total > 0 ? Math.round((done / total) * 100) : Math.round(m.progress || 0);
        out.push({ key: `m-${m.id}`, type: 'milestone', depth: 1, milestone: m, project: p, projectId: p.id, expandable: true, expanded: mExpanded, taskCount: total, completedCount: done, progress });
        if (!mExpanded) return;
        const mVisible = mAll.filter((t) => showCompleted || !isTaskDone(t));
        const mAdding = adder?.kind === 'task' && adder.milestoneId === m.id;
        if (mAdding) out.push({ key: `add-t-${p.id}-m-${m.id}`, type: 'adder', depth: 2 });
        if (mVisible.length === 0 && !mAdding) out.push({ key: `m-${m.id}-e`, type: 'note', depth: 2, label: total === 0 ? 'No tasks' : 'All tasks completed' });
        mVisible.forEach((t) => pushTask(t, p.id, 2));
      });

      // Then ungrouped tasks directly under the project (unchanged look).
      if (projectAdding) out.push({ key: `add-t-${p.id}`, type: 'adder', depth: 1 });
      if (milestones.length === 0 && ungrouped.length === 0 && !projectAdding) {
        out.push({ key: `p-${p.id}-e`, type: 'note', depth: 1, label: ungroupedTotal === 0 ? 'No tasks yet' : 'All tasks completed' });
      } else {
        ungrouped.forEach((t) => pushTask(t, p.id, 1));
      }
    });

    // "No Project" inbox (global page only): tasks that belong to no project sit
    // at the root so they never fall out of the outline, and the adder can file
    // a task here without opening a project first.
    if (!scoped) {
      const inboxAll = noProject.items || [];
      const inboxVisible = inboxAll.filter((t) => showCompleted || !isTaskDone(t));
      const inboxAdding = adder?.kind === 'task' && adder.projectId == null && !adder.milestoneId;
      if (inboxVisible.length > 0 || inboxAdding || noProject.loading) {
        const nExpanded = expanded.has(NO_PROJECT_KEY);
        const doneCount = inboxAll.filter((t) => isTaskCompleted(t.status)).length;
        out.push({
          key: NO_PROJECT_KEY, type: 'noproject', depth: 0, expandable: true, expanded: nExpanded,
          taskCount: inboxAll.length, openCount: inboxVisible.length, completedCount: doneCount,
          progress: inboxAll.length ? Math.round(inboxAll.reduce((sum, t) => sum + taskProgress(t), 0) / inboxAll.length) : 0,
        });
        if (nExpanded) {
          if (inboxAdding) out.push({ key: 'add-t-none', type: 'adder', depth: 1 });
          if (noProject.loading && inboxVisible.length === 0) out.push({ key: `${NO_PROJECT_KEY}-l`, type: 'note', depth: 1, label: t('common:actions.loading') });
          inboxVisible.forEach((t) => pushTask(t, null, 1));
        }
      }
    }
    return out;
  }, [localProjects, tab, showCompleted, expanded, childrenByProject, allTasks, allSubtasks, adder, noProject, scoped]);

  // Selectable rows = project/task rows currently visible.
  const selectableKeys = useMemo(
    () => rows.filter((r) => r.type === 'project' || r.type === 'task')
      .map((r) => (r.type === 'project' ? `p-${r.project.id}` : `t-${r.task.id}`)),
    [rows],
  );
  const allSelected = selectableKeys.length > 0 && selectableKeys.every((k) => selected.has(k));
  const someSelected = selectableKeys.some((k) => selected.has(k));
  // Only count/act on selections that are still VISIBLE (a task selected then
  // collapsed away leaves a lingering key — don't count or delete what's hidden).
  const effectiveSelected = useMemo(() => selectableKeys.filter((k) => selected.has(k)), [selectableKeys, selected]);
  const toggleSelectAll = () => setSelected((prev) => {
    const n = new Set(prev);
    if (allSelected) selectableKeys.forEach((k) => n.delete(k));
    else selectableKeys.forEach((k) => n.add(k));
    return n;
  });

  /* ── bulk edit (homogeneous selections only) + export ─────────────── */
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkApplying, setBulkApplying] = useState(false);
  // 'p' = all projects, 't' = all tasks, null = mixed (Edit hidden — one status/
  // priority value can't span both types' enums).
  const selectedKind = useMemo(() => {
    const kinds = new Set(effectiveSelected.map((k) => k.charAt(0)));
    return kinds.size === 1 ? [...kinds][0] : null;
  }, [effectiveSelected]);
  const employeeOpts = useMemo(
    () => [{ value: BULK_UNASSIGNED, label: t('projects:tasks.unassigned') }, ...(employees || []).map((e) => ({ value: String(e.id), label: e.name }))],
    [employees],
  );
  const bulkEditFields = useMemo(() => {
    if (selectedKind === 'p') return [
      { key: 'status', label: t('projects:fields.status'), options: PROJECT_STATUS_OPTIONS },
      { key: 'priority', label: t('projects:fields.priority'), options: PROJECT_PRIORITY_OPTIONS },
      { key: 'manager_id', label: t('projects:fields.manager'), options: employeeOpts },
      { key: 'visibility', label: t('projects:fields.projectVisibility'), options: PROJECT_VISIBILITY_OPTIONS },
    ];
    if (selectedKind === 't') return [
      { key: 'status', label: t('projects:fields.status'), options: TASK_STATUS_OPTIONS },
      { key: 'priority', label: t('projects:fields.priority'), options: TASK_PRIORITY_OPTIONS },
      { key: 'assigned_to', label: t('projects:fields.assignee'), options: employeeOpts },
    ];
    return [];
  }, [selectedKind, employeeOpts]);

  const bulkExportSelected = () => {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const data = effectiveSelected.map((k) => {
      const r = byKey.get(k);
      if (!r) return null;
      if (r.type === 'project') {
        const p = r.project;
        return { type: 'Project', name: p.name, status: PROJECT_STATUS_LABELS[p.status] || p.status || '', priority: p.priority || '', owner: p.manager?.name || '', due: p.due_date || p.end_date || '', progress: p.progress != null ? `${p.progress}%` : '' };
      }
      const t = r.task;
      return { type: 'Task', name: t.title, status: TASK_STATUS_LABELS[t.status] || t.status || '', priority: t.priority || '', owner: t.assignee?.name || t.assigned_user?.name || '', due: t.due_date || '', progress: '' };
    }).filter(Boolean);
    exportRowsToCsv(data, [
      { key: 'type', label: t('projects:fields.type') }, { key: 'name', label: t('projects:fields.name') }, { key: 'status', label: t('projects:fields.status') },
      { key: 'priority', label: t('projects:fields.priority') }, { key: 'owner', label: t('projects:fields.owner') },
      { key: 'due', label: t('projects:tasks.due') }, { key: 'progress', label: t('projects:fields.progress') },
    ], 'selected');
  };

  const applyBulkEdit = async (patch) => {
    if (!effectiveSelected.length || !patch || Object.keys(patch).length === 0) return;
    const ids = effectiveSelected.map((k) => Number(k.slice(2)));
    const svc = selectedKind === 'p' ? projectService : taskService;
    setBulkApplying(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => svc.update(id, patch)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed === 0) toast.success(t('projects:toasts.bulkUpdated', { count: ids.length }));
      else if (failed === ids.length) toast.error('Couldn’t update the selected items. Please try again.');
      else toast.error(t('projects:toasts.bulkPartial', { done: ids.length - failed, failed }));
      setBulkEditOpen(false);
      setSelected(new Set());
      if (selectedKind === 't') {
        const parents = new Set();
        Object.entries(childrenByProject).forEach(([pid, node]) => {
          if (node?.tasks?.some((t) => ids.includes(t.id))) parents.add(Number(pid));
        });
        parents.forEach((pid) => refreshProject(pid));
        setFlatReload((n) => n + 1); // refresh the flat Tasks tab rows (sourced from allTasks, not childrenByProject)
      }
      onChanged?.();
    } finally {
      setBulkApplying(false);
    }
  };

  /* ── cell renderers ───────────────────────────────────────────── */
  const selectCell = (key) => (
    <div className="flex items-center justify-center">
      <Checkbox checked={selected.has(key)} onChange={() => toggleSelect(key)} aria-label={t('projects:tree.selectRow')} />
    </div>
  );
  const ownerCell = (name, avatarUrl, onEdit) => (
    <div className={HIDE_SM}>
      <button type="button" onClick={onEdit} disabled={!onEdit} className={`flex items-center gap-2 ${editCellClass} ${onEdit ? '' : 'cursor-default hover:bg-transparent'}`}>
        {name
          ? <><UserAvatar user={{ name, avatar_url: avatarUrl }} size={22} /><span className="truncate text-slate-700">{name}</span></>
          : <span className="text-slate-400">{t('projects:tasks.unassigned')}</span>}
      </button>
    </div>
  );
  const badgeCell = (label, color, onEdit) => (
    <button type="button" onClick={onEdit} className={editCellClass}>
      <Badge color={color || 'gray'}>{label}</Badge>
    </button>
  );
  const priorityCell = (priority, onEdit) => (
    <div className={HIDE_SM}>
      <button type="button" onClick={onEdit} className={editCellClass}>
        <PriorityIndicator priority={priority} />
      </button>
    </div>
  );
  const dateCell = (value, onEdit) => (
    <div className={HIDE_SM}>
      <button type="button" onClick={onEdit} className={`${editCellClass} text-slate-600`}>
        {value ? formatDate(value) : <span className="text-slate-400">—</span>}
      </button>
    </div>
  );
  const actionsCell = (config) => (
    <div className="flex justify-end pe-1 md:pr-2">
      <button type="button" title={t('common:actions.actions')} onClick={(e) => openMenu(e.currentTarget, config)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
        <DotsIcon />
      </button>
    </div>
  );

  const renderRow = (r) => {
    const indent = { paddingLeft: `${8 + r.depth * 22}px` };
    const noteIndent = { paddingLeft: `${48 + r.depth * 22}px` };

    if (r.type === 'note') {
      return (
        <div key={r.key} className="border-b border-slate-50">
          <div style={noteIndent} className="py-2 text-xs italic text-slate-400">{r.label}</div>
        </div>
      );
    }

    if (r.type === 'adder') {
      return (
        <div key={r.key} className="border-b border-slate-50 bg-slate-50/60">
          <div style={noteIndent} className="flex items-center gap-2 py-1.5 pe-3">
            <Input
              id={`tree-adder-${r.key}`}
              autoFocus
              value={adderValue}
              onChange={(e) => setAdderValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitAdder(); if (e.key === 'Escape' && !adderSaving) { setAdder(null); setAdderValue(''); } }}
              placeholder={adder?.kind === 'task' ? 'New task title…' : 'New subtask title…'}
              aria-label={adder?.kind === 'task' ? 'New task title' : 'New subtask title'}
              className="min-w-0 flex-1"
              disabled={adderSaving}
            />
            <Button size="sm" onClick={submitAdder} disabled={adderSaving || !adderValue.trim()}>{adderSaving ? 'Adding…' : 'Add'}</Button>
            <Button size="sm" variant="ghost" disabled={adderSaving} onClick={() => { setAdder(null); setAdderValue(''); }}>{t('common:actions.cancel')}</Button>
          </div>
        </div>
      );
    }

    if (r.type === 'project') {
      const p = r.project;
      return (
        <div key={r.key} className={`${GRID} border-b border-slate-100 hover:bg-slate-50/60`}>
          {selectCell(`p-${p.id}`)}
          <div style={indent} className="flex min-w-0 items-center gap-1.5 py-2 pe-2">
            {r.expandable
              ? <button type="button" onClick={() => toggleProject(p)} className="rounded p-0.5 hover:bg-slate-200"><Chevron open={r.expanded} /></button>
              : <span className="w-4" />}
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => navigate(`/projects/${p.id}`)} className="truncate text-start text-sm font-semibold text-slate-800 hover:text-primary-600">{p.name}</button>
                <button type="button" title="Add task" onClick={() => startAddTask(p)} className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-base leading-none text-slate-400 hover:bg-primary-50 hover:text-primary-600">+</button>
              </div>
            </div>
          </div>
          <div className={HIDE_SM}><Badge color={TYPE_BADGE.project}>{TYPE_LABEL.project}</Badge></div>
          {ownerCell(p.manager?.name, p.manager?.avatar_url, (e) => openEditor(e.currentTarget, { id: `p-${p.id}-owner`, editType: 'select', label: t('projects:fields.manager'), options: empOptions, value: String(p.manager_id ?? ''), onSave: async (v) => { await patchProjectField(p, 'manager_id')(v); closeEditor(); } }))}
          {badgeCell(PROJECT_STATUS_LABELS[p.status] || p.status, PROJECT_STATUS_BADGE_COLOR[p.status], (e) => openEditor(e.currentTarget, { id: `p-${p.id}-status`, editType: 'select', label: t('projects:fields.status'), options: PROJECT_STATUS_OPTIONS.filter((o) => o.value), value: p.status, onSave: async (v) => { await patchProjectField(p, 'status')(v); closeEditor(); } }))}
          {priorityCell(p.priority, (e) => openEditor(e.currentTarget, { id: `p-${p.id}-prio`, editType: 'select', label: t('projects:fields.priority'), options: PROJECT_PRIORITY_EDIT_OPTIONS, value: p.priority || '', onSave: async (v) => { await patchProjectField(p, 'priority')(v); closeEditor(); } }))}
          {dateCell(p.start_date, (e) => openEditor(e.currentTarget, { id: `p-${p.id}-sd`, editType: 'date', label: 'Start date', value: p.start_date, onSave: async (v) => { await patchProjectField(p, 'start_date')(v); closeEditor(); } }))}
          {dateCell(p.due_date, (e) => openEditor(e.currentTarget, { id: `p-${p.id}-dd`, editType: 'date', label: 'Due date', value: p.due_date, onSave: async (v) => { await patchProjectField(p, 'due_date')(v); closeEditor(); } }))}
          <div className={`${HIDE_SM} px-1.5`}>
            <div className="flex flex-col gap-0.5 py-0.5">
              <ProgressBar value={p.progress} />
              <ProjectHealthBadge health={p.health} />
            </div>
          </div>
          {actionsCell({ id: `p-${p.id}-menu`, items: [
            { label: 'Open', onClick: () => navigate(`/projects/${p.id}`) },
            { label: t('common:actions.edit'), onClick: () => navigate(`/projects/${p.id}?edit=1`) },
            { label: t('common:actions.delete'), danger: true, onClick: () => deleteProjectRow(p) },
          ] })}
        </div>
      );
    }

    if (r.type === 'milestone') {
      const m = r.milestone;
      const p = r.project;
      // 'overdue' is a DERIVED display state (mirrors MilestonesTab): shown as a red badge
      // when past due & not completed, but never a stored/selectable value (editor omits it).
      const mOverdue = m.due_date && m.status !== 'completed' && new Date(m.due_date) < new Date();
      const mStatusLabel = mOverdue ? MILESTONE_STATUS_LABELS.overdue : (MILESTONE_STATUS_LABELS[m.status] || m.status);
      const mStatusColor = mOverdue ? MILESTONE_STATUS_BADGE_COLOR.overdue : MILESTONE_STATUS_BADGE_COLOR[m.status];
      return (
        <div key={r.key} className={`${GRID} border-b border-slate-100 bg-slate-50/40 hover:bg-slate-50/70`}>
          <div />
          <div style={indent} className="flex min-w-0 items-center gap-1.5 py-2 pe-2">
            <button type="button" onClick={() => toggleKey(`m-${m.id}`)} className="rounded p-0.5 hover:bg-slate-200"><Chevron open={r.expanded} /></button>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => toggleKey(`m-${m.id}`)} className="truncate text-start text-sm font-semibold text-slate-700 hover:text-primary-600">{m.name}</button>
                <button type="button" title="Add task" onClick={() => startAddTaskInMilestone(p, m)} className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-base leading-none text-slate-400 hover:bg-primary-50 hover:text-primary-600">+</button>
              </div>
            </div>
          </div>
          <div className={HIDE_SM}><Badge color={TYPE_BADGE.milestone}>{TYPE_LABEL.milestone}</Badge></div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          {badgeCell(mStatusLabel, mStatusColor, (e) => openEditor(e.currentTarget, { id: `m-${m.id}-status`, editType: 'select', label: t('projects:fields.status'), options: MILESTONE_STATUS_SELECT_OPTIONS, value: m.status, onSave: async (v) => { await patchMilestoneField(m, p.id, 'status')(v); closeEditor(); } }))}
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          {dateCell(m.due_date, (e) => openEditor(e.currentTarget, { id: `m-${m.id}-dd`, editType: 'date', label: 'Due date', value: m.due_date, onSave: async (v) => { await patchMilestoneField(m, p.id, 'due_date')(v); closeEditor(); } }))}
          <div className={`${HIDE_SM} px-1.5`}><ProgressBar value={r.progress} /></div>
          {actionsCell({ id: `m-${m.id}-menu`, items: [
            { label: t('common:actions.delete'), danger: true, onClick: () => deleteMilestoneRow(m, p.id) },
          ] })}
        </div>
      );
    }

    if (r.type === 'noproject') {
      return (
        <div key={r.key} className={`${GRID} border-b border-slate-100 bg-slate-50/40 hover:bg-slate-50/80`}>
          <div />
          <div style={indent} className="flex min-w-0 items-center gap-1.5 py-2 pe-2">
            <button type="button" onClick={() => toggleKey(NO_PROJECT_KEY)} className="rounded p-0.5 hover:bg-slate-200"><Chevron open={r.expanded} /></button>
            <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 13.5h3.86a2.25 2.25 0 0 1 2.012 1.244l.256.512a2.25 2.25 0 0 0 2.013 1.244h3.218a2.25 2.25 0 0 0 2.013-1.244l.256-.512a2.25 2.25 0 0 1 2.013-1.244h3.859m-19.5.338V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 0 0-2.15-1.588H6.911a2.25 2.25 0 0 0-2.15 1.588L2.35 13.177a2.25 2.25 0 0 0-.1.661Z" />
            </svg>
            <span className="truncate text-sm font-semibold text-slate-700">{t('projects:workspace.noProject')}</span>
            <span className="shrink-0 text-xs text-slate-400">· {r.openCount} open{r.taskCount > r.openCount ? ` of ${r.taskCount}` : ''}</span>
            <button type="button" title={t('projects:tasks.addTaskNoProject')} onClick={startAddTaskNoProject} className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-primary-50 hover:text-primary-600">+</button>
          </div>
          <div className={HIDE_SM}><Badge color="gray">{t('projects:tasks.inbox')}</Badge></div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          <div className="px-1.5">{dash}</div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
          <div className={`${HIDE_SM} px-1.5`}><ProgressBar value={r.progress} /></div>
          <div />
        </div>
      );
    }

    if (r.type === 'task') {
      const rowTask = r.task;
      const pid = r.projectId;
      return (
        <div key={r.key} className={`${GRID} border-b border-slate-100 hover:bg-slate-50/60`}>
          {selectCell(`t-${rowTask.id}`)}
          <div style={indent} className="flex min-w-0 items-center gap-1.5 py-2 pe-2">
            {r.expandable
              ? <button type="button" onClick={() => toggleKey(`t-${rowTask.id}`)} className="rounded p-0.5 hover:bg-slate-200"><Chevron open={r.expanded} /></button>
              : <span className="w-4" />}
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <button type="button" onClick={() => navigate(`/tasks/${rowTask.id}`)} className="min-w-0 truncate text-start text-sm text-slate-800 hover:text-primary-600">{rowTask.title}</button>
              {r.flat && rowTask.project_name ? <span className="shrink-0 truncate text-xs text-slate-400">· {rowTask.project_name}</span> : null}
              {!r.flat ? <button type="button" title="Add subtask" onClick={() => startAddSubtask(pid, rowTask.id)} className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-primary-50 hover:text-primary-600">+</button> : null}
            </div>
          </div>
          <div className={HIDE_SM}><Badge color={TYPE_BADGE.task}>{TYPE_LABEL.task}</Badge></div>
          {ownerCell(rowTask.assignee?.name || rowTask.assignee_name, rowTask.assignee?.avatar_url || rowTask.assignee_avatar_url, (e) => openEditor(e.currentTarget, { id: `t-${rowTask.id}-owner`, editType: 'select', label: t('projects:fields.assignee'), options: empOptions, value: String(rowTask.assigned_to ?? ''), onSave: async (v) => { await patchTaskField(rowTask, 'assigned_to', pid)(v); closeEditor(); } }))}
          <button type="button" onClick={(e) => openEditor(e.currentTarget, { id: `t-${rowTask.id}-status`, editType: 'select', label: t('projects:fields.status'), options: TASK_STATUS_EDIT_OPTIONS, value: rowTask.status, onSave: async (v) => { await patchTaskField(rowTask, 'status', pid)(v); closeEditor(); } })} className={editCellClass}>
            <TaskStatusBadge status={rowTask.status} />
          </button>
          {priorityCell(rowTask.priority, (e) => openEditor(e.currentTarget, { id: `t-${rowTask.id}-prio`, editType: 'select', label: t('projects:fields.priority'), options: TASK_PRIORITY_EDIT_OPTIONS, value: rowTask.priority || 'none', onSave: async (v) => { await patchTaskField(rowTask, 'priority', pid)(v); closeEditor(); } }))}
          {dateCell(rowTask.start_date, (e) => openEditor(e.currentTarget, { id: `t-${rowTask.id}-sd`, editType: 'date', label: 'Start date', value: rowTask.start_date, onSave: async (v) => { await patchTaskField(rowTask, 'start_date', pid)(v); closeEditor(); } }))}
          {dateCell(rowTask.due_date, (e) => openEditor(e.currentTarget, { id: `t-${rowTask.id}-dd`, editType: 'date', label: 'Due date', value: rowTask.due_date, onSave: async (v) => { await patchTaskField(rowTask, 'due_date', pid)(v); closeEditor(); } }))}
          <div className={`${HIDE_SM} px-1.5`}><ProgressBar value={taskProgress(rowTask)} /></div>
          {actionsCell({ id: `t-${rowTask.id}-menu`, items: [
            { label: 'Open', onClick: () => navigate(`/tasks/${rowTask.id}`) },
            { label: t('common:actions.delete'), danger: true, onClick: () => deleteTaskRow(rowTask, pid) },
          ] })}
        </div>
      );
    }

    // subtask (lightweight: title + complete toggle; derived status/progress)
    const s = r.subtask;
    const done = !!s.completed;
    return (
      <div key={r.key} className={`${GRID} border-b border-slate-50 hover:bg-slate-50/60`}>
        <div />
        <div style={indent} className="flex min-w-0 items-center gap-2 py-2 pe-2">
          {!r.flat ? <span className="w-4 shrink-0" /> : null}
          <Checkbox checked={done} onChange={() => toggleSubtask(r.taskId, s)} aria-label={t('projects:tasks.toggleSubtask')} />
          <span className={`truncate text-sm ${done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{s.title}</span>
          {r.flat && s.project_name ? <span className="shrink-0 truncate text-xs text-slate-400">· {s.project_name}</span> : null}
        </div>
        <div className={HIDE_SM}><Badge color={TYPE_BADGE.subtask}>{TYPE_LABEL.subtask}</Badge></div>
        <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
        <div className="px-1.5"><Badge color={done ? 'green' : 'gray'}>{done ? 'Completed' : 'To Do'}</Badge></div>
        <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
        <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
        <div className={`${HIDE_SM} px-1.5`}>{dash}</div>
        <div className={`${HIDE_SM} px-1.5`}><ProgressBar value={done ? 100 : 0} /></div>
        {actionsCell({ id: `s-${s.id}-menu`, items: [
          { label: t('common:actions.delete'), danger: true, onClick: () => deleteSubtaskRow(r.taskId, s) },
        ] })}
      </div>
    );
  };

  // Footer pagination is per-tab: All/Projects use the projects pagination passed in;
  // the flat Tasks/Subtasks tabs drive their own server pagination.
  let footerPagination = null;
  let footerOnPage = null;
  let footerOnPerPage = null;
  if (tab === 'all' || tab === 'projects') {
    footerPagination = pagination;
    footerOnPage = onPageChange;
    footerOnPerPage = onPerPageChange;
  } else if (tab === 'tasks') {
    footerPagination = allTasks?.pagination;
    footerOnPage = (p) => setTasksPage(p);
    footerOnPerPage = (pp) => { setTasksPerPage(pp); setTasksPage(1); };
  } else if (tab === 'subtasks') {
    footerPagination = allSubtasks?.pagination;
    footerOnPage = (p) => setSubtasksPage(p);
    footerOnPerPage = (pp) => { setSubtasksPerPage(pp); setSubtasksPage(1); };
  }
  const showFooter = !!footerPagination && (footerPagination.total ?? 0) > 0;
  const tabLoading = (tab === 'tasks' && allTasks?.loading) || (tab === 'subtasks' && allSubtasks?.loading);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Sub-tabs + show-completed */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {scoped ? null : TABS.map((tb) => (
            <button
              key={tb.key}
              type="button"
              onClick={() => { setTab(tb.key); setSelected(new Set()); }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${tab === tb.key ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              {tb.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-600" title={t('projects:tasks.showClosedHint')}>
          <Checkbox checked={showCompleted} onChange={(e) => setShowCompleted(e.target.checked)} aria-label={t('projects:tasks.showClosedTasks')} />
          <button type="button" onClick={() => setShowCompleted((v) => !v)} className="cursor-pointer">{t('projects:tasks.showClosed')}</button>
        </div>
      </div>

      {/* Bulk-action bar — pinned to the TOP (matches the table view) */}
      {effectiveSelected.length > 0 ? (
        <BulkActionBar
          selectedCount={effectiveSelected.length}
          actions={[
            { label: 'Export selected', onClick: bulkExportSelected },
            ...(selectedKind ? [{ label: t('common:actions.edit'), icon: BULK_EDIT_ICON, onClick: () => setBulkEditOpen(true) }] : []),
            { label: t('common:actions.delete'), variant: 'danger', onClick: () => bulkDelete(effectiveSelected) },
          ]}
          onClearSelection={() => setSelected(new Set())}
        />
      ) : null}

      <BulkEditModal
        isOpen={bulkEditOpen}
        onClose={() => setBulkEditOpen(false)}
        count={effectiveSelected.length}
        entityLabel={selectedKind === 'p' ? 'projects' : 'tasks'}
        fields={bulkEditFields}
        applying={bulkApplying}
        onApply={applyBulkEdit}
      />

      {/* Header */}
      <div className={`${GRID} border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500`}>
        <div className="flex items-center justify-center py-2">
          <Checkbox
            checked={allSelected}
            indeterminate={someSelected && !allSelected}
            onChange={toggleSelectAll}
            disabled={selectableKeys.length === 0}
            aria-label={t('common:actions.selectAll')}
            className={selectableKeys.length === 0 ? 'opacity-40' : ''}
          />
        </div>
        <div className="py-2 ps-1">{t('projects:fields.name')}</div>
        <div className={`${HIDE_SM} py-2`}>{t('projects:fields.type')}</div>
        <div className={`${HIDE_SM} py-2`}>{t('projects:fields.owner')}</div>
        <div className="py-2">{t('projects:fields.status')}</div>
        <div className={`${HIDE_SM} py-2`}>{t('projects:fields.priority')}</div>
        <div className={`${HIDE_SM} py-2`}>Start</div>
        <div className={`${HIDE_SM} py-2`}>{t('projects:tasks.due')}</div>
        <div className={`${HIDE_SM} py-2`}>{t('projects:fields.progress')}</div>
        <div className="py-2 pe-1 text-end md:pr-2"><span className={HIDE_SM}>{t('common:actions.actions')}</span></div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-auto">
        {loading && localProjects.length === 0 ? (
          <LoadingState message="Loading…" className="py-12" spinnerClassName="h-8 w-8" />
        ) : rows.length === 0 ? (
          tabLoading || (tab === 'all' && !scoped && noProject.loading && !noProject.loaded) ? (
            <LoadingState message="Loading…" className="py-12" spinnerClassName="h-8 w-8" />
          ) : (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="text-sm text-slate-500">
                {tab === 'projects' ? 'No projects yet.'
                  : tab === 'tasks' ? 'No tasks yet.'
                  : tab === 'subtasks' ? 'No subtasks yet.'
                  : scoped ? 'No tasks in this project yet.'
                  : 'No projects or tasks yet.'}
                {' '}
                {showCompleted ? '' : 'Closed items are hidden — turn on “Show Closed” to include them.'}
              </p>
              {!scoped && tab !== 'subtasks' ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {tab !== 'projects' ? (
                    <Button size="sm" variant="secondary" onClick={() => { if (tab !== 'all') setTab('all'); startAddTaskNoProject(); }}>{t('projects:actions.addTask')}</Button>
                  ) : null}
                  {tab !== 'tasks' ? (
                    <Button size="sm" onClick={() => navigate('/projects?action=create')}>{t('projects:actions.addProject')}</Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        ) : (
          rows.map(renderRow)
        )}
      </div>

      {showFooter ? (
        <TablePagination
          currentPage={footerPagination.current_page}
          lastPage={footerPagination.last_page}
          perPage={footerPagination.per_page}
          total={footerPagination.total}
          onPageChange={footerOnPage}
          onPerPageChange={footerOnPerPage}
        />
      ) : null}

      {editor ? (
        <FloatingPopover key={editor.id} open anchorRef={anchorRef} onClose={closeEditor} placement="bottom-start" zIndex={90}>
          <CellEditor
            editType={editor.editType}
            label={editor.label}
            options={editor.options || []}
            initialValue={editor.value}
            onSave={editor.onSave}
            onCancel={closeEditor}
          />
        </FloatingPopover>
      ) : null}

      {menu ? (
        <FloatingPopover key={menu.id} open anchorRef={menuAnchorRef} onClose={closeMenu} placement="bottom-end" zIndex={90}>
          <div className="min-w-[140px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
            {menu.items.map((it) => (
              <button
                key={it.label}
                type="button"
                onClick={() => { closeMenu(); it.onClick(); }}
                className={`flex w-full items-center px-3 py-1.5 text-start text-sm ${it.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'}`}
              >
                {it.label}
              </button>
            ))}
          </div>
        </FloatingPopover>
      ) : null}

      <ConfirmDialogEl />
    </div>
  );
}
