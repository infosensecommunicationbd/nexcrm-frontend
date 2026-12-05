import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import GmailComposeModal from '../../components/gmail/GmailComposeModal';
import { TICKET_PRIORITY_OPTIONS } from '../../constants/crmOptions';
import systemTicketService from '../../services/systemTicketService';
import gmailService from '../../services/gmailService';

function KnowledgeBaseIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

function EmailIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
    </svg>
  );
}

function TicketIcon({ className = 'h-4 w-4' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />
    </svg>
  );
}

function ResourceCard({ icon, title, children }) {
  return (
    <Card className="!p-5">
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
        {icon}
      </div>
      <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
      {children}
    </Card>
  );
}

export default function Support() {
  const { t } = useTranslation('support');
  usePageTitle(t('support.pageTitle'));
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOrgAdmin = user?.role?.slug === 'organization';

  const [form, setForm] = useState({ subject: '', message: '', priority: 'medium' });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedTicket, setSubmittedTicket] = useState(null);

  // When the user has connected their email (Gmail) to NexCRM, the Email card
  // opens the in-app composer; otherwise it falls back to a mailto: link.
  const [emailConnected, setEmailConnected] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);

  useEffect(() => {
    let active = true;
    gmailService.getStatus()
      .then((res) => {
        if (!active) return;
        const status = res?.data?.data ?? res?.data;
        setEmailConnected(!!status?.connected);
      })
      .catch(() => { if (active) setEmailConnected(false); });
    return () => { active = false; };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.message.trim() || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmittedTicket(null);
    try {
      const res = await systemTicketService.create({
        subject: form.subject.trim(),
        description: form.message.trim(),
        priority: form.priority,
      });
      setSubmittedTicket(res?.data || null);
      setForm({ subject: '', message: '', priority: 'medium' });
    } catch (err) {
      setSubmitError(err?.message || t('support.sendFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      {/* Top bar: quick access to existing tickets */}
      {isOrgAdmin && (
        <div className="mb-4 flex justify-end">
          <Button variant="secondary" size="sm" onClick={() => navigate(ROUTES.SUPPORT_TICKETS)}>
            <TicketIcon className="me-1.5 h-4 w-4" />
            {t('support.yourTickets')}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main: open a support ticket */}
        <div className="lg:col-span-2">
      {isOrgAdmin ? (
        <Card className="!p-6">
          <h2 className="text-base font-semibold text-slate-900">{t('support.openTicket')}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {t('support.openTicketSubtitle')}
          </p>

          {submittedTicket ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800">
              <p className="font-medium">{t('support.receivedTitle', { subject: submittedTicket.subject })}</p>
              <p className="mt-0.5 text-emerald-700">{t('support.receivedBody')}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {submittedTicket.id ? (
                  <Link
                    to={ROUTES.SUPPORT_TICKET_DETAILS.replace(':id', submittedTicket.id)}
                    className="text-sm font-medium text-emerald-800 underline hover:text-emerald-900"
                  >
                    {t('support.viewTicket')}
                  </Link>
                ) : null}
                <Link to={ROUTES.SUPPORT_TICKETS} className="text-sm font-medium text-emerald-800 underline hover:text-emerald-900">
                  {t('support.allYourTickets')}
                </Link>
              </div>
            </div>
          ) : null}

          {submitError ? (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {submitError}
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-5 space-y-3">
            <Input
              label={t('support.subject')}
              required
              placeholder={t('support.subjectPlaceholder')}
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            />
            <Select
              label={t('fields.priority')}
              value={form.priority}
              options={TICKET_PRIORITY_OPTIONS.map((o) => ({ ...o, label: t(`priority.${o.value}`) }))}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            />
            <Textarea
              id="support-message"
              label={t('support.message')}
              required
              rows={6}
              placeholder={t('support.messagePlaceholder')}
              value={form.message}
              onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            />
            <Button type="submit" disabled={submitting}>
              {submitting ? t('support.sending') : t('support.sendMessage')}
            </Button>
          </form>
        </Card>
      ) : (
        <Card className="!p-6">
          <h2 className="text-base font-semibold text-slate-900">{t('support.needHelp')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('support.adminOnlyBody')}{' '}
            <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="font-medium text-primary-600 hover:underline">{LABELS.SUPPORT_EMAIL}</a>.
          </p>
        </Card>
      )}

        </div>

        {/* Right rail: self-serve resources */}
        <aside className="space-y-4 lg:col-span-1">
          <ResourceCard icon={<KnowledgeBaseIcon />} title={t('support.knowledgeBaseTitle')}>
            <p className="mt-1 text-xs text-slate-500">{t('support.knowledgeBaseDescription')}</p>
            <Link to={ROUTES.HELP_CENTER} className="mt-3 inline-block text-xs font-medium text-primary-600 hover:underline">{t('support.browseArticles')}</Link>
          </ResourceCard>
          <ResourceCard icon={<EmailIcon />} title={t('support.emailTitle')}>
            <p className="mt-1 text-xs text-slate-500">{t('support.emailDescription')}</p>
            {emailConnected ? (
              <button
                type="button"
                onClick={() => setComposeOpen(true)}
                className="mt-3 inline-block text-xs font-medium text-primary-600 hover:underline"
              >
                {LABELS.SUPPORT_EMAIL}
              </button>
            ) : (
              <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="mt-3 inline-block text-xs font-medium text-primary-600 hover:underline">{LABELS.SUPPORT_EMAIL}</a>
            )}
          </ResourceCard>
        </aside>
      </div>

      <GmailComposeModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        to={LABELS.SUPPORT_EMAIL}
      />
    </div>
  );
}
