import { useEffect, useRef, useState } from 'react';
import { executeAction } from '../../services/aiService';
import { useTranslation } from 'react-i18next';

// Tool and field keys whose labels live in the `ai` namespace
// (ai.tools.* / ai.fields.*), resolved with t() at render time.
const TOOL_KEYS = [
  'create_contact', 'create_company', 'create_lead', 'create_deal', 'create_task',
  'create_ticket', 'create_project', 'create_meeting', 'create_announcement',
  'create_event', 'create_follow_up', 'add_project_member', 'create_client',
  'create_department', 'create_designation', 'create_employee',
  'create_leave_request', 'create_holiday', 'create_goal', 'create_invoice',
  'create_vendor_cost', 'create_client_payment',
];

const FIELD_KEYS = [
  'title', 'name', 'first_name', 'last_name', 'email', 'phone', 'position',
  'description', 'notes', 'status', 'priority', 'stage', 'source', 'due_date',
  'start_date', 'end_date', 'date', 'meeting_date', 'publish_date', 'expires_at',
  'start_time', 'end_time', 'location', 'meeting_url', 'audience', 'severity',
  'is_pinned', 'event_type', 'all_day', 'attendees', 'project_id', 'parent_id',
  'assigned_to', 'manager_id', 'company_id', 'company_name', 'contact_id',
  'visibility_scope', 'followable_type', 'followable_id', 'user_id', 'role',
  'employee_id', 'department_id', 'designation_id', 'leave_type', 'duration_type',
  'reason', 'is_recurring', 'scope', 'category', 'type', 'award_name',
  'award_date', 'summary', 'deal_id', 'invoice_id', 'invoice_number',
  'invoice_date', 'amount', 'cost_amount', 'cost_date', 'vendor_name',
  'vendor_po_number', 'payment_date', 'payment_method', 'payment_reference',
];

export default function AiActionConfirm({ tool, args, onResolved, confirmSignal = 0, cancelSignal = 0 }) {
  const { t } = useTranslation('ai');
  const { t: tc } = useTranslation('common');
  const [state, setState] = useState('idle');
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const label = TOOL_KEYS.includes(tool) ? t(`tools.${tool}`) : tool;
  const entries = Object.entries(args || {}).filter(([, v]) => v !== null && v !== '' && v !== undefined);

  const handleConfirm = async () => {
    setState('loading');
    setError(null);
    try {
      const res = await executeAction(tool, args);
      setResult(res);
      setState('done');
      onResolved?.({ ok: true, result: res });
      // Let open pages (Calendar, lists) refetch so the new record shows up
      // without a manual refresh.
      try {
        window.dispatchEvent(new CustomEvent('nexcrm:record-created', {
          detail: { tool, entity: res?.entity, id: res?.id, link: res?.link, source: 'ai' },
        }));
      } catch { /* ignore */ }
    } catch (e) {
      // apiError puts the server body on e.data; fall back to e.message.
      const msg = e?.data?.message || e?.message || t('action.failedToExecute');
      setError(msg);
      setState('error');
      onResolved?.({ ok: false, message: msg });
    }
  };

  const handleCancel = () => {
    setState('cancelled');
    onResolved?.({ ok: false, cancelled: true });
  };

  // The chat panel can confirm/cancel this card when the user types "yes" /
  // "no" instead of clicking - the counters bump once per such message.
  const stateRef = useRef(state);
  stateRef.current = state;
  const seenConfirm = useRef(confirmSignal);
  const seenCancel = useRef(cancelSignal);
  useEffect(() => {
    if (confirmSignal !== seenConfirm.current) {
      seenConfirm.current = confirmSignal;
      if (stateRef.current === 'idle' || stateRef.current === 'error') handleConfirm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmSignal]);
  useEffect(() => {
    if (cancelSignal !== seenCancel.current) {
      seenCancel.current = cancelSignal;
      if (stateRef.current === 'idle' || stateRef.current === 'error') handleCancel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelSignal]);

  if (state === 'done') {
    const link = result?.link;
    const entity = result?.entity;
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        <div className="font-medium">{result?.message || t('action.done')}</div>
        {link && (
          <a
            href={link}
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 underline hover:text-emerald-900"
          >
            {t('action.viewRecord', { entity: entity || t('action.record') })}
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </a>
        )}
      </div>
    );
  }

  if (state === 'cancelled') {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        {t('assistant.actionCancelled')}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-slate-800">
      <div className="mb-2 flex items-center gap-2 font-semibold text-primary-800">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
        </svg>
        {t('action.proposedAction', { label })}
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500">{t('action.noFields')}</p>
      ) : (
        <dl className="mb-3 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-xs">
          {entries.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-medium text-slate-600">{FIELD_KEYS.includes(k) ? t(`fields.${k}`) : k}</dt>
              <dd className="break-words text-slate-800">{String(v)}</dd>
            </div>
          ))}
        </dl>
      )}

      {error && (
        <p className="mb-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">{error}</p>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleConfirm}
          disabled={state === 'loading'}
          className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60"
        >
          {state === 'loading' ? t('action.working') : tc('actions.confirm')}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={state === 'loading'}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          {tc('actions.cancel')}
        </button>
      </div>
    </div>
  );
}
