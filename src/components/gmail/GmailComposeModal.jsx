import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Spinner } from '../ui/LoadingState';
import api from '../../services/api';
import gmailService from '../../services/gmailService';
import emailTemplatesService from '../../services/emailTemplatesService';
import { composeEmail as aiComposeEmail } from '../../services/aiService';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import ManageSignaturesModal from './ManageSignaturesModal';
import Tooltip from '../ui/Tooltip';
import { usePrompt } from '../ui/PromptDialog';
import { GMAIL_CONNECT_PATH, rememberGmailReturn } from '../../utils/gmailReturn';

const EMPTY_FORM = { to: '', cc: '', bcc: '', subject: '' };

// A template may mark where a signature goes with this literal placeholder. When the
// template loads we swap it for the *current sender's* chosen signature (per-user, so a
// shared template never carries one person's signature) — and never also auto-append,
// so there's exactly one signature. Templates without it keep the auto-append behaviour.
const SIGNATURE_TOKEN = '{{signature}}';

// The signature block markup (carries the data-signature marker the dropdown/None logic
// targets). Inserted raw — never through sanitizeHtml, which would strip data-* attrs.
const signatureBlockHtml = (body) =>
  '<div data-signature="1" style="color:#555;border-top:1px solid #e2e8f0;padding-top:8px;margin-top:8px;">' + body + '</div>';

// Entity types the backend can personalise a template / AI draft against. Any
// other (or missing) type → no personalisation (load raw / draft without context),
// so an unexpected entityType can never 422 the apply / compose endpoints.
const PERSONALIZE_TYPES = ['contact', 'deal', 'lead', 'company', 'ticket'];
const canPersonalize = (type, id) => Boolean(type && id && PERSONALIZE_TYPES.includes(type));

// One-click AI starters — labels/prompts resolve through i18n (gmail.starter*).
const aiStarters = (t) => [
  { id: 'follow-up', label: t('gmail.starterFollowUp'), prompt: t('gmail.starterFollowUpPrompt') },
  { id: 'thanks', label: t('gmail.starterThanks'), prompt: t('gmail.starterThanksPrompt') },
  { id: 'meeting', label: t('gmail.starterMeeting'), prompt: t('gmail.starterMeetingPrompt') },
  { id: 'proposal', label: t('gmail.starterProposal'), prompt: t('gmail.starterProposalPrompt') },
  { id: 'check-in', label: t('gmail.starterCheckIn'), prompt: t('gmail.starterCheckInPrompt') },
  { id: 'intro', label: t('gmail.starterIntro'), prompt: t('gmail.starterIntroPrompt') },
];

/* ── Toolbar button ───────────────────────────────────────────── */
function ToolbarBtn({ title, onClick, children, active }) {
  return (
    <Tooltip title={title}>
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); onClick(); }}
        className={`flex h-7 w-7 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 ${active ? 'bg-slate-200 text-slate-900' : ''}`}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/* ── Bottom writing tools: Templates + Write with AI ─────────────
 * Lives under the editor so the compose flow stays clean. Panels open
 * upward so they stay on-screen in the right-side drawer.
 */
function WritingToolsBar({ entityType, entityId, onPickTemplate, onDraft }) {
  const { t } = useTranslation('portal');
  const [panel, setPanel] = useState(null); // null | 'ai' | 'templates'
  const barRef = useRef(null);

  // Templates state
  const [list, setList] = useState(null);
  const [loadingList, setLoadingList] = useState(false);
  const [q, setQ] = useState('');
  const [applyingId, setApplyingId] = useState(null);
  const [tplErr, setTplErr] = useState('');

  // AI state
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiErr, setAiErr] = useState('');
  const promptRef = useRef(null);

  const personalized = canPersonalize(entityType, entityId);

  // Close when clicking outside the tools strip
  useEffect(() => {
    if (!panel) return undefined;
    const onDown = (e) => {
      if (barRef.current && !barRef.current.contains(e.target)) {
        setPanel(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [panel]);

  const openTemplates = async () => {
    const next = panel === 'templates' ? null : 'templates';
    setPanel(next);
    if (next === 'templates' && list === null) {
      setLoadingList(true);
      setTplErr('');
      try {
        const res = await emailTemplatesService.list();
        setList(res.data || []);
      } catch (e) {
        setTplErr(e.message || t('gmail.templatesLoadFailed'));
        setList([]);
      } finally {
        setLoadingList(false);
      }
    }
  };

  const openAi = () => {
    const next = panel === 'ai' ? null : 'ai';
    setPanel(next);
    setAiErr('');
    if (next === 'ai') {
      requestAnimationFrame(() => promptRef.current?.focus());
    }
  };

  const pickTemplate = async (tpl) => {
    setApplyingId(tpl.id);
    setTplErr('');
    try {
      let subject = tpl.subject;
      let body = tpl.body;
      if (personalized) {
        const res = await emailTemplatesService.apply(tpl.id, {
          entity_type: entityType,
          entity_id: entityId,
        });
        subject = res.data?.subject ?? subject;
        body = res.data?.body ?? body;
      }
      onPickTemplate(subject || '', body || '');
      setPanel(null);
    } catch (e) {
      setTplErr(e.message || t('gmail.templateLoadFailed'));
    } finally {
      setApplyingId(null);
    }
  };

  const runAi = async () => {
    if (!prompt.trim()) {
      setAiErr(t('gmail.aiDescribeFirst'));
      return;
    }
    setBusy(true);
    setAiErr('');
    try {
      const res = await aiComposeEmail({
        prompt: prompt.trim(),
        entity_type: personalized ? entityType : undefined,
        entity_id: personalized ? entityId : undefined,
      });
      onDraft(res?.subject || '', res?.body || '');
      setPanel(null);
      setPrompt('');
    } catch (e) {
      setAiErr(e.message || t('gmail.aiFailed'));
    } finally {
      setBusy(false);
    }
  };

  const filtered = (list || []).filter((t) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [t.name, t.subject, t.category]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(term));
  });

  return (
    <div ref={barRef} className="relative border-t border-slate-100 pt-3">
      {/* Upward panel */}
      {panel === 'ai' && (
        <div className="mb-3 overflow-hidden rounded-xl border border-primary-100 bg-gradient-to-b from-primary-50/80 to-white shadow-sm">
          <div className="flex items-start justify-between gap-2 border-b border-primary-100/80 px-3 py-2.5">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary-800">
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
                </svg>
                {t('gmail.writeWithAi')}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                {personalized ? t('gmail.aiIntroPersonalized') : t('gmail.aiIntro')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-slate-600"
              aria-label={t('gmail.closeAiWriter')}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap gap-1.5">
              {aiStarters(t).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setPrompt(s.prompt);
                    setAiErr('');
                    requestAnimationFrame(() => promptRef.current?.focus());
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    prompt === s.prompt
                      ? 'border-primary-300 bg-primary-100 text-primary-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <textarea
              ref={promptRef}
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  runAi();
                }
              }}
              placeholder={t('gmail.aiPromptPlaceholder')}
              disabled={busy}
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:opacity-60"
            />

            {aiErr ? <p className="text-xs text-red-600">{aiErr}</p> : null}

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-sans text-[10px] text-slate-500">Ctrl</kbd>
                {' + '}
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-sans text-[10px] text-slate-500">Enter</kbd>
                {' '}{t('gmail.ctrlEnterToGenerate')}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPanel(null)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700"
                  disabled={busy}
                >
                  {t('common:actions.cancel')}
                </button>
                <Button size="sm" onClick={runAi} disabled={busy || !prompt.trim()}>
                  {busy ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Spinner className="h-3.5 w-3.5" />
                      {t('gmail.writing')}
                    </span>
                  ) : (
                    t('gmail.generateDraft')
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {panel === 'templates' && (
        <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">{t('gmail.emailTemplates')}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {personalized
                  ? t('gmail.templatesPersonalized')
                  : t('gmail.templatesIntro')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanel(null)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={t('gmail.closeTemplates')}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="p-2.5">
            <div className="relative mb-2">
              <svg className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('gmail.searchTemplates')}
                autoFocus
                className="w-full rounded-lg border border-slate-200 py-1.5 ps-8 pe-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>

            {loadingList ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
                <Spinner className="h-4 w-4" />
                <span>{t('gmail.loadingTemplates')}</span>
              </div>
            ) : tplErr ? (
              <p className="px-2 py-3 text-xs text-red-600">{tplErr}</p>
            ) : filtered.length === 0 ? (
              <div className="px-2 py-6 text-center">
                <p className="text-xs text-slate-500">{t('gmail.noTemplatesFound')}</p>
                <Link
                  to="/sales/email-templates"
                  className="mt-1.5 inline-block text-xs font-medium text-primary-600 hover:text-primary-700"
                >
                  {t('gmail.manageTemplates')}
                </Link>
              </div>
            ) : (
              <ul className="max-h-52 overflow-auto">
                {filtered.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => pickTemplate(t)}
                      disabled={applyingId === t.id}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-primary-50 disabled:opacity-50"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-800">{t.name}</span>
                          {applyingId === t.id ? (
                            <Spinner className="h-3 w-3" />
                          ) : null}
                        </span>
                        {t.subject ? (
                          <span className="mt-0.5 block truncate text-[11px] text-slate-400">{t.subject}</span>
                        ) : null}
                        {t.category ? (
                          <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            {t.category}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Tool buttons — bottom of the compose body */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="me-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {t('gmail.writeFaster')}
        </span>

        <button
          type="button"
          onClick={openAi}
          aria-expanded={panel === 'ai'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
            panel === 'ai'
              ? 'bg-primary-700 text-white'
              : 'bg-primary-600 text-white hover:bg-primary-700'
          }`}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
          </svg>
          {t('gmail.writeWithAi')}
        </button>

        <button
          type="button"
          onClick={openTemplates}
          aria-expanded={panel === 'templates'}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
            panel === 'templates'
              ? 'border-primary-200 bg-primary-50 text-primary-700'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          {t('gmail.templatesButton')}
        </button>

        <p className="hidden text-[11px] text-slate-400 sm:block">
          {t('gmail.fillsHint')}
        </p>
      </div>
    </div>
  );
}

/* ── SVG icons ────────────────────────────────────────────────── */
const Icons = {
  Bold:      () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5S13.83 9.5 13 9.5h-3V6.5zm3.5 9H10V13h3.5c.83 0 1.5.67 1.5 1.5S14.33 15.5 13.5 15.5z"/></svg>,
  Italic:    () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z"/></svg>,
  Underline: () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z"/></svg>,
  Strike:    () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z"/></svg>,
  Ol:        () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z"/></svg>,
  Ul:        () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z"/></svg>,
  Link:      () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 0 0-5.656 0l-4 4a4 4 0 1 0 5.656 5.656l1.102-1.101m-.758-4.899a4 4 0 0 0 5.656 0l4-4a4 4 0 0 0-5.656-5.656l-1.1 1.1" /></svg>,
  Indent:    () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M3 19h18v-2H3v2zm0-6h18v-2H3v2zm3.41-5L3 11.41V8l.41-.41zM3 5v2l3.41 3.41L3 14v2l5.41-5.41z"/></svg>,
  Outdent:   () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M11 17h10v-2H11v2zm-8-5l3.5 3.5v-7L3 12zm5 3h10v-2H8v2zM3 5v2l3.41 3.41L3 14v2l5.41-5.41zM8 9h10V7H8v2z"/></svg>,
};

/* ── Main component ───────────────────────────────────────────── */
export default function GmailComposeModal({
  open, onClose, to = '', subject = '', entityType, entityId,
  attachments = [], sendExtra = {}, onSent, initialBody = '',
}) {
  const { t } = useTranslation('portal');
  const { user } = useAuth();
  const signatures = user?.email_signatures ?? [];
  const defaultSignatureId = user?.default_signature_id ?? null;

  const [gmailStatus, setGmailStatus] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Sending always goes through the user's own Gmail. When it isn't connected (or
  // lacks the send scope) the only way forward is Settings → Integrations, so the
  // panel's one button takes them straight to the Google card — remembering this
  // page so Settings can offer "Continue sending" back here once connected.
  const goConnectGmail = () => {
    rememberGmailReturn({
      url: `${location.pathname}${location.search}`,
      label: subject || 'your email',
    });
    onClose?.();
    navigate(GMAIL_CONNECT_PATH);
  };

  const [form, setForm] = useState({ ...EMPTY_FORM, to, subject });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [selectedSigId, setSelectedSigId] = useState(defaultSignatureId ?? signatures[0]?.id ?? null);
  const [manageOpen, setManageOpen] = useState(false);
  const [manageStartInCreate, setManageStartInCreate] = useState(false);
  const [promptDialog, PromptDialogEl] = usePrompt();
  const editorRef = useRef(null);
  const fetchedRef = useRef(false);
  // True once the user has typed in the body (or loaded a template/AI draft), so
  // an async-arriving initialBody re-seed never clobbers their content.
  const bodyDirtyRef = useRef(false);

  /* Insert / replace / remove the signature block without wiping typed content. */
  const applySignature = useCallback((sigId) => {
    const el = editorRef.current;
    if (!el) return;
    const body = signatures.find((s) => s.id === sigId)?.body;
    const existing = el.querySelector('[data-signature="1"]');

    if (body) {
      if (existing) {
        existing.innerHTML = body;
      } else {
        el.insertAdjacentHTML('beforeend', '<p><br></p><p><br></p>' + signatureBlockHtml(body));
      }
    } else if (existing) {
      // Remove the two spacer <p><br></p> immediately preceding the signature, if present.
      for (let i = 0; i < 2; i += 1) {
        const prev = existing.previousElementSibling;
        if (prev && prev.tagName === 'P' && prev.innerHTML.toLowerCase() === '<br>') {
          prev.remove();
        }
      }
      existing.remove();
    }
  }, [signatures]);

  /* Load a template / AI draft into the composer, keeping the signature block. */
  const loadIntoEditor = useCallback((nextSubject, bodyHtml) => {
    if (nextSubject) setForm((f) => ({ ...f, subject: nextSubject }));
    const el = editorRef.current;
    if (!el) return;
    // Sanitize before innerHTML — template/AI bodies are untrusted HTML.
    const clean = sanitizeHtml(bodyHtml || '');
    if (clean.includes(SIGNATURE_TOKEN)) {
      // The template marks where the signature goes — drop the sender's own signature
      // there (and nowhere else) so it's never the author's and never duplicated.
      const sigBody = signatures.find((s) => s.id === selectedSigId)?.body;
      el.innerHTML = clean.split(SIGNATURE_TOKEN).join(sigBody ? signatureBlockHtml(sigBody) : '');
    } else {
      el.innerHTML = clean;
      applySignature(selectedSigId); // no marker → append the signature after the body (as before)
    }
    bodyDirtyRef.current = true;     // an intentional body — don't let an async re-seed overwrite it
  }, [applySignature, selectedSigId, signatures]);

  // Fetch Gmail status once per open
  useEffect(() => {
    if (!open || fetchedRef.current) return;
    fetchedRef.current = true;
    gmailService.getStatus()
      .then((res) => setGmailStatus(res.data?.data ?? res.data))
      .catch(() => setGmailStatus({ connected: false, configured: false }));
  }, [open]);

  // Seed the editor with an optional auto-drafted body (e.g. the quote/invoice
  // greeting) above the signature. Depends on gmailStatus because the editor only
  // mounts once the Gmail-connection check resolves — so this re-runs then and
  // actually seeds. Re-runs too if initialBody arrives async (invoice), but never
  // once the body is dirty (user typed / loaded a template or AI draft).
  useEffect(() => {
    if (!open || !editorRef.current || bodyDirtyRef.current) return;
    editorRef.current.innerHTML = initialBody ? sanitizeHtml(initialBody) : '';
    applySignature(selectedSigId);
    // Place cursor at the very top so user types above the signature
    const range = document.createRange();
    const sel = window.getSelection();
    range.setStart(editorRef.current.firstChild || editorRef.current, 0);
    range.collapse(true);
    sel?.removeAllRanges();
    sel?.addRange(range);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialBody, gmailStatus]);

  // Sync pre-filled `to` / `subject`
  useEffect(() => {
    setForm((f) => ({ ...f, to: to || f.to }));
  }, [to]);
  useEffect(() => {
    setForm((f) => ({ ...f, subject: subject || f.subject }));
  }, [subject]);

  const previewAttachment = useCallback(async (att) => {
    // Open the tab synchronously (on the click) so popup blockers don't kill it,
    // then point it at the fetched PDF blob once it arrives.
    const win = window.open('', '_blank');
    try {
      const res = await api.get(att.url, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      if (win) win.location = blobUrl; else window.open(blobUrl, '_blank');
    } catch {
      win?.close();
    }
  }, []);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setForm({ ...EMPTY_FORM, to, subject });
      setError('');
      setSuccess(false);
      setShowCcBcc(false);
      setManageOpen(false);
      setSelectedSigId(defaultSignatureId ?? signatures[0]?.id ?? null);
      fetchedRef.current = false;
      bodyDirtyRef.current = false; // next open starts pristine so the draft can seed
      if (editorRef.current) editorRef.current.innerHTML = '';
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, to, subject]);

  // Keep selection valid when the signature list changes (e.g. after managing).
  // If the selected signature was deleted, fall back to default/first/none and re-apply.
  useEffect(() => {
    if (!open) return;
    if (selectedSigId && !signatures.some((s) => s.id === selectedSigId)) {
      const fallback = defaultSignatureId ?? signatures[0]?.id ?? null;
      setSelectedSigId(fallback);
      applySignature(fallback);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signatures.map((s) => s.id).join(','), defaultSignatureId, open]);

  const exec = useCallback((cmd, value = null) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  }, []);

  const insertLink = useCallback(async () => {
    const url = await promptDialog({
      title: t('gmail.insertLink'),
      label: t('gmail.urlLabel'),
      placeholder: 'https://example.com',
      confirmLabel: t('gmail.insert'),
    });
    if (url) exec('createLink', url);
  }, [exec, promptDialog]);

  const handleSend = async () => {
    const message = editorRef.current?.innerHTML?.trim() ?? '';
    if (!form.to.trim()) { setError(t('gmail.toRequired')); return; }
    if (!form.subject.trim()) { setError(t('gmail.subjectRequired')); return; }
    if (!message || message === '<br>') { setError(t('gmail.bodyRequired')); return; }

    setSending(true);
    setError('');
    try {
      await gmailService.send({
        to:          form.to,
        cc:          form.cc  || undefined,
        bcc:         form.bcc || undefined,
        subject:     form.subject,
        message,
        entity_type: entityType || undefined,
        entity_id:   entityId  || undefined,
        ...sendExtra,
      });
      setSuccess(true);
      onSent?.();
      setTimeout(onClose, 1400);
    } catch (err) {
      setError(err.message || t('gmail.sendFailed'));
    } finally {
      setSending(false);
    }
  };

  const isConnected = gmailStatus?.connected;
  const isLoading   = gmailStatus === null;
  // Connected, but the stored Google token is missing the gmail.send scope, so a
  // send would 422. can_send is null for legacy tokens (scope unknown) — only
  // block on an explicit false so we don't gate accounts that may still work.
  const needsReconnect = isConnected && gmailStatus?.can_send === false;
  const canCompose = isConnected && !needsReconnect;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('gmail.title')}
      size="2xl"
      placement="right"
      footer={
        canCompose ? (
          <>
            <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
              {t('common:actions.cancel')}
            </button>
            <Button onClick={handleSend} disabled={sending || success}>
              {success ? t('gmail.sent') : sending ? t('gmail.sending') : t('gmail.sendEmail')}
            </Button>
          </>
        ) : isLoading ? null : (
          // Not connected / needs reconnect: the panel's primary button goes to
          // Settings; the footer only offers the way out.
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
            {t('gmail.notNow')}
          </button>
        )
      }
    >
      {/* Loading */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <Spinner className="h-8 w-8" />
          <p className="text-sm text-slate-400">{t('gmail.checking')}</p>
        </div>
      )}

      {/* Not connected */}
      {!isLoading && !isConnected && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none">
              <path d="M20 18H18V9.98L12 13.68L6 9.98V18H4V6H5.2L12 10.28L18.8 6H20V18Z" fill="#EA4335"/>
              <path d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4ZM20 8L12 12.5L4 8V6L12 10.5L20 6V8Z" fill="#4285F4"/>
            </svg>
          </div>
          <p className="text-base font-semibold text-slate-800">{t('gmail.connectTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {t('gmail.connectBody')}
          </p>
          <Button size="lg" className="mt-5" onClick={goConnectGmail}>
            {t('gmail.connectButton')}
          </Button>
          <p className="mt-3 text-xs text-slate-400">{t('gmail.connectHint')}</p>
        </div>
      )}

      {/* Connected but missing the send scope — needs a one-time reconnect */}
      {!isLoading && needsReconnect && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-amber-500" fill="none" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <p className="text-base font-semibold text-slate-800">{t('gmail.reconnectTitle')}</p>
          <p className="mt-1 text-sm text-slate-600">
            {gmailStatus?.google_email ? t('gmail.reconnectBodyConnected', { email: gmailStatus.google_email }) : t('gmail.reconnectBodyFallback')}
          </p>
          <Button size="lg" className="mt-5" onClick={goConnectGmail}>
            {t('gmail.reconnectButton')}
          </Button>
          <p className="mt-3 text-xs text-slate-400">{t('gmail.reconnectHint')}</p>
        </div>
      )}

      {/* Compose form */}
      {!isLoading && canCompose && (
        <div className="flex flex-col gap-0">

          {/* Header fields card */}
          <div className="rounded-xl border border-slate-200 bg-white">
            {/* FROM — shows the connected Gmail account, not the NexCRM login email */}
            <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2.5">
              <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.from')}</span>
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium text-slate-800">
                  {gmailStatus.google_email || t('gmail.yourGmailAccount')}
                </span>
                <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-600">{t('gmail.gmailBadge')}</span>
              </div>
            </div>

            {/* TO */}
            <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2">
              <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.to')}</span>
              <input
                className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                placeholder="recipient@example.com"
                value={form.to}
                onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))}
              />
              {!showCcBcc && (
                <button type="button" onClick={() => setShowCcBcc(true)} className="shrink-0 text-xs font-medium text-primary-600 hover:text-primary-700">
                  {t('gmail.ccBcc')}
                </button>
              )}
            </div>

            {/* CC / BCC */}
            {showCcBcc && (
              <>
                <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2">
                  <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.cc')}</span>
                  <input
                    className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="cc@example.com"
                    value={form.cc}
                    onChange={(e) => setForm((f) => ({ ...f, cc: e.target.value }))}
                  />
                </div>
                <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2">
                  <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.bcc')}</span>
                  <input
                    className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="bcc@example.com"
                    value={form.bcc}
                    onChange={(e) => setForm((f) => ({ ...f, bcc: e.target.value }))}
                  />
                </div>
              </>
            )}

            {/* SUBJECT */}
            <div className="flex items-center gap-3 px-3 py-2">
              <span className="w-14 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.subject')}</span>
              <input
                className="min-w-0 flex-1 bg-transparent py-0.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                placeholder={t('gmail.subjectPlaceholder')}
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              />
            </div>
          </div>

          {/* RICH TEXT EDITOR */}
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-slate-50/80 px-2 py-1.5">
              <ToolbarBtn title={t('gmail.bold')}      onClick={() => exec('bold')}>      <Icons.Bold /></ToolbarBtn>
              <ToolbarBtn title={t('gmail.italic')}    onClick={() => exec('italic')}>    <Icons.Italic /></ToolbarBtn>
              <ToolbarBtn title={t('gmail.underline')} onClick={() => exec('underline')}> <Icons.Underline /></ToolbarBtn>
              <ToolbarBtn title={t('gmail.strikethrough')}      onClick={() => exec('strikeThrough')}><Icons.Strike /></ToolbarBtn>
              <div className="mx-1.5 h-4 w-px bg-slate-200" />
              <ToolbarBtn title={t('gmail.bulletedList')}      onClick={() => exec('insertUnorderedList')}><Icons.Ul /></ToolbarBtn>
              <ToolbarBtn title={t('gmail.numberedList')}      onClick={() => exec('insertOrderedList')}>  <Icons.Ol /></ToolbarBtn>
              <div className="mx-1.5 h-4 w-px bg-slate-200" />
              <ToolbarBtn title={t('gmail.indent')}             onClick={() => exec('indent')}>    <Icons.Indent /></ToolbarBtn>
              <ToolbarBtn title={t('gmail.outdent')}            onClick={() => exec('outdent')}>   <Icons.Outdent /></ToolbarBtn>
              <div className="mx-1.5 h-4 w-px bg-slate-200" />
              <ToolbarBtn title={t('gmail.insertLink')}        onClick={insertLink}>              <Icons.Link /></ToolbarBtn>
            </div>

            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              onInput={() => { bodyDirtyRef.current = true; }}
              className="min-h-[14rem] w-full px-3 py-2.5 text-sm text-slate-900 focus:outline-none [&:empty]:before:text-slate-400 [&:empty]:before:content-[attr(data-placeholder)]"
              data-placeholder={t('gmail.bodyPlaceholder')}
              style={{ direction: 'ltr' }}
            />
          </div>

          {/* ATTACHMENTS — auto-generated, previewable */}
          {attachments.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.attachment')}</p>
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <button
                    key={att.name}
                    type="button"
                    onClick={() => previewAttachment(att)}
                    className="group inline-flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left shadow-sm transition-colors hover:border-primary-300 hover:bg-primary-50"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-rose-50 text-rose-600">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-[200px] truncate text-xs font-medium text-slate-700">{att.name}</span>
                      <span className="block text-[11px] text-primary-600 group-hover:underline">{t('gmail.clickToPreview')}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SIGNATURE CONTROL ROW */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {signatures.length > 0 ? (
              <>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('gmail.signature')}</span>
                <select
                  value={selectedSigId ?? ''}
                  onChange={(e) => {
                    const v = e.target.value || null;
                    setSelectedSigId(v);
                    applySignature(v);
                  }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                >
                  {signatures.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                  <option value="">{t('gmail.none')}</option>
                </select>
                <button
                  type="button"
                  onClick={() => { setManageStartInCreate(false); setManageOpen(true); }}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  {t('gmail.manage')}
                </button>
              </>
            ) : (
              <>
                <span className="text-xs text-slate-400">{t('gmail.noSignatureYet')}</span>
                <button
                  type="button"
                  onClick={() => { setManageStartInCreate(true); setManageOpen(true); }}
                  className="text-xs font-medium text-primary-600 hover:text-primary-700"
                >
                  {t('gmail.addSignature')}
                </button>
              </>
            )}
          </div>

          {/* Bottom writing tools — AI + Templates */}
          <div className="mt-3">
            <WritingToolsBar
              entityType={entityType}
              entityId={entityId}
              onPickTemplate={loadIntoEditor}
              onDraft={loadIntoEditor}
            />
          </div>

          {/* Error / Success */}
          {error && (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          )}
          {success && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">{t('gmail.sentSuccess')}</p>
          )}
        </div>
      )}

      <ManageSignaturesModal
        open={manageOpen}
        startInCreate={manageStartInCreate}
        onClose={() => { setManageOpen(false); setManageStartInCreate(false); }}
      />
      <PromptDialogEl />
    </Modal>
  );
}
