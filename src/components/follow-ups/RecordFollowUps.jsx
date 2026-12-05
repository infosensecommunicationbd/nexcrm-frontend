import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import followUpService from '../../services/followUpService';
import FollowUpFormModal from './FollowUpFormModal';
import { useConfirm } from '../ui/ConfirmDialog';
import Tooltip from '../ui/Tooltip';
import { formatDate } from '../../utils/formatters';
import { LoadingState } from '../../components';

/* Parse a date-only YYYY-MM-DD as LOCAL time (avoid the UTC off-by-one). */
function localDate(iso) {
  return iso ? formatDate(String(iso).replace(/-/g, '/')) : '';
}
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const STATUS_TONES = {
  pending: 'bg-amber-50 text-amber-700',
  done: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-500',
};

/**
 * A record's follow-ups: lists every follow-up linked to a Contact/Company/Lead/Deal,
 * with mark-done + delete actions and an "Add follow-up" button. Self-contained —
 * drop it into a detail-page tab.
 */
export default function RecordFollowUps({ recordType, recordId, recordLabel }) {
  const { t } = useTranslation('common');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const fetchItems = useCallback(async () => {
    if (!recordId) return;
    setLoading(true);
    setError('');
    try {
      const res = await followUpService.getAll({
        followable_type: recordType,
        followable_id: recordId,
        per_page: 100,
      });
      setItems(res.data?.items || []);
    } catch (e) {
      setError(e?.data?.message || e?.message || t('followUps.couldNotLoad'));
    } finally {
      setLoading(false);
    }
  }, [recordType, recordId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const act = async (id, fn) => {
    setBusyId(id);
    try { await fn(id); await fetchItems(); }
    catch (e) { setError(e?.data?.message || e?.message || t('followUps.actionFailed')); }
    finally { setBusyId(null); }
  };

  const delFollowUp = async (it) => {
    const ok = await confirm({
      title: t('followUps.deleteTitle'),
      message: t('followUps.deleteMessage', { title: it.title }),
      confirmLabel: t('actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    act(it.id, followUpService.delete);
  };

  const isOverdue = (it) =>
    it.status === 'pending' && it.due_date && new Date(String(it.due_date).replace(/-/g, '/')) < startOfToday();

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t('followUps.title')}</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {t('followUps.reminders', { count: items.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-700"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
          {t('followUps.add')}
        </button>
      </div>

      <div className="p-4">
        {error ? <p className="mb-2 text-xs text-rose-600">{error}</p> : null}
        {loading ? (
          <LoadingState message={t('followUps.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <svg className="mb-2 h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
            <p className="text-xs text-slate-400">{t('followUps.empty')}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => {
              const overdue = isOverdue(it);
              return (
                <li key={it.id} className="flex items-start gap-3 py-3">
                  {it.status === 'pending' ? (
                    <Tooltip title={t('followUps.markDone')}>
                      <button
                        type="button"
                        onClick={() => act(it.id, followUpService.complete)}
                        disabled={busyId === it.id}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 transition-colors hover:border-emerald-500 hover:bg-emerald-50 disabled:opacity-50"
                      />
                    </Tooltip>
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${it.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                      {it.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className={overdue ? 'font-medium text-rose-600' : ''}>
                        {localDate(it.due_date)}{overdue ? ` · ${t('followUps.overdue')}` : ''}
                      </span>
                      {it.assignee ? ` · ${it.assignee}` : ''}
                    </p>
                    {it.notes ? <p className="mt-0.5 truncate text-xs text-slate-400">{it.notes}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_TONES[it.status] || STATUS_TONES.pending}`}>
                      {it.status}
                    </span>
                    <Tooltip title={t('followUps.deleteTitle')}>
                      <button
                        type="button"
                        onClick={() => delFollowUp(it)}
                        disabled={busyId === it.id}
                        className="text-slate-300 transition-colors hover:text-rose-500 disabled:opacity-50"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </Tooltip>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <FollowUpFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        entityType={recordType}
        entityId={recordId}
        entityLabel={recordLabel}
        onCreated={fetchItems}
      />
      <ConfirmDialogEl />
    </div>
  );
}
