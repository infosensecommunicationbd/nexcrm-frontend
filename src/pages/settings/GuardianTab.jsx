import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { guardianConversation, guardianConversations } from '../../services/guardianService';

/**
 * Guardian conversations — the admin review list. Shows what the org's
 * users asked the Guardian; the "unanswered" filter is the improvement
 * map (questions the knowledge base couldn't answer). Org admins only see
 * their own organization (enforced server-side by the org scope).
 */
export default function GuardianTab() {
  const { t } = useTranslation('guardian');
  const [filter, setFilter] = useState('all'); // all | unanswered | escalated
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const params = { per_page: 50 };
      if (filter === 'unanswered') params.unanswered = 1;
      if (filter === 'escalated') params.escalated = 1;
      const page = await guardianConversations(params);
      setRows(page?.data ?? []);
    } catch {
      setError(true);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id) => {
    try {
      setSelected(await guardianConversation(id));
    } catch {
      setSelected(null);
    }
  };

  const filterBtn = (key, label) => (
    <button
      key={key}
      type="button"
      onClick={() => setFilter(key)}
      className={`rounded-full px-3 py-1 text-[13px] font-medium ${
        filter === key ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">{t('admin.subtitle')}</p>

      <div className="flex gap-2">
        {filterBtn('all', t('admin.all'))}
        {filterBtn('unanswered', t('admin.unansweredOnly'))}
        {filterBtn('escalated', t('admin.escalatedOnly'))}
      </div>

      {error && <p className="text-sm text-red-600">{t('admin.loadError')}</p>}

      {!loading && !error && rows.length === 0 && <p className="text-sm text-slate-400">{t('admin.empty')}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">{t('admin.user')}</th>
              <th className="px-3 py-2">{t('admin.lastQuestion')}</th>
              <th className="px-3 py-2">{t('admin.date')}</th>
              <th className="px-3 py-2"></th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <span className="font-medium text-slate-800">{c.user?.name ?? '—'}</span>
                  <span className="block text-xs text-slate-400">{c.user?.email}</span>
                </td>
                <td className="max-w-[320px] truncate px-3 py-2 text-slate-600">{c.last_question ?? '—'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">{c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}</td>
                <td className="px-3 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.knowledge_matched ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                    {c.knowledge_matched ? t('admin.answered') : t('admin.unanswered')}
                  </span>
                  {c.escalated && (
                    <span className="ms-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{t('admin.escalated')}</span>
                  )}
                  <span className="ms-1 text-xs text-slate-400">{t('admin.messages', { count: c.messages_count })}</span>
                </td>
                <td className="px-3 py-2 text-end">
                  <button type="button" onClick={() => openDetail(c.id)} className="text-[13px] font-medium text-indigo-600 hover:underline">
                    {t('admin.view')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">
              {selected.user?.name} · {selected.organization?.name}
            </p>
            <button type="button" onClick={() => setSelected(null)} className="text-[13px] font-medium text-slate-500 hover:text-slate-700">
              {t('admin.close')}
            </button>
          </div>
          <div className="space-y-2">
            {selected.messages?.map((m) => (
              <div key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.role === 'user' ? 'bg-indigo-50 text-slate-800' : 'bg-slate-50 text-slate-600'}`}>
                <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">{m.role}</span>
                {m.content || '—'}
                {m.sources?.length > 0 && (
                  <span className="mt-1 block text-xs text-slate-400">{m.sources.map((s) => s.title).join(' · ')}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
