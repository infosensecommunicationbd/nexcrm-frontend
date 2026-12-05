import { useTranslation } from 'react-i18next';
import { useState, useEffect, useMemo } from 'react';
import { Card, Badge, Button, InlineField, StatRow, Textarea, ExternalLinkIcon } from '../../../components';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import useAuth from '../../../hooks/useAuth';
import { ROLES } from '../../../constants/roles';
import { LABELS } from '../../../constants/labels';
import { formatDate } from '../../../utils/formatters';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  PROJECT_STATUS_BADGE_COLOR,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_OPTIONS,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_PRIORITY_BADGE_COLOR,
  PROJECT_PRIORITY_LABELS,
  MILESTONE_STATUS_BADGE_COLOR,
  MILESTONE_STATUS_LABELS,
  TASK_STATUS_LABELS,
  isTaskCompleted,
  isTaskClosed,
  isTaskOverdue,
} from '../../../constants/crmOptions';
import projectService from '../../../services/projectService';
import DynamicDetailFields from '../../../components/custom-fields/DynamicDetailFields';
import { getErrorMessage } from '../../../utils/apiError';

// Read-only detail field (matches InlineField's label styling) for relation/derived values.
function ReadField({ label, value }) {
  const { t } = useTranslation('projects');
  return (
    <div>
      <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-0.5">{label}</p>
      <div className="text-sm font-medium text-slate-700">{value}</div>
    </div>
  );
}

// Who may manage members / client access — mirrors the backend
// Project::isManageableBy (creator, manager, or an org admin). The member and
// client endpoints 403 everyone else, so the UI never offers them the control.
const ORG_ADMIN_SLUGS = [ROLES.ORGANIZATION, ROLES.SUPER_ADMIN];
function canManageProject(project, user) {
  if (!project || !user) return false;
  if (ORG_ADMIN_SLUGS.includes(user?.role?.slug || user?.role)) return true;
  const uid = Number(user.id);
  return Number(project.created_by) === uid || Number(project.manager_id) === uid;
}

// Task pipeline buckets. Dates are compared as Y-m-d strings: the API sends
// 'Y-m-d H:i:s', which `new Date()` rejects in Safari (Invalid Date → never late).
const isCompletedTask = (t) => isTaskCompleted(t.status);
const isOverdueTask = (t) => isTaskOverdue(t);
const ymdFromToday = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// At risk = still open, not yet overdue, due within the next 3 days.
const isAtRiskTask = (t, horizon = ymdFromToday(3)) => {
  if (!t.due_date || isTaskClosed(t.status) || isTaskOverdue(t)) return false;
  return String(t.due_date).slice(0, 10) <= horizon;
};

// Donut colours — hex because an SVG stroke can't take a Tailwind class. Tones
// mirror TaskStatusBadge / TASK_STATUS_BADGE_COLOR (todo gray · pending blue ·
// due amber · completed green · failed red · cancelled gray, darker so it stays
// distinct from To Do); overdue is derived from the due date, not a stored status.
const STATUS_COLORS = {
  todo: '#94A3B8',      // slate-400
  pending: '#3E5A8C',   // primary-500
  due: '#F59E0B',       // amber-500
  completed: '#10B981', // emerald-500
  failed: '#EF4444',    // red-500
  cancelled: '#475569', // slate-600
  overdue: '#E11D48',   // rose-600
  // Legacy (pre-migration) values → the tone of the status they display as.
  open: '#94A3B8',
  in_progress: '#3E5A8C',
  in_review: '#3E5A8C',
  blocked: '#F59E0B',
  done: '#10B981',
  closed: '#10B981',
};

function formatMinutes(minutes) {
  if (!minutes) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

function formatCurrency(n, currency = 'USD') {
  if (n == null) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(n);
  } catch {
    return `$${n}`;
  }
}

// Lightweight SVG donut (no chart library dep). Slices are gaps-aware.
function Donut({ slices, size = 140, thickness = 18 }) {
  const { t } = useTranslation('projects');
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total === 0) return null;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F1F5F9" strokeWidth={thickness} />
      {slices.map((s, i) => {
        const len = (s.value / total) * c;
        const dasharray = `${len} ${c - len}`;
        const el = (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={thickness}
            strokeDasharray={dasharray}
            strokeDashoffset={-offset}
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

const OverviewTab = ({ project, projectId, onTabChange, onOpenEdit, onFlash, onRefresh, onSilentRefresh, companies = [], employees = [] }) => {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  // The /users/:id route is org-admin only (RoleGuard ORG_ADMIN) — other roles get plain text.
  const canOpenProfile = (user?.role?.slug || user?.role) === ROLES.ORGANIZATION;
  const canManage = canManageProject(project, user);
  // Prefer the page's flash (it routes to the global toast); fall back to the
  // toast directly when a host renders this tab without onFlash.
  const notify = (message, tone = 'success') => {
    if (onFlash) onFlash(message, tone);
    else if (tone === 'error') toast.error(message);
    else toast.success(message);
  };
  // Re-fetch without blanking the page (every tab would remount on onRefresh).
  const refresh = () => (onSilentRefresh || onRefresh)?.();
  const tasks = project.tasks || [];
  const members = project.members || [];
  const milestones = project.milestones || [];
  const clients = project.clients || [];

  const [recentMessages, setRecentMessages] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [loadingSidebar, setLoadingSidebar] = useState(true);

  // Inline description editor state
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState(project.description || '');
  const [descriptionSaving, setDescriptionSaving] = useState(false);
  useEffect(() => { setDescriptionDraft(project.description || ''); }, [project.description]);

  useEffect(() => {
    setLoadingSidebar(true);
    Promise.all([
      projectService.getMessages(projectId, { per_page: 3 }).then(r => setRecentMessages(r.data?.items || r.data || [])).catch((e) => { console.error('Failed to load recent messages', e); }),
      projectService.getActivities(projectId, { per_page: 5 }).then(r => setRecentActivities(r.data?.items || r.data || [])).catch((e) => { console.error('Failed to load recent activities', e); }),
    ]).finally(() => setLoadingSidebar(false));
  }, [projectId]);

  // Stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(isCompletedTask).length;
  const overdueTasks = tasks.filter(isOverdueTask).length;
  const atRiskTasks = tasks.filter((t) => isAtRiskTask(t)).length;
  // Open, not late, not at risk. Failed / cancelled are terminal, so they are
  // neither completed nor "on track" (the old subtraction counted them as on track).
  const onTrackTasks = tasks.filter((t) => !isTaskClosed(t.status) && !isOverdueTask(t) && !isAtRiskTask(t)).length;

  // Donut breakdown by status
  const statusCounts = useMemo(() => {
    const counts = {};
    tasks.forEach(t => {
      const key = isOverdueTask(t) ? 'overdue' : t.status;
      counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [tasks]);
  const donutSlices = Object.entries(statusCounts).map(([status, value]) => ({
    label: status === 'overdue' ? 'Overdue' : (TASK_STATUS_LABELS[status] || status.replace(/_/g, ' ')),
    value,
    color: STATUS_COLORS[status] || '#94A3B8',
    status,
  }));

  // Tasks by assignee
  const tasksByAssignee = useMemo(() => {
    const map = new Map();
    members.forEach(m => map.set(m.id, { member: m, total: 0, done: 0 }));
    tasks.forEach(t => {
      const aid = t.assigned_to || t.assignee?.id;
      if (!aid) return;
      if (!map.has(aid)) {
        map.set(aid, { member: t.assignee || { id: aid, name: 'Unassigned', role: 'team_member' }, total: 0, done: 0 });
      }
      const entry = map.get(aid);
      entry.total += 1;
      if (isCompletedTask(t)) entry.done += 1;
    });
    return Array.from(map.values()).filter(e => e.total > 0 || members.find(m => m.id === e.member.id));
  }, [tasks, members]);

  const budget = project.budget;
  const budgetUsed = project.budget_used;
  const budgetCurrency = project.budget_currency || 'USD';
  // The project payload exposes the real time aggregate as hours.
  const timeLoggedMinutes = project.time_logged_hours != null ? Math.round(project.time_logged_hours * 60) : 0;

  // --- Handlers -----------------------------------------------------------
  const goToTab = (tab, filter) => {
    if (filter) {
      setSearchParams({ tab, filter }, { replace: true });
    } else {
      setSearchParams({ tab }, { replace: true });
    }
    onTabChange?.(tab);
  };

  // Deep-link into a Finance sub-tab (Summary / Time / …).
  const goToFinance = (sub) => {
    setSearchParams({ tab: 'finance', sub }, { replace: true });
    onTabChange?.('finance');
  };

  const goToMember = (m) => {
    if (!m?.id || !canOpenProfile) return;
    navigate(`/users/${m.id}`);
  };

  // Removing a member / revoking access isn't a deletion — no typed-DELETE gate.
  const handleRemoveMember = async (m) => {
    if (!m?.id) return;
    const ok = await confirm({
      title: t('projects:actions.removeMember'),
      message: t('projects:confirm.removeMemberNamed', { name: m.name || t('projects:members.thisMember') }),
      confirmLabel: t('projects:actions.removeMember'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await projectService.removeMember(projectId, m.id);
      notify('Member removed.', 'success');
      refresh();
    } catch (err) {
      notify(getErrorMessage(err, { action: 'delete', entity: 'member' }), 'error');
    }
  };

  const handleRevokeClient = async (c) => {
    if (!c?.id) return;
    const ok = await confirm({
      title: t('projects:actions.revokeAccess'),
      message: t('projects:confirm.revokeAccessNamed', { name: c.name || t('projects:members.thisClient') }),
      confirmLabel: t('projects:actions.revokeAccess'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await projectService.revokeClient(projectId, c.id);
      notify('Client access revoked.', 'success');
      refresh();
    } catch (err) {
      notify(getErrorMessage(err, { action: 'delete', entity: 'client access' }), 'error');
    }
  };

  // Inline single-field save (mirrors the Contact/Company/Deal detail pages).
  const saveField = async (field, value) => {
    await projectService.update(projectId, { [field]: value === '' ? null : value });
    refresh();
  };
  const companyOptions = (companies || []).map((c) => ({ value: String(c.id), label: c.name }));
  const managerOptions = (employees || []).map((e) => ({ value: String(e.id), label: e.name }));

  const handleSaveDescription = async () => {
    if (descriptionDraft === (project.description || '')) {
      setEditingDescription(false);
      return;
    }
    setDescriptionSaving(true);
    try {
      await projectService.update(projectId, { description: descriptionDraft });
      notify('Description updated.', 'success');
      refresh();
      setEditingDescription(false);
    } catch (err) {
      // Keep the editor (and the draft) open so nothing typed is lost.
      notify(getErrorMessage(err, { action: 'update', entity: 'description' }), 'error');
    } finally {
      setDescriptionSaving(false);
    }
  };

  // --- Stat tiles ---------------------------------------------------------
  // Navy-consistent palette (matches the Company/Contact overviews): primary for
  // neutral counts, semantic emerald/amber/rose only for done/at-risk/overdue.
  // The task pipeline (On Track / At Risk / Overdue) lives here at the top; the
  // health pill moved up into the page header. Budget is omitted — it's in
  // Project Information — to keep the row compact.
  const stats = [
    { key: 'total', label: 'Total Tasks', value: totalTasks, icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2', bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => goToTab('tasks') },
    { key: 'completed', label: t('projects:tasks.completed'), value: completedTasks, icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => goToTab('tasks', 'completed') },
    { key: 'on_track', label: 'On Track', value: onTrackTasks, icon: 'M3 17l6-6 4 4 8-8m0 0h-5m5 0v5', bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => goToTab('tasks') },
    { key: 'at_risk', label: t('projects:tasks.atRisk'), value: atRiskTasks, icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', bg: atRiskTasks > 0 ? 'bg-amber-50' : 'bg-slate-50', iconColor: atRiskTasks > 0 ? 'text-amber-600' : 'text-slate-400', onClick: () => goToTab('tasks', 'at_risk') },
    { key: 'overdue', label: t('projects:milestones.overdue'), value: overdueTasks, icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z', bg: overdueTasks > 0 ? 'bg-rose-50' : 'bg-slate-50', iconColor: overdueTasks > 0 ? 'text-rose-600' : 'text-slate-400', onClick: () => goToTab('tasks', 'overdue') },
    { key: 'members', label: t('projects:tabs.members'), value: members.length, icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z', bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => goToTab('members') },
    { key: 'milestones', label: t('projects:milestones.title'), value: milestones.length, icon: 'M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9', bg: 'bg-primary-50', iconColor: 'text-primary-700', onClick: () => goToTab('milestones') },
    {
      key: 'time',
      label: 'Time Logged',
      value: timeLoggedMinutes ? formatMinutes(timeLoggedMinutes) : '0m',
      subtitle: project.billable_hours
        ? `${project.billable_hours}h billable`
        : (project.estimated_hours ? `Est. ${project.estimated_hours}h` : 'No estimate'),
      icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
      bg: 'bg-primary-50', iconColor: 'text-primary-700',
      onClick: () => goToFinance('time'),
    },
  ];

  return (
    <div className="space-y-3">
      {/* Top Stats Row — shared StatRow (same tiles every record page uses) */}
      <StatRow stats={stats} className="grid grid-cols-2 sm:grid-cols-4 gap-3" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-3">
          {/* Project Information */}
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-800">{t('projects:overview.projectInformation')}</h3>
              <button
                type="button"
                onClick={() => onOpenEdit?.()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                aria-label="Edit project"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>{t('common:actions.edit')}</button>
            </div>

            {/* Description (click-to-edit inline) */}
            {editingDescription ? (
              <div className="mb-4">
                <Textarea
                  id="project-description"
                  aria-label={t('projects:fields.description')}
                  value={descriptionDraft}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  rows={3}
                  autoFocus
                />
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={handleSaveDescription} disabled={descriptionSaving}>
                    {descriptionSaving ? 'Saving…' : 'Save'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => { setDescriptionDraft(project.description || ''); setEditingDescription(false); }}>{t('common:actions.cancel')}</Button>
                </div>
              </div>
            ) : project.description ? (
              <button
                type="button"
                onClick={() => setEditingDescription(true)}
                className="mb-4 block w-full text-start text-sm text-slate-600 leading-relaxed rounded-md p-2 -m-2 hover:bg-slate-50"
                title="Click to edit"
              >
                {project.description}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditingDescription(true)}
                className="mb-4 block w-full text-start text-sm text-slate-400 italic rounded-md p-2 -m-2 hover:bg-slate-50"
              >
                No description yet. Click to add one.
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
              <InlineField
                label={t('projects:fields.status')}
                value={project.status || ''}
                options={PROJECT_STATUS_OPTIONS}
                display={() => <Badge color={PROJECT_STATUS_BADGE_COLOR[project.status] || 'gray'}>{PROJECT_STATUS_LABELS[project.status] || project.status?.replace(/_/g, ' ')}</Badge>}
                onSave={(v) => saveField('status', v)}
              />
              <InlineField
                label={t('projects:fields.priority')}
                value={project.priority || 'medium'}
                options={PROJECT_PRIORITY_OPTIONS}
                display={() => <Badge color={PROJECT_PRIORITY_BADGE_COLOR[project.priority] || 'gray'}>{PROJECT_PRIORITY_LABELS[project.priority] || (project.priority || 'medium').replace(/^./, (c) => c.toUpperCase())}</Badge>}
                onSave={(v) => saveField('priority', v)}
              />
              <InlineField
                label={t('projects:fields.startDate')}
                value={project.start_date ? String(project.start_date).slice(0, 10) : ''}
                type="date"
                display={() => (project.start_date ? formatDate(project.start_date) : <span className="text-slate-400">—</span>)}
                onSave={(v) => saveField('start_date', v)}
              />
              <InlineField
                label={t('projects:fields.dueDate')}
                value={project.due_date ? String(project.due_date).slice(0, 10) : ''}
                type="date"
                display={() => (project.due_date ? formatDate(project.due_date) : <span className="text-slate-400">—</span>)}
                onSave={(v) => saveField('due_date', v)}
              />
              {/* InlineField's editable display is itself a <button> (click-to-edit),
                  so the company link lives in the sibling extraIcon slot — never nested. */}
              <InlineField
                label={t('projects:fields.company')}
                value={project.company_id ? String(project.company_id) : ''}
                options={companyOptions}
                display={() => (project.company ? project.company.name : <span className="text-slate-400">{t('projects:overview.assign')}</span>)}
                extraIcon={project.company ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/companies/${project.company.id}`)}
                    className="text-slate-300 hover:text-primary-600"
                    title={`Open ${project.company.name}`}
                    aria-label={`Open ${project.company.name}`}
                  >
                    <ExternalLinkIcon />
                  </button>
                ) : null}
                onSave={(v) => saveField('company_id', v)}
              />
              <ReadField
                label="Linked Deal"
                value={(project.deal?.id || project.deal_id) ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/deals/${project.deal?.id || project.deal_id}`)}
                    className="text-primary-600 hover:underline"
                  >
                    {project.deal?.title || `Deal #${project.deal_id}`}
                  </button>
                ) : (
                  <span className="text-slate-400">{t('projects:overview.notLinked')}</span>
                )}
              />
              <InlineField
                label={t('projects:fields.projectManager')}
                value={project.manager_id ? String(project.manager_id) : ''}
                options={managerOptions}
                display={() => (project.manager?.name || <span className="text-slate-400">—</span>)}
                onSave={(v) => saveField('manager_id', v)}
              />
              <InlineField label={t('projects:fields.category')} value={project.category || ''} type="text" placeholder="—" onSave={(v) => saveField('category', v)} />
              <InlineField
                label={t('projects:fields.budget')}
                value={budget != null ? String(budget) : ''}
                type="number"
                placeholder={t('projects:placeholders.addBudget')}
                display={() => (budget ? `${formatCurrency(budgetUsed || 0, budgetCurrency)} / ${formatCurrency(budget, budgetCurrency)}` : <span className="text-primary-600/80">{t('projects:placeholders.addBudget')}</span>)}
                onSave={(v) => saveField('budget', v)}
              />
              <InlineField
                label={t('projects:fields.estimatedHours')}
                value={project.estimated_hours != null ? String(project.estimated_hours) : ''}
                type="number"
                placeholder={t('projects:placeholders.addEstimate')}
                display={() => (project.estimated_hours ? `${project.estimated_hours}h` : <span className="text-primary-600/80">{t('projects:placeholders.addEstimate')}</span>)}
                onSave={(v) => saveField('estimated_hours', v)}
              />
              <ReadField label="Created" value={formatDate(project.created_at)} />
            </div>

          </Card>

          {/* Custom fields (definitions with is_system=false) */}
          <DynamicDetailFields
            entityType="project"
            record={project}
            onSave={async (patch) => {
              await projectService.update(projectId, { custom_fields: { ...(project.custom_fields || {}), ...patch } });
              refresh();
            }}
          />

          {/* Task Breakdown */}
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-800">{t('projects:overview.taskBreakdown')}</h3>
              {totalTasks > 0 && (
                <button type="button" onClick={() => goToTab('tasks')} className="text-xs text-primary-600 hover:underline">{t('projects:overview.viewAllTasks')}</button>
              )}
            </div>
            {totalTasks === 0 ? (
              <div className="flex flex-col items-center py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 mb-3">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                </div>
                <p className="text-sm font-medium text-slate-700">{t('projects:tasks.empty')}</p>
                <p className="text-xs text-slate-500 mb-3">{t('projects:overview.tasksDistributionHint')}</p>
                <Button size="sm" onClick={() => goToTab('tasks')}>{t('projects:overview.createFirstTask')}</Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Donut */}
                <div className="flex items-center gap-4">
                  <Donut slices={donutSlices} />
                  <div className="space-y-1.5">
                    {donutSlices.map((s) => (
                      <div key={s.status} className="flex items-center gap-2 text-xs">
                        <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                        <span className="capitalize text-slate-600">{s.label}</span>
                        <span className="font-semibold text-slate-700">{s.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {/* Tasks by assignee */}
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">{t('projects:overview.tasksByAssignee')}</p>
                  <div className="space-y-2">
                    {tasksByAssignee.length > 0 ? (
                      tasksByAssignee.slice(0, 6).map(({ member, total, done }) => {
                        const pct = total > 0 ? (done / total) * 100 : 0;
                        return (
                          <div key={member.id} className="flex items-center gap-2">
                            <UserAvatar user={member} size={24} className="flex-shrink-0" />
                            <span className="text-xs text-slate-600 w-20 truncate">{member.name}</span>
                            <div className="flex-1 bg-slate-100 rounded-full h-2">
                              <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-[10px] font-semibold text-slate-600 w-10 text-end">{done}/{total}</span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-xs text-slate-400">{t('projects:overview.noAssignees')}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-3">
          {/* Team Members */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-800">{t('projects:members.teamMembers')}</h3>
              <button
                type="button"
                onClick={() => goToTab('members')}
                className="text-xs text-primary-600 hover:underline"
              >
                + Add Member
              </button>
            </div>
            {members.length > 0 ? (
              <ul className="space-y-2.5">
                {members.map((m) => {
                  const memberTasks = tasks.filter(t => (t.assigned_to || t.assignee?.id) === m.id);
                  const memberDone = memberTasks.filter(isCompletedTask).length;
                  const memberPct = memberTasks.length > 0 ? Math.round((memberDone / memberTasks.length) * 100) : 0;
                  return (
                    <li key={m.id} className="group flex items-center gap-2.5 rounded-md p-1 -m-1 hover:bg-slate-50">
                      {canOpenProfile ? (
                        <button
                          type="button"
                          onClick={() => goToMember(m)}
                          className="flex-shrink-0 rounded-full hover:opacity-80"
                          title={`Open ${m.name}'s profile`}
                        >
                          <UserAvatar user={m} size={32} className="flex-shrink-0" />
                        </button>
                      ) : (
                        <UserAvatar user={m} size={32} className="flex-shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        {canOpenProfile ? (
                          <button type="button" onClick={() => goToMember(m)} className="text-sm font-medium text-slate-800 truncate hover:underline text-start block w-full">
                            {m.name}
                          </button>
                        ) : (
                          <p className="text-sm font-medium text-slate-800 truncate">{m.name}</p>
                        )}
                        <p className="text-[10px] text-slate-400 capitalize">{(m.role || 'team_member').replace(/_/g, ' ')}</p>
                        {memberTasks.length > 0 && (
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex-1 bg-slate-100 rounded-full h-1">
                              <div className="bg-primary-500 h-1 rounded-full" style={{ width: `${memberPct}%` }} />
                            </div>
                            <span className="text-[10px] text-slate-500">{memberDone}/{memberTasks.length}</span>
                          </div>
                        )}
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-rose-600"
                          title="Remove member"
                          aria-label={`Remove ${m.name}`}
                        >
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 text-center py-3">{t('projects:overview.noMembersAssigned')}</p>
            )}
          </Card>

          {/* Milestones Summary */}
          {milestones.length > 0 && (
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-800">{t('projects:milestones.title')}</h3>
                <button type="button" onClick={() => goToTab('milestones')} className="text-xs text-primary-600 hover:underline">View all</button>
              </div>
              <div className="space-y-2.5">
                {milestones.slice(0, 4).map((m) => {
                  const isOverdue = !!m.due_date && m.status !== 'completed' && String(m.due_date).slice(0, 10) < ymdFromToday(0);
                  return (
                    <div key={m.id} className="flex items-center gap-2.5">
                      <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                        m.status === 'completed' ? 'bg-green-500' : isOverdue ? 'bg-rose-500' : m.status === 'in_progress' ? 'bg-primary-500' : 'bg-slate-300'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-700 truncate">{m.name}</p>
                        {m.due_date && <p className={`text-[10px] ${isOverdue ? 'text-rose-500' : 'text-slate-400'}`}>{formatDate(m.due_date)}</p>}
                      </div>
                      <Badge color={MILESTONE_STATUS_BADGE_COLOR[m.status] || 'gray'}>{MILESTONE_STATUS_LABELS[m.status] || m.status?.replace(/_/g, ' ')}</Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Client Access */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-800">{t('projects:fields.clientAccess')}</h3>
              {/* Assigning lives on the Members tab (the Edit Project modal has no client picker). */}
              {clients.length === 0 && (
                <button type="button" onClick={() => goToTab('members')} className="text-xs text-primary-600 hover:underline">
                  + Assign Client
                </button>
              )}
            </div>
            {clients.length > 0 ? (
              <div className="space-y-2.5">
                {clients.map((c) => (
                  <div key={c.id} className="group flex items-center gap-2.5 rounded-md p-1 -m-1 hover:bg-slate-50">
                    <UserAvatar user={{ name: c.name, avatar_url: c.avatar_url }} size={32} className="flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 truncate">{c.name}</p>
                      <p className="text-[10px] text-slate-400 capitalize">
                        {(c.permission_level || c.access_level || 'view_only').replace(/_/g, ' ')}
                        {c.email ? ` · ${c.email}` : ''}
                      </p>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleRevokeClient(c)}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-rose-600"
                        title="Remove client"
                        aria-label={`Remove ${c.name}`}
                      >
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-3">{t('projects:overview.noClientsAssigned')}</p>
            )}
          </Card>

          {/* Recent Chat / Activity Loading Skeleton */}
          {loadingSidebar && (
            <Card>
              <div className="animate-pulse space-y-3">
                <div className="h-4 w-24 bg-slate-200 rounded" />
                {[1, 2, 3].map(i => (
                  <div key={i} className="flex gap-2">
                    <div className="w-6 h-6 rounded-full bg-slate-200 flex-shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="h-3 w-20 bg-slate-200 rounded" />
                      <div className="h-3 w-full bg-slate-100 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Recent Chat */}
          {!loadingSidebar && recentMessages.length > 0 && (
            <Card>
              <h3 className="text-sm font-semibold text-slate-800 mb-3">{t('projects:overview.recentChat')}</h3>
              <div className="space-y-2.5">
                {recentMessages.map((msg) => (
                  <div key={msg.id} className="flex gap-2">
                    <UserAvatar user={msg.author} size={24} className="flex-shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-700">{msg.author?.name}</p>
                      <p className="text-xs text-slate-500 truncate">{msg.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Recent Activity */}
          {!loadingSidebar && recentActivities.length > 0 && (
            <Card>
              <h3 className="text-sm font-semibold text-slate-800 mb-3">{t('projects:overview.recentActivity')}</h3>
              <div className="space-y-2.5">
                {recentActivities.map((a) => (
                  <div key={a.id} className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary-400 mt-1.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-slate-600 break-words">
                        <span className="font-medium text-slate-700">{a.causer?.name}</span> {a.description}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{a.created_at ? formatDate(a.created_at) : ''}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialogEl />
    </div>
  );
};

export default OverviewTab;
