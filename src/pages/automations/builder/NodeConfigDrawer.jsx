import { useTranslation } from 'react-i18next';
import { Modal, Input, Select, Button } from '../../../components';
import ActionConfigFields from '../ActionConfigFields';
import AutomationConditionBuilder from '../AutomationConditionBuilder';
import { filterActionsForScope, actionDescription, isScheduledTrigger } from '../automationConstants';


/** Right-side config drawer for the selected workflow node. Reuses the shared
 *  ActionConfigFields + AutomationConditionBuilder so configs match the classic form. */
export default function NodeConfigDrawer({ node, catalog, scope, onChange, onClose, onDelete }) {
  const { t } = useTranslation('automations');
  const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => ({ value: d, label: t(`weekdays.${d}`) }));
  if (!node) return null;
  const cfg = node.config || {};
  const set = (patch) => onChange({ ...cfg, ...patch });

  const scopeOptions = [{ value: '', label: t('drawer.selectModule') }, ...(catalog.scopes || [])];
  const triggerOptions = [{ value: '', label: t('drawer.selectTrigger') }, ...((catalog.triggerEvents || {})[cfg.scope] || [])];
  const actionOptions = [{ value: '', label: t('drawer.selectAction') }, ...filterActionsForScope(catalog.actions, scope)];
  const canDelete = !['trigger', 'end', 'branch', 'split'].includes(node.type);

  return (
    <Modal
      isOpen={!!node}
      onClose={onClose}
      title={t('drawer.configure', { title: t(`drawer.titles.${node.type}`, { defaultValue: t('drawer.step') }) })}
      placement="right"
      footer={(
        <div className="flex items-center justify-between gap-2">
          {canDelete ? (
            <button type="button" onClick={() => onDelete(node.id)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-100">
              {t('drawer.deleteStep')}
            </button>
          ) : <span />}
          <Button variant="secondary" onClick={onClose}>{t('drawer.done')}</Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {node.type === 'trigger' && (
          <>
            <Select label={t('drawer.module')} id="wf-scope" options={scopeOptions} value={cfg.scope || ''} onChange={(e) => set({ scope: e.target.value, trigger_event: '' })} />
            <Select label={t('drawer.triggerEvent')} id="wf-trigger" options={triggerOptions} value={cfg.trigger_event || ''} onChange={(e) => set({ trigger_event: e.target.value })} />
            {isScheduledTrigger(cfg.trigger_event) && (
              <p className="flex items-start gap-1.5 text-xs text-slate-500">
                <svg className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {t('drawer.scheduledNote')}
              </p>
            )}
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs text-slate-500">{t('drawer.enrollConditions')}</p>
              <AutomationConditionBuilder conditions={cfg.enrollment_conditions || []} scope={cfg.scope || ''} fields={(catalog.conditionFields || {})[cfg.scope || '']} onChange={(c) => set({ enrollment_conditions: c })} />
            </div>
          </>
        )}

        {node.type === 'action' && (
          <>
            <Select label={t('drawer.action')} id="wf-action" options={actionOptions} value={cfg.action_type || ''} onChange={(e) => onChange({ action_type: e.target.value })} />
            {cfg.action_type ? (
              <>
                {actionDescription(cfg.action_type) && (
                  <p className="-mt-1 text-xs text-slate-500">{actionDescription(cfg.action_type)}</p>
                )}
                <div className="border-t border-slate-100 pt-3">
                  <ActionConfigFields type={cfg.action_type} config={cfg} onChange={onChange} idPrefix={`node-${node.id}`} scope={scope || ''} />
                </div>
              </>
            ) : null}
          </>
        )}

        {node.type === 'branch' && (
          <AutomationConditionBuilder conditions={cfg.conditions || []} scope={scope || ''} fields={(catalog.conditionFields || {})[scope || '']} onChange={(c) => set({ conditions: c })} />
        )}

        {node.type === 'split' && (
          <div className="space-y-2">
            <Input label={t('drawer.splitLabel')} id="wf-split-ratio" type="number" value={cfg.ratio ?? 50} onChange={(e) => set({ ratio: Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0)) })} />
            <p className="text-xs text-slate-400">{t('drawer.splitNote', { a: cfg.ratio ?? 50, b: 100 - (cfg.ratio ?? 50) })}</p>
          </div>
        )}

        {node.type === 'delay' && (
          <div className="space-y-3">
            <Select label={t('drawer.waitType')} id="wf-delay-mode" value={cfg.mode || 'duration'} onChange={(e) => set({ mode: e.target.value })} options={[
              { value: 'duration', label: t('drawer.waitDuration') },
              { value: 'until_date', label: t('drawer.waitUntilDate') },
              { value: 'until_field', label: t('drawer.waitUntilField') },
              { value: 'weekday_time', label: t('drawer.waitWeekday') },
            ]} />

            {(!cfg.mode || cfg.mode === 'duration') && (
              <div className="grid grid-cols-2 gap-3">
                <Input label={t('drawer.amount')} id="wf-delay-amount" type="number" value={cfg.amount ?? 1} onChange={(e) => set({ amount: parseInt(e.target.value, 10) || 1 })} />
                <Select label={t('drawer.unit')} id="wf-delay-unit" value={cfg.unit || 'days'} onChange={(e) => set({ unit: e.target.value })} options={[
                  { value: 'minutes', label: t('reminderUnits.minutes') },
                  { value: 'hours', label: t('reminderUnits.hours') },
                  { value: 'days', label: t('reminderUnits.days') },
                ]} />
              </div>
            )}

            {cfg.mode === 'until_date' && (
              <Input label={t('drawer.dateTime')} id="wf-delay-date" type="datetime-local" value={cfg.date || ''} onChange={(e) => set({ date: e.target.value })} />
            )}

            {cfg.mode === 'until_field' && (
              <div className="grid grid-cols-2 gap-3">
                <Input label={t('drawer.recordDateField')} id="wf-delay-field" value={cfg.field || ''} onChange={(e) => set({ field: e.target.value })} placeholder={t('drawer.recordDateFieldPlaceholder')} />
                <Input label={t('drawer.offsetDays')} id="wf-delay-offset" type="number" value={cfg.offset_days ?? 0} onChange={(e) => set({ offset_days: parseInt(e.target.value, 10) || 0 })} />
              </div>
            )}

            {cfg.mode === 'weekday_time' && (
              <div className="grid grid-cols-2 gap-3">
                <Select label={t('drawer.weekday')} id="wf-delay-weekday" value={cfg.weekday || 'monday'} onChange={(e) => set({ weekday: e.target.value })} options={WEEKDAYS} />
                <Input label={t('drawer.time')} id="wf-delay-time" type="time" value={cfg.time || '09:00'} onChange={(e) => set({ time: e.target.value })} />
              </div>
            )}

            <p className="text-xs text-slate-400">{t('drawer.delayNote')}</p>
          </div>
        )}

        {node.type === 'end' && <p className="text-sm text-slate-500">{t('drawer.endNote')}</p>}
      </div>
    </Modal>
  );
}
