/**
 * AI Knowledge Base — company-maintained free-text that powers the AI assistant.
 *
 * Whatever the company writes here is combined, at chat time, with the
 * organization's company info and the Help Center articles. The assistant uses
 * all three to answer questions about the company, draft emails/summaries in
 * the company's voice, and help users navigate the app.
 *
 * "Generate from website" reads the org's website (set in Company settings) and
 * asks the AI to draft this document. The draft fills the editor for review —
 * it isn't saved until the user clicks Save.
 */
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Card, PageHeader, LoadingState, Textarea } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { ROUTES } from '../../constants/routes';
import { getAiKnowledge, saveAiKnowledge, generateAiKnowledge } from '../../services/aiService';

const MAX_CHARS = 20000;
const COMPANY_SETTINGS_PATH = `${ROUTES.SETTINGS}?tab=company`;

export default function KnowledgeBase() {
  const { t } = useTranslation('support');
  const navigate = useNavigate();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [initial, setInitial] = useState('');
  const [website, setWebsite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [needsWebsite, setNeedsWebsite] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const data = await getAiKnowledge();
        if (!active) return;
        setContent(data?.content || '');
        setInitial(data?.content || '');
        setWebsite(data?.website || null);
        setUpdatedAt(data?.updated_at || null);
      } catch (err) {
        if (active) setError(err?.message || t('knowledgeBase.loadFailed'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const dirty = content !== initial;
  const busy = saving || generating || loading;

  const handleSave = async () => {
    try {
      setSaving(true);
      const data = await saveAiKnowledge(content);
      setInitial(content);
      setUpdatedAt(data?.updated_at || null);
      toast.success(t('knowledgeBase.savedToast'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: t('entities.knowledgeBase') }));
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    // No website on file → don't call the API; prompt the user to add one.
    if (!website) {
      setNeedsWebsite(true);
      return;
    }
    // Don't silently clobber existing notes.
    if (content.trim()) {
      const ok = await confirm({
        title: t('knowledgeBase.generateConfirmTitle'),
        message: t('knowledgeBase.generateConfirmMessage'),
        confirmLabel: t('knowledgeBase.generateConfirmLabel'),
        variant: 'info',
      });
      if (!ok) return;
    }

    try {
      setGenerating(true);
      setNeedsWebsite(false);
      toast.info(t('knowledgeBase.readingToast', { website }));
      const data = await generateAiKnowledge();
      setContent(data?.content || '');
      toast.success(
        data?.pages_read?.length
          ? t('knowledgeBase.draftCreated', { count: data.pages_read.length })
          : t('knowledgeBase.draftCreatedNoPages')
      );
    } catch (err) {
      if (err?.data?.errors?.code === 'no_website') {
        setWebsite(null);
        setNeedsWebsite(true);
      } else {
        toast.error(getErrorMessage(err, { action: 'generate', entity: t('entities.knowledgeBase'), fallback: t('knowledgeBase.generateFailed') }));
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Manages the browser/tab title via the shared primitive (renders no
          visible chrome here since no actions/leftActions are passed). */}
      <PageHeader title={t('knowledgeBase.pageTitle')} />
      <ConfirmDialogEl />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('knowledgeBase.title')}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('knowledgeBase.subtitle')}
          </p>
        </div>
        <Button onClick={handleSave} disabled={busy || !dirty}>
          {saving ? t('common:actions.saving') : t('common:actions.save')}
        </Button>
      </div>

      {/* What the assistant uses */}
      <Card className="!p-4 bg-primary-50/40 border-primary-100">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
            </svg>
          </div>
          <div className="text-sm text-slate-600">
            <p className="font-medium text-slate-800">{t('knowledgeBase.sourcesTitle')}</p>
            <ul className="mt-1.5 space-y-1">
              <li>• <span className="font-medium text-slate-700">{t('knowledgeBase.sourceKnowledgeBase')}</span> — {t('knowledgeBase.sourceKnowledgeBaseDesc')}</li>
              <li>• <span className="font-medium text-slate-700">{t('knowledgeBase.sourceCompanyInfo')}</span> — {t('knowledgeBase.sourceCompanyInfoDesc')}</li>
              <li>• <span className="font-medium text-slate-700">{t('knowledgeBase.sourceHelpCenter')}</span> — {t('knowledgeBase.sourceHelpCenterDesc')}</li>
            </ul>
            <p className="mt-1.5">{t('knowledgeBase.sourcesFooter')}</p>
          </div>
        </div>
      </Card>

      {/* No website on file → guide the user to Company settings. */}
      {needsWebsite && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm text-amber-800">
            {t('knowledgeBase.needsWebsite')}
          </p>
          <Button variant="secondary" size="sm" className="flex-shrink-0" onClick={() => navigate(COMPANY_SETTINGS_PATH)}>
            {t('knowledgeBase.goToCompanySettings')}
          </Button>
        </div>
      )}

      {/* Editor */}
      <Card>
        {loading ? (
          <LoadingState message={t('common:actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
        ) : error ? (
          <div className="py-12 text-center">
            <p className="text-sm text-rose-600">{error}</p>
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="ai-knowledge" className="block text-sm font-medium text-slate-700">
                {t('knowledgeBase.companyKnowledge')}
              </label>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleGenerate}
                disabled={busy}
                title={website ? t('knowledgeBase.generateTitleWithWebsite', { website }) : t('knowledgeBase.generateTitleNoWebsite')}
                className="flex-shrink-0 gap-1.5"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
                </svg>
                {generating ? t('knowledgeBase.generating') : t('knowledgeBase.generateFromWebsite')}
              </Button>
            </div>
            <Textarea
              id="ai-knowledge"
              rows={18}
              value={content}
              maxLength={MAX_CHARS}
              disabled={generating}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t('knowledgeBase.placeholder')}
            />
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
              <span>
                {updatedAt ? t('knowledgeBase.lastSaved', { date: new Date(updatedAt).toLocaleString() }) : t('knowledgeBase.notSavedYet')}
              </span>
              <span>{t('knowledgeBase.charCount', { count: content.length.toLocaleString(), max: MAX_CHARS.toLocaleString() })}</span>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
