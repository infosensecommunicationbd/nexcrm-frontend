import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import LoadingState from '../ui/LoadingState';
import taskActivityService from '../../services/taskActivityService';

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
 * Read-only activity timeline for a record. Currently wired to the task activity
 * endpoint; renders action + description + relative time + user.
 */
export default function RecordActivity({ taskId }) {
  const { t } = useTranslation('records');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchItems = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await taskActivityService.getAll(taskId, { per_page: 100 });
      setItems(listOf(res));
    } catch (e) {
      console.error('Failed to load activity', e);
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-3.5">
        <h3 className="text-sm font-semibold text-slate-900">{t('activity.title')}</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {loading ? t('common:actions.loading') : items.length ? t('activity.events', { count: items.length }) : t('activity.noActivityYet')}
        </p>
      </div>

      <div className="p-4">
        {loading ? (
          <LoadingState message={t('activity.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-xs text-slate-400">{t('activity.noActivityRecorded')}</p>
          </div>
        ) : (
          <ul className="space-y-0">
            {items.map((a, i) => (
              <li key={a.id ?? i} className="relative flex gap-3 pb-4 last:pb-0">
                {/* timeline rail */}
                <div className="flex flex-col items-center">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-500" />
                  {i < items.length - 1 && <span className="mt-1 w-px flex-1 bg-slate-200" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">
                    <span className="font-semibold">{a.user?.name || a.user_name || t('detail.system')}</span>
                    {a.action ? <span className="text-slate-500"> · {a.action.replace(/_/g, ' ')}</span> : null}
                  </p>
                  {a.description && <p className="mt-0.5 text-xs text-slate-600">{a.description}</p>}
                  <p className="mt-0.5 text-[11px] text-slate-400">{relativeTime(a.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
