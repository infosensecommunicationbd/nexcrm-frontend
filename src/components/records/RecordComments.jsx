import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import Button from '../ui/Button';
import LoadingState from '../ui/LoadingState';
import UserAvatar from '../ui/UserAvatar';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import useAuth from '../../hooks/useAuth';
import taskCommentService from '../../services/taskCommentService';
import { getErrorMessage } from '../../utils/apiError';

const listOf = (res) => (Array.isArray(res?.data) ? res.data : res?.data?.items || []);

function relativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return i18n.t('records:company.justNow');
  if (diff < 3600) return i18n.t('records:company.minutesAgo', { count: Math.floor(diff / 60) });
  if (diff < 86400) return i18n.t('records:company.hoursAgo', { count: Math.floor(diff / 3600) });
  if (diff < 604800) return i18n.t('records:company.daysAgo', { count: Math.floor(diff / 86400) });
  return date.toLocaleDateString(i18n.language === 'zh' ? 'zh-CN' : (i18n.language || 'en-US'), { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Generic comment thread for a record: list + composer + delete-own. Currently
 * wired to the task comment endpoints; drop into a detail-page tab.
 */
export default function RecordComments({ taskId }) {
  const { t } = useTranslation('records');
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchItems = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await taskCommentService.getAll(taskId, { per_page: 100 });
      setItems(listOf(res));
    } catch (e) {
      console.error('Failed to load comments', e);
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const submit = async () => {
    const text = body.trim();
    if (!text) return;
    setSaving(true);
    try {
      await taskCommentService.create(taskId, { body: text });
      setBody('');
      await fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'comment' }));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c) => {
    const ok = await confirm({
      title: t('comments.deleteTitle'),
      message: t('comments.deleteMessage'),
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    try {
      await taskCommentService.delete(taskId, c.id);
      await fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'comment' }));
    }
  };

  const isOwn = (c) => Number(c.created_by ?? c.user_id ?? c.author?.id) === Number(user?.id);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-3.5">
        <h3 className="text-sm font-semibold text-slate-900">{t('comments.title')}</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {loading ? t('common:actions.loading') : items.length ? t('comments.count', { count: items.length }) : t('comments.noCommentsYet')}
        </p>
      </div>

      <div className="p-4">
        {/* Composer */}
        <div className="mb-4 flex items-start gap-2.5">
          <UserAvatar user={user} size={28} />
          <div className="min-w-0 flex-1">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') submit(); }}
              rows={2}
              placeholder={t('comments.addPlaceholder')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" onClick={submit} disabled={saving || !body.trim()}>{saving ? t('comments.posting') : t('comments.post')}</Button>
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingState message={t('comments.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-xs text-slate-400">{t('comments.noCommentsBody')}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((c) => (
              <li key={c.id} className="group flex items-start gap-2.5">
                <UserAvatar user={c.author || { name: c.author_name }} size={28} />
                <div className="min-w-0 flex-1 rounded-lg bg-slate-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800">
                      {c.author?.name || c.author_name || t('comments.unknown')}
                      <span className="ms-2 font-normal text-slate-400">{relativeTime(c.created_at)}</span>
                    </p>
                    {isOwn(c) && (
                      <button
                        type="button"
                        onClick={() => remove(c)}
                        className="shrink-0 text-slate-300 opacity-0 transition-opacity hover:text-rose-500 group-hover:opacity-100"
                        aria-label={t('comments.deleteTitle')}
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-700">{c.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialogEl />
    </div>
  );
}
