import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import useSubmitLock from '../../../hooks/useSubmitLock';
import { Button, Input, Select, Modal, Textarea, Checkbox } from '../../../components';
import { LABELS } from '../../../constants/labels';
import {
  TASK_STATUS_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_VISIBILITY_OPTIONS,
  TASK_RECURRENCE_OPTIONS,
  withBlankOption,
} from '../../../constants/crmOptions';
import taskService from '../../../services/taskService';
import taskSubtaskService from '../../../services/taskSubtaskService';
import useSystemFieldConfig from '../../../components/custom-fields/useSystemFieldConfig';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { created, updated } from '../../../constants/messages';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

/**
 * Shared task create/edit modal (Milestones tab).
 *
 * Props:
 *   isOpen, onClose          - visibility control
 *   task                     - existing task to edit (null/undefined = create mode)
 *   projectId                - the project the task belongs to (required to create)
 *   milestones               - [{id, name}] for the milestone selector
 *   employees, members       - assignee options (project members are prioritised)
 *   defaultMilestoneId       - preselects a milestone in create mode (e.g. "add task to this milestone")
 *   onSaved                  - called after a successful create/update — and on dismiss when
 *                              edit-mode checklist changes were already persisted — so the
 *                              parent refreshes + closes
 *
 * Checklist: in create mode the rows are queued and sent as `subtasks[]` in the one
 * POST /tasks (StoreTaskRequest accepts them; TaskController@store creates them), so a
 * task can never land with half its list. In edit mode every toggle / add / delete
 * hits /tasks/{id}/subtasks straight away.
 *
 * Built-in fields honour the Required / Visible toggles from Settings → Custom
 * Fields → Tasks (useSystemFieldConfig; `title` is essential), and the org's custom
 * fields render through DynamicFormFields under `form.custom_fields`.
 */

// Sourced from the shared crmOptions single source of truth.
const taskStatusOptions = TASK_STATUS_OPTIONS;
const taskPriorityOptions = TASK_PRIORITY_OPTIONS;
const visibilityOptions = TASK_VISIBILITY_OPTIONS;
const recurrenceOptions = withBlankOption(TASK_RECURRENCE_OPTIONS, 'None');

// Tasks store a start/end datetime; the editor edits the date and the backend
// defaults the time (start 12:00 AM, due 11:59 PM). Slice any datetime back to a
// bare date for the <input type="date">.
const dateOnly = (v) => (v ? String(v).slice(0, 10) : '');

const BLANK = {
  title: '', description: '', status: 'todo', priority: 'none',
  assigned_to: '', due_date: '', start_date: '', client_visible: false,
  visibility: 'internal', milestone_id: '', recurrence_frequency: '',
  custom_fields: {},
};

export default function TaskModal({
  isOpen,
  onClose,
  task = null,
  projectId,
  milestones = [],
  employees = [],
  members = [],
  defaultMilestoneId = '',
  onSaved,
}) {
  const { t } = useTranslation('projects');
  const [form, setForm] = useState(BLANK);
  const [subtasks, setSubtasks] = useState([]);
  const [newSubtask, setNewSubtask] = useState('');
  // Edit mode: a checklist change already persisted — the parent must refetch
  // even if the drawer is then dismissed without Save.
  const [subtasksChanged, setSubtasksChanged] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const sys = useSystemFieldConfig('task', ['title']);

  // Sync the form whenever the modal opens (edit -> from task, create -> blank + preset milestone).
  useEffect(() => {
    if (!isOpen) return;
    if (task) {
      setForm({
        title: task.title || '', description: task.description || '',
        status: task.status || 'todo', priority: task.priority || 'none',
        assigned_to: task.assigned_to || '', due_date: dateOnly(task.due_date),
        start_date: dateOnly(task.start_date), client_visible: task.client_visible || false,
        visibility: task.visibility || 'internal', milestone_id: task.milestone_id || '',
        recurrence_frequency: task.recurrence_frequency || '',
        custom_fields: task.custom_fields || {},
      });
      setSubtasks(task.subtasks || []);
    } else {
      setForm({ ...BLANK, milestone_id: defaultMilestoneId || '' });
      setSubtasks([]);
    }
    setSubtasksChanged(false);
    setErrors({});
    setNewSubtask('');
  }, [isOpen, task, defaultMilestoneId]);

  // Mark org members connected to 2do.tech (a synced task lands on their 2do too).
  // The flag only exists on /crm-employees rows (UserResource); a project member row
  // is a flat {id,name,email,role}, so resolve it through the employee list by id.
  const employeeById = new Map(employees.map((e) => [String(e.id), e]));
  const isConnected = (u) => !!(u?.todo_goal_connected ?? employeeById.get(String(u?.id))?.todo_goal_connected);
  const mark = (u, base) => (isConnected(u) ? `${base} · 2do` : base);
  const memberIds = new Set(members.map((m) => m.id));
  const memberOptions = members.map((m) => ({ value: m.id, label: mark(m, `${m.name} (Team)`) }));
  const otherOptions = [...employees]
    .sort((a, b) => (isConnected(b) ? 1 : 0) - (isConnected(a) ? 1 : 0))
    .filter((e) => !memberIds.has(e.id))
    .map((e) => ({ value: e.id, label: mark(e, e.name) }));
  const employeeOptions = [
    { value: '', label: t('projects:tasks.unassigned') },
    ...memberOptions,
    ...(otherOptions.length > 0 && memberOptions.length > 0 ? [{ value: '---', label: '── Other Employees ──', disabled: true }] : []),
    ...otherOptions,
  ];
  const milestoneOptions = [
    { value: '', label: t('projects:milestones.noGroup') },
    ...milestones.map((m) => ({ value: m.id, label: m.name })),
  ];

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };
  const show = (key) => sys.isVisible(key);
  const req = (key) => sys.isRequired(key);

  /* ── Checklist ── */
  const { busy: addingSubtask, guard: guardSubtask } = useSubmitLock();
  const addSubtask = guardSubtask(async () => {
    const title = newSubtask.trim();
    if (!title) return;
    if (!task) {
      setSubtasks([...subtasks, { title }]);
      setNewSubtask('');
      return;
    }
    try {
      const res = await taskSubtaskService.create(task.id, { title });
      setSubtasks([...subtasks, res.data || res]);
      setNewSubtask('');
      setSubtasksChanged(true);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'subtask' }));
    }
  });

  const toggleSubtask = async (st, idx) => {
    const next = !st.completed;
    const prev = subtasks;
    setSubtasks(prev.map((s, i) => (i === idx ? { ...s, completed: next } : s)));
    try {
      await taskSubtaskService.update(task.id, st.id, { completed: next });
      setSubtasksChanged(true);
    } catch (err) {
      setSubtasks(prev);
      toast.error(getErrorMessage(err, { action: 'update', entity: 'subtask' }));
    }
  };

  const removeSubtask = async (st, idx) => {
    if (!task) { setSubtasks(subtasks.filter((_, i) => i !== idx)); return; }
    const ok = await confirm({
      title: t('projects:tasks.deleteSubtaskTitle'),
      message: t('projects:confirm.deleteSubtaskMessage', { name: st.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    const prev = subtasks;
    setSubtasks(prev.filter((_, i) => i !== idx));
    try {
      await taskSubtaskService.delete(task.id, st.id);
      setSubtasksChanged(true);
    } catch (err) {
      setSubtasks(prev);
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'subtask' }));
    }
  };

  const handleClose = () => {
    if (subtasksChanged) onSaved?.();
    else onClose?.();
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    // Honour the admin-set Required toggles on the built-in fields (only keys this
    // form carries are checked); `title` stays essential regardless.
    const nextErrors = { ...sys.missingRequired(form) };
    if (!form.title.trim()) nextErrors.title = t('projects:tasks.titleRequired');
    if (form.start_date && form.due_date && form.start_date > form.due_date) {
      nextErrors.start_date = 'Start date must be on or before the due date';
    }
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    try {
      setSaving(true);
      const payload = {
        ...form, project_id: Number(projectId),
        assigned_to: form.assigned_to || null, due_date: form.due_date || null,
        start_date: form.start_date || null, milestone_id: form.milestone_id || null,
        recurrence_frequency: form.recurrence_frequency || null,
      };
      if (task) {
        await taskService.update(task.id, payload);
        toast.success(updated('Task'));
      } else {
        const drafts = subtasks.map((s) => ({ title: (s.title || '').trim() })).filter((s) => s.title);
        if (drafts.length > 0) payload.subtasks = drafts;
        await taskService.create(payload);
        toast.success(created('Task'));
      }
      onSaved?.();
    } catch (err) {
      setErrors({ general: getErrorMessage(err, { action: 'save', entity: 'task' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={task ? t('projects:actions.editTask') : t('projects:actions.addNewTask')}
      placement="right"
      footer={
        <div className="flex gap-2 justify-end">
          <Button variant="secondary" onClick={handleClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.loading') : t('projects:actions.saveChanges')}</Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit}>
        {errors.general && <p className="text-red-600 text-sm mb-4">{errors.general}</p>}
        <div className="space-y-4">
          {/* Built-in fields — hidden ones simply drop out of the grid. */}
          <div className="grid grid-cols-2 gap-4">
            <Input className="col-span-2" label={t('projects:fields.title')} required id="task-title" name="title" value={form.title}
              onChange={(e) => set('title', e.target.value)} error={errors.title} />
            {show('description') && (
              <Textarea className="col-span-2" label={t('projects:fields.description')} id="task-desc" name="description" rows={3} value={form.description}
                required={req('description')} error={errors.description} onChange={(e) => set('description', e.target.value)} />
            )}
            {show('status') && (
              <Select label={t('projects:fields.status')} id="task-status" name="status" options={taskStatusOptions} value={form.status}
                required={req('status')} error={errors.status} onChange={(e) => set('status', e.target.value)} />
            )}
            {show('priority') && (
              <Select label={t('projects:fields.priority')} id="task-priority" name="priority" options={taskPriorityOptions} value={form.priority}
                required={req('priority')} error={errors.priority} onChange={(e) => set('priority', e.target.value)} />
            )}
            {show('assigned_to') && (
              <Select label={t('projects:fields.assignedTo')} id="task-assigned" name="assigned_to" options={employeeOptions} value={form.assigned_to}
                required={req('assigned_to')} error={errors.assigned_to} onChange={(e) => set('assigned_to', e.target.value)} />
            )}
            {show('milestone_id') && (
              <Select label="Milestone" id="task-milestone" name="milestone_id" options={milestoneOptions} value={form.milestone_id}
                required={req('milestone_id')} error={errors.milestone_id} onChange={(e) => set('milestone_id', e.target.value)} />
            )}
            {show('start_date') && (
              <Input label={t('projects:fields.startDate')} id="task-start" name="start_date" type="date" value={form.start_date}
                required={req('start_date')} error={errors.start_date} onChange={(e) => set('start_date', e.target.value)} />
            )}
            {show('due_date') && (
              <Input label={t('projects:fields.dueDate')} id="task-due" name="due_date" type="date" value={form.due_date}
                required={req('due_date')} error={errors.due_date} onChange={(e) => set('due_date', e.target.value)} />
            )}
            {show('recurrence_frequency') && (
              <Select label={t('projects:actions.repeatTask')} id="task-repeat" name="recurrence_frequency" options={recurrenceOptions} value={form.recurrence_frequency}
                required={req('recurrence_frequency')} error={errors.recurrence_frequency} onChange={(e) => set('recurrence_frequency', e.target.value)} />
            )}
            {show('visibility') && (
              <Select label={t('projects:fields.visibility')} id="task-vis" name="visibility" options={visibilityOptions} value={form.visibility}
                required={req('visibility')} error={errors.visibility} onChange={(e) => set('visibility', e.target.value)} />
            )}
          </div>

          {/* Checklist — queued on create (sent with the task), live on edit. */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-700">{t('projects:actions.checklist')}</label>
            {subtasks.length > 0 && (
              <div className="mb-2 space-y-1.5">
                {subtasks.map((st, idx) => (
                  <div key={st.id ?? `draft-${idx}`} className="flex items-center gap-2">
                    {task ? (
                      <Checkbox checked={!!st.completed} aria-label={`Toggle subtask ${st.title}`} onChange={() => toggleSubtask(st, idx)} />
                    ) : (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" aria-hidden="true" />
                    )}
                    <span className={`flex-1 text-sm ${st.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{st.title}</span>
                    <button type="button" onClick={() => removeSubtask(st, idx)} className="p-0.5 text-slate-400 hover:text-red-500" aria-label={`Remove subtask ${st.title}`}>
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <Input className="flex-1" id="task-new-subtask" aria-label={t('projects:tasks.subtaskTitle')} placeholder={t('projects:placeholders.addSubtaskEllipsis')} value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } }} disabled={addingSubtask} />
              <Button size="sm" variant="secondary" onClick={addSubtask} disabled={!newSubtask.trim()} loading={addingSubtask}>{addingSubtask ? 'Adding…' : 'Add'}</Button>
            </div>
            {!task && subtasks.length > 0 && <p className="mt-1 text-[11px] text-slate-400">{t('projects:tasksModal.savedWithTask')}</p>}
          </div>

          {show('client_visible') && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="task-cv"
                checked={form.client_visible}
                aria-label={t('projects:updates.clientVisible')}
                onChange={(e) => set('client_visible', e.target.checked)}
              />
              <label htmlFor="task-cv" className="text-sm font-medium text-slate-700 cursor-pointer"
                onClick={() => set('client_visible', !form.client_visible)}>
                {t('projects:updates.clientVisible')}
              </label>
            </div>
          )}

          {/* Custom fields (definitions with is_system=false) */}
          <DynamicFormFields
            entityType="task"
            values={form}
            onChange={setForm}
            errors={errors}
            customOnly
          />
        </div>
      </form>

      <ConfirmDialogEl />
    </Modal>
  );
}
