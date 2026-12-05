import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { guardianAsk, guardianEscalate, guardianStatus } from '../../services/guardianService';

/**
 * The NexCRM Guardian — a floating help concierge in the authenticated app
 * shell, on every plan (support is never paywalled).
 *
 * The Guardian answers ONLY from real product knowledge served by the API:
 * grounded AI answers when a provider key is configured server-side, and
 * Help Center article matches (guide mode) otherwise. When the knowledge
 * base has no answer it says so and offers a human — it never guesses.
 */
export default function GuardianWidget() {
  const { t, i18n } = useTranslation('guardian');
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [escalated, setEscalated] = useState(false);
  const [messages, setMessages] = useState([]);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    guardianStatus()
      .then((s) => setEnabled(s?.enabled !== false))
      .catch(() => setEnabled(true)); // never hide help because of a status hiccup
  }, []);

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{ role: 'guardian', kind: 'intro' }]);
    }
    if (open) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  if (!enabled) return null;

  const send = async () => {
    const question = input.trim();
    if (!question || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', kind: 'text', content: question }]);
    setBusy(true);
    try {
      const res = await guardianAsk({
        question,
        conversation_id: conversationId,
        locale: i18n.language,
      });
      setConversationId(res.conversation_id);
      setMessages((m) => [...m, { role: 'guardian', kind: 'result', result: res }]);
    } catch {
      setMessages((m) => [...m, { role: 'guardian', kind: 'error' }]);
    } finally {
      setBusy(false);
    }
  };

  const escalate = async () => {
    if (!conversationId || escalating || escalated) return;
    setEscalating(true);
    try {
      await guardianEscalate(conversationId);
      setEscalated(true);
      setMessages((m) => [...m, { role: 'guardian', kind: 'escalated' }]);
    } catch {
      setMessages((m) => [...m, { role: 'guardian', kind: 'escalate-error' }]);
    } finally {
      setEscalating(false);
    }
  };

  const renderResult = (res) => (
    <div className="space-y-2">
      {res.answer ? (
        <p className="whitespace-pre-wrap">{res.answer}</p>
      ) : res.knowledge_matched && res.articles?.length ? (
        <p>{t('guideMatches')}</p>
      ) : !res.knowledge_matched ? (
        <p>{t('noMatch')}</p>
      ) : null}

      {res.plan_facts?.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('planFactsTitle')}</p>
          <ul className="space-y-1.5">
            {res.plan_facts.map((p) => (
              <li key={p.name} className="text-[13px] leading-snug">
                <span className="font-medium text-slate-800">{p.name}</span>{' '}
                <span className="text-slate-600">
                  {p.price === null || p.price === undefined
                    ? ''
                    : p.price <= 0
                      ? `· ${t('free')}`
                      : `· $${Number(p.price).toFixed(2)}${t('perMonth')}`}
                  {p.trial_days > 0 ? ` · ${t('trialDays', { count: p.trial_days })}` : ''}
                </span>
                {p.description ? <span className="block text-slate-500">{p.description}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      {res.articles?.length > 0 && (
        <ul className="space-y-1.5">
          {res.articles.map((a) => (
            <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
              <Link to={a.url || '/help-center'} className="text-[13px] font-medium text-indigo-600 hover:underline">
                {a.title}
              </Link>
              {a.excerpt ? <p className="mt-0.5 line-clamp-2 text-[13px] text-slate-500">{a.excerpt}</p> : null}
              <Link to={a.url || '/help-center'} className="mt-1 inline-block text-xs text-slate-400 hover:text-indigo-600">
                {t('readArticle')} →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const renderMessage = (m, idx) => {
    if (m.role === 'user') {
      return (
        <div key={idx} className="flex justify-end">
          <div className="max-w-[85%] rounded-2xl rounded-ee-sm bg-indigo-600 px-3 py-2 text-sm text-white">{m.content}</div>
        </div>
      );
    }
    let body = null;
    if (m.kind === 'intro') {
      body = (
        <div className="space-y-2">
          <p>{t('intro')}</p>
          <p className="text-[13px] text-slate-500">{t('capabilityNote')}</p>
        </div>
      );
    } else if (m.kind === 'result') {
      body = renderResult(m.result);
    } else if (m.kind === 'escalated') {
      body = <p>{t('escalated')}</p>;
    } else if (m.kind === 'escalate-error') {
      body = <p>{t('escalateError')}</p>;
    } else {
      body = <p>{t('error')}</p>;
    }
    return (
      <div key={idx} className="flex justify-start">
        <div className="max-w-[90%] rounded-2xl rounded-es-sm bg-slate-100 px-3 py-2 text-sm text-slate-800">{body}</div>
      </div>
    );
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('openLabel')}
          title={t('openLabel')}
          className="fixed bottom-5 end-5 z-50 flex h-13 w-13 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          style={{ height: 52, width: 52 }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.6-3 7.7-7 9-4-1.3-7-4.4-7-9V6l7-3z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 12h.01M12 12h.01M14.5 12h.01" />
          </svg>
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 end-5 z-50 flex w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" style={{ height: 'min(600px, 78dvh)' }}>
          <div className="flex items-center justify-between bg-indigo-600 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold leading-tight">{t('title')}</p>
              <p className="text-xs text-indigo-100">{t('capabilityNote')}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full p-1 hover:bg-indigo-500">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {messages.map(renderMessage)}
            {busy && <p className="text-[13px] text-slate-400">{t('thinking')}</p>}
          </div>

          {conversationId && !escalated && (
            <div className="border-t border-slate-100 px-3 pt-2">
              <button
                type="button"
                onClick={escalate}
                disabled={escalating}
                className="text-[13px] font-medium text-indigo-600 hover:underline disabled:opacity-50"
              >
                {t('talkToHuman')}
              </button>
            </div>
          )}

          <div className="flex items-end gap-2 border-t border-slate-200 p-3">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder={t('placeholder')}
              className="max-h-28 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={send}
              disabled={busy || !input.trim()}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {t('send')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
