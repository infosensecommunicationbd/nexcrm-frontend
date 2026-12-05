import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';
import { useToast } from '../ui/Toast';
import followUpService from '../../services/followUpService';
import employeeService from '../../services/employeeService';
import useAuth from '../../hooks/useAuth';
import { LABELS } from '../../constants/labels';
import { getErrorMessage } from '../../utils/apiError';
import DynamicFormFields from '../custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../custom-fields/useSystemFieldConfig';

/* ── Helpers ──────────────────────────────────────────────────── */

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Getter-backed so the entity labels resolve in the active language.
const ENTITY_LABELS = {
  get contact() { return i18n.t('labels:CONTACT'); },
  get company() { return i18n.t('labels:COMPANY'); },
  get lead() { return i18n.t('labels:LEAD'); },
  get deal() { return i18n.t('labels:DEAL'); },
  get ticket() { return i18n.t('labels:TICKET'); },
};

/**
 * Create a follow-up (a dated reminder). When opened from a record (entityType +
 * entityId), the follow-up is linked to it; otherwise it's a standalone reminder.
 */
export default function FollowUpFormModal({
  open,
  onClose,
  onCreated,
  entityType,
  entityId,
  entityLabel,
}) {
  const { t } = useTranslation('common');
  const { user } = useAuth();
  const toast = useToast();
  const sys = useSystemFieldConfig('follow_up', ['title', 'due_date']);
  const [form, setForm] = useState({ title: '', notes: '', due_date: todayIso(), user_id: '', custom_fields: {} });
  const [assignees, setAssignees] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // Seed the form each time the modal opens; default the assignee to the current user.
  useEffect(() => {
    if (!open) return;
    setForm({ title: '', notes: '', due_date: todayIso(), user_id: user?.id ? String(user.id) : '', custom_fields: {} });
    setError('');
  }, [open, user?.id]);

  // Load assignable teammates for the "Assign to" dropdown.
  useEffect(() => {
    if (!open) return;
    let active = true;
    employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' })
      .then((res) => { if (active) setAssignees(res.data?.items || []); })
      .catch(() => { if (active) setAssignees([]); });
    return () => { active = false; };
  }, [open]);

  const handleSubmit = async () => {
    const sysErrors = sys.missingRequired(form);
    const firstSysError = Object.values(sysErrors)[0];
    if (firstSysError) { setError(firstSysError); return; }
    if (!form.title.trim()) { setError(t('followUps.titleRequired')); return; }
    if (!form.due_date) { setError(t('followUps.dueDateRequired')); return; }

    const payload = {
      title: form.title.trim(),
      notes: form.notes.trim() || undefined,
      due_date: form.due_date,
      user_id: form.user_id ? Number(form.user_id) : undefined,
      custom_fields: form.custom_fields || {},
    };
    if (entityType && entityId) {
      payload.followable_type = entityType;
      payload.followable_id = entityId;
    }

    setSaving(true);
    setError('');
    try {
      const res = await followUpService.create(payload);
      const followUp = res.data?.data ?? res.data;
      toast.success(t('followUps.created'));
      onCreated?.(followUp || payload);
      onClose?.();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'create', entity: 'follow-up' }));
    } finally {
      setSaving(false);
    }
  };

  // Always offer the current user (the default assignee) as an option, even in large
  // orgs where they might fall outside the first page of assignable users.
  const assigneeOptions = user?.id && !assignees.some((u) => u.id === user.id)
    ? [{ id: user.id, name: user.name || t('followUps.me') }, ...assignees]
    : assignees;

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={LABELS.ADD_NEW_FOLLOW_UP}
      size="lg"
      placement="right"
      footer={
        <>
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
            {t('actions.cancel')}
          </button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? t('actions.saving') : LABELS.ADD_FOLLOW_UP}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
          {entityType && entityId ? (
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {ENTITY_LABELS[entityType] || t('followUps.linkedTo')}
              </span>
              <span className="truncate font-medium text-slate-800">{entityLabel || `#${entityId}`}</span>
            </div>
          ) : null}

          <div>
            <label className={labelClass}>{t('labels:TITLE')}<span className="ms-0.5 text-red-500">*</span></label>
            <input
              className={inputClass}
              placeholder={t('followUps.titlePlaceholder')}
              value={form.title}
              onChange={update('title')}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>{t('labels:DUE_DATE')}<span className="ms-0.5 text-red-500">*</span></label>
              <input type="date" className={inputClass} value={form.due_date} onChange={update('due_date')} />
            </div>
            {sys.isVisible('user_id') && (
              <div>
                <label className={labelClass}>{t('followUps.assignTo')}</label>
                <Select
                  value={form.user_id}
                  onChange={update('user_id')}
                  required={sys.isRequired('user_id')}
                  options={[
                    { value: '', label: t('followUps.unassigned') },
                    ...assigneeOptions.map((u) => ({
                      value: u.id,
                      label: `${u.name}${user?.id === u.id ? t('followUps.meSuffix') : ''}`,
                    })),
                  ]}
                />
              </div>
            )}
          </div>

          {sys.isVisible('notes') && (
            <div>
              <label className={labelClass}>{t('labels:NOTES')}</label>
              <textarea
                rows={3}
                className={inputClass}
                placeholder={t('followUps.notesPlaceholder')}
                value={form.notes}
                onChange={update('notes')}
                required={sys.isRequired('notes')}
              />
            </div>
          )}

          <div className="mt-6">
            <DynamicFormFields entityType="follow_up" values={form} onChange={setForm} errors={{}} customOnly />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          )}
      </div>
    </Modal>
  );
}
