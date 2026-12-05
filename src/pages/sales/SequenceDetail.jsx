import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, Badge, Button, RecordDetailShell, Modal, LoadingState, ErrorState, Select, Input, Textarea, StatRow, Checkbox } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Tooltip from '../../components/ui/Tooltip';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import sequencesService from '../../services/sequencesService';
import contactService from '../../services/contactService';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import useTabParam from '../../hooks/useTabParam';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import { updated, deleted } from '../../constants/messages';
import { TIMEZONE_OPTIONS } from '../../constants/timezones';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';
const STATUS_COLOR = { active: 'green', paused: 'yellow', draft: 'gray', completed: 'blue', unenrolled: 'gray' };

// Step types with their icon + helper copy + which fields they show (single
// source of truth for the UI). `fields` drives the per-type form. `group`
// drives the picker sections.
const STEP_TYPES = [
  // Outreach
  { value: 'automated_email', labelKey: 'stepTypes.automated_email', group: 'outreach', fields: ['subject', 'body'],
    hintKey: 'stepHints.automated_email',
    icon: 'M3 8l9 6 9-6M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
  { value: 'manual_email', labelKey: 'stepTypes.manual_email', group: 'outreach', fields: ['subject', 'body'],
    hintKey: 'stepHints.manual_email',
    icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
  { value: 'call', labelKey: 'stepTypes.call', group: 'outreach', fields: ['task_title'],
    hintKey: 'stepHints.call',
    icon: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z' },
  { value: 'linkedin', labelKey: 'stepTypes.linkedin', group: 'outreach', fields: ['task_title'],
    hintKey: 'stepHints.linkedin',
    icon: 'M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-4 0v7h-4v-7a6 6 0 016-6zM2 9h4v12H2zM4 3a2 2 0 110 4 2 2 0 010-4z' },
  { value: 'sms', labelKey: 'stepTypes.sms', group: 'outreach', fields: ['task_title'],
    hintKey: 'stepHints.sms',
    icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4-.8L3 20l1.3-3.9A7.96 7.96 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
  // Timing
  { value: 'wait', labelKey: 'stepTypes.wait', group: 'timing', fields: [],
    hintKey: 'stepHints.wait',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  // Task
  { value: 'task', labelKey: 'stepTypes.task', group: 'task', fields: ['task_title'],
    hintKey: 'stepHints.task',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
  { value: 'milestone', labelKey: 'stepTypes.milestone', group: 'task', fields: ['task_title'],
    hintKey: 'stepHints.milestone',
    icon: 'M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 2H21l-3 6 3 6h-9.5l-1-2H5a2 2 0 00-2 2z' },
  { value: 'project', labelKey: 'stepTypes.project', group: 'task', fields: ['task_title'],
    hintKey: 'stepHints.project',
    icon: 'M3 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z' },
  // CRM actions
  { value: 'add_to_leads', labelKey: 'stepTypes.add_to_leads', group: 'crmAction', fields: [],
    hintKey: 'stepHints.add_to_leads',
    icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z' },
  { value: 'set_meeting', labelKey: 'stepTypes.set_meeting', group: 'crmAction', fields: ['task_title'],
    hintKey: 'stepHints.set_meeting',
    icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { value: 'send_quotation', labelKey: 'stepTypes.send_quotation', group: 'crmAction', fields: [],
    hintKey: 'stepHints.send_quotation',
    icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
];
const TYPE_META = Object.fromEntries(STEP_TYPES.map((t) => [t.value, t]));
const STEP_GROUPS = ['outreach', 'task', 'crmAction'];
// The cards offered in the Add-Step picker — one clean row of 3 per group.
// `type` is the backend step type. Wait/LinkedIn/SMS stay valid types (so existing
// steps render) but are intentionally not offered here — every step already has a
// "Wait before this step" delay + an optional specific date.
const PICKER = [
  { key: 'automated_email', type: 'automated_email', labelKey: 'stepTypes.automated_email', group: 'outreach' },
  { key: 'manual_email', type: 'manual_email', labelKey: 'stepTypes.manual_email', group: 'outreach' },
  { key: 'call', type: 'call', labelKey: 'stepTypes.call', group: 'outreach' },
  { key: 'task', type: 'task', labelKey: 'stepTypes.task', group: 'task' },
  { key: 'milestone', type: 'milestone', labelKey: 'stepTypes.milestone', group: 'task' },
  { key: 'project', type: 'project', labelKey: 'stepTypes.project', group: 'task' },
  { key: 'add_to_leads', type: 'add_to_leads', labelKey: 'stepTypes.add_to_leads', group: 'crmAction' },
  { key: 'set_meeting', type: 'set_meeting', labelKey: 'stepTypes.set_meeting', group: 'crmAction' },
  { key: 'send_quotation', type: 'send_quotation', labelKey: 'stepTypes.send_quotation', group: 'crmAction' },
];
const sendConditions = (t) => [
  { value: '', label: t('sequenceDetail.stepModal.conditions.always') },
  { value: 'if_opened', label: t('sequenceDetail.stepModal.conditions.if_opened') },
  { value: 'if_not_opened', label: t('sequenceDetail.stepModal.conditions.if_not_opened') },
  { value: 'if_clicked', label: t('sequenceDetail.stepModal.conditions.if_clicked') },
  { value: 'if_not_clicked', label: t('sequenceDetail.stepModal.conditions.if_not_clicked') },
  { value: 'if_no_reply', label: t('sequenceDetail.stepModal.conditions.if_no_reply') },
];
// Conditions that compare against a specific prior email step (so they show the
// step picker). `if_no_reply` is sequence-wide, so it hides the picker.
const STEP_SCOPED_CONDITIONS = new Set(['if_opened', 'if_not_opened', 'if_clicked', 'if_not_clicked']);
const EMAIL_STEP_TYPES = ['automated_email', 'manual_email'];
const TOKENS = ['{{first_name}}', '{{last_name}}', '{{full_name}}', '{{company}}', '{{position}}', '{{email}}', '{{phone}}'];

function StepIcon({ type, className = 'h-4 w-4' }) {
  const meta = TYPE_META[type] || STEP_TYPES[0];
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d={meta.icon} />
    </svg>
  );
}

function StepModal({ sequenceId, initial, priorEmailSteps = [], onClose, onSaved }) {
  const { t } = useTranslation('sales');
  const isEdit = Boolean(initial.id);
  const initialVariantB = initial.variant_b && typeof initial.variant_b === 'object' ? initial.variant_b : null;
  const [form, setForm] = useState({
    type: initial.type || 'automated_email',
    delay_days: initial.delay_days ?? 0,
    send_time: initial.send_time || '',
    send_date: initial.send_date || '',
    subject: initial.subject || '',
    body: initial.body || '',
    task_title: initial.task_title || '',
    send_condition: initial.send_condition || '',
    condition_step_id: initial.condition_step_id ? String(initial.condition_step_id) : '',
    // A/B variant (automated_email only). `ab_enabled` reveals the B fields.
    ab_enabled: Boolean(initialVariantB && ((initialVariantB.subject || '').trim() || (initialVariantB.body || '').trim())),
    variant_b_subject: initialVariantB?.subject || '',
    variant_b_body: initialVariantB?.body || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const bodyRef = useRef(null);
  const bodyBRef = useRef(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const meta = TYPE_META[form.type] || STEP_TYPES[0];
  // Picker cards: clicking one sets the step type.
  const pickCard = (card) => set('type', card.type);
  const cardActive = (card) => card.type === form.type;
  const showSubject = meta.fields.includes('subject');
  const showBody = meta.fields.includes('body');
  const showTaskTitle = meta.fields.includes('task_title');
  const isEmail = showSubject;
  // A/B variants are only offered on the automated_email step.
  const isAutomatedEmail = form.type === 'automated_email';

  // A saved condition may point at a step that's since been deleted or moved
  // ahead of this one (so it's no longer a valid predecessor). Detect that so we
  // can warn and fall back to "most recent email".
  const priorIds = useMemo(() => new Set(priorEmailSteps.map((s) => String(s.id))), [priorEmailSteps]);
  const showsStepPicker = STEP_SCOPED_CONDITIONS.has(form.send_condition);
  const danglingConditionStep = isEdit && showsStepPicker && form.condition_step_id
    && !priorIds.has(String(form.condition_step_id));

  // Insert a merge token into the A body (field='body') or the B body
  // (field='variant_b_body') at the caret.
  const insertTokenInto = (token, field, ref) => {
    const value = form[field] || '';
    const el = ref.current;
    if (!el) return set(field, `${value}${token}`);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    set(field, next);
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = start + token.length; });
  };
  const insertToken = (token) => insertTokenInto(token, 'body', bodyRef);

  const submit = async () => {
    setError(null);
    if (isEmail && !form.subject.trim()) return setError(t('sequenceDetail.stepModal.subjectRequired'));
    // Only send a step-scoped condition_step_id for step-scoped conditions, and
    // only when it still references a valid prior step (else fall back to null =
    // "most recent email").
    const conditionStepValid = showsStepPicker && form.condition_step_id && priorIds.has(String(form.condition_step_id));
    // Only send a B variant for automated_email when enabled + at least one field
    // is filled; otherwise null = single-variant (unchanged behaviour).
    const bSubject = form.variant_b_subject.trim();
    const bBody = form.variant_b_body;
    const variantB = (isAutomatedEmail && form.ab_enabled && (bSubject || bBody.trim()))
      ? { subject: bSubject, body: bBody }
      : null;
    try {
      setSaving(true);
      const payload = {
        type: form.type,
        delay_days: Number(form.delay_days) || 0,
        send_time: form.send_time || null,
        send_date: form.send_date || null,
        subject: showSubject ? form.subject.trim() : null,
        body: showBody ? form.body : null,
        task_title: showTaskTitle ? (form.task_title.trim() || null) : null,
        send_condition: (showSubject && priorEmailSteps.length) ? (form.send_condition || null) : null,
        condition_step_id: (showSubject && priorEmailSteps.length && conditionStepValid)
          ? Number(form.condition_step_id) : null,
        variant_b: variantB,
      };
      const res = isEdit
        ? await sequencesService.updateStep(sequenceId, initial.id, payload)
        : await sequencesService.addStep(sequenceId, payload);
      onSaved(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'the step' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('sequenceDetail.stepModal.editStep') : t('sequenceDetail.stepModal.addStep')}
      placement="right"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('common:actions.saving') : isEdit ? t('sequenceDetail.stepModal.saveStep') : t('sequenceDetail.stepModal.addStep')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

        {/* Step type as selectable cards, grouped */}
        <div>
          <label className={labelClass}>{t('sequenceDetail.stepModal.stepType')}</label>
          <div className="space-y-2">
            {STEP_GROUPS.map((group) => (
              <div key={group}>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t(`sequenceDetail.groups.${group}`)}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {PICKER.filter((c) => c.group === group).map((card) => {
                    const active = cardActive(card);
                    return (
                      <button
                        key={card.key}
                        type="button"
                        onClick={() => pickCard(card)}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-start transition-colors ${
                          active ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'
                        }`}
                      >
                        <StepIcon type={card.type} className="h-4 w-4 flex-shrink-0" />
                        <span className="truncate text-xs font-medium leading-tight">{t(`sequenceDetail.${card.labelKey}`)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">{t(`sequenceDetail.${meta.hintKey}`)}</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t('sequenceDetail.stepModal.waitBefore')}</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={365}
                value={form.delay_days}
                onChange={(e) => set('delay_days', e.target.value)}
                disabled={!!form.send_date}
                className={`${inputClass} w-20 ${form.send_date ? 'cursor-not-allowed bg-slate-100 text-slate-400' : ''}`}
              />
              <span className="text-sm text-slate-500">{t('sequenceDetail.stepModal.days')}</span>
            </div>
            {form.send_date ? <p className="mt-1 text-[11px] text-slate-400">{t('sequenceDetail.stepModal.dateSetHint')}</p> : null}
          </div>
          <div>
            <label className={labelClass}>{t('sequenceDetail.stepModal.sendAt')} <span className="font-normal text-slate-400">{t('sequenceDetail.stepModal.optional')}</span></label>
            <input type="time" value={form.send_time} onChange={(e) => set('send_time', e.target.value)} className={inputClass} />
            <p className="mt-1 text-[11px] text-slate-400">{t('sequenceDetail.stepModal.sendAtHint')}</p>
          </div>
        </div>

        <div>
          <label className={labelClass}>{t('sequenceDetail.stepModal.sendOnDate')} <span className="font-normal text-slate-400">{t('sequenceDetail.stepModal.optional')}</span></label>
          <div className="flex items-center gap-2">
            <input type="date" value={form.send_date} onChange={(e) => set('send_date', e.target.value)} className={inputClass} />
            {form.send_date ? (
              <Button variant="secondary" size="sm" onClick={() => set('send_date', '')} className="flex-shrink-0">{t('sequenceDetail.stepModal.clear')}</Button>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{t('sequenceDetail.stepModal.sendOnDateHint')}</p>
        </div>

        {showSubject ? (
          <>
            <Input label={t('sequenceDetail.stepModal.subject')} value={form.subject} onChange={(e) => set('subject', e.target.value)} placeholder={t('sequenceDetail.stepModal.subjectPlaceholder', { first_name: '{{first_name}}' })} />
            <div>
              <Textarea ref={bodyRef} label={t('sequenceDetail.stepModal.body')} rows={7} value={form.body} onChange={(e) => set('body', e.target.value)} placeholder={t('sequenceDetail.stepModal.bodyPlaceholder', { first_name: '{{first_name}}' })} />
              <div className="mt-2">
                <p className="mb-1 text-xs font-medium text-slate-500">{t('sequenceDetail.stepModal.insertField')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {TOKENS.map((tok) => (
                    <button key={tok} type="button" onClick={() => insertToken(tok)} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-700">
                      {tok}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* A/B variant (automated_email only). Off by default — null variant_b
                keeps the existing single-variant send unchanged. */}
            {isAutomatedEmail ? (
              <div className="rounded-lg border border-slate-200 p-3">
                {!form.ab_enabled ? (
                  <button
                    type="button"
                    onClick={() => set('ab_enabled', true)}
                    className="flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:underline"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                    {t('sequenceDetail.stepModal.abToggle')}
                  </button>
                ) : (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                        <Badge color="violet">{t('sequenceDetail.stepModal.abBadge')}</Badge>
                        {t('sequenceDetail.stepModal.variantB')}
                      </span>
                      <button
                        type="button"
                        onClick={() => set('ab_enabled', false)}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        {t('sequenceDetail.stepModal.abRemove')}
                      </button>
                    </div>
                    <p className="mb-2 text-[11px] text-slate-400">{t('sequenceDetail.stepModal.abHint')}</p>
                    <Input
                      label={t('sequenceDetail.stepModal.abSubject')}
                      value={form.variant_b_subject}
                      onChange={(e) => set('variant_b_subject', e.target.value)}
                      placeholder={t('sequenceDetail.stepModal.reuseSubject')}
                    />
                    <div className="mt-3">
                      <Textarea
                        ref={bodyBRef}
                        label={t('sequenceDetail.stepModal.abBody')}
                        rows={7}
                        value={form.variant_b_body}
                        onChange={(e) => set('variant_b_body', e.target.value)}
                        placeholder={t('sequenceDetail.stepModal.reuseBody')}
                      />
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-medium text-slate-500">{t('sequenceDetail.stepModal.insertField')}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {TOKENS.map((tok) => (
                            <button key={tok} type="button" onClick={() => insertTokenInto(tok, 'variant_b_body', bodyBRef)} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-primary-50 hover:text-primary-700">
                              {tok}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </>
        ) : showTaskTitle ? (
          <Input
            label={
              <>
                {form.type === 'project' ? t('sequenceDetail.stepModal.projectName') : form.type === 'milestone' ? t('sequenceDetail.stepModal.milestoneName') : t('sequenceDetail.stepModal.taskTitle')}{' '}
                <span className="font-normal text-slate-400">{t('sequenceDetail.stepModal.optional')}</span>
              </>
            }
            value={form.task_title}
            onChange={(e) => set('task_title', e.target.value)}
            placeholder={form.type === 'project' ? t('sequenceDetail.stepModal.projectPlaceholder') : form.type === 'milestone' ? t('sequenceDetail.stepModal.milestonePlaceholder') : t('sequenceDetail.stepModal.taskPlaceholder')}
          />
        ) : null}

        {showSubject && priorEmailSteps.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <Select label={t('sequenceDetail.stepModal.sendCondition')} value={form.send_condition} onChange={(e) => set('send_condition', e.target.value)} options={sendConditions(t)} />
            {showsStepPicker ? (
              <div className="mt-2">
                <Select
                  value={form.condition_step_id}
                  onChange={(e) => set('condition_step_id', e.target.value)}
                  options={[
                    { value: '', label: t('sequenceDetail.stepModal.basedOnRecent') },
                    ...priorEmailSteps.map((s) => ({ value: String(s.id), label: t('sequenceDetail.stepModal.stepOption', { position: s.position + 1, subject: s.subject || t('sequenceDetail.stepModal.emailFallback') }) })),
                  ]}
                />
                {danglingConditionStep ? (
                  <p className="mt-1.5 text-[11px] text-amber-600">{t('sequenceDetail.stepModal.danglingCondition')}</p>
                ) : null}
              </div>
            ) : null}
            <p className="mt-1.5 text-[11px] text-slate-400">
              {form.send_condition === 'if_no_reply'
                ? t('sequenceDetail.stepModal.conditionHintReply')
                : t('sequenceDetail.stepModal.conditionHintDefault')}
            </p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function EnrollModal({ sequenceId, enrolledIds, onClose, onEnrolled }) {
  const { t } = useTranslation('sales');
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [selected, setSelected] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const reqIdRef = useRef(0);

  // Backend-filtered search so orgs with >100 contacts can still reach the rest.
  useEffect(() => {
    let active = true;
    const myReq = ++reqIdRef.current;
    setLoading(true);
    (async () => {
      try {
        const params = { per_page: 100 };
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
        const res = await contactService.getAll(params);
        if (active && myReq === reqIdRef.current) setContacts(res.data?.items || []);
      } catch (err) {
        if (active && myReq === reqIdRef.current) setError(getErrorMessage(err, { action: 'load', entity: 'contacts' }));
      } finally {
        if (active && myReq === reqIdRef.current) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [debouncedSearch]);

  // Hide already-enrolled contacts; the server already applied the search term.
  const filtered = useMemo(() => contacts.filter((c) => !enrolledIds.has(c.id)), [contacts, enrolledIds]);

  const allShownSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const toggleAll = () => setSelected((prev) => {
    const next = new Set(prev);
    if (allShownSelected) filtered.forEach((c) => next.delete(c.id));
    else filtered.forEach((c) => next.add(c.id));
    return next;
  });

  const submit = async () => {
    setError(null);
    if (selected.size === 0) return setError(t('sequenceDetail.enrollModal.selectAtLeastOne'));
    try {
      setSaving(true);
      const res = await sequencesService.enroll(sequenceId, Array.from(selected));
      onEnrolled(res.data?.enrolled ?? 0);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'the enrollment' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('sequenceDetail.enrollModal.title')}
      placement="right"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving || selected.size === 0}>{saving ? t('sequenceDetail.enrollModal.enrolling') : selected.size > 0 ? t('sequenceDetail.enrollModal.enrollCount', { count: selected.size }) : t('sequenceDetail.enrollModal.enrollButton')}</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('sequenceDetail.enrollModal.searchPlaceholder')} />
        {loading ? (
          <LoadingState message={t('sequenceDetail.enrollModal.loadingContacts')} className="py-6" spinnerClassName="h-8 w-8" />
        ) : filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{contacts.length ? t('sequenceDetail.enrollModal.allEnrolled') : t('sequenceDetail.enrollModal.noContacts')}</p>
        ) : (
          <>
            <div className="flex items-center justify-between px-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-500">
                <Checkbox checked={allShownSelected} onChange={toggleAll} aria-label={t('sequenceDetail.enrollModal.selectAll')} />
                {t('sequenceDetail.enrollModal.selectAllLabel', { count: filtered.length })}
              </label>
              <span className="text-xs text-slate-400">{t('sequenceDetail.enrollModal.selected', { count: selected.size })}</span>
            </div>
            <div className="max-h-[60vh] space-y-1 overflow-y-auto">
              {filtered.map((c) => {
                const name = c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim() || t('sequenceDetail.enrollModal.unnamed');
                return (
                  <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                    <Checkbox checked={selected.has(c.id)} onChange={() => toggle(c.id)} aria-label={t('sequenceDetail.enrollModal.selectContact', { name })} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-slate-800">{name}</span>
                      <span className="block truncate text-xs text-slate-400">{c.email || t('sequenceDetail.enrollModal.noEmail')}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// Reuse the shared, keyword-searchable timezone list (so "LAX"/"PST" find Pacific
// Time) with a leading "Workspace default" (empty) option.

function ScheduleModal({ sequenceId, seq, onClose, onSaved }) {
  const { t } = useTranslation('sales');
  const TZ_OPTIONS = [{ value: '', label: t('sequenceDetail.scheduleModal.workspaceDefault') }, ...TIMEZONE_OPTIONS];
  const [form, setForm] = useState({
    timezone: seq.timezone || '',
    business_days_only: !!seq.business_days_only,
    send_window_start: seq.send_window_start || '',
    send_window_end: seq.send_window_end || '',
    unenroll_on_reply: seq.unenroll_on_reply !== false,
    exit_on_meeting: !!seq.exit_on_meeting,
    exit_on_deal: !!seq.exit_on_deal,
    send_via_gmail: !!seq.send_via_gmail,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setError(null);
    if (form.send_window_start && form.send_window_end && form.send_window_start >= form.send_window_end) {
      return setError(t('sequenceDetail.scheduleModal.windowOrderError'));
    }
    try {
      setSaving(true);
      await sequencesService.update(sequenceId, {
        timezone: form.timezone || null,
        business_days_only: form.business_days_only,
        send_window_start: form.send_window_start || null,
        send_window_end: form.send_window_end || null,
        unenroll_on_reply: form.unenroll_on_reply,
        exit_on_meeting: form.exit_on_meeting,
        exit_on_deal: form.exit_on_deal,
        send_via_gmail: form.send_via_gmail,
      });
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'the schedule' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('sequenceDetail.scheduleModal.title')}
      placement="right"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('common:actions.saving') : t('sequenceDetail.scheduleModal.saveSchedule')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <p className="text-sm text-slate-500">{t('sequenceDetail.scheduleModal.intro')}</p>
        <Select label={t('sequenceDetail.scheduleModal.timezone')} value={form.timezone} onChange={(e) => set('timezone', e.target.value)} options={TZ_OPTIONS} searchable placeholder={t('sequenceDetail.scheduleModal.workspaceDefault')} />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={form.business_days_only} onChange={(e) => set('business_days_only', e.target.checked)} />
          {t('sequenceDetail.scheduleModal.businessDaysOnly')}
        </label>
        <div>
          <label className={labelClass}>{t('sequenceDetail.scheduleModal.sendWindow')} <span className="font-normal text-slate-400">{t('sequenceDetail.scheduleModal.optional')}</span></label>
          <div className="flex items-center gap-2">
            <input type="time" value={form.send_window_start} onChange={(e) => set('send_window_start', e.target.value)} className={inputClass} />
            <span className="text-sm text-slate-400">{t('sequenceDetail.scheduleModal.to')}</span>
            <input type="time" value={form.send_window_end} onChange={(e) => set('send_window_end', e.target.value)} className={inputClass} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{t('sequenceDetail.scheduleModal.sendWindowHint')}</p>
        </div>
        <div className="border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm font-semibold text-slate-700">{t('sequenceDetail.scheduleModal.stopWhen')}</p>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={form.unenroll_on_reply} onChange={(e) => set('unenroll_on_reply', e.target.checked)} />
              {t('sequenceDetail.scheduleModal.stopOnReply')}
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={form.exit_on_meeting} onChange={(e) => set('exit_on_meeting', e.target.checked)} />
              {t('sequenceDetail.scheduleModal.stopOnMeeting')}
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={form.exit_on_deal} onChange={(e) => set('exit_on_deal', e.target.checked)} />
              {t('sequenceDetail.scheduleModal.stopOnDeal')}
            </label>
          </div>
        </div>
        <div className="border-t border-slate-100 pt-4">
          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
            <Checkbox className="mt-0.5" checked={form.send_via_gmail} onChange={(e) => set('send_via_gmail', e.target.checked)} />
            <span>
              {t('sequenceDetail.scheduleModal.sendViaGmail')}
              <span className="mt-0.5 block text-[11px] text-slate-400">{t('sequenceDetail.scheduleModal.sendViaGmailHint')}</span>
            </span>
          </label>
        </div>
      </div>
    </Modal>
  );
}

// Edit the sequence's name + description (mirrors the Contact kebab → Edit modal).
function EditSequenceModal({ sequenceId, seq, onClose, onSaved }) {
  const { t } = useTranslation('sales');
  const [form, setForm] = useState({ name: seq.name || '', description: seq.description || '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e?.preventDefault?.();
    if (!form.name.trim()) { setErrors({ name: t('sequences.nameRequired') }); return; }
    try {
      setSaving(true);
      await sequencesService.update(sequenceId, { name: form.name.trim(), description: form.description.trim() || null });
      onSaved();
    } catch (err) {
      setErrors({ general: getErrorMessage(err, { action: 'update', entity: 'sequence' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('sequenceDetail.editSequence')}
      placement="right"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {errors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{errors.general}</p> : null}
        <Input
          label={t('sequences.name')}
          required
          value={form.name}
          onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setErrors((p) => ({ ...p, name: '' })); }}
          error={errors.name}
          placeholder={t('sequenceDetail.editModal.namePlaceholder')}
          autoFocus
        />
        <Textarea
          label={t('sequences.description')}
          rows={4}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          error={errors.description}
          placeholder={t('sequenceDetail.editModal.descriptionPlaceholder')}
        />
      </form>
    </Modal>
  );
}

export default function SequenceDetail() {
  const { t } = useTranslation('sales');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [seq, setSeq] = useState(null);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stepModal, setStepModal] = useState(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [enrollFilter, setEnrollFilter] = useState('all');
  const [enrollSearch, setEnrollSearch] = useState('');
  // Per-row in-flight guards so a double-click can't fire a second pause/resume
  // (which the backend 422s) and so the affected buttons disable while awaiting.
  const [busyEnrollIds, setBusyEnrollIds] = useState(() => new Set());
  const [reordering, setReordering] = useState(false);
  const [activeTab, switchTab] = useTabParam('steps');
  const [confirm, ConfirmDialogEl] = useConfirm();

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [seqRes, enrRes] = await Promise.all([
        sequencesService.get(id),
        sequencesService.enrollments(id),
      ]);
      setSeq(seqRes.data);
      setEnrollments(Array.isArray(enrRes.data) ? enrRes.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the sequence' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const withEnrollBusy = (enrId) => {
    setBusyEnrollIds((prev) => { const n = new Set(prev); n.add(enrId); return n; });
  };
  const clearEnrollBusy = (enrId) => {
    setBusyEnrollIds((prev) => { const n = new Set(prev); n.delete(enrId); return n; });
  };

  const toggleStatus = async () => {
    const pausing = seq.status === 'active';
    const ok = await confirm(pausing
      ? {
          title: t('sequences.pauseSequence'),
          message: t('sequences.pauseMessage', { name: seq.name }),
          confirmLabel: t('sequences.pause'),
          variant: 'danger',
          requireText: false,
        }
      : {
          title: t('sequences.activateSequence'),
          message: t('sequences.activateMessage', { name: seq.name }),
          confirmLabel: t('sequences.activate'),
          variant: 'info',
        });
    if (!ok) return;
    try {
      setBusy(true);
      if (seq.status === 'active') await sequencesService.pause(id);
      else await sequencesService.activate(id);
      await load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the sequence' })); }
    finally { setBusy(false); }
  };

  const duplicate = async () => {
    try {
      setBusy(true);
      const res = await sequencesService.duplicate(id);
      navigate(`/sales/sequences/${res.data.id}`);
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
    finally { setBusy(false); }
  };

  const removeSequence = async () => {
    const ok = await confirm({
      title: t('sequenceDetail.deleteSequence'),
      message: t('sequenceDetail.deleteMessage', { name: seq.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setBusy(true);
      await sequencesService.remove(id);
      toast.success(deleted('Sequence'));
      navigate(ROUTES.SALES_SEQUENCES);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the sequence' }));
      setBusy(false);
    }
  };

  // Optimistic local reorder with revert-on-throw (no full refetch).
  const moveStep = async (index, dir) => {
    if (reordering) return;
    const steps = seq.steps || [];
    const target = index + dir;
    if (target < 0 || target >= steps.length) return;
    const prevSteps = steps;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    // Reflect the new order (and recomputed positions) immediately.
    const reordered = next.map((s, i) => ({ ...s, position: i }));
    setSeq((s) => ({ ...s, steps: reordered }));
    setReordering(true);
    try {
      await sequencesService.reorderSteps(id, reordered.map((s) => s.id));
    } catch (err) {
      setSeq((s) => ({ ...s, steps: prevSteps })); // revert
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the steps' }));
    } finally {
      setReordering(false);
    }
  };

  const deleteStep = async (step) => {
    const ok = await confirm({ title: t('sequenceDetail.deleteStepTitle'), message: t('sequenceDetail.deleteStepMessage'), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await sequencesService.removeStep(id, step.id); toast.success(deleted('Step')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the step' })); }
  };

  const unenroll = async (enr) => {
    const ok = await confirm({ title: t('sequenceDetail.unenrollTitle'), message: t('sequenceDetail.unenrollMessage', { name: enr.contact_name || t('sequenceDetail.thisContact') }), confirmLabel: t('sequenceDetail.unenroll'), variant: 'danger' });
    if (!ok) return;
    withEnrollBusy(enr.id);
    try { await sequencesService.unenroll(id, enr.id); toast.success(t('sequenceDetail.contactUnenrolled')); await load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the enrollment' })); }
    finally { clearEnrollBusy(enr.id); }
  };

  const pauseEnrollment = async (enr) => {
    const ok = await confirm({
      title: t('sequenceDetail.pauseEnrollmentTitle'),
      message: t('sequenceDetail.pauseEnrollmentMessage', { name: enr.contact_name || t('sequenceDetail.thisContact') }),
      confirmLabel: t('sequences.pause'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    withEnrollBusy(enr.id);
    try { await sequencesService.pauseEnrollment(id, enr.id); toast.success(t('sequenceDetail.enrollmentPaused')); await load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the enrollment' })); }
    finally { clearEnrollBusy(enr.id); }
  };
  const resumeEnrollment = async (enr) => {
    const ok = await confirm({
      title: t('sequenceDetail.resumeEnrollmentTitle'),
      message: t('sequenceDetail.resumeEnrollmentMessage', { name: enr.contact_name || t('sequenceDetail.thisContact') }),
      confirmLabel: t('sequenceDetail.resume'),
      variant: 'info',
    });
    if (!ok) return;
    withEnrollBusy(enr.id);
    try { await sequencesService.resumeEnrollment(id, enr.id); toast.success(t('sequenceDetail.enrollmentResumed')); await load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the enrollment' })); }
    finally { clearEnrollBusy(enr.id); }
  };
  const markReplied = async (enr) => {
    const ok = await confirm({
      title: t('sequenceDetail.markAsReplied'),
      message: t('sequenceDetail.markRepliedMessage'),
      confirmLabel: t('sequenceDetail.markAsReplied'),
      variant: 'info',
    });
    if (!ok) return;
    withEnrollBusy(enr.id);
    try { await sequencesService.markReplied(id, enr.id); toast.success(t('sequenceDetail.markedAsReplied')); await load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the enrollment' })); }
    finally { clearEnrollBusy(enr.id); }
  };

  const counts = useMemo(() => {
    const c = { total: enrollments.length, active: 0, paused: 0, completed: 0, unenrolled: 0 };
    enrollments.forEach((e) => { c[e.status] = (c[e.status] || 0) + 1; });
    return c;
  }, [enrollments]);

  // Client-side engagement rollups from the already-loaded enrollments.
  const engagement = useMemo(() => {
    const total = enrollments.length;
    const rate = (n) => (total ? Math.round((n / total) * 100) : 0);
    const opened = enrollments.filter((e) => (e.opens_count || 0) > 0).length;
    const clicked = enrollments.filter((e) => (e.clicks_count || 0) > 0).length;
    const replied = enrollments.filter((e) => e.replied_at).length;
    return { total, openRate: rate(opened), clickRate: rate(clicked), replyRate: rate(replied) };
  }, [enrollments]);

  const visibleEnrollments = useMemo(() => {
    const term = enrollSearch.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (enrollFilter !== 'all' && e.status !== enrollFilter) return false;
      if (term && !(e.contact_name || '').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [enrollments, enrollFilter, enrollSearch]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!seq) return null;

  const steps = seq.steps || [];
  // Cumulative "Day N" the contact reaches each step (sum of delays so far).
  let _acc = 0;
  const dayByIndex = steps.map((s) => (_acc += (s.delay_days || 0)));
  const ENROLL_FILTERS = [
    { key: 'all', label: t('sequenceDetail.filterAll', { count: counts.total }) },
    { key: 'active', label: t('sequenceDetail.filterActive', { count: counts.active }) },
    { key: 'paused', label: t('sequenceDetail.filterPaused', { count: counts.paused || 0 }) },
    { key: 'completed', label: t('sequenceDetail.filterCompleted', { count: counts.completed }) },
  ];

  const menuItems = [
    { label: t('common:actions.edit'), onClick: () => setEditOpen(true) },
    { label: t('common:actions.delete'), danger: true, onClick: removeSequence },
  ];

  const TABS = [
    { key: 'steps', label: t('sequenceDetail.stepsTab'), icon: 'M13 10V3L4 14h7v7l9-11h-7z', count: steps.length },
    { key: 'enrollments', label: t('sequenceDetail.enrollmentsTab'), icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4z', count: counts.total },
  ];

  const stepsPanel = (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800">{t('sequenceDetail.cadenceSteps')}</h3>
        <Button size="sm" onClick={() => setStepModal({})}>{t('sequenceDetail.addStep')}</Button>
      </div>
      {steps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
          <p className="text-sm text-slate-500">{t('sequenceDetail.noSteps')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('sequenceDetail.noStepsHint')}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => setStepModal({})}>{t('sequenceDetail.addFirstStep')}</Button>
        </div>
      ) : (
        <ol className="relative space-y-2">
          {steps.map((step, i) => {
            const meta = TYPE_META[step.type] || STEP_TYPES[0];
            return (
              <li key={step.id} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-slate-300">
                <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <StepIcon type={step.type} className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{i + 1}. {t(`sequenceDetail.${meta.labelKey}`)}</span>
                    <span className="rounded-md bg-primary-50 px-1.5 py-0.5 text-[11px] font-medium text-primary-700">
                      {step.send_date ? formatDate(step.send_date.replace(/-/g, '/')) : t('sequenceDetail.day', { day: dayByIndex[i] })}{step.send_time ? ` · ${step.send_time}` : ''}
                    </span>
                    {!step.send_date && step.delay_days > 0 ? (
                      <span className="text-[11px] text-slate-400">+{step.delay_days}d</span>
                    ) : null}
                    {step.variant_b && (step.variant_b.subject || step.variant_b.body) ? (
                      <Badge color="violet">{t('sequenceDetail.stepModal.abBadge')}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{step.subject || step.task_title || '—'}</p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-1">
                  <Tooltip title={t('sequenceDetail.moveUp')} description={t('sequenceDetail.moveUpDesc')}>
                    <button onClick={() => moveStep(i, -1)} disabled={i === 0 || reordering} className="px-1 text-slate-400 hover:text-slate-700 disabled:opacity-30">▲</button>
                  </Tooltip>
                  <Tooltip title={t('sequenceDetail.moveDown')} description={t('sequenceDetail.moveDownDesc')}>
                    <button onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1 || reordering} className="px-1 text-slate-400 hover:text-slate-700 disabled:opacity-30">▼</button>
                  </Tooltip>
                  <Tooltip title={t('sequenceDetail.editStep')} description={t('sequenceDetail.editStepDesc')}>
                    <button onClick={() => setStepModal(step)} className="ms-1 text-xs font-medium text-primary-600 hover:underline">{t('common:actions.edit')}</button>
                  </Tooltip>
                  <Tooltip title={t('sequenceDetail.deleteStep')} description={t('sequenceDetail.deleteStepDesc')}>
                    <button onClick={() => deleteStep(step)} className="ms-2 text-xs font-medium text-red-600 hover:underline">{t('common:actions.delete')}</button>
                  </Tooltip>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );

  const enrollmentsPanel = (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-800">{t('sequenceDetail.enrollments')}</h3>
        <Button size="sm" onClick={() => setEnrollOpen(true)}>{t('sequenceDetail.enroll')}</Button>
      </div>

      {enrollments.length > 0 ? (
        <>
          <input
            value={enrollSearch}
            onChange={(e) => setEnrollSearch(e.target.value)}
            placeholder={t('sequenceDetail.searchEnrolled')}
            className={`${inputClass} mb-3`}
          />
          <div className="mb-3 flex flex-wrap gap-1.5">
            {ENROLL_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setEnrollFilter(f.key)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  enrollFilter === f.key ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </>
      ) : null}

      {enrollments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center">
          <p className="text-sm text-slate-500">{t('sequenceDetail.noEnrollments')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('sequenceDetail.noEnrollmentsHint')}</p>
        </div>
      ) : visibleEnrollments.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">{t('sequenceDetail.noMatchingEnrollments')}</p>
      ) : (
        <div className="space-y-1">
          {visibleEnrollments.map((enr) => {
            const rowBusy = busyEnrollIds.has(enr.id);
            return (
              <div key={enr.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-slate-50">
                <div className="min-w-0">
                  {enr.contact_id ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/contacts/${enr.contact_id}`)}
                      className="truncate text-start text-sm font-medium text-primary-600 hover:underline"
                    >
                      {enr.contact_name || t('sequenceDetail.contact')}
                    </button>
                  ) : (
                    <p className="truncate text-sm font-medium text-slate-800">{enr.contact_name || t('sequenceDetail.contact')}</p>
                  )}
                  <p className="truncate text-xs text-slate-400">
                    {t('sequenceDetail.stepLabel', { step: enr.current_step + 1 })}
                    {enr.opens_count ? ` · ${t('sequenceDetail.opens', { count: enr.opens_count })}` : ''}
                    {enr.clicks_count ? ` · ${t('sequenceDetail.clicks', { count: enr.clicks_count })}` : ''}
                    {enr.status === 'active' && enr.next_run_at ? ` · ${t('sequenceDetail.next', { date: formatDateTime(enr.next_run_at) })}` : ''}
                    {enr.status === 'completed' && enr.completed_at ? ` · ${t('sequenceDetail.done', { date: formatDateTime(enr.completed_at) })}` : ''}
                  </p>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2">
                  {enr.replied_at ? <Badge color="blue">{t('sequenceDetail.repliedBadge')}</Badge> : null}
                  <Badge color={STATUS_COLOR[enr.status] || 'gray'}>{enr.status}</Badge>
                  {(enr.status === 'active' || enr.status === 'paused') && !enr.replied_at ? (
                    <Tooltip title={t('sequenceDetail.markReplied')} description={t('sequenceDetail.markRepliedDesc')}>
                      <button onClick={() => markReplied(enr)} disabled={rowBusy} className="text-xs font-medium text-primary-600 hover:underline disabled:opacity-40">{t('sequenceDetail.replied')}</button>
                    </Tooltip>
                  ) : null}
                  {enr.status === 'active' ? (
                    <Tooltip title={t('sequenceDetail.pauseEnrollmentTitle')} description={t('sequenceDetail.pauseEnrollmentDesc')}>
                      <button onClick={() => pauseEnrollment(enr)} disabled={rowBusy} className="text-xs font-medium text-amber-600 hover:underline disabled:opacity-40">{t('sequences.pause')}</button>
                    </Tooltip>
                  ) : null}
                  {enr.status === 'paused' ? (
                    <Tooltip title={t('sequenceDetail.resumeEnrollmentTitle')} description={t('sequenceDetail.resumeEnrollmentDesc')}>
                      <button onClick={() => resumeEnrollment(enr)} disabled={rowBusy} className="text-xs font-medium text-green-600 hover:underline disabled:opacity-40">{t('sequenceDetail.resume')}</button>
                    </Tooltip>
                  ) : null}
                  {enr.status === 'active' || enr.status === 'paused' ? (
                    <Tooltip title={t('sequenceDetail.unenrollTitle')} description={t('sequenceDetail.unenrollDesc')}>
                      <button onClick={() => unenroll(enr)} disabled={rowBusy} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40">{t('sequenceDetail.remove')}</button>
                    </Tooltip>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );

  return (
    <>
      <RecordDetailShell
        pageTitle={seq.name}
        title={seq.name}
        badges={<Badge color={STATUS_COLOR[seq.status] || 'gray'}>{seq.status}</Badge>}
        subtitle={seq.description ? <span>{seq.description}</span> : null}
        onBack={() => navigate(ROUTES.SALES_SEQUENCES)}
        backLabel={t('sequenceDetail.backLabel')}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setScheduleOpen(true)}>{t('sequenceDetail.schedule')}</Button>
            <Button variant="secondary" size="sm" onClick={duplicate} disabled={busy}>{t('sequenceDetail.duplicate')}</Button>
            <Button variant={seq.status === 'active' ? 'secondary' : 'primary'} size="sm" onClick={toggleStatus} disabled={busy}>
              {seq.status === 'active' ? t('sequences.pause') : t('sequences.activate')}
            </Button>
          </>
        }
        menuItems={menuItems}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={switchTab}
      >
        {seq.status === 'draft' ? (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
            <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            {t('sequenceDetail.draftBanner')}
          </div>
        ) : null}

        {/* Engagement strip (client-side rollups of the loaded enrollments) */}
        <StatRow
          className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
          stats={[
            { key: 'enrolled', label: t('sequenceDetail.enrolled'), value: engagement.total, icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4z' },
            { key: 'open', label: t('sequenceDetail.openRate'), value: `${engagement.openRate}%`, icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z', bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
            { key: 'click', label: t('sequenceDetail.clickRate'), value: `${engagement.clickRate}%`, icon: 'M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122', bg: 'bg-amber-50', iconColor: 'text-amber-600' },
            { key: 'reply', label: t('sequenceDetail.replyRate'), value: `${engagement.replyRate}%`, icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4-.8L3 20l1.3-3.9A7.96 7.96 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z', bg: 'bg-primary-50', iconColor: 'text-primary-700' },
          ]}
        />

        {activeTab === 'enrollments' ? enrollmentsPanel : stepsPanel}
      </RecordDetailShell>

      {scheduleOpen ? (
        <ScheduleModal sequenceId={id} seq={seq} onClose={() => setScheduleOpen(false)} onSaved={() => { setScheduleOpen(false); toast.success(t('sequenceDetail.scheduleSaved')); load(); }} />
      ) : null}
      {editOpen ? (
        <EditSequenceModal sequenceId={id} seq={seq} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); toast.success(updated('Sequence')); load(); }} />
      ) : null}
      {stepModal ? (
        <StepModal
          sequenceId={id}
          initial={stepModal}
          priorEmailSteps={steps.filter((s) => EMAIL_STEP_TYPES.includes(s.type) && s.id !== stepModal.id
            && (stepModal.id ? s.position < stepModal.position : true))}
          onClose={() => setStepModal(null)}
          onSaved={() => { setStepModal(null); toast.success(t('sequenceDetail.stepSaved')); load(); }}
        />
      ) : null}
      {enrollOpen ? (
        <EnrollModal
          sequenceId={id}
          enrolledIds={new Set(enrollments.map((e) => e.contact_id))}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={(n) => { setEnrollOpen(false); toast.success(t('sequenceDetail.enrolledContacts', { count: n })); load(); }}
        />
      ) : null}
      <ConfirmDialogEl />
    </>
  );
}
