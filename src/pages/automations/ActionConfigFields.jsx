import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, Select, Checkbox, DatePicker } from '../../components';
import {
  DEAL_STAGE_OPTIONS, DEAL_PRIORITY_OPTIONS, DEAL_LIFECYCLE_OPTIONS,
  TASK_STATUS_OPTIONS, TASK_PRIORITY_OPTIONS,
} from '../../constants/crmOptions';
import {
  NOTIFICATION_RECIPIENTS, TEMPLATE_VARIABLES,
  NOTIFICATION_SEVERITY_OPTIONS, REMINDER_UNIT_OPTIONS, REMINDER_CHANNEL_OPTIONS,
  ASSIGN_MODE_OPTIONS, ASSIGN_METHOD_OPTIONS, ASSIGN_ROLE_OPTIONS, WEBHOOK_METHOD_OPTIONS,
  STATUS_OPTIONS_BY_SCOPE, FIELD_OPTIONS_BY_SCOPE, getConditionFieldsForScope,
} from './automationConstants';
import useActionOptionSources from './useActionOptionSources';
import SendEmailActionFields from './SendEmailActionFields';

const TOKEN_CHIPS = TEMPLATE_VARIABLES.slice(0, 8);

const inputClass = 'block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500';

const withPlaceholder = (opts, label) => [{ value: '', label }, ...opts];

/**
 * Textarea + a row of merge-token chips. Clicking a chip appends the token to the end of
 * the value (clicking blurs the textarea, so a caret-position insert would be unpredictable).
 */
function TokenTextarea({ id, label, value = '', onChange, rows = 3, placeholder }) {
  const { t } = useTranslation('automations');
  const ref = useRef(null);
  const insert = (token) => {
    const current = value || '';
    const next = current && !/\s$/.test(current) ? `${current} ${token}` : `${current}${token}`;
    onChange(next);
    const el = ref.current;
    if (el) requestAnimationFrame(() => {
      try { el.focus(); el.selectionStart = el.selectionEnd = next.length; } catch (_) { /* noop */ }
    });
  };
  return (
    <div>
      {label && <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">{label}</label>}
      <textarea ref={ref} id={id} rows={rows} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <span className="text-[11px] text-slate-400">{t('fields.insert')}</span>
        {TOKEN_CHIPS.map((v) => (
          <button key={v} type="button" onClick={() => insert(v)} className="text-xs px-1.5 py-0.5 bg-primary-50 text-primary-700 rounded hover:bg-primary-100 transition-colors">{v}</button>
        ))}
      </div>
    </div>
  );
}

/** Repeatable key/value rows that assemble into a flat headers object on the config. */
function HeaderRows({ value = {}, onChange }) {
  const { t } = useTranslation('automations');
  const objToRows = (obj) => {
    const entries = obj && typeof obj === 'object' && !Array.isArray(obj) ? Object.entries(obj) : [];
    return entries.length ? entries.map(([k, v]) => ({ k, v: String(v ?? '') })) : [{ k: '', v: '' }];
  };
  const lastEmitted = useRef(null);
  const [rows, setRows] = useState(() => objToRows(value));
  // Reseed when `value` changes from OUTSIDE (e.g. the action was reordered, so a different
  // action's headers arrive) — but not when it's the object we just emitted, which would clobber
  // the row the user is mid-typing.
  useEffect(() => {
    if (value !== lastEmitted.current) setRows(objToRows(value));
  }, [value]);
  const sync = (next) => {
    setRows(next);
    const obj = {};
    next.forEach(({ k, v }) => { if (k.trim()) obj[k.trim()] = v; });
    lastEmitted.current = obj;
    onChange(obj);
  };
  const update = (i, field, val) => sync(rows.map((r, idx) => (idx === i ? { ...r, [field]: val } : r)));
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{t('fields.headers')}</label>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <input className={inputClass} placeholder={t('fields.headerPlaceholder')} value={row.k} onChange={(e) => update(i, 'k', e.target.value)} />
            <input className={inputClass} placeholder={t('fields.headerValuePlaceholder')} value={row.v} onChange={(e) => update(i, 'v', e.target.value)} />
            <button type="button" onClick={() => sync(rows.filter((_, idx) => idx !== i))} className="shrink-0 text-slate-400 hover:text-red-600" title={t('fields.removeHeader')}>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setRows((r) => [...r, { k: '', v: '' }])} className="mt-2 text-xs font-medium text-primary-600 hover:text-primary-700">{t('fields.addHeader')}</button>
    </div>
  );
}

/**
 * Per-action-type config inputs. Shared by the classic form (AutomationActionBuilder) and
 * the visual workflow builder's Action node drawer, so every action config lives in one place.
 * Controlled: `config` in, `onChange(nextConfig)` out. `scope` is the trigger module, used to
 * offer scope-aware dropdowns for update_status / update_field.
 */
export default function ActionConfigFields({ type, config = {}, onChange, idPrefix = 'act', scope = '' }) {
  const { t } = useTranslation('automations');
  const notifyRecipientOptions = [{ value: '', label: t('fields.selectRecipient') }, ...NOTIFICATION_RECIPIENTS];
  const set = (key, value) => onChange({ ...config, [key]: value });
  const id = (k) => `${idPrefix}-${k}`;
  const { users, pipelines } = useActionOptionSources();

  const assigneeKeepOptions = withPlaceholder(users, t('fields.keepFromSource'));
  const userPickOptions = withPlaceholder(users, t('fields.selectUser'));

  switch (type) {
    case 'send_email':
      return <SendEmailActionFields config={config} onChange={onChange} idPrefix={idPrefix} />;

    case 'send_notification':
      return (
        <div className="space-y-3">
          <Select label={t('fields.notify')} id={id('to')} value={config.to || ''} onChange={(e) => set('to', e.target.value)} options={notifyRecipientOptions} />
          {/* The engine reads `subject` before `title` — write both so editing a template that
              seeded `subject` actually takes effect instead of the stale key winning. */}
          <Input label={t('fields.title')} id={id('title')} value={config.title ?? config.subject ?? ''} onChange={(e) => onChange({ ...config, title: e.target.value, subject: e.target.value })} placeholder={t('fields.titlePlaceholder')} />
          <TokenTextarea id={id('message')} label={t('fields.message')} value={config.message || ''} onChange={(v) => set('message', v)} placeholder={t('fields.messagePlaceholder')} />
          <Select label={t('fields.severity')} id={id('severity')} value={config.severity || 'info'} onChange={(e) => set('severity', e.target.value)} options={NOTIFICATION_SEVERITY_OPTIONS} />
          <Input label={t('fields.actionUrl')} id={id('action_url')} value={config.action_url || ''} onChange={(e) => set('action_url', e.target.value)} placeholder="/deals/{{id}} (optional)" />
        </div>
      );

    case 'notify_client':
    case 'notify_manager':
    case 'notify_team':
      return (
        <div className="space-y-3">
          <Input label={t('fields.title')} id={id('title')} value={config.title ?? config.subject ?? ''} onChange={(e) => onChange({ ...config, title: e.target.value, subject: e.target.value })} placeholder={t('fields.titlePlaceholder')} />
          <TokenTextarea id={id('message')} label={t('fields.message')} value={config.message || ''} onChange={(v) => set('message', v)} placeholder={t('fields.messagePlaceholder')} />
          <Select label={t('fields.severity')} id={id('severity')} value={config.severity || 'info'} onChange={(e) => set('severity', e.target.value)} options={NOTIFICATION_SEVERITY_OPTIONS} />
          <Input label={t('fields.actionUrl')} id={id('action_url')} value={config.action_url || ''} onChange={(e) => set('action_url', e.target.value)} placeholder="/deals/{{id}} (optional)" />
        </div>
      );

    case 'assign_user':
      return (
        <div className="space-y-3">
          <Select label={t('fields.assign')} id={id('mode')} value={config.mode || (config.user_id ? 'specific_user' : 'role')} onChange={(e) => set('mode', e.target.value)} options={ASSIGN_MODE_OPTIONS} />
          {(config.mode || (config.user_id ? 'specific_user' : 'role')) === 'specific_user' ? (
            <Select label={t('fields.user')} id={id('user_id')} value={config.user_id || ''} onChange={(e) => set('user_id', e.target.value)} options={userPickOptions} />
          ) : (
            <>
              <Select label={t('fields.role')} id={id('role')} value={config.role || ''} onChange={(e) => set('role', e.target.value)} options={withPlaceholder(ASSIGN_ROLE_OPTIONS, t('fields.selectRole'))} />
              <Select label={t('fields.assignmentMethod')} id={id('method')} value={config.method || 'round_robin'} onChange={(e) => set('method', e.target.value)} options={ASSIGN_METHOD_OPTIONS} />
            </>
          )}
        </div>
      );

    case 'update_status': {
      const statusOpts = STATUS_OPTIONS_BY_SCOPE[scope];
      // The engine maps update_status onto `stage` for leads/deals — label it honestly.
      const statusLabel = ['leads', 'deals'].includes(scope) ? t('fields.newStage') : t('fields.newStatus');
      return (
        <div className="space-y-3">
          {statusOpts ? (
            <Select label={statusLabel} id={id('status')} value={config.status || ''} onChange={(e) => set('status', e.target.value)} options={withPlaceholder(statusOpts, t('fields.selectStatus'))} creatable />
          ) : (
            <Input label={statusLabel} id={id('status')} value={config.status || ''} onChange={(e) => set('status', e.target.value)} placeholder={t('fields.statusPlaceholder')} />
          )}
        </div>
      );
    }

    case 'update_field': {
      const fieldOpts = getConditionFieldsForScope(scope);
      const valueOpts = FIELD_OPTIONS_BY_SCOPE[scope]?.[config.field];
      return (
        <div className="space-y-3">
          {fieldOpts.length ? (
            <Select label={t('fields.fieldName')} id={id('field')} value={config.field || ''} onChange={(e) => onChange({ ...config, field: e.target.value, value: '' })} options={withPlaceholder(fieldOpts, t('fields.selectField'))} creatable />
          ) : (
            <Input label={t('fields.fieldName')} id={id('field')} value={config.field || ''} onChange={(e) => set('field', e.target.value)} placeholder={t('fields.fieldPlaceholder')} />
          )}
          {valueOpts ? (
            <Select label={t('fields.newValue')} id={id('value')} value={config.value || ''} onChange={(e) => set('value', e.target.value)} options={withPlaceholder(valueOpts, t('fields.selectValue'))} creatable />
          ) : (
            <Input label={t('fields.newValue')} id={id('value')} value={config.value || ''} onChange={(e) => set('value', e.target.value)} placeholder={t('fields.newValuePlaceholder')} />
          )}
        </div>
      );
    }

    case 'create_task': {
      const dueMode = config.due_mode || 'none';
      const projectHandling = config.project_handling || 'inherit';
      return (
        <div className="space-y-3">
          <Input label={t('fields.taskTitle')} id={id('title')} value={config.title || ''} onChange={(e) => set('title', e.target.value)} placeholder={t('fields.taskTitlePlaceholder')} />
          <TokenTextarea id={id('description')} label={t('fields.description')} value={config.description || ''} onChange={(v) => set('description', v)} placeholder={t('fields.descriptionPlaceholder')} />
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('fields.status')} id={id('status')} value={config.status || 'todo'} onChange={(e) => set('status', e.target.value)} options={TASK_STATUS_OPTIONS} />
            <Select label={t('fields.priority')} id={id('priority')} value={config.priority || 'medium'} onChange={(e) => set('priority', e.target.value)} options={TASK_PRIORITY_OPTIONS} />
          </div>
          <Select label={t('fields.dueDate')} id={id('due_mode')} value={dueMode} onChange={(e) => set('due_mode', e.target.value)} options={[
            { value: 'none', label: t('fields.noDueDate') },
            { value: 'in_days', label: t('fields.inDays') },
            { value: 'fixed', label: t('fields.fixedDate') },
          ]} />
          {dueMode === 'in_days' && (
            <Input label={t('fields.dueInDays')} id={id('due_in_days')} type="number" min="0" value={config.due_in_days ?? ''} onChange={(e) => set('due_in_days', e.target.value)} placeholder={t('fields.dueInPlaceholder')} />
          )}
          {dueMode === 'fixed' && (
            <DatePicker label={t('fields.dueDate')} id={id('due_date')} value={config.due_date || ''} onChange={(e) => set('due_date', e.target.value)} />
          )}
          <Select label={t('fields.assignTo')} id={id('assigned_to')} value={config.assigned_to || ''} onChange={(e) => set('assigned_to', e.target.value)} options={assigneeKeepOptions} />
          <Select label={t('fields.project')} id={id('project_handling')} value={projectHandling} onChange={(e) => set('project_handling', e.target.value)} options={[
            { value: 'inherit', label: t('fields.projectFromRecord') },
            { value: 'none', label: t('fields.projectNone') },
            { value: 'specific', label: t('fields.projectSpecific') },
          ]} />
          {projectHandling === 'specific' && (
            <Input label={t('fields.projectId')} id={id('project_id')} type="number" min="1" value={config.project_id || ''} onChange={(e) => set('project_id', e.target.value)} placeholder={t('fields.projectIdPlaceholder')} />
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={!!config.client_visible} onChange={(e) => set('client_visible', e.target.checked)} />
            {t('fields.visibleToClient')}
          </label>
        </div>
      );
    }

    case 'create_reminder':
      return (
        <div className="space-y-3">
          <Input label={t('fields.reminderTitle')} id={id('title')} value={config.title || ''} onChange={(e) => set('title', e.target.value)} placeholder={t('fields.reminderTitlePlaceholder')} />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('fields.delay')} id={id('delay_amount')} type="number" min="0" value={config.delay_amount ?? config.delay_minutes ?? ''} onChange={(e) => set('delay_amount', e.target.value)} placeholder={t('fields.delayPlaceholder')} />
            <Select label={t('fields.unit')} id={id('delay_unit')} value={config.delay_unit || (config.delay_minutes ? 'minutes' : 'days')} onChange={(e) => set('delay_unit', e.target.value)} options={REMINDER_UNIT_OPTIONS} />
          </div>
          <TokenTextarea id={id('notes')} label={t('fields.notes')} value={config.notes ?? config.message ?? ''} onChange={(v) => set('notes', v)} placeholder={t('fields.descriptionPlaceholder')} />
          <Select label={t('fields.remind')} id={id('assignee')} value={config.assignee || 'assigned_user'} onChange={(e) => set('assignee', e.target.value)} options={[
            { value: 'assigned_user', label: t('fields.remindAssigned') },
            { value: 'record_owner', label: t('fields.remindOwner') },
            { value: 'specific', label: t('fields.remindSpecific') },
          ]} />
          {config.assignee === 'specific' && (
            <Select label={t('fields.user')} id={id('user_id')} value={config.user_id || ''} onChange={(e) => set('user_id', e.target.value)} options={userPickOptions} />
          )}
          <Select label={t('fields.channel')} id={id('channel')} value={config.channel || 'task'} onChange={(e) => set('channel', e.target.value)} options={REMINDER_CHANNEL_OPTIONS} />
        </div>
      );

    case 'create_deal': {
      const valueSource = config.value_source || 'fixed';
      return (
        <div className="space-y-3">
          <Input label={t('fields.dealTitle')} id={id('title')} value={config.title || ''} onChange={(e) => set('title', e.target.value)} placeholder={t('fields.dealTitlePlaceholder')} />
          <Select label={t('fields.dealValue')} id={id('value_source')} value={valueSource} onChange={(e) => set('value_source', e.target.value)} options={[
            { value: 'fixed', label: t('fields.fixedAmount') },
            { value: 'inherit', label: t('fields.inheritValue') },
          ]} />
          {valueSource === 'fixed' && (
            <Input label={t('fields.value')} id={id('value')} type="number" min="0" step="0.01" value={config.value ?? ''} onChange={(e) => set('value', e.target.value)} placeholder="0.00" />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('fields.stage')} id={id('stage')} value={config.stage || 'discovery'} onChange={(e) => set('stage', e.target.value)} options={DEAL_STAGE_OPTIONS} />
            <Select label={t('fields.pipeline')} id={id('pipeline')} value={config.pipeline || 'default'} onChange={(e) => set('pipeline', e.target.value)} options={pipelines.length ? pipelines : [{ value: 'default', label: t('fields.defaultPipeline') }]} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('fields.priority')} id={id('priority')} value={config.priority || 'medium'} onChange={(e) => set('priority', e.target.value)} options={DEAL_PRIORITY_OPTIONS} />
            <Select label={t('fields.lifecycle')} id={id('lifecycle_status')} value={config.lifecycle_status || 'open'} onChange={(e) => set('lifecycle_status', e.target.value)} options={DEAL_LIFECYCLE_OPTIONS} />
          </div>
          <DatePicker label={t('fields.expectedClose')} id={id('expected_close_date')} value={config.expected_close_date || ''} onChange={(e) => set('expected_close_date', e.target.value)} />
          <TokenTextarea id={id('description')} label={t('fields.description')} value={config.description || ''} onChange={(v) => set('description', v)} placeholder={t('fields.descriptionPlaceholder')} />
          <Select label={t('fields.assignTo')} id={id('assigned_to')} value={config.assigned_to || ''} onChange={(e) => set('assigned_to', e.target.value)} options={assigneeKeepOptions} />
        </div>
      );
    }

    case 'log_activity':
      return (
        <div className="space-y-3">
          <TokenTextarea id={id('message')} label={t('fields.activityDescription')} value={config.message || ''} onChange={(v) => set('message', v)} placeholder={t('fields.activityPlaceholder')} />
        </div>
      );

    case 'add_comment':
      return (
        <div className="space-y-3">
          <TokenTextarea id={id('body')} label={t('fields.commentText')} value={config.body || ''} onChange={(v) => set('body', v)} placeholder={t('fields.commentPlaceholder')} />
        </div>
      );

    case 'webhook': {
      const bodyMode = config.body_mode || 'record';
      let jsonError = '';
      if (bodyMode === 'custom_json' && config.body) {
        try { JSON.parse(config.body); } catch (_) { jsonError = t('fields.invalidJson'); }
      }
      return (
        <div className="space-y-3">
          <Input label={t('fields.url')} id={id('url')} value={config.url || ''} onChange={(e) => set('url', e.target.value)} placeholder="https://example.com/webhook" />
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('fields.method')} id={id('method')} value={config.method || 'POST'} onChange={(e) => set('method', e.target.value)} options={WEBHOOK_METHOD_OPTIONS} />
            <Input label={t('fields.timeout')} id={id('timeout')} type="number" min="1" max="60" value={config.timeout ?? 10} onChange={(e) => set('timeout', e.target.value)} />
          </div>
          <HeaderRows key={idPrefix} value={config.headers || {}} onChange={(obj) => set('headers', obj)} />
          <Select label={t('fields.requestBody')} id={id('body_mode')} value={bodyMode} onChange={(e) => set('body_mode', e.target.value)} options={[
            { value: 'record', label: t('fields.bodyRecord') },
            { value: 'custom_json', label: t('fields.bodyCustom') },
          ]} />
          {bodyMode === 'custom_json' && (
            <div>
              <label htmlFor={id('body')} className="block text-sm font-medium text-slate-700 mb-1">{t('fields.customJsonBody')}</label>
              <textarea id={id('body')} rows={4} className={`${inputClass} font-mono text-xs`} value={config.body || ''} onChange={(e) => set('body', e.target.value)} placeholder={'{\n  "title": "{{title}}"\n}'} />
              {jsonError ? <p className="mt-1 text-xs text-amber-600">{jsonError}</p> : <p className="mt-1 text-[11px] text-slate-400">{t('fields.jsonTokensNote')}</p>}
            </div>
          )}
        </div>
      );
    }

    default:
      return null;
  }
}
