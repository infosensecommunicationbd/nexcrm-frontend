import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Button, Badge, MultiSelect, Input, Textarea } from '../../components';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import marketingService from '../../services/marketingService';
import contactService from '../../services/contactService';
import { LIFECYCLE_STAGE_OPTIONS, LEAD_STATUS_OPTIONS } from '../../constants/crmOptions';
import { formatDateTime } from '../../utils/formatters';
import { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage } from '../../utils/apiError';
import i18n from '../../i18n';

const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

const contactName = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.full_name || c.email || i18n.t('marketing:emailTab.contactFallback', { id: c.id });
const pct = (v) => (v == null ? '—' : `${Math.round(Number(v) * 100)}%`);

const STATUS_COLOR = { sent: 'green', pending: 'yellow', failed: 'red', skipped: 'gray' };

/**
 * Email-campaign workspace shown on the campaign detail page for `type==='email'`:
 * compose the message, pick an audience of contacts, send now / schedule / test,
 * and see real per-recipient open/click engagement.
 */
export default function CampaignEmailTab({ campaign, onChanged }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [subject, setSubject] = useState(campaign.email_subject || '');
  const [body, setBody] = useState(campaign.email_body || '');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [sending, setSending] = useState(false);

  // Quick audience: everyone matching a lifecycle stage / lead status filter.
  const [audStage, setAudStage] = useState('');
  const [audStatus, setAudStatus] = useState('');
  const [audPreview, setAudPreview] = useState(null);
  const [audSending, setAudSending] = useState(false);

  useEffect(() => {
    if (!audStage && !audStatus) { setAudPreview(null); return undefined; }
    const h = setTimeout(async () => {
      try {
        const res = await marketingService.audiencePreview({ lifecycle_stage: audStage || undefined, lead_status: audStatus || undefined });
        setAudPreview(res.data);
      } catch { setAudPreview(null); }
    }, 300);
    return () => clearTimeout(h);
  }, [audStage, audStatus]);

  const sendToAudience = async () => {
    if (!audPreview || audPreview.count === 0) return;
    const ok = await confirm({
      title: t('emailTab.audienceSendConfirm.title'),
      message: t('emailTab.audienceSendConfirm.message', { count: audPreview.count }),
      confirmLabel: t('emailTab.audienceSendConfirm.confirm'),
    });
    if (!ok) return;
    try {
      setAudSending(true);
      const res = await marketingService.sendAudience(campaign.id, {
        lifecycle_stage: audStage || undefined,
        lead_status: audStatus || undefined,
        scheduled_at: scheduledAt || undefined,
      });
      toast.success(res.message || t('emailTab.audienceQueued', { count: res.data?.queued ?? audPreview.count }));
      loadRecipients();
      if (onChanged) onChanged();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'send', entity: 'the campaign' })); }
    finally { setAudSending(false); }
  };

  const [recips, setRecips] = useState({ summary: null, recipients: [] });

  const loadRecipients = async () => {
    try { const res = await marketingService.campaignRecipients(campaign.id); setRecips(res.data || { summary: null, recipients: [] }); }
    catch { /* ignore — no recipients yet */ }
  };

  useEffect(() => {
    // Page through every contact (the API caps per_page at 100) so orgs with
    // >100 contacts can still pick their whole audience.
    fetchAllPages(contactService.getAll).then((rows) => setContacts(rows.filter((c) => c.email))).catch(() => {});
    loadRecipients();
    /* eslint-disable-next-line */
  }, [campaign.id]);

  const contactOptions = useMemo(
    () => contacts.map((c) => ({ value: String(c.id), label: `${contactName(c)} · ${c.email}` })),
    [contacts],
  );

  const saveDraft = async () => {
    setSaving(true);
    try {
      await marketingService.update(campaign.id, { email_subject: subject, email_body: body });
      toast.success(t('toasts.emailSaved'));
      onChanged?.();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'save', entity: 'the email' })); }
    finally { setSaving(false); }
  };

  const sendTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      await marketingService.update(campaign.id, { email_subject: subject, email_body: body });
      const res = await marketingService.sendTestEmail(campaign.id);
      toast.success(res.message || t('toasts.testSentFallback'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'send', entity: 'the test email' })); }
    finally { setTesting(false); }
  };

  const selectAll = () => setSelected(contactOptions.map((o) => o.value));

  const send = async () => {
    if (!body.trim()) { toast.error(t('emailTab.writeBodyFirst')); return; }
    if (!selected.length) { toast.error(t('emailTab.pickRecipient')); return; }
    const count = selected.length;
    const recipients = t('emailTab.recipients', { count });
    const ok = scheduledAt
      ? await confirm({
          title: t('emailTab.scheduleConfirm.title'),
          message: t('emailTab.scheduleConfirm.message', { recipients, date: formatDateTime(scheduledAt) }),
          confirmLabel: t('emailTab.scheduleConfirm.confirm'),
          variant: 'info',
        })
      : await confirm({
          title: t('emailTab.sendConfirm.title'),
          message: t('emailTab.sendConfirm.message', { recipients }),
          confirmLabel: t('emailTab.sendConfirm.confirm'),
          variant: 'danger',
          requireText: false,
        });
    if (!ok) return;
    setSending(true);
    try {
      await marketingService.update(campaign.id, { email_subject: subject, email_body: body });
      const payload = { contact_ids: selected.map(Number) };
      if (scheduledAt) payload.scheduled_at = scheduledAt;
      const res = await marketingService.sendCampaign(campaign.id, payload);
      toast.success(res.message || t('toasts.queuedFallback'));
      setSelected([]);
      setScheduledAt('');
      await loadRecipients();
      onChanged?.();
    } catch (err) { toast.error(getErrorMessage(err, { action: 'send', entity: 'the campaign' })); }
    finally { setSending(false); }
  };

  const s = recips.summary;

  return (
    <div className="space-y-6">
      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('emailTab.compose')}</h3>
        <div className="space-y-4">
          <Input label={t('emailTab.subject')} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('emailTab.subjectPlaceholder', { tag: '{{first_name}}' })} />
          <div>
            <Textarea label={t('emailTab.body')} rows={8} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('emailTab.bodyPlaceholder', { tag: '{{first_name}}' })} className="font-mono" />
            <p className="mt-1 text-xs text-slate-400">{t('emailTab.mergeTags')} <code>{'{{first_name}}'}</code>, <code>{'{{name}}'}</code>, <code>{'{{email}}'}</code>. {t('emailTab.mergeTagsNote')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={saveDraft} disabled={saving}>{saving ? tc('actions.saving') : tc('actions.save')}</Button>
            <Button variant="secondary" onClick={sendTest} disabled={testing}>{testing ? t('shared.sending') : t('emailTab.sendTest')}</Button>
          </div>
        </div>
      </Card>

      <Card>
        <h3 className="mb-1 text-sm font-semibold text-slate-800">{t('emailTab.audienceTitle')}</h3>
        <p className="mb-3 text-xs text-slate-500">{t('emailTab.audienceNote')}</p>
        <div className="space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className={labelClass}>{t('emailTab.recipients')} <span className="font-normal text-slate-400">{t('emailTab.recipientsSelected', { count: selected.length })}</span></label>
              <button type="button" onClick={selectAll} className="text-xs font-medium text-primary-600 hover:underline">{t('emailTab.selectAll', { count: contactOptions.length })}</button>
            </div>
            <MultiSelect options={contactOptions} value={selected} onChange={setSelected} searchable placeholder={t('emailTab.chooseContacts')} />
          </div>
          <div className="rounded-xl border border-dashed border-slate-300 p-3">
            <p className="text-sm font-medium text-slate-700">{t('emailTab.audienceFilterTitle')}</p>
            <p className="mb-3 mt-0.5 text-xs text-slate-500">{t('emailTab.audienceFilterNote')}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className={labelClass}>{t('emailTab.lifecycleStage')}</span>
                <select className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={audStage} onChange={(e) => setAudStage(e.target.value)}>
                  <option value="">{t('emailTab.anyStage')}</option>
                  {LIFECYCLE_STAGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>{t('emailTab.leadStatus')}</span>
                <select className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={audStatus} onChange={(e) => setAudStatus(e.target.value)}>
                  <option value="">{t('emailTab.anyStatus')}</option>
                  {LEAD_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <div className="flex items-end">
                <Button onClick={sendToAudience} disabled={audSending || !audPreview || audPreview.count === 0 || !audPreview.within_batch} className="w-full">
                  {audSending ? t('shared.sending') : t('emailTab.sendToAudience')}
                </Button>
              </div>
            </div>
            {audPreview && (
              <p className={`mt-2 text-xs ${audPreview.within_batch ? 'text-slate-500' : 'text-amber-700'}`}>
                {audPreview.within_batch
                  ? t('emailTab.audienceCount', { count: audPreview.count })
                  : t('emailTab.audienceTooBig', { count: audPreview.count, limit: audPreview.batch_limit })}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-400">{t('emailTab.batchNote')}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('emailTab.scheduleOptional')} type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            <div className="flex items-end">
              <Button onClick={send} disabled={sending} className="w-full">
                {sending ? t('shared.sending') : scheduledAt ? t('emailTab.scheduleSend') : t('emailTab.sendNow')}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {s && s.total > 0 ? (
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">{t('emailTab.recipientsEngagement')}</h3>
          <div className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {[
              [t('emailTab.total'), s.total], [t('emailTab.sent'), s.sent], [t('emailTab.opened'), s.opened], [t('emailTab.clicked'), s.clicked],
              [t('emailTab.openRate'), pct(s.open_rate)], [t('emailTab.clickRate'), pct(s.click_rate)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 p-3">
                <p className="text-lg font-bold text-slate-900">{value}</p>
                <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
              </div>
            ))}
          </div>
          {s.pending > 0 ? <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">{t('emailTab.pending', { count: s.pending })}</p> : null}
          <div className="overflow-hidden rounded-xl border border-slate-300">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr><th className="px-3 py-2">{t('emailTab.recipientColumn')}</th><th className="px-3 py-2">{t('fields.status')}</th><th className="px-3 py-2">{t('emailTab.sentColumn')}</th><th className="px-3 py-2 text-center">{t('emailTab.openedColumn')}</th><th className="px-3 py-2 text-center">{t('emailTab.clickedColumn')}</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recips.recipients.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2"><p className="font-medium text-slate-700">{r.name || '—'}</p><p className="text-xs text-slate-400">{r.email}</p></td>
                    <td className="px-3 py-2"><Badge color={STATUS_COLOR[r.status] || 'gray'}>{t(`enums.recipientStatus.${r.status}`, { defaultValue: r.status })}</Badge></td>
                    <td className="px-3 py-2 text-slate-500">{r.sent_at ? formatDateTime(r.sent_at) : '—'}</td>
                    <td className="px-3 py-2 text-center">{r.opened_at ? <span className="text-green-600" title={formatDateTime(r.opened_at)}>✓{r.open_count > 1 ? ` ${r.open_count}` : ''}</span> : <span className="text-slate-300">—</span>}</td>
                    <td className="px-3 py-2 text-center">{r.clicked_at ? <span className="text-green-600" title={formatDateTime(r.clicked_at)}>✓{r.click_count > 1 ? ` ${r.click_count}` : ''}</span> : <span className="text-slate-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
