import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useState } from 'react';
import useSubmitLock from '../../hooks/useSubmitLock';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Badge, Card, Button, LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RecordMetaCard, InlineField, TaskStatusBadge, PriorityIndicator,
} from '../../components';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import RecordComments from '../../components/records/RecordComments';
import RecordActivity from '../../components/records/RecordActivity';
import RecordDocuments from '../../components/documents/RecordDocuments';
import TaskTimeLogs from '../../components/records/TaskTimeLogs';
import useTabParam from '../../hooks/useTabParam';
import { formatDate } from '../../utils/formatters';
import { fetchAllPages } from '../../utils/exportCsv';
import taskService from '../../services/taskService';
import { getErrorMessage } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { duplicated } from '../../constants/messages';
import taskSubtaskService from '../../services/taskSubtaskService';
import employeeService from '../../services/employeeService';
import projectService from '../../services/projectService';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  TASK_STATUS_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_RECURRENCE_OPTIONS, TASK_RECURRENCE_LABELS,
  isTaskCompleted, isTaskClosed,
} from '../../constants/crmOptions';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  comments: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  activity: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  documents: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  timelog: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
};
const listOf = (res) => (Array.isArray(res.data) ? res.data : res.data?.items || []);

export default function TaskDetails() {
  const { t } = useTranslation('projects');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [task, setTask] = useState(null);
  const [subtasks, setSubtasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, switchTab] = useTabParam('overview');

  const fetchTask = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await taskService.getById(id);
      setTask(res.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the task' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  const loadSubtasks = useCallback(async () => {
    try { const res = await taskSubtaskService.getAll(id); setSubtasks(listOf(res)); } catch (e) { console.error('Failed to load subtasks', e); }
  }, [id]);

  useEffect(() => {
    fetchTask();
    loadSubtasks();
    // Page through the full lists (the API caps per_page at 100) so records
    // beyond the newest 100 stay pickable.
    fetchAllPages(employeeService.getCrmAssignable).then(setEmployees).catch((e) => { console.error('Failed to load assignable employees', e); });
    fetchAllPages(projectService.getAll).then(setProjects).catch((e) => { console.error('Failed to load projects', e); });
  }, [fetchTask, loadSubtasks]);

  const saveField = async (field, value) => {
    await taskService.update(id, { [field]: value === '' ? null : value });
    await fetchTask({ silent: true });
    toast.success(t('projects:toasts.saved'));
  };

  // A milestone belongs to exactly one project, so moving the task to another
  // project (or to none) clears it. The backend drops a mismatched milestone too;
  // sending it explicitly keeps the two in step.
  const saveProject = async (value) => {
    const next = value === '' ? null : value;
    const changed = String(next ?? '') !== String(task?.project_id ?? '');
    await taskService.update(id, changed ? { project_id: next, milestone_id: null } : { project_id: next });
    await fetchTask({ silent: true });
    toast.success(t('projects:toasts.saved'));
  };

  const employeeOptions = useMemo(() => employees.map((e) => ({ value: String(e.id), label: e.name })), [employees]);
  const projectOptions = useMemo(() => projects.map((p) => ({ value: String(p.id), label: p.name })), [projects]);

  const toggleSubtask = async (s) => {
    try { await taskSubtaskService.update(id, s.id, { completed: !s.completed }); loadSubtasks(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'subtask' })); }
  };
  const { busy: addingSubtask, guard: guardSubtask } = useSubmitLock();
  const addSubtask = guardSubtask(async () => {
    const title = newSubtask.trim();
    if (!title) return;
    try { await taskSubtaskService.create(id, { title }); setNewSubtask(''); loadSubtasks(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'subtask' })); }
  });
  const deleteSubtask = async (s) => {
    const ok = await confirm({
      title: t('projects:tasks.deleteSubtaskTitle'),
      message: t('projects:confirm.deleteSubtaskMessage', { name: s.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try { await taskSubtaskService.delete(id, s.id); loadSubtasks(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'subtask' })); }
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: t('projects:confirm.deleteTaskTitle'), message: t('projects:confirm.deleteTaskMessage', { name: task.title }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await taskService.delete(id); navigate('/tasks'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'task' })); }
  };

  // Clone the task into a fresh to-do copy and open it.
  const handleDuplicate = async () => {
    try {
      const res = await taskService.create({
        title: `${task.title} (Copy)`,
        description: task.description || null,
        status: 'todo',
        priority: task.priority || 'none',
        assigned_to: task.assigned_to || null,
        project_id: task.project_id || null,
        milestone_id: task.milestone_id || null,
        company_id: task.company_id || null,
        contact_id: task.contact_id || null,
        section_id: task.section_id || null,
        visibility: task.visibility || 'internal',
        client_visible: !!task.client_visible,
        start_date: task.start_date ? String(task.start_date).slice(0, 10) : null,
        due_date: task.due_date ? String(task.due_date).slice(0, 10) : null,
        recurrence_frequency: task.recurrence_frequency || null,
        custom_fields: task.custom_fields || {},
      });
      const newId = res?.data?.id;
      toast.success(duplicated('Task'));
      if (newId) navigate(`/tasks/${newId}`);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'task' }));
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tasks/${id}`);
      toast.success(t('projects:toasts.linkCopied'));
    } catch {
      toast.error(t('projects:toasts.couldNotCopyLink'));
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchTask} />;
  if (!task) return <EmptyState title="Task not found" />;

  const assigneeName = task.assignee?.name || employees.find((e) => String(e.id) === String(task.assigned_to))?.name;
  const projectName = task.project?.name || projects.find((p) => String(p.id) === String(task.project_id))?.name;
  const isDone = isTaskCompleted(task.status);
  const isClosed = isTaskClosed(task.status);
  const subtaskTotal = subtasks.length;
  const subtaskDone = subtasks.filter((s) => s.completed).length;
  const progressDerived = subtaskTotal > 0;
  const progressPct = progressDerived
    ? Math.round((subtaskDone / subtaskTotal) * 100)
    : (isDone ? 100 : Math.max(0, Math.min(100, Math.round(Number(task.progress) || 0))));

  // Closing a task without finishing it (failed / cancelled) is a negative
  // action → confirm first (danger variant, no typed gate), then set the status.
  const closeAs = async (status) => {
    const failed = status === 'failed';
    const ok = await confirm({
      title: failed ? 'Mark Task as Failed' : 'Cancel Task',
      message: failed
        ? `Mark "${task.title}" as failed? It will be archived and will not count as completed.`
        : `Cancel "${task.title}"? It will be archived and excluded from project progress.`,
      confirmLabel: failed ? 'Mark as Failed' : 'Cancel Task',
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try { await saveField('status', status); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'task' })); }
  };

  const badges = (
    <>
      <TaskStatusBadge status={task.status} />
      {task.priority && task.priority !== 'none' ? <PriorityIndicator priority={task.priority} /> : null}
    </>
  );
  const subtitle = (
    <span>
      {projectName ? projectName : 'No project'}
      {assigneeName ? ` · ${assigneeName}` : ''}
      {task.due_date ? ` · due ${formatDate(task.due_date)}` : ''}
    </span>
  );

  const actions = !isClosed
    ? <Button size="sm" onClick={() => saveField('status', 'completed')}>Mark Complete</Button>
    : <Button size="sm" variant="secondary" onClick={() => saveField('status', 'todo')}>Reopen Task</Button>;

  const TABS = [
    { key: 'overview', label: t('projects:overview.title'), icon: ICONS.overview },
    { key: 'comments', label: t('projects:tasks.comments'), icon: ICONS.comments },
    { key: 'activity', label: t('projects:tabs.activity'), icon: ICONS.activity },
    { key: 'documents', label: t('projects:tabs.documents'), icon: ICONS.documents },
    { key: 'timelog', label: 'Time Log', icon: ICONS.timelog },
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={task.title}
        title={task.title}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate(task.project_id ? `/projects/${task.project_id}?tab=tasks` : '/tasks')}
        backLabel={task.project_id ? (projectName || 'Project tasks') : 'Tasks'}
        actions={actions}
        menuItems={[
          { label: 'Log time', onClick: () => switchTab('timelog') },
          { label: 'Duplicate task', onClick: handleDuplicate },
          { label: t('projects:tasks.copyLink'), onClick: handleCopyLink },
          ...(isClosed
            ? [{ label: 'Reopen task', onClick: () => saveField('status', 'todo') }]
            : [
                { label: 'Mark as failed', onClick: () => closeAs('failed') },
                { label: t('projects:tasks.cancelTask'), onClick: () => closeAs('cancelled') },
              ]),
          { label: t('projects:confirm.deleteTaskTitle'), danger: true, onClick: handleDelete },
        ]}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {activeTab === 'comments' && <RecordComments taskId={id} />}
        {activeTab === 'activity' && <RecordActivity taskId={id} />}
        {activeTab === 'documents' && <RecordDocuments documentableType="task" documentableId={task.id} onFlash={(m) => toast.success(m)} />}
        {activeTab === 'timelog' && <TaskTimeLogs task={task} />}
        {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Card className="!p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Details</h3>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InlineField label={t('projects:fields.title')} value={task.title} onSave={(v) => saveField('title', v)} />
                <InlineField label={t('projects:fields.status')} value={task.status} options={TASK_STATUS_OPTIONS} display={() => <TaskStatusBadge status={task.status} />} onSave={(v) => saveField('status', v)} />
                <InlineField label={t('projects:fields.priority')} value={task.priority} options={TASK_PRIORITY_OPTIONS} display={() => <PriorityIndicator priority={task.priority} />} onSave={(v) => saveField('priority', v)} />
                {progressDerived || isDone ? (
                  <div>
                    <p className="text-xs font-medium text-slate-400">{t('projects:fields.progress')}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 w-24 rounded-full bg-slate-100"><div className={`h-1.5 rounded-full ${progressPct >= 100 ? 'bg-emerald-500' : 'bg-primary-500'}`} style={{ width: `${progressPct}%` }} /></div>
                      <span className="text-sm font-medium text-slate-800">{progressPct}%</span>
                      <span className="text-xs text-slate-400">{progressDerived ? `from ${subtaskDone}/${subtaskTotal} subtasks` : 'completed'}</span>
                    </div>
                  </div>
                ) : (
                  <InlineField
                    label={t('projects:fields.progress')}
                    value={String(progressPct)}
                    type="number"
                    display={() => (
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-24 rounded-full bg-slate-100"><span className="block h-1.5 rounded-full bg-primary-500" style={{ width: `${progressPct}%` }} /></span>
                        <span>{progressPct}%</span>
                      </span>
                    )}
                    onSave={(v) => saveField('progress', Math.max(0, Math.min(100, Math.round(Number(v) || 0))))}
                  />
                )}
                <InlineField label={t('projects:fields.assignee')} value={task.assigned_to != null ? String(task.assigned_to) : ''} options={employeeOptions} display={() => assigneeName || <span className="text-slate-400">{t('projects:tasks.unassigned')}</span>} onSave={(v) => saveField('assigned_to', v)} />
                <InlineField label="Project" value={task.project_id != null ? String(task.project_id) : ''} options={projectOptions} display={() => projectName || <span className="text-slate-400">—</span>} onSave={saveProject} />
                <InlineField label="Start date" value={task.start_date ? String(task.start_date).slice(0, 10) : ''} type="date" display={() => (task.start_date ? formatDate(task.start_date) : <span className="text-slate-400">—</span>)} onSave={(v) => saveField('start_date', v)} />
                <InlineField label="Due date" value={task.due_date ? String(task.due_date).slice(0, 10) : ''} type="date" display={() => (task.due_date ? formatDate(task.due_date) : <span className="text-slate-400">—</span>)} onSave={(v) => saveField('due_date', v)} />
                <InlineField label="Recurrence" value={task.recurrence_frequency} options={TASK_RECURRENCE_OPTIONS} display={() => (task.recurrence_frequency ? (TASK_RECURRENCE_LABELS[task.recurrence_frequency] || task.recurrence_frequency) : 'None')} onSave={(v) => saveField('recurrence_frequency', v)} />
                {task.time_logged_hours != null && (
                  <div>
                    <p className="text-xs font-medium text-slate-400">Time logged</p>
                    <p className="mt-0.5 text-sm text-slate-700">{task.time_logged_hours > 0 ? `⏱ ${task.time_logged_hours}h` : <span className="text-slate-400">None yet</span>}</p>
                  </div>
                )}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">
                <InlineField label={t('projects:fields.description')} value={task.description} type="textarea" onSave={(v) => saveField('description', v)} />
              </div>
            </Card>

            <Card className="!p-3">
              {(() => {
                const total = subtasks.length;
                const done = subtasks.filter((s) => s.completed).length;
                const pct = total ? Math.round((done / total) * 100) : 0;
                const allDone = total > 0 && done === total;
                return (
                  <>
                    {/* Header: lead with progress */}
                    <div className="mb-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900">{t('projects:tasks.subtasks')}</h3>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium tabular-nums text-slate-500">{done} of {total}</span>
                          {total > 0 && <Badge color={allDone ? 'green' : 'blue'}>{pct}%</Badge>}
                        </div>
                      </div>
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
                            className={`h-full rounded-full ${allDone ? 'bg-green-500' : 'bg-primary-600'}`}
                            initial={false}
                            animate={{ width: `${pct}%` }}
                            transition={{ type: 'spring', stiffness: 220, damping: 30 }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Rows */}
                    <ul className="space-y-0.5">
                      <AnimatePresence initial={false}>
                        {subtasks.map((s) => (
                          <motion.li
                            key={s.id}
                            layout
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, x: -8, transition: { duration: 0.18 } }}
                            className="group flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-slate-50"
                          >
                            <motion.button
                              type="button"
                              onClick={() => toggleSubtask(s)}
                              whileTap={{ scale: 0.85 }}
                              aria-pressed={s.completed}
                              aria-label={s.completed ? `Mark "${s.title}" as not done` : `Mark "${s.title}" as done`}
                              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                                s.completed ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-300 bg-white hover:border-primary-400'
                              }`}
                            >
                              <AnimatePresence initial={false}>
                                {s.completed && (
                                  <motion.svg
                                    key="check"
                                    initial={{ scale: 0, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0, opacity: 0 }}
                                    transition={{ duration: 0.15 }}
                                    className="h-2.5 w-2.5"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={3}
                                  >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                  </motion.svg>
                                )}
                              </AnimatePresence>
                            </motion.button>
                            <span className={`flex-1 text-sm transition-colors ${s.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                              {s.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteSubtask(s)}
                              className="shrink-0 rounded text-slate-300 opacity-0 transition-opacity hover:text-rose-500 focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 group-hover:opacity-100"
                              aria-label={`Delete subtask "${s.title}"`}
                            >
                              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>

                    {/* Empty state */}
                    {total === 0 && (
                      <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-400">
                        No subtasks yet. Break this task into smaller steps.
                      </div>
                    )}

                    {/* Add row */}
                    <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                      <input
                        value={newSubtask}
                        onChange={(e) => setNewSubtask(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addSubtask()}
                        disabled={addingSubtask}
                        placeholder="Add a subtask…"
                        aria-label="New subtask title"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                      />
                      <Button size="sm" variant="secondary" onClick={addSubtask} disabled={!newSubtask.trim()} loading={addingSubtask}>{addingSubtask ? 'Adding…' : 'Add'}</Button>
                    </div>
                  </>
                );
              })()}
            </Card>

            <DynamicDetailFields
              entityType="task"
              record={task}
              onSave={async (patch) => {
                await taskService.update(id, { custom_fields: { ...(task.custom_fields || {}), ...patch } });
                await fetchTask({ silent: true });
              }}
            />
          </div>

          <div className="space-y-3">
            <RecordMetaCard
              owner={assigneeName}
              createdAt={task.created_at}
              updatedAt={task.updated_at}
            />
          </div>
        </div>
        )}
      </RecordDetailShell>
      <ConfirmDialogEl />
    </>
  );
}
