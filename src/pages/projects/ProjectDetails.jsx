import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, Badge, Modal, Input, Select, Textarea, Checkbox, RecordDetailShell, LoadingState, EmptyState, ErrorState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import SummarizeButton from '../../components/ai/SummarizeButton';
import ShareWithTodoButton from '../../components/integrations/ShareWithTodoButton';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import usePagePermissions from '../../hooks/usePagePermissions';
import useAuth from '../../hooks/useAuth';
import { ROLES } from '../../constants/roles';
import { LABELS } from '../../constants/labels';
import { formatDate } from '../../utils/formatters';
import ProjectHealthBadge from '../../components/projects/ProjectHealthBadge';
import {
  PROJECT_STATUS_OPTIONS,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_BADGE_COLOR,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_PRIORITY_LABELS,
  PROJECT_PRIORITY_BADGE_COLOR,
  PROJECT_VISIBILITY_OPTIONS,
  PROJECT_CLIENT_PERMISSION_OPTIONS,
  isTaskCompleted,
} from '../../constants/crmOptions';
import { updated, duplicated } from '../../constants/messages';
import projectService from '../../services/projectService';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';
import clientService from '../../services/clientService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import OverviewTab from './tabs/OverviewTab';
import TasksTab from './tabs/TasksTab';
import UpdatesTab from './tabs/UpdatesTab';
import RecordDocuments from '../../components/documents/RecordDocuments';
import CreateClientPrompt from '../../components/clients/CreateClientPrompt';
import ChatTab from './tabs/ChatTab';
import MembersTab from './tabs/MembersTab';
import ActivityTab from './tabs/ActivityTab';
import MilestonesTab from './tabs/MilestonesTab';
import NotesTab from './tabs/NotesTab';
import FinanceTab from './tabs/FinanceTab';
import AutomationTab from './tabs/AutomationTab';

const statusFormOptions = PROJECT_STATUS_OPTIONS;
const priorityFormOptions = PROJECT_PRIORITY_OPTIONS;
const visibilityFormOptions = PROJECT_VISIBILITY_OPTIONS;
const clientPermissionOptions = PROJECT_CLIENT_PERMISSION_OPTIONS;
const BUDGET_CURRENCY_OPTIONS = ['USD', 'EUR', 'GBP', 'AED', 'INR', 'CAD', 'AUD'].map((c) => ({ value: c, label: c }));

const TABS = [
  { key: 'overview', label: i18n.t('projects:overview.title'), icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { key: 'tasks', label: i18n.t('projects:tabs.tasks'), icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { key: 'milestones', label: i18n.t('projects:milestones.title'), icon: 'M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9' },
  { key: 'finance', label: i18n.t('projects:tabs.finance'), icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { key: 'documents', label: i18n.t('projects:tabs.documents'), icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  { key: 'chat', label: i18n.t('projects:tabs.chat'), icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
  { key: 'updates', label: i18n.t('projects:tabs.updates'), icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z' },
  { key: 'activity', label: i18n.t('projects:tabs.activity'), icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  { key: 'members', label: i18n.t('projects:tabs.members'), icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
  { key: 'notes', label: i18n.t('projects:fields.notes'), icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
  { key: 'automation', label: i18n.t('projects:tabs.automation'), icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
];

// Tabs that are separate pages in Settings → Role & Permission.
const TAB_PERMISSIONS = {
  milestones: 'project-milestones',
  updates: 'project-updates',
  activity: 'project-activities',
  notes: 'project-notes',
};

/** Compact circular progress chart for the project header (replaces the linear bar). */
function ProgressRing({ value = 0, size = 52, stroke = 4.5, tone = 'on-track', title }) {
  const { t } = useTranslation('projects');
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  // Palette tokens only (no raw hex): rose = behind, orange = at risk, slate = no
  // signal yet, navy = on track. Tailwind's stroke-* utilities set the SVG stroke.
  const strokeClass =
    tone === 'behind' ? 'stroke-rose-500'
      : tone === 'at-risk' ? 'stroke-orange-500'
        : tone === 'not-started' ? 'stroke-slate-400'
          : 'stroke-primary-600';

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      title={title || `${pct}% complete`}
      role="img"
      aria-label={title || `Progress ${pct} percent`}
    >
      <svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-slate-200"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={`${strokeClass} transition-[stroke-dashoffset] duration-500 ease-out`}
        />
      </svg>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold tabular-nums text-slate-800">
        {pct}%
      </span>
    </div>
  );
}

const ProjectDetails = () => {
  const { t } = useTranslation('projects');
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const { user, can } = useAuth();
  // The /users/:id route is org-admin only (RoleGuard ORG_ADMIN) — other roles get plain text.
  const canOpenProfile = (user?.role?.slug || user?.role) === ROLES.ORGANIZATION;
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  // Settings → Custom Fields → Projects decides which built-in fields the edit
  // form shows / requires (same hook the Add Project form uses, so both agree).
  const sys = useSystemFieldConfig('project', ['name']);

  const [project, setProject] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [crmClients, setCrmClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overview');

  // Edit project modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '', description: '', status: 'not_started', priority: 'medium', progress: 0,
    visibility: 'internal', client_access_enabled: false, client_permission_level: 'view_only',
    category: '', budget: '', budget_currency: 'USD', estimated_hours: '', start_date: '', due_date: '', company_id: '', manager_id: '',
    custom_fields: {},
  });
  const [editFormErrors, setEditFormErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);

  // Delete project
  const [deleteSaving, setDeleteSaving] = useState(false);

  // Transient action feedback (also passed to tab components as onFlash). Routes
  // through the global toast; default tone is informational.
  const showFlash = useCallback((message, tone = 'info') => {
    if (tone === 'error') toast.error(message);
    else if (tone === 'success') toast.success(message);
    else toast.info(message);
  }, [toast]);

  const fetchProject = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await projectService.getById(id);
      setProject(response.data);
    } catch (err) {
      // A silent (background) refresh must never blank an already-rendered page.
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the project' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  const fetchRelatedData = useCallback(async () => {
    // Pickers page through the full lists (the API caps per_page at 100) and
    // load independently, so one failing list can't blank the other two.
    // Assignable staff come from /crm-employees — /employees is org-admin only,
    // which used to leave the manager/member pickers empty for sales/employee roles.
    const [compRes, empRes, clientRes] = await Promise.allSettled([
      fetchAllPages(companyService.getAll),
      fetchAllPages(employeeService.getCrmAssignable),
      fetchAllPages(clientService.getAll),
    ]);
    if (compRes.status === 'fulfilled') setCompanies(compRes.value || []);
    else console.error('Failed to load companies', compRes.reason);
    if (empRes.status === 'fulfilled') setEmployees(empRes.value || []);
    else console.error('Failed to load assignable employees', empRes.reason);
    if (clientRes.status === 'fulfilled') setCrmClients(clientRes.value || []);
    else console.error('Failed to load clients', clientRes.reason);
  }, []);

  useEffect(() => {
    fetchProject();
    fetchRelatedData();
    // Store as last-visited project for contextual navigation (Files, Milestones, etc.)
    try { localStorage.setItem('nexcrm_last_project_id', id); } catch { /* ignore */ }
  }, [fetchProject, fetchRelatedData, id]);

  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabKey);
      // Drop stale filter/sub when navigating to a tab that didn't ask for one,
      // so e.g. Finance always opens on its Summary sub-tab unless deep-linked.
      if (next.get('tab') !== 'tasks') next.delete('filter');
      if (tabKey !== 'finance') next.delete('sub');
      if (tabKey !== 'activity') { next.delete('activity_type'); next.delete('type'); }
      return next;
    }, { replace: true });
  };

  // Edit Project
  const openEditModal = () => {
    setEditForm({
      name: project.name || '', description: project.description || '',
      status: project.status || 'not_started', priority: project.priority || 'medium',
      progress: project.progress || 0, visibility: project.visibility || 'internal',
      client_access_enabled: project.client_access_enabled || false,
      client_permission_level: project.client_permission_level || 'view_only',
      category: project.category || '',
      budget: project.budget ?? '', budget_currency: project.budget_currency || 'USD',
      estimated_hours: project.estimated_hours ?? '',
      start_date: project.start_date || '', due_date: project.due_date || '',
      company_id: project.company_id || '', manager_id: project.manager_id || '',
      custom_fields: project.custom_fields || {},
    });
    setEditFormErrors({});
    setShowEditModal(true);
  };

  // Deep-link: open the edit modal when navigated to with ?edit=1 (e.g. the
  // projects list/tree "Edit" row action), then strip the flag so it doesn't
  // reopen on the next render.
  useEffect(() => {
    if (project && canEdit && searchParams.get('edit') === '1') {
      openEditModal();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('edit');
        return next;
      }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, searchParams]);

  const handleEditChange = (e) => {
    const { name, value, type, checked } = e.target;
    setEditForm({ ...editForm, [name]: type === 'checkbox' ? checked : value });
    setEditFormErrors({ ...editFormErrors, [name]: '' });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const sysErrors = sys.missingRequired(editForm);
    if (!editForm.name.trim()) sysErrors.name = 'Project name is required';
    if (Object.keys(sysErrors).length > 0) { setEditFormErrors(sysErrors); return; }
    try {
      setEditSaving(true);
      await projectService.update(id, {
        ...editForm, progress: Number(editForm.progress) || 0,
        company_id: editForm.company_id || null, manager_id: editForm.manager_id || null,
        start_date: editForm.start_date || null, due_date: editForm.due_date || null,
        category: editForm.category || null,
        budget: editForm.budget === '' || editForm.budget == null ? null : Number(editForm.budget),
        budget_currency: editForm.budget_currency || null,
        estimated_hours: editForm.estimated_hours === '' || editForm.estimated_hours == null ? null : Number(editForm.estimated_hours),
      });
      setShowEditModal(false);
      toast.success(updated('Project'));
      fetchProject({ silent: true });
    } catch (err) {
      setEditFormErrors({ general: getErrorMessage(err, { action: 'update', entity: 'project' }), ...getFieldErrors(err) });
    } finally {
      setEditSaving(false);
    }
  };

  // Delete Project
  const handleDeleteProject = async () => {
    const ok = await confirm({
      title: t('projects:confirm.deleteProjectTitle'),
      message: `${t('projects:confirm.areYouSureDelete')} ${project?.name || ''}`.trim(),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setDeleteSaving(true);
      await projectService.delete(id);
      toast.success(t('projects:toasts.projectDeleted'));
      navigate('/projects');
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'project' }));
    } finally {
      setDeleteSaving(false);
    }
  };

  const companyFormOptions = [{ value: '', label: 'Select Company' }, ...companies.map(c => ({ value: c.id, label: c.name }))];
  const managerOptions = [{ value: '', label: 'Select Manager' }, ...employees.map(e => ({ value: e.id, label: e.name }))];

  // Must be above early returns — React hooks cannot be called conditionally
  const handleTabRefresh = useCallback(() => {
    fetchProject();
    fetchRelatedData();
  }, [fetchProject, fetchRelatedData]);

  // Background refresh for the embedded Tasks tab: a task mutation updates the
  // project's derived stats (Overview counts/progress) WITHOUT flipping the
  // page-level loading flag — which would swap the whole page for the spinner
  // and unmount + remount the self-fetching Tasks workspace on every click.
  const handleSilentRefresh = useCallback(() => {
    fetchProject({ silent: true });
  }, [fetchProject]);

  // Duplicate = a fresh copy of the plan (fields, team, milestones, tasks +
  // subtasks) that starts Not Started at 0%; history (time, money, chat,
  // documents) stays with the original. Lands the user on the new project.
  const [duplicating, setDuplicating] = useState(false);
  const handleDuplicateProject = useCallback(async () => {
    if (duplicating) return;
    try {
      setDuplicating(true);
      const res = await projectService.duplicate(id);
      toast.success(duplicated('Project'));
      if (res?.data?.id) navigate(`/projects/${res.data.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'duplicate', entity: 'project' }));
    } finally {
      setDuplicating(false);
    }
  }, [duplicating, id, navigate, toast]);
  // The browser's print dialog is the "Save as PDF" path on every platform.
  const handlePrint = useCallback(() => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') window.print();
  }, []);

  if (loading) return <LoadingState message={t('projects:loading.project')} />;
  if (error && !project) return <ErrorState message={error} onRetry={fetchProject} />;
  if (!project) return <EmptyState title={t('projects:details.notFound')} />;

  const members = project.members || [];
  const projectTasks = project.tasks || [];
  const totalTasks = projectTasks.length;
  const completedTasks = projectTasks.filter((t) => isTaskCompleted(t.status)).length;
  // `projects.progress` is the single source of truth: the backend keeps it as
  // the mean of each task's effective progress (subtask-derived / manual /
  // 100 when completed, cancelled excluded), so a half-done task counts as half.
  const computedProgress = Math.max(0, Math.min(100, Math.round(Number(project.progress) || 0)));
  const dueInDays = (() => {
    if (!project.due_date) return null;
    const due = new Date(project.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((due - today) / (1000 * 60 * 60 * 24));
    return diff;
  })();
  // A brand-new project (no tasks, no manual progress) has no signal to judge —
  // show a neutral "Not Started" rather than the alarming "Behind". An overdue
  // due date still escalates it through the normal ladder.
  const noSignal = totalTasks === 0 && Number(project.progress || 0) === 0;
  const overdue = dueInDays != null && dueInDays < 0;
  const progressTone = (noSignal && !overdue)
    ? { bar: 'bg-slate-300', label: 'not-started', dot: 'bg-slate-400' }
    : computedProgress >= 60
      ? { bar: 'bg-primary-600', label: 'on-track', dot: 'bg-primary-500' }
      : computedProgress >= 30
        ? { bar: 'bg-orange-500', label: 'at-risk', dot: 'bg-orange-500' }
        : { bar: 'bg-rose-500', label: 'behind', dot: 'bg-rose-500' };
  const isCompleted = project.status === 'completed';

  // Project health is computed server-side (project.health: score/label/factors);
  // the pill + its factor tooltip come straight from the API — no client maths.

  // Sub-pages with their own Role & Permission entry: without that page's View
  // the tab is hidden (the API refuses it too), and a deep link to it opens
  // Overview instead.
  const visibleTabs = TABS.filter((t) => !TAB_PERMISSIONS[t.key] || can(TAB_PERMISSIONS[t.key], 'view'));
  const shownTab = visibleTabs.some((t) => t.key === activeTab) ? activeTab : 'overview';

  const tabProps = {
    project,
    projectId: id,
    employees,
    companies,
    crmClients,
    onRefresh: handleTabRefresh,
    onSilentRefresh: handleSilentRefresh,
    onTabChange: handleTabChange,
    onFlash: showFlash,
    onOpenEdit: openEditModal,
  };

  // ── Header (slim, persistent across tabs) — mirrors ContactDetails /
  // CompanyDetails: avatar + title + badges + a compact "·"-separated meta line,
  // an action cluster, a kebab, and the progress bar as the headerExtra row.
  const headerAvatar = (
    <div
      className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary-700"
      aria-hidden="true"
    >
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
    </div>
  );

  const headerBadges = (
    <>
      <Badge color={PROJECT_STATUS_BADGE_COLOR[project.status] || 'gray'}>{PROJECT_STATUS_LABELS[project.status] || project.status}</Badge>
      <Badge color={PROJECT_PRIORITY_BADGE_COLOR[project.priority] || 'gray'}>{PROJECT_PRIORITY_LABELS[project.priority] || (project.priority || 'medium').replace(/^./, (c) => c.toUpperCase())}</Badge>
      {project.visibility === 'shared_with_client' && <Badge color="green">{t('projects:details.sharedWithClient')}</Badge>}
    </>
  );

  // Circular progress chart fills the open space between title/meta and actions.
  const progressRing = (
    <ProgressRing
      value={computedProgress}
      tone={progressTone.label}
      title={totalTasks > 0 ? `${completedTasks}/${totalTasks} tasks completed · ${computedProgress}%` : `Progress ${computedProgress}%`}
    />
  );

  const metaParts = [
    project.company?.name ? (
      <button type="button" onClick={() => navigate(`/companies/${project.company.id}`)} className="text-primary-600 hover:underline">{project.company.name}</button>
    ) : (
      <button type="button" onClick={openEditModal} className="text-primary-600 hover:underline">{t('projects:fields.assignCompany')}</button>
    ),
    (project.deal?.id || project.deal_id) ? (
      <button
        type="button"
        onClick={() => navigate(`/deals/${project.deal?.id || project.deal_id}`)}
        className="text-primary-600 hover:underline"
      >
        Deal: {project.deal?.title || `#${project.deal_id}`}
      </button>
    ) : null,
    project.manager?.name ? (
      <span>
        {t('projects:fields.projectManager')}:{' '}
        {canOpenProfile && project.manager?.id ? (
          <button type="button" onClick={() => navigate(`/users/${project.manager.id}`)} className="font-medium text-slate-700 hover:underline">{project.manager.name}</button>
        ) : (
          <span className="font-medium text-slate-700">{project.manager.name}</span>
        )}
      </span>
    ) : null,
    project.start_date ? <span>Start {formatDate(project.start_date)}</span> : null,
    project.due_date ? (
      <span className="inline-flex items-center gap-1.5">{t('projects:tasks.due')}<span className={`font-medium ${dueInDays !== null && dueInDays < 0 && !isCompleted ? 'text-rose-600' : 'text-slate-700'}`}>{formatDate(project.due_date)}</span>
        {dueInDays !== null && !isCompleted && (
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
            dueInDays < 0 ? 'bg-rose-50 text-rose-700' : dueInDays <= 7 ? 'bg-orange-50 text-orange-700' : 'bg-slate-100 text-slate-600'
          }`}>
            {dueInDays < 0 ? `${Math.abs(dueInDays)} days overdue` : dueInDays === 0 ? 'Due today' : `Due in ${dueInDays} days`}
          </span>
        )}
      </span>
    ) : null,
    members.length > 0 ? (
      <button type="button" onClick={() => handleTabChange('members')} className="hover:underline">{members.length} member{members.length !== 1 ? 's' : ''}</button>
    ) : null,
  ].filter(Boolean);

  const headerSubtitle = (
    <div className="flex flex-wrap items-center gap-y-0.5">
      {metaParts.map((part, i) => (
        <span key={i} className="inline-flex items-center">
          {i > 0 && <span className="mx-1.5 text-slate-300">·</span>}
          {part}
        </span>
      ))}
    </div>
  );

  const headerActions = (
    <div className="flex flex-nowrap items-center gap-1.5">
      <ShareWithTodoButton
        type="project"
        id={project.id}
        shared={project.todo_goal_sync_enabled}
        unlinked={project.todo_goal_unlinked}
        onChange={(next) => setProject((p) => ({ ...p, todo_goal_sync_enabled: next, todo_goal_unlinked: next ? false : p.todo_goal_unlinked }))}
      />
      <SummarizeButton entity="project" id={project.id} />
    </div>
  );

  const menuItems = [
    ...(canEdit ? [{ label: i18n.t('common:actions.edit'), onClick: openEditModal }] : []),
    ...(canCreate ? [{ label: duplicating ? 'Duplicating…' : 'Duplicate Project', onClick: handleDuplicateProject }] : []),
    { label: 'Print / Save as PDF', onClick: handlePrint },
    ...(canDelete ? [{ label: i18n.t('common:actions.delete'), danger: true, onClick: handleDeleteProject }] : []),
  ];

  // Slim health line only — progress % lives in the circle chart (no linear bar).
  const headerExtra = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
      <ProjectHealthBadge health={project.health} showScore />
      {totalTasks > 0 ? (
        <span className="text-slate-400">{completedTasks}/{totalTasks} tasks completed</span>
      ) : (
        <span className="text-slate-400">{t('projects:tasks.empty')}</span>
      )}
    </div>
  );

  return (
    <RecordDetailShell
      pageTitle={project.name}
      avatar={headerAvatar}
      title={project.name}
      badges={headerBadges}
      subtitle={headerSubtitle}
      onBack={() => navigate('/projects')}
      backLabel="Projects"
      actions={headerActions}
      menuItems={menuItems}
      headerMiddle={progressRing}
      headerExtra={headerExtra}
      tabs={visibleTabs}
      activeTab={shownTab}
      onTabChange={handleTabChange}
    >
      {shownTab === 'overview' && project.deal_id && !project.client_user_id && !(project.clients?.length) && (
        <div className="mb-4">
          <CreateClientPrompt
            storageKey={`nexcrm_client_prompt_project_${project.id}`}
            companyName={project.company?.name}
            email={project.company?.email}
            projectId={id}
            onCreated={handleTabRefresh}
          />
        </div>
      )}

      {/* Tab Content */}
      <div className="pb-8">
        {shownTab === 'overview' && <OverviewTab {...tabProps} />}
        {shownTab === 'tasks' && <TasksTab {...tabProps} />}
        {shownTab === 'milestones' && <MilestonesTab {...tabProps} />}
        {shownTab === 'finance' && <FinanceTab {...tabProps} />}
        {shownTab === 'documents' && <RecordDocuments documentableType="project" documentableId={tabProps.projectId} canEdit={canEdit} canDelete={canDelete} onFlash={showFlash} />}
        {shownTab === 'chat' && <ChatTab {...tabProps} />}
        {shownTab === 'updates' && <UpdatesTab {...tabProps} />}
        {shownTab === 'activity' && <ActivityTab {...tabProps} />}
        {shownTab === 'members' && <MembersTab {...tabProps} />}
        {shownTab === 'notes' && <NotesTab {...tabProps} />}
        {shownTab === 'automation' && <AutomationTab {...tabProps} />}
      </div>

      {/* Edit Project Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={t('projects:actions.editProject')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleEditSubmit} disabled={editSaving}>{editSaving ? t('common:actions.loading') : t('projects:actions.saveChanges')}</Button>
          </div>
        }
      >
        <form onSubmit={handleEditSubmit}>
          {editFormErrors.general && <p className="text-red-600 text-sm mb-4">{editFormErrors.general}</p>}
          <div className="space-y-4">
            <Input label={t('projects:fields.projectName')} id="name" name="name" value={editForm.name} onChange={handleEditChange} error={editFormErrors.name} required />
            {sys.isVisible('description') && (
              <Textarea label={t('projects:fields.description')} id="edit-desc" name="description" rows={3} value={editForm.description} onChange={handleEditChange} error={editFormErrors.description} required={sys.isRequired('description')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('status') && (
                <Select label={t('projects:fields.status')} id="status" name="status" options={statusFormOptions} value={editForm.status} onChange={handleEditChange} error={editFormErrors.status} required={sys.isRequired('status')} />
              )}
              {sys.isVisible('priority') && (
                <Select label={t('projects:fields.priority')} id="priority" name="priority" options={priorityFormOptions} value={editForm.priority} onChange={handleEditChange} error={editFormErrors.priority} required={sys.isRequired('priority')} />
              )}
            </div>
            {sys.isVisible('progress') && (
              <div>
                <Input label={t('projects:fields.progress')} id="progress" name="progress" type="number" min="0" max="100" value={editForm.progress} onChange={handleEditChange} error={editFormErrors.progress} required={sys.isRequired('progress')} />
                <p className="mt-1 text-xs text-slate-500">Used only when the project has no tasks. Once tasks exist, progress is calculated automatically from completed tasks.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('start_date') && (
                <Input label={t('projects:fields.startDate')} id="start_date" name="start_date" type="date" value={editForm.start_date} onChange={handleEditChange} error={editFormErrors.start_date} required={sys.isRequired('start_date')} />
              )}
              {sys.isVisible('due_date') && (
                <Input label={t('projects:fields.dueDate')} id="due_date" name="due_date" type="date" value={editForm.due_date} onChange={handleEditChange} error={editFormErrors.due_date} required={sys.isRequired('due_date')} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('company_id') && (
                <Select label={t('projects:fields.company')} id="company_id" name="company_id" options={companyFormOptions} value={editForm.company_id} onChange={handleEditChange} error={editFormErrors.company_id} required={sys.isRequired('company_id')} />
              )}
              {sys.isVisible('manager_id') && (
                <Select label={t('projects:fields.projectManager')} id="manager_id" name="manager_id" options={managerOptions} value={editForm.manager_id} onChange={handleEditChange} error={editFormErrors.manager_id} required={sys.isRequired('manager_id')} />
              )}
            </div>
            {sys.isVisible('visibility') && (
              <Select label={t('projects:fields.visibility')} id="visibility" name="visibility" options={visibilityFormOptions} value={editForm.visibility} onChange={handleEditChange} error={editFormErrors.visibility} required={sys.isRequired('visibility')} />
            )}
            {sys.isVisible('client_access_enabled') && (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <Checkbox
                  aria-label={t('projects:fields.clientAccessEnabled')}
                  checked={editForm.client_access_enabled}
                  onChange={(e) => setEditForm((f) => ({ ...f, client_access_enabled: e.target.checked }))}
                />
                <button
                  type="button"
                  onClick={() => setEditForm((f) => ({ ...f, client_access_enabled: !f.client_access_enabled }))}
                  className="flex-1 text-start"
                >
                  <span className="text-sm font-medium text-slate-700">{t('projects:fields.clientAccessEnabled')}</span>
                  <p className="text-xs text-slate-500">{t('projects:form.allowClientAccess')}</p>
                </button>
              </div>
            )}
            {editForm.client_access_enabled && sys.isVisible('client_permission_level') && (
              <Select label={t('projects:fields.clientPermission')} id="client_permission_level" name="client_permission_level"
                options={clientPermissionOptions} value={editForm.client_permission_level} onChange={handleEditChange} error={editFormErrors.client_permission_level} required={sys.isRequired('client_permission_level')} />
            )}
            {sys.isVisible('category') && (
              <Input label={t('projects:fields.category')} id="category" name="category" value={editForm.category} onChange={handleEditChange} error={editFormErrors.category} required={sys.isRequired('category')} placeholder={t('projects:form.categoryPlaceholder')} />
            )}
            <div className="grid grid-cols-2 gap-4">
              <Input label={t('projects:fields.budget')} id="budget" name="budget" type="number" min="0" step="0.01" value={editForm.budget} onChange={handleEditChange} error={editFormErrors.budget} placeholder={t('projects:placeholders.budgetExample')} />
              <Select label={t('projects:fields.budgetCurrency')} id="budget_currency" name="budget_currency"
                options={BUDGET_CURRENCY_OPTIONS}
                value={editForm.budget_currency} onChange={handleEditChange} error={editFormErrors.budget_currency} />
            </div>
            <Input label={t('projects:fields.estimatedHours')} id="estimated_hours" name="estimated_hours" type="number" min="0" step="0.25" value={editForm.estimated_hours} onChange={handleEditChange} error={editFormErrors.estimated_hours} placeholder={t('projects:placeholders.hoursExample')} />
          </div>

          {/* Custom fields (definitions with is_system=false) */}
          <div className="mt-6">
            <DynamicFormFields
              entityType="project"
              values={editForm}
              onChange={setEditForm}
              errors={editFormErrors}
              customOnly
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </RecordDetailShell>
  );
};

export default ProjectDetails;
