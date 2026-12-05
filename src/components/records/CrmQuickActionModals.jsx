/**
 * CrmQuickActionModals — the hover-toolbar actions on a list row (Send Email /
 * Log Call / Add Task). Every action saves to the real store: email through the
 * Gmail composer, calls through LogCallModal (/call-logs), tasks through /tasks
 * linked to the row's contact/company (or assigned to the row's employee).
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import GmailComposeModal from '../gmail/GmailComposeModal';
import LogCallModal from './LogCallModal';
import employeeService from '../../services/employeeService';
import taskService from '../../services/taskService';
import { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created } from '../../constants/messages';
import { todayInput } from '../../utils/formatters';

// Task::PRIORITIES
const PRIORITY_OPTIONS = [
  { value: 'none', labelKey: 'taskModal.none' },
  { value: 'low', labelKey: 'settings.low' },
  { value: 'medium', labelKey: 'settings.medium' },
  { value: 'high', labelKey: 'settings.high' },
];

function recordName(row) {
  return row?.full_name || [row?.first_name, row?.last_name].filter(Boolean).join(' ') || row?.name || row?.title || '';
}

// What the row reaches, by the list it came from: contacts/companies are the
// record itself; the Employees pages give the person to assign a task to; every
// other CRM record (lead, deal, ticket, quote, …) links through its contact/company.
function linkedRecords(entityType, row) {
  const viaLinks = {
    contactId: row?.contact?.id || row?.contact_id || null,
    companyId: row?.company?.id || row?.company_id || null,
  };
  switch (entityType) {
    case 'contacts':
      return { contactId: row?.id || null, companyId: viaLinks.companyId };
    case 'companies':
      return { companyId: row?.id || null };
    case 'deals':
      return { ...viaLinks, dealId: row?.id || null };
    case 'hr-employees':
      return { assigneeId: row?.user_id || null };
    case 'organization_admin':
      return { assigneeId: row?.id || null };
    default:
      return viaLinks;
  }
}

const blankTask = (assigneeId) => ({
  title: '',
  due_date: todayInput(),
  assigned_to: assigneeId ? String(assigneeId) : '',
  priority: 'medium',
  description: '',
});

export default function CrmQuickActionModals({ action, contact: row, entityType = '', onClose }) {
  const { t } = useTranslation('records');
  const toast = useToast();
  const name = recordName(row);
  const email = row?.email || row?.contact?.email || row?.company?.email || '';
  const links = linkedRecords(entityType, row);

  const [taskForm, setTaskForm] = useState(() => blankTask(links.assigneeId));
  const [taskErrors, setTaskErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Org members for the assignee picker; loaded once, the first time the task
  // drawer opens (null = not requested yet).
  const [assignees, setAssignees] = useState(null);

  // A fresh form for each row the task drawer opens on.
  useEffect(() => {
    if (action !== 'task') return;
    setTaskForm(blankTask(links.assigneeId));
    setTaskErrors({});
  }, [action, row, links.assigneeId]);

  useEffect(() => {
    if (action !== 'task' || assignees !== null) return undefined;
    let cancelled = false;
    fetchAllPages(employeeService.getAll)
      .then((list) => { if (!cancelled) setAssignees(list); })
      .catch(() => { if (!cancelled) setAssignees([]); });
    return () => { cancelled = true; };
  }, [action, assignees]);

  const close = () => onClose?.();
  const setTask = (key, value) => {
    setTaskForm((f) => ({ ...f, [key]: value }));
    if (taskErrors[key]) setTaskErrors((e) => ({ ...e, [key]: undefined }));
  };

  const loaded = assignees || [];
  const assigneeOptions = [
    { value: '', label: t('taskModal.unassigned') },
    // The row's own employee shows at once, before the member list arrives.
    ...(links.assigneeId && !loaded.some((u) => String(u.id) === String(links.assigneeId))
      ? [{ value: String(links.assigneeId), label: name }]
      : []),
    ...loaded.map((u) => ({ value: String(u.id), label: u.name })),
  ];

  const saveTask = async () => {
    const title = taskForm.title.trim();
    if (!title) {
      setTaskErrors({ title: t('taskModal.titleRequired') });
      return;
    }
    setSaving(true);
    try {
      await taskService.create({
        title,
        priority: taskForm.priority,
        due_date: taskForm.due_date || null,
        assigned_to: taskForm.assigned_to ? Number(taskForm.assigned_to) : null,
        description: taskForm.description.trim() || null,
        contact_id: links.contactId || null,
        company_id: links.companyId || null,
      });
      toast.success(created('Task'));
      close();
    } catch (err) {
      setTaskErrors({ general: getErrorMessage(err, { action: 'create', entity: 'task' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  // A call is logged against one record: the deal when the row is a deal, else
  // its contact, else its company.
  const callLink = links.dealId
    ? { dealId: links.dealId }
    : links.contactId
      ? { contactId: links.contactId }
      : links.companyId
        ? { companyId: links.companyId }
        : {};
  const emailEntity = links.dealId
    ? { entityType: 'deal', entityId: links.dealId }
    : links.contactId
      ? { entityType: 'contact', entityId: links.contactId }
      : links.companyId
        ? { entityType: 'company', entityId: links.companyId }
        : {};
  const linkedLabel = links.contactId || links.companyId ? name : '';

  return (
    <>
      <GmailComposeModal open={action === 'email'} onClose={close} to={email} {...emailEntity} />

      <LogCallModal isOpen={action === 'call'} onClose={close} {...callLink} />

      <Modal
        isOpen={action === 'task'}
        onClose={close}
        title={t('taskModal.addTask')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={saving}>{t('common:actions.cancel')}</Button>
            <Button onClick={saveTask} disabled={saving}>{saving ? t('common:actions.saving') : t('taskModal.saveTask')}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          {taskErrors.general ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{taskErrors.general}</p>
          ) : null}
          <Input label={t('taskModal.taskTitle')} required value={taskForm.title} error={taskErrors.title} onChange={(e) => setTask('title', e.target.value)} />
          <Input label={t('taskModal.dueDate')} type="date" value={taskForm.due_date} error={taskErrors.due_date} onChange={(e) => setTask('due_date', e.target.value)} />
          <Select
            label={t('taskModal.assignedTo')}
            options={assigneeOptions}
            value={taskForm.assigned_to}
            error={taskErrors.assigned_to}
            disabled={assignees === null}
            onChange={(e) => setTask('assigned_to', e.target.value)}
          />
          <Select label={t('taskModal.priority')} options={PRIORITY_OPTIONS.map((o) => (o.labelKey ? { ...o, label: t(o.labelKey) } : o))} value={taskForm.priority} onChange={(e) => setTask('priority', e.target.value)} />
          <Textarea label={t('taskModal.notes')} rows={4} value={taskForm.description} onChange={(e) => setTask('description', e.target.value)} />
          {linkedLabel ? <Input label={t('taskModal.linkedTo')} value={linkedLabel} readOnly /> : null}
        </div>
      </Modal>
    </>
  );
}
