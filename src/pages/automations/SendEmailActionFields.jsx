import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, Select, Spinner } from '../../components';
import RichTextEditor from '../../components/ui/RichTextEditor';
import ManageSignaturesModal from '../../components/gmail/ManageSignaturesModal';
import useAuth from '../../hooks/useAuth';
import emailTemplatesService from '../../services/emailTemplatesService';
import { composeEmail as aiComposeEmail } from '../../services/aiService';
import { EMAIL_RECIPIENTS, TEMPLATE_VARIABLES } from './automationConstants';


// A template may mark where the signature goes with this literal placeholder. We resolve
// it to the chosen signature at edit time so the stored body never carries the literal
// token (the engine would render an unknown {{token}} to empty anyway) or a duplicate.
const SIGNATURE_TOKEN = '{{signature}}';

/**
 * Insert / replace / remove the signature block in an HTML body string. DOM-based so
 * tags nested inside the signature can't corrupt the block boundary (a naive regex would).
 * Honors a {{signature}} placeholder: when present the signature is placed there (and the
 * token consumed); otherwise it's appended at the end. Either way there's exactly one.
 */
function applySignatureHtml(html, sigBody) {
  const holder = document.createElement('div');
  holder.innerHTML = html || '';
  // Drop any previously-inserted block first so re-applying never stacks signatures.
  holder.querySelectorAll('[data-signature="1"]').forEach((n) => n.remove());

  const block = sigBody
    ? '<div data-signature="1" style="color:#555;border-top:1px solid #e2e8f0;padding-top:8px;margin-top:8px;">' + sigBody + '</div>'
    : '';

  if (holder.innerHTML.includes(SIGNATURE_TOKEN)) {
    holder.innerHTML = holder.innerHTML.split(SIGNATURE_TOKEN).join(block);
  } else if (block) {
    holder.insertAdjacentHTML('beforeend', '<br><br>' + block);
  }
  return holder.innerHTML;
}

/* ── Email-template picker — fills subject + body, keeping {{tokens}} for runtime ── */
function TemplatePicker({ onPick }) {
  const { t } = useTranslation('automations');
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && list === null) {
      setLoading(true); setErr('');
      try { const res = await emailTemplatesService.list(); setList(res.data || []); }
      catch (e) { setErr(e.message || t('fields.failedTemplates')); setList([]); }
      finally { setLoading(false); }
    }
  };

  const filtered = (list || []).filter((t) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [t.name, t.subject, t.category].filter(Boolean).some((v) => String(v).toLowerCase().includes(term));
  });

  return (
    <div className="relative">
      <button type="button" onClick={toggle} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
        {t('fields.templates')}
      </button>
      {open && (
        <div className="absolute start-0 z-20 mt-1 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('fields.searchTemplates')} autoFocus className="mb-2 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-primary-400 focus:outline-none" />
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-400"><Spinner className="h-4 w-4" /><span>{t('fields.loading')}</span></div>
          ) : err ? (
            <p className="px-2 py-2 text-xs text-red-600">{err}</p>
          ) : filtered.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-slate-400">{t('fields.noTemplatesFound')}</p>
          ) : (
            <ul className="max-h-64 overflow-auto">
              {filtered.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => { onPick(t.subject || '', t.body || ''); setOpen(false); }} className="w-full rounded-lg px-2.5 py-2 text-start transition-colors hover:bg-slate-50">
                    <span className="block truncate text-sm font-medium text-slate-800">{t.name}</span>
                    {t.subject ? <span className="block truncate text-xs text-slate-400">{t.subject}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* ── "Write with AI" — drafts subject + body from a short description ── */
function AiComposer({ onDraft }) {
  const { t } = useTranslation('automations');
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const run = async () => {
    if (!prompt.trim()) { setErr(t('fields.aiEmptyError')); return; }
    setBusy(true); setErr('');
    try {
      const res = await aiComposeEmail({ prompt: prompt.trim() });
      onDraft(res?.subject || '', res?.body || '');
      setOpen(false); setPrompt('');
    } catch (e) {
      setErr(e.message || t('fields.aiFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-100">
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" /></svg>
        {t('fields.writeWithAi')}
      </button>
      {open && (
        <div className="absolute start-0 z-20 mt-1 w-80 rounded-xl border border-primary-100 bg-white p-3 shadow-lg">
          <p className="mb-1.5 text-xs font-semibold text-slate-700">{t('fields.aiDescribe')}</p>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('fields.aiPlaceholder')}
            autoFocus
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {err ? <p className="mt-1 text-xs text-red-600">{err}</p> : null}
          <div className="mt-2 flex items-center justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="text-xs font-medium text-slate-500 hover:text-slate-700">{t('common:actions.cancel')}</button>
            <button type="button" onClick={run} disabled={busy} className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60">{busy ? t('fields.writing') : t('fields.writeEmail')}</button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">{t('fields.aiNote')}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Config fields for the automation `send_email` action — recipient + CC/BCC/Reply-To +
 * subject, a rich-text body with merge tokens, and the same Email Template picker,
 * Write-with-AI helper and Signature controls used by the Gmail composer. Bodies are
 * sent as HTML by the automation engine (sanitized server-side).
 */
export default function SendEmailActionFields({ config = {}, onChange, idPrefix = 'act' }) {
  const { t } = useTranslation('automations');
  const recipientOptions = [{ value: '', label: t('fields.selectRecipient') }, ...EMAIL_RECIPIENTS];
  const id = (k) => `${idPrefix}-${k}`;
  const set = (key, value) => onChange({ ...config, [key]: value });
  const patch = (obj) => onChange({ ...config, ...obj });

  const { user } = useAuth();
  const signatures = user?.email_signatures ?? [];
  const [sigId, setSigId] = useState('');
  const [manageOpen, setManageOpen] = useState(false);

  const sigBodyOf = (sid) => signatures.find((s) => String(s.id) === String(sid))?.body || '';

  const chooseSignature = (sid) => {
    setSigId(sid);
    set('body', applySignatureHtml(config.body || '', sigBodyOf(sid)));
  };

  // Template / AI draft: replace the body, re-append the selected signature, and set the subject — all in one patch.
  const applyDraft = (subject, bodyHtml) => {
    const withSig = applySignatureHtml(bodyHtml || '', sigBodyOf(sigId));
    patch({ ...(subject ? { subject } : {}), body: withSig });
  };

  const signatureOptions = [
    { value: '', label: signatures.length ? t('fields.noSignature') : t('fields.noSignaturesYet') },
    ...signatures.map((s) => ({ value: String(s.id), label: s.name })),
  ];

  return (
    <div className="space-y-3">
      <Select label={t('fields.recipient')} id={id('to')} value={config.to || ''} onChange={(e) => set('to', e.target.value)} options={recipientOptions} />
      {config.to === 'specific_email' && (
        <Input label={t('fields.emailAddress')} id={id('email')} type="email" value={config.email_address || ''} onChange={(e) => set('email_address', e.target.value)} placeholder="user@example.com" />
      )}
      <Input label={t('fields.cc')} id={id('cc')} value={config.cc || ''} onChange={(e) => set('cc', e.target.value)} placeholder={t('fields.optionalPlaceholder')} />
      <Input label={t('fields.bcc')} id={id('bcc')} value={config.bcc || ''} onChange={(e) => set('bcc', e.target.value)} placeholder={t('fields.optionalPlaceholder')} />
      <Input label={t('fields.replyTo')} id={id('reply_to')} type="email" value={config.reply_to || ''} onChange={(e) => set('reply_to', e.target.value)} placeholder={t('fields.replyToPlaceholder')} />
      <Input label={t('fields.subject')} id={id('subject')} value={config.subject || ''} onChange={(e) => set('subject', e.target.value)} placeholder={t('fields.subjectPlaceholder')} />

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-900">{t('fields.emailBody')}</span>
          <div className="flex items-center gap-2">
            <TemplatePicker onPick={applyDraft} />
            <AiComposer onDraft={applyDraft} />
          </div>
        </div>
        <RichTextEditor
          value={config.body || ''}
          onChange={(html) => set('body', html)}
          tokens={TEMPLATE_VARIABLES}
          placeholder={t('fields.bodyPlaceholder')}
        />
      </div>

      {/* Signature */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          label={t('fields.signature')}
          id={id('signature')}
          className="w-56"
          value={sigId}
          onChange={(e) => chooseSignature(e.target.value)}
          options={signatureOptions}
          disabled={signatures.length === 0}
        />
        <button type="button" onClick={() => setManageOpen(true)} className="mt-6 text-xs font-medium text-primary-600 hover:text-primary-700">
          {signatures.length ? t('fields.manageSignatures') : t('fields.addSignature')}
        </button>
      </div>

      <ManageSignaturesModal open={manageOpen} onClose={() => setManageOpen(false)} startInCreate={signatures.length === 0} />
    </div>
  );
}
