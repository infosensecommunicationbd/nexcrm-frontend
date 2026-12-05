import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Button, Input, Select, Textarea, Badge, Modal, Spinner, Checkbox, TaskStatusBadge, withStatusDots } from '../../components';
import useDefinitionColumns from '../../components/custom-fields/useDefinitionColumns';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import companyService from '../../services/companyService';
import contactService from '../../services/contactService';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import Tooltip from '../../components/ui/Tooltip';
import useFieldDefinitions from '../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import TasksWorkspace, { resolveStoredViewType } from './TasksWorkspace';
import ProjectTreeView from '../projects/ProjectTreeView';
import PriorityIndicator, { withPriorityIcons } from '../../components/ui/PriorityIndicator';
import TaskCardMeta from './TaskCardMeta';
import UserAvatar from '../../components/ui/UserAvatar';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import BulkEditModal, { BULK_UNASSIGNED, BULK_EDIT_ICON } from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import exportRowsToCsv, { fetchAllPages } from '../../utils/exportCsv';
import { created, updated, deleted } from '../../constants/messages';
import { LABELS } from '../../constants/labels';
import {
  TASK_STATUS_OPTIONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_BADGE_COLOR,
  TASK_PRIORITY_OPTIONS,
  TASK_PRIORITY_LABELS,
  TASK_RECURRENCE_OPTIONS,
  TASK_RECURRENCE_LABELS,
  TASK_VISIBILITY_OPTIONS,
  TASK_COMPLETED_STATUSES,
  isTaskCompleted,
  isTaskClosed,
  isTaskOverdue,
  withAllOption,
  withBlankOption,
} from '../../constants/crmOptions';
import { ROUTES } from '../../constants/routes';
import { formatDate } from '../../utils/formatters';
import taskService from '../../services/taskService';
import taskSectionService from '../../services/taskSectionService';
import taskSubtaskService from '../../services/taskSubtaskService';
import projectService from '../../services/projectService';
import employeeService from '../../services/employeeService';

// Task status/priority enums are sourced from the shared crmOptions single
// source of truth so the standalone Tasks page and the in-project Tasks tab
// agree on the 2do-aligned vocabulary (status: todo/pending/due/completed;
// priority: high/medium/low/none). Legacy values (open/in_progress/done/closed,
// urgent) still render via the LABELS/BADGE_COLOR maps for pre-migration rows.
const statusOptions = withAllOption(TASK_STATUS_OPTIONS, 'All Statuses');
const priorityOptions = withAllOption(TASK_PRIORITY_OPTIONS, 'All Priorities');
const statusFormOptions = TASK_STATUS_OPTIONS;
const priorityFormOptions = TASK_PRIORITY_OPTIONS;
const visibilityFormOptions = TASK_VISIBILITY_OPTIONS;
// Priority / status options carrying a colored icon or dot, for the inline-edit
// dropdown — the picker shows the same colour as the badge in the cell.
const taskPriorityEditOptions = withPriorityIcons(TASK_PRIORITY_OPTIONS);
const taskStatusEditOptions = withStatusDots(TASK_STATUS_OPTIONS);

// Fallback order for the Add/Edit form's built-in inputs until the org's field
// definitions load. Once loaded, the form follows the admin's order from
// Settings → Custom Fields (drag to reorder) so both surfaces always agree.
const DEFAULT_SYSTEM_FIELD_ORDER = [
  'title', 'description', 'status', 'priority', 'assigned_to', 'project_id', 'milestone_id',
  'start_date', 'due_date', 'progress', 'company_id', 'contact_id', 'visibility', 'client_visible',
  'recurrence_frequency',
];
// Inputs that read better at full width in the 2-column form grid.
const WIDE_SYSTEM_FIELDS = new Set(['title', 'description']);

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Relative due-date wording + tone for the table (HubSpot/ClickUp style):
// "Overdue by 2d" (red) · "Due today" (amber) · "Due tomorrow" (amber) · date (slate).
const dueDateMeta = (task) => {
  if (!task?.due_date) return null;
  const due = String(task.due_date).slice(0, 10);
  const closed = isTaskClosed(task.status);
  const today = localToday();
  const days = Math.round((new Date(`${due}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000);
  if (closed) return { text: formatDate(task.due_date), tone: 'text-slate-400', hint: '' };
  if (days < 0) return { text: formatDate(task.due_date), tone: 'font-medium text-red-600', hint: `Overdue by ${-days} day${days === -1 ? '' : 's'}` };
  if (days === 0) return { text: formatDate(task.due_date), tone: 'font-medium text-amber-700', hint: 'Due today' };
  if (days === 1) return { text: formatDate(task.due_date), tone: 'font-medium text-amber-700', hint: 'Due tomorrow' };
  return { text: formatDate(task.due_date), tone: 'text-slate-700', hint: `Due in ${days} days` };
};

// Optimistic client-side sort of the rows already on screen, so a header click
// reorders instantly while the server result (which wins) is on its way.
const LOCAL_SORT_KEYS = new Set(['title', 'status', 'priority', 'due_date', 'start_date', 'created_at']);
const sortTasksLocally = (list, key, order) => {
  if (!LOCAL_SORT_KEYS.has(key)) return list;
  const dir = order === 'desc' ? -1 : 1;
  return [...list].sort((a, b) => {
    const av = a?.[key] ?? '';
    const bv = b?.[key] ?? '';
    if (av === bv) return 0;
    if (av === '' || av === null) return 1;
    if (bv === '' || bv === null) return -1;
    return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * dir;
  });
};

const clientVisibleOptions = [
  { value: '0', label: i18n.t('common:actions.no') },
  { value: '1', label: i18n.t('common:actions.yes') },
];

const statusBadgeColor = TASK_STATUS_BADGE_COLOR;

const statusLabels = TASK_STATUS_LABELS;
const priorityLabels = TASK_PRIORITY_LABELS;
const recurrenceLabels = TASK_RECURRENCE_LABELS;
const recurrenceFormOptions = withBlankOption(TASK_RECURRENCE_OPTIONS, 'None');

// Tasks store a start/end datetime; the editor edits the date and the backend
// defaults the time (start 12:00 AM, due 11:59 PM). Slice any datetime back to a
// bare date for the <input type="date">.
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');

// Append a "· 2do" marker to org members connected to 2do.tech so the assignee
// picker shows who a synced task would also reach on their personal 2do.
const twodoMark = (u, base) => (u?.todo_goal_connected ? `${base} · 2do` : base);
const connectedFirst = (list) =>
  [...list].sort((a, b) => (b.todo_goal_connected ? 1 : 0) - (a.todo_goal_connected ? 1 : 0));

// "Done" / "closed" checks come from the shared crmOptions helpers
// (TASK_COMPLETED_STATUSES, isTaskCompleted, isTaskClosed) so the list, the
// tree, the board and the backend all agree on which statuses are terminal.

// Lightweight editor for adding subtasks while CREATING a task (drafts have no id
// and no completed state — they are persisted with the task on save).
function DraftSubtaskEditor({ items, onAdd, onRemove }) {
  const { t } = useTranslation('projects');
  const [draft, setDraft] = useState('');
  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setDraft('');
  };
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t('projects:tasks.subtasks')}</p>
      <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
        {items.length === 0 ? (
          <p className="px-3 py-3 text-xs text-slate-400">{t('projects:tasks.noSubtasks')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((s) => (
              <li key={s.tempId} className="group flex items-center gap-2 px-3 py-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                <span className="flex-1 text-sm text-slate-700">{s.title}</span>
                <button
                  type="button"
                  aria-label="Remove subtask"
                  onClick={() => onRemove(s.tempId)}
                  className="opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
                >
                  <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 border-t border-slate-100 px-3 py-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); submit(); }
            }}
            placeholder={t('projects:tasks.addSubtaskPlaceholder')}
            className="flex-1 border-0 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
          />
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim()}
            className="rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >{t('common:actions.add')}</button>
        </div>
      </div>
    </div>
  );
}

function SubtaskCircle({ completed, onToggle }) {
  const { t } = useTranslation('projects');
  return (
    <Tooltip title={completed ? 'Mark as Open' : 'Mark as Complete'} description="Toggle this subtask between complete and open.">
    <button
      type="button"
      aria-pressed={completed}
      aria-label={completed ? 'Mark subtask as open' : 'Mark subtask as complete'}
      onClick={onToggle}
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
}

function SubtaskSection({ subtasks, onToggle, onAdd, onDelete }) {
  const { t } = useTranslation('projects');
  const [adderOpen, setAdderOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const total = subtasks?.length || 0;
  const done = (subtasks || []).filter((s) => s.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const submit = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onAdd?.(trimmed);
      setDraft('');
    } catch {
      // upstream surfaces error
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Subtasks
        {total > 0 ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{done}/{total}</span> : null}
        {total > 0 ? <span className="ms-auto text-[10px] font-semibold tabular-nums text-slate-400">{pct}%</span> : null}
      </p>

      {total > 0 && (
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={`${done} of ${total} subtasks complete`}
        >
          <motion.div
            className={`h-full rounded-full ${done === total ? 'bg-green-500' : 'bg-primary-600'}`}
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 30 }}
          />
        </div>
      )}

      <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
        {total === 0 ? (
          <p className="px-3 py-3 text-xs text-slate-400">{t('projects:tasks.noSubtasks')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            <AnimatePresence initial={false}>
              {subtasks.map((s) => (
                <motion.li
                  key={s.id}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -8, transition: { duration: 0.18 } }}
                  className="group flex items-start gap-2 px-3 py-2"
                >
                  <SubtaskCircle completed={!!s.completed} onToggle={() => onToggle?.(s)} />
                  <span className={`flex-1 text-sm ${s.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                    {s.title}
                  </span>
                  <Tooltip title={t('projects:tasks.deleteSubtaskTitle')} description="Permanently delete this subtask.">
                  <button
                    type="button"
                    aria-label={t('projects:confirm.deleteSubtaskTitle')}
                    onClick={() => onDelete?.(s.id)}
                    className="opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
                  >
                    <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                  </Tooltip>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <div className="border-t border-slate-100 px-3 py-2">
          {adderOpen ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submit();
                  if (event.key === 'Escape') { setDraft(''); setAdderOpen(false); }
                }}
                placeholder="Subtask"
                className="flex-1 border-0 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
              />
              <button
                type="button"
                onClick={() => { setDraft(''); setAdderOpen(false); }}
                className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
              >{t('common:actions.cancel')}</button>
              <button
                type="button"
                onClick={submit}
                disabled={saving || !draft.trim()}
                className="rounded-md bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
              >{t('common:actions.add')}</button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdderOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-primary-700"
            >
              <svg className="h-3.5 w-3.5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add subtask
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// `projectId`/`embedded`/`onMutate` make this controller reusable as the
// in-project Tasks tab: scoped to one project, without the page-level chrome,
// notifying the parent on every mutation so the project Overview stays in sync.
// When all three are omitted it behaves exactly as the standalone Tasks page.
const TaskList = ({ projectId = null, embedded = false, onMutate } = {}) => {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [tasks, setTasks] = useState([]);
  // Server-computed per-status totals (whole filtered set) for the metric chips —
  // accurate beyond page 1 in Table view. Falls back to client counts if absent.
  const [summary, setSummary] = useState({});
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', priority: '', project_id: '', assigned_to: '', due: '' });
  // Older saved views stored the Overdue preset as `overdue: '1'`; fold it into
  // the `due` preset so the popover selection and the filter badge agree.
  const applyFilterValues = useCallback((next) => {
    const { overdue, ...rest } = next || {};
    setFilterValues(overdue && !rest.due ? { ...rest, due: 'overdue' } : rest);
  }, []);
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewingTask, setViewingTask] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const { definitions: fieldDefs } = useFieldDefinitions('task');
  const isFieldRequired = useCallback(
    (key) => fieldDefs.find((d) => d.field_key === key)?.is_required || false,
    [fieldDefs]
  );
  // System (mandatory) field Required/Visible toggles set in Settings → Custom
  // Fields drive the hard-coded inputs below. `title` is essential (always
  // visible + required, toggles ignored).
  const sys = useSystemFieldConfig('task', ['title']);
  // Built-in inputs render in the admin's order from Settings → Custom Fields
  // (sort_order), using the definition's label, so the form mirrors that page.
  const orderedSystemKeys = useMemo(() => {
    const defs = (fieldDefs || []).filter((d) => d.is_system);
    if (defs.length === 0) return DEFAULT_SYSTEM_FIELD_ORDER;
    const known = new Set(DEFAULT_SYSTEM_FIELD_ORDER);
    const ordered = [...defs]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || (a.id ?? 0) - (b.id ?? 0))
      .map((d) => d.field_key)
      .filter((k) => known.has(k));
    // Anything the registry doesn't know yet (older orgs) keeps its default slot.
    DEFAULT_SYSTEM_FIELD_ORDER.forEach((k) => { if (!ordered.includes(k)) ordered.push(k); });
    return ordered;
  }, [fieldDefs]);
  const systemLabel = useCallback(
    (key, fallback) => (fieldDefs || []).find((d) => d.is_system && d.field_key === key)?.label || fallback,
    [fieldDefs]
  );
  const EMPTY_FORM = {
    title: '', description: '', status: 'todo', priority: 'none', progress: 0,
    assigned_to: '', project_id: '', milestone_id: '', company_id: '', contact_id: '',
    start_date: '', due_date: '', visibility: 'internal', client_visible: '0', section_id: '',
    recurrence_frequency: '', draftSubtasks: [], custom_fields: {}, blocked_by: [],
  };
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // The workspace persists its view per storage key; seed the fetch shape from
  // that same stored value so the first /tasks request already matches it
  // (full-set for board/gantt/calendar) instead of being thrown away when the
  // workspace reports its view on mount.
  const workspaceStorageKey = projectId ? `tasks-project-${projectId}` : 'tasks';
  const defaultViewType = projectId ? 'table' : 'tree';
  const [activeViewMode, setActiveViewMode] = useState(() => resolveStoredViewType(workspaceStorageKey, defaultViewType, true));
  // Pickers for the Company / Contact / Milestone inputs (loaded lazily when the
  // form opens; milestones follow the chosen project).
  const [companies, setCompanies] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const pickersLoadedRef = useRef(false);
  // Refresh (rows stay on screen) vs. first load (skeleton). A monotonic request
  // id drops superseded responses so rapid sort toggles can't race.
  const [refreshing, setRefreshing] = useState(false);
  const reqIdRef = useRef(0);
  const tasksLengthRef = useRef(0);
  const debouncedSearch = useDebouncedValue(search, 350);
  // Hierarchical "List" view (global Tasks page only): its own paginated project
  // list, fed to ProjectTreeView which lazy-loads each project's tasks/subtasks.
  const [treeProjects, setTreeProjects] = useState({ loading: false, items: [], pagination: null });
  const [treeProjectsPage, setTreeProjectsPage] = useState(1);
  const [treeProjectsPerPage, setTreeProjectsPerPage] = useState(25);
  const [treeReload, setTreeReload] = useState(0);
  // Scope the Active/Closed preference per project so each project tab (and the
  // global page) remembers its own. Persisted only on a deliberate toggle (the
  // workspace's Active / Closed switch) — the ?filter=completed deep-link flips
  // the view for that visit without trapping the tab in Closed mode afterwards.
  const completedViewKey = projectId ? `tasks_completed_view_${projectId}` : 'tasks_completed_view';
  const [completedView, setCompletedView] = useState(() => {
    try {
      return window.localStorage.getItem(completedViewKey) === 'true';
    } catch {
      return false;
    }
  });
  const changeCompletedView = useCallback((next) => {
    setCompletedView(!!next);
    try {
      window.localStorage.setItem(completedViewKey, String(!!next));
    } catch {
      // ignore quota / disabled storage
    }
  }, [completedViewKey]);

  const fetchTasks = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const reqId = ++reqIdRef.current;
    const isStale = () => reqId !== reqIdRef.current;
    try {
      // Keep the rows on screen while re-fetching (sort / filter / refresh) and
      // only show the skeleton when there is nothing to show yet.
      if (tasksLengthRef.current === 0) setLoading(true); else setRefreshing(true);
      setError(null);
      // Gantt, Board, and Calendar operate on the FULL task set (timeline span /
      // section columns / month grid need every row), so they fetch all pages
      // up-front rather than the paginated 25/page the Table (default) uses.
      const fullSetMode = ['gantt', 'board', 'calendar'].includes(activeViewMode);
      const params = {
        page: fullSetMode ? 1 : page,
        per_page: fullSetMode ? 100 : perPage,
        sort_by: sortBy,
        sort_order: sortOrder,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.status) params.status = filterValues.status;
      if (filterValues.priority) params.priority = filterValues.priority;
      if (filterValues.project_id) params.project_id = filterValues.project_id;
      // `me` / `none` are understood by the API (Assigned to Me / Unassigned).
      if (filterValues.assigned_to) params.assigned_to = filterValues.assigned_to;
      // Due-date preset (overdue / today / week / none), computed server-side so
      // it holds past page 1.
      if (filterValues.due) params.due = filterValues.due;
      // Embedded in a project → force-scope to it (the project filter is hidden).
      if (projectId) params.project_id = projectId;
      // Completed tasks are archived: the active list hides them; the Archived
      // view fetches only archived ones.
      params.archived = completedView ? 'only' : 'hide';
      const response = await taskService.getAll(params);
      if (isStale()) return;
      const firstPage = response.data?.pagination;
      const firstTasks = response.data?.items || [];

      // Render the first page immediately so the skeleton clears.
      setTasks(firstTasks);
      tasksLengthRef.current = firstTasks.length;
      setSummary(response.data?.summary || {});
      // In full-set mode (board/gantt/calendar) we request per_page:100, but must
      // NOT persist that as the user's page size — otherwise switching back to the
      // Table view would paginate at 100/page. Keep the table's own per_page.
      if (firstPage) {
        setPagination((cur) => (fullSetMode ? { ...firstPage, per_page: cur.per_page } : firstPage));
      }
      setLoading(false);
      setRefreshing(false);

      // In list mode, fetch remaining pages in parallel and merge as they arrive.
      if (fullSetMode && firstPage?.last_page > firstPage?.current_page) {
        const pageNumbers = [];
        for (let p = firstPage.current_page + 1; p <= firstPage.last_page; p += 1) pageNumbers.push(p);
        const responses = await Promise.all(
          pageNumbers.map((p) => taskService.getAll({ ...params, page: p }).catch(() => null))
        );
        if (isStale()) return;
        const extra = responses.flatMap((res) => res?.data?.items || []);
        if (extra.length > 0) {
          setTasks((current) => [...current, ...extra]);
          tasksLengthRef.current += extra.length;
        }
      }
    } catch (err) {
      if (isStale()) return;
      // The inline ErrorState (with Retry) is the single surface for a failed
      // load — no toast on top of it.
      setError(getErrorMessage(err, { action: 'load', entity: 'tasks' }));
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeViewMode, debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page, completedView, projectId]);

  const fetchSections = useCallback(async () => {
    try {
      const res = await taskSectionService.getAll();
      setSections(res.data || []);
    } catch (e) {
      // sections are optional; the board still works with No Section
      console.error('Failed to load task sections', e);
    }
  }, []);

  const fetchRelatedData = async () => {
    // Assignees come from /crm-employees (open to every internal role — /employees
    // is org-admin only and 403s for sales/employee/support-agent, which used to
    // blank BOTH pickers). Each request settles on its own so one failure can't
    // empty the other, and both page through the full list (per_page caps at 100).
    // When scoped to a project the project picker/filter/column are all hidden,
    // so GET /projects is skipped — only the assignee picker is needed.
    const [employeesResult, projectsResult] = await Promise.allSettled([
      fetchAllPages(employeeService.getCrmAssignable),
      projectId ? Promise.resolve(null) : fetchAllPages(projectService.getAll),
    ]);
    if (employeesResult.status === 'fulfilled') setEmployees(employeesResult.value || []);
    else console.error('Failed to load assignable employees', employeesResult.reason);
    if (!projectId) {
      if (projectsResult.status === 'fulfilled') setProjects(projectsResult.value || []);
      else console.error('Failed to load projects', projectsResult.reason);
    }
    fetchSections();
  };

  useEffect(() => {
    fetchRelatedData();
    // One-time migration: clear any legacy boardGroupBy that pre-dates the
    // sections feature, so existing users don't get stuck grouping by status.
    try {
      const flag = 'nexcrm_board_groupby_tasks_migrated_to_sections';
      if (!localStorage.getItem(flag)) {
        localStorage.removeItem('nexcrm_board_groupby_tasks');
        localStorage.setItem(flag, '1');
      }
    } catch {
      // ignore storage failures
    }
  }, []);

  // Sort / filter / view changes fetch immediately (search is already debounced
  // via debouncedSearch), so a header click reorders without a dead pause.
  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Called whenever the Add/Edit form opens. The project picker refreshes every
  // time so a project created elsewhere (another tab, the AI assistant) is
  // pickable without a reload; the Company / Contact pickers load once. All page
  // through the full lists (per_page caps at 100) so older records stay pickable.
  const ensurePickersLoaded = useCallback(async () => {
    if (!projectId) {
      fetchAllPages(projectService.getAll)
        .then((items) => setProjects(items || []))
        .catch((err) => console.error('Failed to refresh projects', err));
    }
    if (pickersLoadedRef.current) return;
    pickersLoadedRef.current = true;
    try {
      const [companyItems, contactItems] = await Promise.all([
        fetchAllPages(companyService.getAll),
        fetchAllPages(contactService.getAll),
      ]);
      setCompanies(companyItems || []);
      setContacts(contactItems || []);
    } catch (err) {
      console.error('Failed to load company/contact pickers', err);
      pickersLoadedRef.current = false;
    }
  }, [projectId]);

  // Milestone picker follows the project chosen in the form.
  useEffect(() => {
    if (!showModal) return undefined;
    const pid = form.project_id || projectId;
    if (!pid) { setMilestones([]); return undefined; }
    let cancelled = false;
    projectService.getMilestones(pid)
      .then((res) => { if (!cancelled) setMilestones(Array.isArray(res.data) ? res.data : res.data?.items || []); })
      .catch(() => { if (!cancelled) setMilestones([]); });
    return () => { cancelled = true; };
  }, [showModal, form.project_id, projectId]);

  // Load the project list backing the List view, only while that view is active.
  // Embedded (one project's Tasks tab) → just that project, shown auto-expanded.
  // Global Tasks page → the paginated project list (so large orgs aren't capped).
  useEffect(() => {
    if (activeViewMode !== 'tree') return undefined;
    let cancelled = false;
    setTreeProjects((prev) => ({ ...prev, loading: true }));
    const request = projectId
      ? projectService.getById(projectId).then((res) => ({ items: res.data ? [res.data] : [], pagination: null }))
      : projectService.getAll({ per_page: treeProjectsPerPage, page: treeProjectsPage })
          .then((res) => ({ items: res.data?.items || [], pagination: res.data?.pagination || null }));
    request
      .then(({ items, pagination: pg }) => { if (!cancelled) setTreeProjects({ loading: false, items, pagination: pg }); })
      .catch((err) => { if (!cancelled) { setTreeProjects({ loading: false, items: [], pagination: null }); toast.error(getErrorMessage(err, { action: 'load', entity: 'projects' })); } });
    return () => { cancelled = true; };
  }, [activeViewMode, treeProjectsPage, treeProjectsPerPage, treeReload, projectId, toast]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    // A milestone belongs to one project: changing the project clears it (the
    // milestone picker then reloads for the new project).
    const resetMilestone = name === 'project_id' && String(value ?? '') !== String(form.project_id ?? '');
    setForm({ ...form, [name]: value, ...(resetMilestone ? { milestone_id: '' } : {}) });
    setFormErrors({ ...formErrors, [name]: '', ...(resetMilestone ? { milestone_id: '' } : {}) });
  };

  const openAddModal = () => {
    setSelectedTask(null);
    setForm({ ...EMPTY_FORM, project_id: projectId || '' });
    setFormErrors({});
    setShowModal(true);
    ensurePickersLoaded();
  };

  const openViewModal = async (task) => {
    setViewingTask(task);
    setShowViewModal(true);
    try {
      setViewLoading(true);
      const res = await taskService.getById(task.id);
      // getById should now include subtasks; keep the row's subtasks as a fallback
      // so they never blank out if the detail payload is missing them.
      setViewingTask(res.data ? { ...res.data, subtasks: res.data.subtasks ?? task.subtasks ?? [] } : task);
    } catch {
      // keep the row data we already have
    } finally {
      setViewLoading(false);
    }
  };

  // Keep the board/table/gantt subtask counts in sync without a full refetch.
  const applySubtasksToTaskRow = (taskId, subtasks) => {
    const total = subtasks.length;
    const completed = subtasks.filter((s) => s.completed).length;
    setTasks((current) =>
      current.map((t) =>
        t.id === taskId ? { ...t, subtasks, subtasks_total: total, subtasks_completed: completed } : t
      )
    );
  };

  const refreshViewingSubtasks = async (taskId) => {
    try {
      const res = await taskService.getById(taskId);
      const fresh = res.data;
      if (fresh?.subtasks) applySubtasksToTaskRow(taskId, fresh.subtasks);
      setViewingTask((current) => (current && current.id === taskId ? (fresh || current) : current));
    } catch (e) {
      console.error('Failed to refresh subtasks', e);
    }
  };

  const handleToggleSubtask = async (subtask) => {
    if (!viewingTask) return;
    const taskId = viewingTask.id;
    const nextCompleted = !subtask.completed;
    const next = (viewingTask.subtasks || []).map((s) => (s.id === subtask.id ? { ...s, completed: nextCompleted } : s));
    setViewingTask((c) => (c && c.id === taskId ? { ...c, subtasks: next } : c));
    applySubtasksToTaskRow(taskId, next);
    try {
      await taskSubtaskService.update(taskId, subtask.id, { completed: nextCompleted });
      // Subtasks drive the task's effective progress → the project's progress.
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'subtask' }));
      await refreshViewingSubtasks(taskId);
    }
  };

  const handleAddSubtask = async (title) => {
    if (!viewingTask) return;
    const trimmed = String(title || '').trim();
    if (!trimmed) return;
    const taskId = viewingTask.id;
    try {
      const res = await taskSubtaskService.create(taskId, { title: trimmed });
      const created = res.data || res;
      const next = [...(viewingTask.subtasks || []), created];
      setViewingTask((c) => (c && c.id === taskId ? { ...c, subtasks: next } : c));
      applySubtasksToTaskRow(taskId, next);
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'subtask' }));
      throw err;
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    if (!viewingTask) return;
    const taskId = viewingTask.id;
    const target = (viewingTask.subtasks || []).find((s) => s.id === subtaskId);
    const ok = await confirm({
      title: t('projects:tasks.deleteSubtaskTitle'),
      message: t('projects:confirm.deleteSubtaskMessage', { name: target?.title || t('projects:tasks.thisSubtask') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    const next = (viewingTask.subtasks || []).filter((s) => s.id !== subtaskId);
    setViewingTask((c) => (c && c.id === taskId ? { ...c, subtasks: next } : c));
    applySubtasksToTaskRow(taskId, next);
    try {
      await taskSubtaskService.delete(taskId, subtaskId);
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'subtask' }));
      await refreshViewingSubtasks(taskId);
    }
  };

  const openEditModal = (task) => {
    setSelectedTask(task);
    setForm({
      title: task.title || '',
      description: task.description || '',
      status: task.status || 'todo',
      priority: task.priority || 'none',
      progress: task.progress ?? 0,
      assigned_to: task.assigned_to || '',
      project_id: task.project_id || '',
      milestone_id: task.milestone_id ? String(task.milestone_id) : '',
      company_id: task.company_id ? String(task.company_id) : '',
      contact_id: task.contact_id ? String(task.contact_id) : '',
      start_date: dateOnly(task.start_date),
      due_date: dateOnly(task.due_date),
      visibility: task.visibility || 'internal',
      client_visible: task.client_visible ? '1' : '0',
      section_id: task.section_id ? String(task.section_id) : '',
      recurrence_frequency: task.recurrence_frequency || '',
      draftSubtasks: [],
      custom_fields: task.custom_fields || {},
      blocked_by: (task.dependencies || []).map((d) => d.depends_on_task_id),
    });
    setFormErrors({});
    setShowModal(true);
    ensurePickersLoaded();
  };

  const createAction = searchParams.get('action');

  useEffect(() => {
    // The ?action=create deep-link is a global-page concern; skip it (and its
    // navigate-away) when embedded so it can never bounce the user off a project.
    if (!embedded && createAction === 'create') {
      openAddModal();
      navigate(ROUTES.TASKS, { replace: true });
    }
  }, [createAction, navigate, embedded]);

  // Honor the project Overview deep-links (the Overdue / At Risk / Completed stat
  // cards + Health panel navigate to ?tab=tasks&filter=overdue|at_risk|completed).
  // Applied once when the embedded tab mounts with a preset: 'completed' opens the
  // Closed view for this visit only (not persisted — the Active / Closed switch
  // is what remembers a choice); 'overdue' applies the server-side Overdue filter
  // (clearable from the Filters popover); overdue/at_risk sort soonest-due first.
  useEffect(() => {
    if (!embedded) return;
    const preset = searchParams.get('filter');
    if (!preset) return;
    if (preset === 'completed') {
      setCompletedView(true);
    } else if (preset === 'overdue' || preset === 'at_risk') {
      if (preset === 'overdue') setFilterValues((current) => ({ ...current, due: 'overdue' }));
      setSortBy('due_date');
      setSortOrder('asc');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Honor admin-set Required toggles on the system fields (Settings → Custom
    // Fields). Merge them first; only keys present in `form` and marked required
    // are checked (essential `title` stays required below regardless).
    const errors = { ...sys.missingRequired(form) };
    if (!form.title.trim()) errors.title = t('projects:tasks.titleRequired');
    if (form.start_date && form.due_date && form.start_date > form.due_date) {
      // String compare is safe for YYYY-MM-DD values from <input type="date">.
      errors.start_date = 'Start date must be on or before the due date';
    }
    if (Object.keys(errors).length > 0) { setFormErrors(errors); return; }

    try {
      setSaving(true);
      const payload = {
        ...form,
        assigned_to: form.assigned_to || null,
        project_id: form.project_id || projectId || null,
        milestone_id: form.milestone_id ? Number(form.milestone_id) : null,
        company_id: form.company_id ? Number(form.company_id) : null,
        contact_id: form.contact_id ? Number(form.contact_id) : null,
        progress: Math.max(0, Math.min(100, Number(form.progress) || 0)),
        start_date: form.start_date || null,
        due_date: form.due_date || null,
        visibility: form.visibility || 'internal',
        client_visible: form.client_visible === '1',
        recurrence_frequency: form.recurrence_frequency || null,
        blocked_by: (form.blocked_by || []).map(Number),
      };
      delete payload.draftSubtasks;
      if (form.section_id) {
        payload.section_id = Number(form.section_id);
      } else {
        delete payload.section_id;
      }
      if (selectedTask) {
        await taskService.update(selectedTask.id, payload);
        toast.success(updated('Task'));
      } else {
        const subtasks = (form.draftSubtasks || [])
          .map((s) => ({ title: String(s.title || '').trim() }))
          .filter((s) => s.title);
        if (subtasks.length > 0) payload.subtasks = subtasks;
        await taskService.create(payload);
        toast.success(
          subtasks.length > 0
            ? `Task created with ${subtasks.length} subtask${subtasks.length === 1 ? '' : 's'}`
            : created('Task')
        );
      }
      setShowModal(false);
      fetchTasks(pagination.current_page, pagination.per_page);
      onMutate?.();
    } catch (err) {
      const message = getErrorMessage(err, { action: 'save', entity: 'task' });
      // A transport failure (server restarting / connection dropped) keeps the
      // form intact and offers a one-click retry instead of a dead end.
      // The inline banner (+ per-field errors) is the single surface — no toast.
      setFormErrors({ general: message, retryable: !!(err?.isNetwork || err?.isTimeout), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (task) => {
    const taskToDelete = task;
    if (!taskToDelete) return;
    const ok = await confirm({
      title: t('projects:tasks.deleteTaskTitle'),
      message: `${t('projects:confirm.areYouSureDelete')}${taskToDelete.title ? `\n\n${taskToDelete.title}` : ''}`,
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;

    const previousTasks = tasks;

    // Optimistic: drop the row — instantly.
    setTasks((current) => current.filter((item) => item.id !== taskToDelete.id));

    try {
      await taskService.delete(taskToDelete.id);
      toast.success(deleted('Task'));
      onMutate?.();
      // The metric chips (server summary) and the pagination total moved — refetch.
      fetchTasks(pagination.current_page, pagination.per_page);
    } catch (err) {
      // Revert on failure
      setTasks(previousTasks);
      const message = getErrorMessage(err, { action: 'delete', entity: 'task' });
      setError(message);
      toast.error(message);
    }
  };

  // Inline cell edit (Table view) — optimistic partial update with revert on
  // failure, mirroring the Contacts table. Maps display columns to their real
  // persisted fields (assignee -> assigned_to, Yes/No -> boolean).
  const handleCellSave = async (row, key, value) => {
    let payload;
    let optimistic;
    let prev;
    if (key === 'assignee') {
      const emp = employees.find((e) => String(e.id) === String(value));
      payload = { assigned_to: value || null };
      optimistic = { assigned_to: value || null, assignee: emp ? { id: emp.id, name: emp.name } : null };
      prev = { assigned_to: row.assigned_to, assignee: row.assignee };
    } else if (key === 'client_visible') {
      const bool = value === '1' || value === 1 || value === true;
      payload = { client_visible: bool };
      optimistic = { client_visible: bool };
      prev = { client_visible: row.client_visible };
    } else if (key === 'progress') {
      const total = row.subtasks_total ?? (row.subtasks?.length || 0);
      if (total > 0) {
        const done = row.subtasks_completed ?? (row.subtasks?.filter((s) => s.completed).length || 0);
        throw new Error(`Progress is calculated from subtasks (${done}/${total} done). Complete subtasks to move it.`);
      }
      if (isTaskCompleted(row.status)) {
        throw new Error('A completed task is always 100%. Reopen it to change the progress.');
      }
      const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      payload = { progress: pct };
      optimistic = { progress: pct };
      prev = { progress: row.progress };
    } else {
      const v = value === '' ? null : value;
      payload = { [key]: v };
      optimistic = { [key]: v };
      prev = { [key]: row[key] };
    }

    setTasks((list) => list.map((t) => (t.id === row.id ? { ...t, ...optimistic } : t)));
    try {
      await taskService.update(row.id, payload);
      onMutate?.();
      // Any status change moves the server-computed metric chips, and closing
      // (completed / failed / cancelled) or reopening a task also flips its
      // archived membership — refetch so the chips and the list stay exact.
      if (key === 'status') {
        fetchTasks(pagination.current_page, pagination.per_page);
      }
    } catch (err) {
      setTasks((list) => list.map((t) => (t.id === row.id ? { ...t, ...prev } : t)));
      throw err;
    }
  };

  const handleMoveTask = async (task, nextStageValue, previousStageValue = task.section_id) => {
    const nextSectionId = nextStageValue === '__unassigned__' || nextStageValue === null || nextStageValue === undefined
      ? null
      : Number(nextStageValue);
    const previousSectionId = previousStageValue === '__unassigned__' || previousStageValue === null || previousStageValue === undefined
      ? null
      : Number(previousStageValue);

    setTasks((current) =>
      current.map((item) => (item.id === task.id ? { ...item, section_id: nextSectionId } : item))
    );

    try {
      await taskService.update(task.id, { section_id: nextSectionId });
    } catch (err) {
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, section_id: previousSectionId } : item))
      );
      toast.error(getErrorMessage(err, { action: 'update', entity: 'task' }));
      throw err;
    }
  };

  const handleAddSection = async (name) => {
    try {
      await taskSectionService.create({ name });
      await fetchSections();
    } catch (err) {
      const message = getErrorMessage(err, { action: 'create', entity: 'section' });
      setError(message);
      toast.error(message);
      throw err;
    }
  };

  const handleRenameSection = async (id, name) => {
    try {
      await taskSectionService.update(id, { name });
      await fetchSections();
    } catch (err) {
      const message = getErrorMessage(err, { action: 'update', entity: 'section' });
      setError(message);
      toast.error(message);
      throw err;
    }
  };

  const handleDeleteSection = async (id) => {
    try {
      await taskSectionService.delete(id);
      await Promise.all([fetchSections(), fetchTasks(pagination.current_page, pagination.per_page)]);
    } catch (err) {
      const message = getErrorMessage(err, { action: 'delete', entity: 'section' });
      setError(message);
      toast.error(message);
    }
  };

  const handleAddTaskToSection = (stageValue) => {
    const sectionId = stageValue === '__unassigned__' || stageValue === null || stageValue === undefined
      ? ''
      : String(stageValue);
    setSelectedTask(null);
    setForm({ ...EMPTY_FORM, project_id: projectId || '', section_id: sectionId });
    setFormErrors({});
    setShowModal(true);
    ensurePickersLoaded();
  };

  const employeeFormOptions = [
    { value: '', label: 'Select Employee' },
    ...connectedFirst(employees).map(e => ({ value: e.id, label: twodoMark(e, e.name) }))
  ];

  const projectFormOptions = [
    { value: '', label: 'Select Project' },
    ...projects.map(p => ({ value: p.id, label: p.name }))
  ];

  const projectFilterOptions = [
    { value: '', label: 'All Projects' },
    // The API treats project_id=none as "tasks with no project".
    { value: 'none', label: t('projects:workspace.noProject') },
    ...projects.map((project) => ({ value: project.id, label: project.name })),
  ];

  // Assignee picker options for the inline cell editor (includes an Unassign row).
  const assigneeEditOptions = [
    { value: '', label: t('projects:tasks.unassigned') },
    ...connectedFirst(employees).map((e) => ({ value: String(e.id), label: twodoMark(e, e.name) })),
  ];

  // Columns mirror the board card + the QC reference list: Name · Owner · Status ·
  // Priority · (Project) · Start · Due · Progress. Owner renders with an avatar
  // (like the card); Progress is a subtask-derived bar in our primary color.
  const columns = [
    { key: 'title', label: t('projects:fields.title'), editable: true, editType: 'text' },
    {
      key: 'assignee',
      label: t('projects:fields.assignedTo'),
      render: (_, row) => (row.assignee?.name
        ? (
          <span className="flex items-center gap-2">
            <UserAvatar user={row.assignee} size={22} />
            <span className="truncate text-slate-700">{row.assignee.name}</span>
          </span>
        )
        : <span className="text-slate-400">{t('projects:tasks.unassigned')}</span>),
      sortable: false,
      editable: true, editType: 'select', editOptions: assigneeEditOptions,
    },
    {
      key: 'status',
      label: t('projects:fields.status'),
      render: (value) => <TaskStatusBadge status={value} />,
      sortable: false,
      editable: true, editType: 'select', editOptions: taskStatusEditOptions,
    },
    {
      key: 'priority',
      label: t('projects:fields.priority'),
      render: (value) => <PriorityIndicator priority={value} />,
      sortable: false,
      editable: true, editType: 'select', editOptions: taskPriorityEditOptions,
    },
    // The Related Project column is redundant when the whole tab is one project.
    ...(projectId ? [] : [{
      key: 'project',
      label: t('projects:fields.relatedProject'),
      // Deep-link to the project; stop the click so the row's own open doesn't fire.
      render: (_, row) => (row.project?.name
        ? (
          <Link
            to={`/projects/${row.project_id || row.project.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-primary-600 hover:underline"
          >
            {row.project.name}
          </Link>
        )
        : '—'),
    }]),
    {
      key: 'start_date',
      label: t('projects:fields.startDate'),
      render: (value) => value ? formatDate(value) : '—',
      editable: true, editType: 'date',
    },
    {
      key: 'due_date',
      label: t('projects:fields.dueDate'),
      // Overdue reads red, due today/tomorrow amber, with the relative wording as
      // a tooltip — so urgency is visible without a status change.
      render: (_, row) => {
        const meta = dueDateMeta(row);
        if (!meta) return '—';
        return (
          <span className={`inline-flex items-center gap-1 ${meta.tone}`} title={meta.hint}>
            {meta.hint.startsWith('Overdue') ? (
              <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
              </svg>
            ) : null}
            {meta.text}
          </span>
        );
      },
      editable: true, editType: 'date',
    },
    {
      key: 'progress',
      label: t('projects:fields.progress'),
      sortable: false,
      // Effective progress from the API (subtask-derived when subtasks exist,
      // 100 when completed, else the manually-set value). Click to set any
      // percentage on a subtask-less open task.
      render: (_, row) => {
        const total = row.subtasks_total ?? (row.subtasks?.length || 0);
        const done = row.subtasks_completed ?? (row.subtasks?.filter((s) => s.completed).length || 0);
        const pct = total > 0
          ? Math.round((done / total) * 100)
          : (isTaskCompleted(row.status) ? 100 : Math.max(0, Math.min(100, Math.round(Number(row.progress) || 0))));
        const bar = pct >= 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-primary-500' : 'bg-slate-300';
        const hint = total > 0
          ? `${done}/${total} subtasks completed — progress follows the subtasks`
          : (isTaskCompleted(row.status) ? 'Completed' : 'Click to set progress');
        return (
          <div className="flex items-center gap-2" title={hint}>
            <div className="h-1.5 w-16 rounded-full bg-slate-100">
              <div className={`h-1.5 rounded-full ${bar}`} style={{ width: `${pct}%` }} />
            </div>
            <span className={`text-xs tabular-nums ${pct >= 100 ? 'text-emerald-700' : 'text-slate-600'}`}>{pct}%</span>
          </div>
        );
      },
      editable: true, editType: 'progress',
    },
    // Niche columns — hidden by default for a clean, reference-like table;
    // re-enable via Edit Columns.
    {
      key: 'time_logged_hours',
      label: 'Time Logged',
      sortable: false,
      hidden: true,
      render: (value) => (value ? `${value}h` : '—'),
    },
    {
      key: 'recurrence_frequency',
      label: 'Repeat',
      render: (value) => (value ? recurrenceLabels[value] || value : '—'),
      sortable: false,
      hidden: true,
      editable: true, editType: 'select', editOptions: recurrenceFormOptions,
    },
    {
      key: 'client_visible',
      label: t('projects:updates.clientVisible'),
      render: (value) => value ? 'Yes' : 'No',
      sortable: false,
      hidden: true,
      editable: true, editType: 'select', editOptions: clientVisibleOptions,
    },
  ];

  // Every other built-in field (Visibility, Company, Contact, Milestone, …) and
  // every custom field defined in Settings → Custom Fields becomes a hidden-by-
  // default column, so Edit Columns can surface them on the table.
  const definitionColumns = useDefinitionColumns('task', columns, {
    resolvers: {
      milestone_id: (row) => row.milestone?.name ?? row.milestone_name ?? null,
      company_id: (row) => row.company?.name ?? null,
      contact_id: (row) => (row.contact ? (row.contact.name || `${row.contact.first_name || ''} ${row.contact.last_name || ''}`.trim()) : null),
    },
  });
  const allColumns = [...columns, ...definitionColumns];

  // Clone a row into a fresh to-do copy (mirrors the Task detail Duplicate action).
  const handleDuplicateRow = async (row) => {
    try {
      await taskService.create({
        title: `${row.title} (Copy)`,
        description: row.description || null,
        status: 'todo',
        priority: row.priority || 'none',
        assigned_to: row.assigned_to || null,
        project_id: row.project_id || projectId || null,
        milestone_id: row.milestone_id || null,
        company_id: row.company_id || null,
        contact_id: row.contact_id || null,
        section_id: row.section_id || null,
        visibility: row.visibility || 'internal',
        client_visible: !!row.client_visible,
        start_date: row.start_date ? String(row.start_date).slice(0, 10) : null,
        due_date: row.due_date ? String(row.due_date).slice(0, 10) : null,
        recurrence_frequency: row.recurrence_frequency || null,
        custom_fields: row.custom_fields || {},
      });
      toast.success(created('Task'));
      fetchTasks(pagination.current_page, pagination.per_page);
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'task' }));
    }
  };

  const handleCopyTaskLink = async (row) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tasks/${row.id}`);
      toast.success(t('projects:toasts.linkCopied'));
    } catch {
      toast.error(t('projects:toasts.couldNotCopyLink'));
    }
  };

  const actions = [
    { label: t('common:actions.view'), onClick: (row) => navigate(`/tasks/${row.id}`) },
    { label: t('common:actions.edit'), onClick: (row) => openEditModal(row) },
    { label: t('projects:actions.duplicate'), onClick: (row) => handleDuplicateRow(row) },
    { label: 'Log time', onClick: (row) => navigate(`/tasks/${row.id}?tab=timelog`) },
    { label: t('projects:tasks.copyLink'), onClick: (row) => handleCopyTaskLink(row) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) },
  ];

  // Bulk actions for selected rows (the workspace renders the shared selection bar).
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    // Embedded in a project: let the host refresh its Overview too.
    refetch: () => { fetchTasks(pagination.current_page, pagination.per_page); onMutate?.(); },
    remove: (id) => taskService.delete(id),
    update: (id, patch) => taskService.update(id, patch),
    entityLabel: 'tasks',
    confirm,
    toast,
  });
  const assigneeBulkOptions = [
    { value: BULK_UNASSIGNED, label: t('projects:tasks.unassigned') },
    ...connectedFirst(employees).map((e) => ({ value: String(e.id), label: e.name })),
  ];
  const bulkEditFields = [
    { key: 'status', label: t('projects:fields.status'), options: TASK_STATUS_OPTIONS },
    { key: 'priority', label: t('projects:fields.priority'), options: TASK_PRIORITY_OPTIONS },
    { key: 'assigned_to', label: t('projects:fields.assignee'), options: assigneeBulkOptions },
  ];
  const bulkActions = [
    { label: 'Export selected', onClick: () => exportRowsToCsv(tasks.filter((t) => selectedRows.includes(t.id)), columns, 'tasks_selected') },
    { label: t('common:actions.edit'), requires: 'edit', icon: BULK_EDIT_ICON, onClick: bulk.openBulkEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // `me` / `none` are server-side presets (the API resolves the caller and
  // NULL assignees), so they hold past page 1 like a specific member does.
  const assigneeFilterOptions = [
    { value: '', label: 'All Assignees' },
    { value: 'me', label: t('projects:workspace.assignedToMe') },
    { value: 'none', label: t('projects:tasks.unassigned') },
    ...connectedFirst(employees).map((e) => ({ value: String(e.id), label: e.name })),
  ];

  // Due-date presets are real server-side filters (so they hold past page 1);
  // the Overview's ?filter=overdue deep-link sets — and the user can clear — Overdue.
  const dueFilterOptions = [
    { value: '', label: 'Any Time' },
    { value: 'overdue', label: t('projects:milestones.overdue') },
    { value: 'today', label: t('projects:tasks.dueToday') },
    { value: 'week', label: 'Next 7 Days' },
    { value: 'none', label: 'No Due Date' },
  ];

  const filters = [
    { key: 'status', label: t('projects:fields.status'), options: statusOptions },
    { key: 'priority', label: t('projects:fields.priority'), options: priorityOptions },
    { key: 'assigned_to', label: t('projects:fields.assignedTo'), options: assigneeFilterOptions },
    { key: 'due', label: t('projects:fields.dueDate'), options: dueFilterOptions },
    ...(projectId ? [] : [{ key: 'project_id', label: t('projects:fields.relatedProject'), options: projectFilterOptions }]),
  ];

  // Completed tasks are archived (hidden from the active list), so the active
  // view shows the live statuses and the Archived view shows the archived total.
  // Prefer the server summary (whole filtered set); fall back to counting the
  // loaded rows if an older API response doesn't include it.
  const metrics = completedView
    ? [
        { label: t('projects:tasks.archived'), value: pagination.total },
        { label: t('projects:tasks.completed'), value: summary.completed ?? tasks.filter((task) => isTaskCompleted(task.status)).length },
        { label: 'Failed', value: summary.failed ?? tasks.filter((task) => task.status === 'failed').length },
        { label: 'Cancelled', value: summary.cancelled ?? tasks.filter((task) => task.status === 'cancelled').length },
      ]
    : [
        { label: 'To Do', value: summary.todo ?? tasks.filter((task) => ['todo', 'open'].includes(task.status)).length },
        { label: t('projects:milestones.pending'), value: summary.pending ?? tasks.filter((task) => task.status === 'pending').length },
        { label: t('projects:tasks.due'), value: summary.due ?? tasks.filter((task) => task.status === 'due').length },
      ];

  const sectionStages = [
    { value: '__unassigned__', label: t('projects:tree.noSection') },
    ...sections.map((s) => ({ value: String(s.id), label: s.name })),
  ];

  const boardConfig = {
    cardType: 'task',
    onCardEdit: openEditModal,
    stages: sectionStages,
    stageKey: 'section_id',
    // Expose "Section" as a Group-by option so users can return to the managed
    // (section) grouping after grouping by an auto-derived field like priority.
    // Adding/renaming/deleting columns is only enabled in section grouping, so
    // without this the "Add section" tile would become permanently unreachable.
    groupOptions: [
      { value: 'section_id', label: 'Section', stageKey: 'section_id', stages: sectionStages },
    ],
    cardTitle: 'title',
    cardSubtitle: (task) => <TaskCardMeta task={task} />,
    // Same shared status/priority chrome as the table and the detail page.
    cardBadge: (task) => (
      <span className="flex flex-wrap items-center gap-1.5">
        {task.priority && task.priority !== 'none' ? <PriorityIndicator priority={task.priority} /> : null}
        <TaskStatusBadge status={task.status} />
      </span>
    ),
    badgeColors: statusBadgeColor,
    onAddCardToStage: (stageValue) => handleAddTaskToSection(stageValue),
    onAddColumn: handleAddSection,
    onRenameColumn: (stageValue, name) => {
      const id = stageValue === '__unassigned__' ? null : Number(stageValue);
      if (id) return handleRenameSection(id, name);
      return Promise.resolve();
    },
    onDeleteColumn: (stageValue) => {
      const id = stageValue === '__unassigned__' ? null : Number(stageValue);
      if (id) handleDeleteSection(id);
    },
    unmanagedStageValues: ['__unassigned__'],
    hideOuterFrame: true,
    hideColumnSummary: true,
  };

  // Tasks span start → due on the calendar (a task starting Aug 24 and due
  // Sep 17 shows on every day in between); chips are coloured by status, with
  // overdue open tasks in red.
  const calendarConfig = {
    dateKey: 'due_date',
    startKey: 'start_date',
    endKey: 'due_date',
    dateFieldLabel: t('projects:fields.dueDate'),
    titleKey: 'title',
    getItemColor: (task) => (isTaskOverdue(task) ? 'red' : (statusBadgeColor[task.status] || 'gray')),
  };

  const updateTaskStatus = async (task, nextStatus, successMessage) => {
    const previousStatus = task.status;
    const previousCompletedAt = task.completed_at || null;
    if (previousStatus === nextStatus) return;

    const nextIsCompleted = TASK_COMPLETED_STATUSES.includes(nextStatus);
    const prevWasCompleted = TASK_COMPLETED_STATUSES.includes(previousStatus);
    let nextCompletedAt = previousCompletedAt;
    if (nextIsCompleted && !prevWasCompleted) {
      nextCompletedAt = new Date().toISOString();
    } else if (!nextIsCompleted && prevWasCompleted) {
      nextCompletedAt = null;
    }

    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, status: nextStatus, completed_at: nextCompletedAt } : item
      )
    );

    try {
      const response = await taskService.update(task.id, { status: nextStatus });
      const canonical = response?.data;
      if (canonical?.completed_at !== undefined) {
        setTasks((current) =>
          current.map((item) =>
            item.id === task.id ? { ...item, completed_at: canonical.completed_at } : item
          )
        );
      }
      toast.success(successMessage || 'Task status updated');
      onMutate?.();
      // Refetch on every status change: the server-computed metric chips moved,
      // a recurring task that was just completed spawned its next occurrence, and
      // closing/reopening (completed / failed / cancelled) moves the task between
      // the active and archived lists.
      fetchTasks(pagination.current_page, pagination.per_page);
    } catch (err) {
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id
            ? { ...item, status: previousStatus, completed_at: previousCompletedAt }
            : item
        )
      );
      const message = getErrorMessage(err, { action: 'update', entity: 'task' });
      setError(message);
      toast.error(message);
    }
  };

  // Gantt drag-to-reschedule: shifts start_date and/or due_date together.
  // Neither onMoveTaskToDate nor onReschedule can set start_date, so the Gantt
  // needs its own handler. Optimistic local patch with revert on failure.
  const handleGanttReschedule = async (taskId, { start_date, due_date }) => {
    const previous = tasks.find((task) => task.id === taskId);
    const previousStart = previous?.start_date ?? null;
    const previousDue = previous?.due_date ?? null;
    setTasks((current) =>
      current.map((task) =>
        task.id === taskId
          ? {
              ...task,
              start_date: start_date !== undefined ? start_date : task.start_date,
              due_date: due_date !== undefined ? due_date : task.due_date,
            }
          : task
      )
    );
    try {
      const payload = {};
      if (start_date !== undefined) payload.start_date = start_date;
      if (due_date !== undefined) payload.due_date = due_date;
      await taskService.update(taskId, payload);
      onMutate?.();
      // The server may have cascaded dependent tasks forward (and clamped this one
      // behind its predecessors) — refetch the current page so siblings reconcile.
      fetchTasks(pagination.current_page, pagination.per_page);
    } catch (err) {
      setTasks((current) =>
        current.map((task) =>
          task.id === taskId ? { ...task, start_date: previousStart, due_date: previousDue } : task
        )
      );
      toast.error(getErrorMessage(err, { action: 'update', entity: 'task' }));
    }
  };

  // Gantt drag-to-connect / arrow-delete. Both refetch so the link (and any
  // resulting cascade) is reflected across sibling bars.
  const handleGanttAddDependency = async (successorId, predecessorId) => {
    try {
      await taskService.addDependency(successorId, { depends_on_task_id: predecessorId });
      toast.success('Dependency added');
      fetchTasks(pagination.current_page, pagination.per_page);
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'add', entity: 'dependency' }));
    }
  };

  const handleGanttRemoveDependency = async (successorId, dependencyId) => {
    try {
      await taskService.removeDependency(successorId, dependencyId);
      fetchTasks(pagination.current_page, pagination.per_page);
      onMutate?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'remove', entity: 'dependency' }));
    }
  };

  const availableFields = [
    { key: 'title', label: t('projects:fields.title') },
    { key: 'status', label: t('projects:fields.status') },
    { key: 'priority', label: t('projects:fields.priority') },
    { key: 'progress', label: t('projects:fields.progress') },
    { key: 'assignee', label: t('projects:fields.assignedTo') },
    ...(projectId ? [] : [{ key: 'project', label: t('projects:fields.relatedProject') }]),
    { key: 'start_date', label: t('projects:fields.startDate') },
    { key: 'due_date', label: t('projects:fields.dueDate') },
    { key: 'visibility', label: t('projects:fields.projectVisibility') },
    { key: 'client_visible', label: t('projects:updates.clientVisible') },
    ...definitionColumns.map((c) => ({ key: c.key, label: c.label })),
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <TasksWorkspace
        moduleLabel={t('projects:tabs.tasks')}
        embedded={embedded}
        storageKey={workspaceStorageKey}
        totalCount={pagination.total}
        primaryAction={{ label: t('projects:actions.addNewTask'), onClick: openAddModal }}
        columns={allColumns}
        data={tasks}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRetry={() => fetchTasks(pagination.current_page, pagination.per_page)}
        emptyMessage="No tasks found. Try adjusting your filters or add a new task."
        pagination={pagination}
        onPageChange={(page) => fetchTasks(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search tasks..."
        filters={filters}
        filterValues={filterValues}
        onFilterChange={applyFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => {
          // Reorder the visible page instantly; the server response replaces it.
          if (key) setTasks((current) => sortTasksLocally(current, key, order));
          setSortBy(key);
          setSortOrder(order);
        }}
        actions={actions}
        onRowClick={(row) => navigate(`/tasks/${row.id}`)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onCellSave={handleCellSave}
        metrics={metrics}
        availableFields={availableFields}
        boardConfig={boardConfig}
        calendarConfig={calendarConfig}
        treeConfig={{
          render: () => (
            <ProjectTreeView
              projects={treeProjects.items}
              employees={employees}
              scoped={!!projectId}
              defaultExpandedProjectIds={projectId ? [Number(projectId)] : []}
              loading={treeProjects.loading}
              onChanged={() => { setTreeReload((n) => n + 1); onMutate?.(); }}
              pagination={projectId ? null : treeProjects.pagination}
              onPageChange={(page) => setTreeProjectsPage(page)}
              onPerPageChange={(perPage) => { setTreeProjectsPerPage(perPage); setTreeProjectsPage(1); }}
            />
          ),
        }}
        onMoveCard={handleMoveTask}
        onGanttReschedule={handleGanttReschedule}
        onGanttAddDependency={handleGanttAddDependency}
        onGanttRemoveDependency={handleGanttRemoveDependency}
        statusLabels={statusLabels}
        priorityLabels={priorityLabels}
        onViewModeChange={setActiveViewMode}
        defaultViewType={defaultViewType}
        completedView={completedView}
        onCompletedViewChange={changeCompletedView}
        importConfig={embedded ? null : {
          target: 'task',
          label: t('projects:tabs.tasks'),
          onImported: () => fetchTasks(pagination.current_page, pagination.per_page),
        }}
      />

      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel="tasks"
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedTask ? t('projects:actions.editTask') : t('projects:actions.addNewTask')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : (selectedTask ? t('projects:actions.saveChanges') : t('projects:actions.addTask'))}</Button>
          </div>
        }
      >
        <form onSubmit={handleSubmit}>
          {formErrors.general && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2">
              <p className="text-sm text-red-700">{formErrors.general}</p>
              {formErrors.retryable ? (
                <Button size="sm" variant="secondary" onClick={handleSubmit} disabled={saving}>Try Again</Button>
              ) : null}
            </div>
          )}
          {/* Built-in fields render in the order (and with the labels) defined in
              Settings → Custom Fields → Tasks, so the two surfaces always match. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {orderedSystemKeys.map((key) => {
              if (key !== 'title' && !sys.isVisible(key)) return null;
              if (key === 'project_id' && projectId) return null;
              const wide = WIDE_SYSTEM_FIELDS.has(key) ? 'sm:col-span-2' : '';
              const common = { id: key, name: key, onChange: handleChange, error: formErrors[key], required: key === 'title' || sys.isRequired(key) };
              let field = null;
              switch (key) {
                case 'title':
                  field = <Input label={systemLabel('title', t('projects:fields.title'))} value={form.title} {...common} required />;
                  break;
                case 'description':
                  field = <Textarea label={systemLabel('description', t('projects:fields.description'))} value={form.description} rows={3} {...common} />;
                  break;
                case 'status':
                  field = <Select label={systemLabel('status', t('projects:fields.status'))} options={statusFormOptions} value={form.status} {...common} />;
                  break;
                case 'priority':
                  field = <Select label={systemLabel('priority', t('projects:fields.priority'))} options={priorityFormOptions} value={form.priority} {...common} />;
                  break;
                case 'progress': {
                  const derived = selectedTask ? ((selectedTask.subtasks_total ?? selectedTask.subtasks?.length ?? 0) > 0) : false;
                  field = (
                    <div>
                      <Input
                        label={systemLabel('progress', t('projects:fields.progress'))}
                        type="number"
                        min="0"
                        max="100"
                        value={form.progress}
                        disabled={derived || isTaskCompleted(form.status)}
                        {...common}
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        {derived ? 'Calculated from subtasks.' : isTaskCompleted(form.status) ? 'Completed tasks are always 100%.' : '0–100%. Subtasks, when added, take over.'}
                      </p>
                    </div>
                  );
                  break;
                }
                case 'assigned_to':
                  field = <Select label={systemLabel('assigned_to', t('projects:fields.assignedTo'))} options={employeeFormOptions} value={form.assigned_to} {...common} />;
                  break;
                case 'project_id':
                  field = <Select label={systemLabel('project_id', t('projects:fields.relatedProject'))} options={projectFormOptions} value={form.project_id} {...common} />;
                  break;
                case 'milestone_id':
                  field = (
                    <Select
                      label={systemLabel('milestone_id', 'Milestone')}
                      options={[{ value: '', label: (form.project_id || projectId) ? 'No Milestone' : 'Select a project first' }, ...milestones.map((m) => ({ value: String(m.id), label: m.name }))]}
                      value={form.milestone_id}
                      disabled={!(form.project_id || projectId)}
                      {...common}
                    />
                  );
                  break;
                case 'company_id':
                  field = <Select label={systemLabel('company_id', t('projects:fields.company'))} options={[{ value: '', label: 'Select Company' }, ...companies.map((c) => ({ value: String(c.id), label: c.name }))]} value={form.company_id} {...common} />;
                  break;
                case 'contact_id':
                  field = (
                    <Select
                      label={systemLabel('contact_id', 'Contact')}
                      options={[{ value: '', label: 'Select Contact' }, ...contacts
                        .filter((c) => !form.company_id || String(c.company_id ?? '') === String(form.company_id))
                        .map((c) => ({ value: String(c.id), label: `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email || `Contact #${c.id}` }))]}
                      value={form.contact_id}
                      {...common}
                    />
                  );
                  break;
                case 'start_date':
                  field = <Input label={systemLabel('start_date', t('projects:fields.startDate'))} type="date" value={form.start_date} {...common} />;
                  break;
                case 'due_date':
                  field = <Input label={systemLabel('due_date', t('projects:fields.dueDate'))} type="date" value={form.due_date} {...common} />;
                  break;
                case 'visibility':
                  field = <Select label={systemLabel('visibility', 'Visibility')} options={visibilityFormOptions} value={form.visibility} {...common} />;
                  break;
                case 'client_visible':
                  field = <Select label={systemLabel('client_visible', t('projects:updates.clientVisible'))} options={clientVisibleOptions} value={form.client_visible} {...common} />;
                  break;
                case 'recurrence_frequency':
                  field = <Select label={systemLabel('recurrence_frequency', t('projects:actions.repeatTask'))} options={recurrenceFormOptions} value={form.recurrence_frequency} {...common} />;
                  break;
                default:
                  return null;
              }
              return <div key={key} className={wide}>{field}</div>;
            })}
          </div>
          <div className="mt-4 space-y-4">

            {/* Blocked by — finish-to-start predecessors. Candidates are the loaded
                tasks (plus any already-linked predecessor not on the page). */}
            {(() => {
              const candidates = new Map();
              tasks.forEach((t) => { if (t.id !== selectedTask?.id) candidates.set(t.id, t.title); });
              (form.blocked_by || []).forEach((id) => {
                if (id !== selectedTask?.id && !candidates.has(id)) candidates.set(id, `Task #${id}`);
              });
              const list = [...candidates.entries()];
              if (list.length === 0) return null;
              const toggle = (id) => setForm((f) => {
                const set = new Set(f.blocked_by || []);
                if (set.has(id)) set.delete(id); else set.add(id);
                return { ...f, blocked_by: [...set] };
              });
              return (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Blocked by</label>
                  <div className="max-h-32 space-y-1 overflow-auto rounded-lg border border-slate-200 p-2">
                    {list.map(([id, title]) => (
                      <label key={id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                        <Checkbox
                          checked={(form.blocked_by || []).includes(id)}
                          onChange={() => toggle(id)}
                          aria-label={`Blocked by ${title}`}
                        />
                        <span className="truncate">{title}</span>
                      </label>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">This task can’t start until the selected tasks finish.</p>
                </div>
              );
            })()}
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="task"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>

          {/* Create new property link — navigates to settings */}
          <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              title="Create a new custom property for tasks in settings"
              onClick={() => {
                setShowModal(false);
                navigate('/settings?tab=custom_fields&entity=task');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-primary-600 transition-colors hover:border-primary-200 hover:bg-primary-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>{t('projects:fields.createNewProperty')}</button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal
        isOpen={showViewModal}
        onClose={() => setShowViewModal(false)}
        title={viewingTask?.title || t('common:actions.view')}
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowViewModal(false)}>{t('common:actions.close') || 'Close'}</Button>
            {viewingTask && (
              <Button onClick={() => { setShowViewModal(false); openEditModal(viewingTask); }}>
                {t('common:actions.edit')}
              </Button>
            )}
          </div>
        }
      >
        {viewingTask ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={viewingTask.status} />
              {viewingTask.priority && viewingTask.priority !== 'none' ? <PriorityIndicator priority={viewingTask.priority} /> : null}
              {viewingTask.client_visible ? (
                <Badge color="blue">{t('projects:updates.clientVisible')}</Badge>
              ) : null}
              {viewLoading ? (
                <span className="flex items-center gap-2 text-xs text-slate-400"><Spinner className="h-3.5 w-3.5" />{t('common:actions.loading')}</span>
              ) : null}
            </div>

            {viewingTask.description ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t('projects:fields.description')}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                  {viewingTask.description}
                </p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t('projects:fields.assignedTo')}
                </p>
                <p className="mt-1 text-slate-800">{viewingTask.assignee?.name || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t('projects:fields.relatedProject')}
                </p>
                <p className="mt-1 text-slate-800">{viewingTask.project?.name || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {t('projects:fields.dueDate')}
                </p>
                <p className="mt-1 text-slate-800">
                  {viewingTask.due_date ? formatDate(viewingTask.due_date) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Created
                </p>
                <p className="mt-1 text-slate-800">
                  {viewingTask.created_at ? formatDate(viewingTask.created_at) : '—'}
                </p>
              </div>
            </div>

            <SubtaskSection
              subtasks={viewingTask.subtasks || []}
              onToggle={handleToggleSubtask}
              onAdd={handleAddSubtask}
              onDelete={handleDeleteSubtask}
            />
          </div>
        ) : null}
      </Modal>

      <ConfirmDialogEl />

      {/* Mobile floating action button — hidden on md+ where the top toolbar is
          visible, and entirely when embedded (the host page owns the FAB). */}
      {!embedded && (
        <button
          type="button"
          onClick={openAddModal}
          aria-label="Add new task"
          className="fixed bottom-6 end-6 z-[110] inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-600 text-white shadow-2xl ring-4 ring-primary-100 transition-transform hover:scale-105 hover:bg-primary-700 md:hidden"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default TaskList;
