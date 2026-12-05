import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import inboxService from '../../services/inboxService';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';

const KIND_STYLES = {
  form: 'bg-sky-50 text-sky-700',
  guardian: 'bg-violet-50 text-violet-700',
};
const STATUS_STYLES = {
  new: 'bg-amber-50 text-amber-700',
  read: 'bg-slate-100 text-slate-600',
  replied: 'bg-emerald-50 text-emerald-700',
  archived: 'bg-slate-100 text-slate-400',
  escalated: 'bg-rose-50 text-rose-700',
  open: 'bg-blue-50 text-blue-700',
};

export default function Inbox() {
  const { t } = useTranslation('marketing');
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [assignees, setAssignees] = useState([]);
  const [source, setSource] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // {kind, id}
  const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [formPath, setFormPath] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await inboxService.feed({ source });
      setItems(res.data.items || []);
      setCounts(res.data.counts || {});
    } catch (err) { toast.error(getErrorMessage(err, { action: 'load', entity: 'the inbox' })); }
    finally { setLoading(false); }
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    inboxService.assignees().then((r) => setAssignees(r.data || [])).catch(() => {});
    inboxService.settings().then((r) => setFormPath(r.data?.path || '')).catch(() => {});
  }, []);

  const open = async (item) => {
    setSelected({ kind: item.kind, id: item.id });
    setReply('');
    try {
      const res = item.kind === 'form' ? await inboxService.getFormMessage(item.id) : await inboxService.getGuardian(item.id);
      setDetail(res.data);
      if (item.kind === 'form' && item.status === 'new') load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'load', entity: 'the conversation' })); }
  };

  const assign = async (userId) => {
    if (!selected) return;
    try {
      await inboxService.assign({ kind: selected.kind, id: selected.id, assigned_to: userId ? Number(userId) : null });
      toast.success(t('inbox.assigned'));
      setDetail((d) => (d ? { ...d, assigned_to: userId ? Number(userId) : null } : d));
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the assignment' })); }
  };

  const setFormStatus = async (status) => {
    if (!detail || selected?.kind !== 'form') return;
    try {
      const res = await inboxService.updateFormMessage(detail.id, { status });
      setDetail(res.data);
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the message' })); }
  };

  const sendReply = async () => {
    if (!reply.trim() || !selected) return;
    try {
      setSending(true);
      if (selected.kind === 'form') {
        const res = await inboxService.replyFormMessage(selected.id, reply);
        setDetail(res.data);
      } else {
        await inboxService.replyGuardian(selected.id, reply);
        const res = await inboxService.getGuardian(selected.id);
        setDetail(res.data);
      }
      setReply('');
      toast.success(t('inbox.replySent'));
      load();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'send', entity: 'the reply' })); }
    finally { setSending(false); }
  };

  const copyFormLink = async () => {
    if (!formPath) return;
    await navigator.clipboard.writeText(`${window.location.origin}${formPath}`);
    toast.success(t('inbox.linkCopied'));
  };

  const regenerate = async () => {
    try {
      const res = await inboxService.regenerate();
      setFormPath(res.data.path);
      toast.success(t('inbox.linkRegenerated'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the form link' })); }
  };

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">{t('inbox.title')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{t('inbox.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={copyFormLink} disabled={!formPath}>{t('inbox.copyFormLink')}</Button>
          <Button variant="secondary" onClick={regenerate}>{t('inbox.regenerateLink')}</Button>
        </div>
      </div>

      <div className="flex gap-2">
        {['all', 'form', 'guardian'].map((s) => (
          <button key={s} onClick={() => setSource(s)} className={`rounded-full px-3 py-1.5 text-sm font-medium ${source === s ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            {t(`inbox.source.${s}`)}
            {s === 'form' && counts.form_new > 0 ? ` (${counts.form_new})` : ''}
            {s === 'guardian' && counts.guardian_escalated > 0 ? ` (${counts.guardian_escalated})` : ''}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          {loading && <div className="px-5 py-6 text-sm text-slate-400">{t('inbox.loading')}</div>}
          {!loading && items.length === 0 && <div className="px-5 py-6 text-sm text-slate-400">{t('inbox.empty')}</div>}
          <ul className="divide-y divide-slate-50">
            {items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button onClick={() => open(item)} className={`block w-full px-5 py-3 text-left hover:bg-slate-50 ${selected?.kind === item.kind && selected?.id === item.id ? 'bg-indigo-50/60' : ''}`}>
                  <span className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${KIND_STYLES[item.kind]}`}>{t(`inbox.kind.${item.kind}`)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[item.status] || ''}`}>{t(`inbox.status.${item.status}`, { defaultValue: item.status })}</span>
                    <span className="ml-auto text-xs text-slate-400">{formatDate(item.activity_at)}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm font-medium text-slate-700">{item.title}</span>
                  <span className="block truncate text-xs text-slate-400">{item.sender_name || item.sender_email || ''} — {item.preview}</span>
                  {item.assignee_name && <span className="mt-0.5 block text-xs text-slate-400">{t('inbox.assignedTo')}: {item.assignee_name}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
          {!detail && <p className="text-sm text-slate-400">{t('inbox.pickOne')}</p>}
          {detail && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-800">{detail.sender_name || detail.sender_email}</div>
                  <div className="text-xs text-slate-400">{detail.sender_email} · {formatDate(detail.activity_at)}</div>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-500">
                  {t('inbox.assignTo')}
                  <select className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={detail.assigned_to || ''} onChange={(e) => assign(e.target.value)}>
                    <option value="">{t('inbox.unassigned')}</option>
                    {assignees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </label>
              </div>

              {detail.kind === 'form' && (
                <>
                  {detail.subject && <div className="text-base font-medium text-slate-800">{detail.subject}</div>}
                  <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm text-slate-700">{detail.body}</p>
                  <div className="flex gap-2">
                    {detail.status !== 'archived'
                      ? <Button variant="secondary" onClick={() => setFormStatus('archived')}>{t('inbox.archive')}</Button>
                      : <Button variant="secondary" onClick={() => setFormStatus('read')}>{t('inbox.unarchive')}</Button>}
                  </div>
                </>
              )}

              {detail.kind === 'guardian' && (
                <div className="space-y-2">
                  {(detail.messages || []).map((m) => (
                    <div key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-slate-100 text-slate-700' : m.role === 'agent' ? 'ml-auto bg-emerald-50 text-emerald-900' : 'ml-auto bg-indigo-50 text-indigo-900'}`}>
                      <div className="mb-0.5 text-[11px] font-medium uppercase tracking-wide opacity-60">{t(`inbox.role.${m.role}`, { defaultValue: m.role })}</div>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-4">
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('inbox.replyLabel')}</label>
                <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('inbox.replyPlaceholder')} />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">{t('inbox.replyHint')}</span>
                  <Button onClick={sendReply} disabled={sending || !reply.trim()}>{sending ? t('inbox.sending') : t('inbox.sendReply')}</Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
