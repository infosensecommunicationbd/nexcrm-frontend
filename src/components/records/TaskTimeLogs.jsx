import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Checkbox from '../ui/Checkbox';
import LoadingState from '../ui/LoadingState';
import UserAvatar from '../ui/UserAvatar';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import useAuth from '../../hooks/useAuth';
import timeLogService from '../../services/timeLogService';
import { getErrorMessage } from '../../utils/apiError';

const listOf = (res) => (Array.isArray(res?.data) ? res.data : res?.data?.items || []);

function formatHM(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatWhen(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Task-scoped time logging — list + quick "Log time" by duration, delete-own.
 * Mirrors RecordComments/RecordActivity so the Task detail page can log time
 * without leaving the task. Reuses timeLogService (which accepts task_id) and
 * passes the task's project_id so project managers can see teammates' entries.
 */
export default function TaskTimeLogs({ task }) {
  const { t } = useTranslation('records');
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [hours, setHours] = useState('');
  const [description, setDescription] = useState('');
  const [billable, setBillable] = useState(false);
  const [saving, setSaving] = useState(false);

  const taskId = task?.id;
  const projectId = task?.project_id || null;

  const fetchItems = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const params = { task_id: taskId };
      if (projectId) params.project_id = projectId;
      const res = await timeLogService.list(params);
      setItems(listOf(res));
    } catch (e) {
      console.error('Failed to load time logs', e);
    } finally {
      setLoading(false);
    }
  }, [taskId, projectId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const totalSeconds = items.reduce((a, l) => a + (Number(l.duration_seconds) || 0), 0);

  const submit = async () => {
    if (!taskId) { toast.error(t('timeLog.taskUnavailable')); return; }
    const h = parseFloat(hours);
    if (Number.isNaN(h) || h <= 0) { toast.error(t('timeLog.enterHours')); return; }
    setSaving(true);
    try {
      const end = new Date();
      const start = new Date(end.getTime() - h * 3600000);
      await timeLogService.create({
        project_id: projectId,
        task_id: taskId,
        description: description.trim() || null,
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        billable,
      });
      setHours(''); setDescription(''); setBillable(false); setFormOpen(false);
      await fetchItems();
      toast.success(t('timeLog.timeLogged'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'time log' }));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (log) => {
    const ok = await confirm({
      title: t('timeLog.deleteTitle'),
      message: t('timeLog.deleteMessage'),
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    try {
      await timeLogService.remove(log.id);
      await fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'time entry' }));
    }
  };

  const isOwn = (log) => Number(log.user_id) === Number(user?.id);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t('timeLog.title')}</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {loading ? t('common:actions.loading') : `${t('timeLog.loggedSummary', { duration: formatHM(totalSeconds) })} · ${t('timeLog.entries', { count: items.length })}`}
          </p>
        </div>
        {!formOpen && (
          <Button size="sm" onClick={() => setFormOpen(true)}>{t('timeLog.logTime')}</Button>
        )}
      </div>

      {formOpen && (
        <div className="border-b border-slate-100 bg-slate-50/60 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('timeLog.hoursWorked')}
              id="task-log-hours"
              type="number"
              min="0"
              step="0.25"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder={t('timeLog.hoursPlaceholder')}
              autoFocus
            />
            <Input
              label={t('timeLog.descriptionOptional')}
              id="task-log-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('timeLog.descriptionPlaceholder')}
            />
          </div>
          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={billable} onChange={(e) => setBillable(e.target.checked)} aria-label={t('timeLog.billable')} />
            {t('timeLog.billable')}
          </label>
          <p className="mt-2 text-xs text-slate-400">{t('timeLog.hint')}</p>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setFormOpen(false); setHours(''); setDescription(''); setBillable(false); }}>{t('common:actions.cancel')}</Button>
            <Button size="sm" onClick={submit} disabled={saving}>{saving ? t('common:actions.saving') : t('timeLog.logTime')}</Button>
          </div>
        </div>
      )}

      <div className="p-4">
        {loading ? (
          <LoadingState message={t('timeLog.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-xs text-slate-400">{t('timeLog.noTimeLogged')}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((log) => (
              <li key={log.id} className="group flex items-center gap-3 rounded-lg border border-slate-100 px-3 py-2">
                <UserAvatar user={{ name: log.user, avatar_url: log.user_avatar }} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-slate-700">
                    <span className="font-medium text-slate-800">{formatHM(log.duration_seconds)}</span>
                    {log.description ? ` · ${log.description}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {log.user || t('comments.unknown')} · {formatWhen(log.started_at)}
                    {log.billable ? ` · ${t('timeLog.billable')}` : ''}
                  </p>
                </div>
                {isOwn(log) && !log.invoice_id && (
                  <button
                    type="button"
                    onClick={() => remove(log)}
                    className="shrink-0 text-slate-300 opacity-0 transition-opacity hover:text-rose-500 group-hover:opacity-100"
                    aria-label={t('timeLog.deleteTitle')}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialogEl />
    </div>
  );
}
