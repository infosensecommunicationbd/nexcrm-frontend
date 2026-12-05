import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import inboxService from '../../services/inboxService';
import LoadingState from '../../components/ui/LoadingState';

function Centered({ children }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">{children}</div>;
}

export default function PublicInboxForm() {
  const { t } = useTranslation('marketing');
  const { token } = useParams();
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', subject: '', body: '', website: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await inboxService.getPublicForm(token);
        setOrg(res.data.organization);
      } catch (err) {
        setError(err?.response?.data?.message || t('inbox.publicNotFound'));
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      setSending(true); setSendError(null);
      await inboxService.submitPublicForm(token, form);
      setSent(true);
    } catch (err) {
      setSendError(err?.response?.data?.message || t('inbox.publicError'));
    } finally { setSending(false); }
  };

  if (loading) return <Centered><LoadingState /></Centered>;
  if (error || !org) return <Centered><div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">{error || t('inbox.publicNotFound')}</div></Centered>;

  const inputCls = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none';

  return (
    <Centered>
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-800">{t('inbox.publicTitle', { name: org.name })}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('inbox.publicSubtitle')}</p>

        {sent ? (
          <div className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{t('inbox.publicThanks')}</div>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <label className="block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('inbox.yourName')}</span>
              <input className={inputCls} required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('inbox.yourEmail')}</span>
              <input className={inputCls} type="email" required maxLength={190} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('inbox.subject')}</span>
              <input className={inputCls} maxLength={190} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('inbox.message')}</span>
              <textarea className={inputCls} required rows={6} maxLength={5000} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            </label>
            {/* Honeypot — hidden from humans, bots fill it and are rejected. */}
            <input tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            {sendError && <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{sendError}</div>}
            <button type="submit" disabled={sending} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
              {sending ? t('inbox.sending') : t('inbox.sendMessage')}
            </button>
          </form>
        )}
      </div>
    </Centered>
  );
}
