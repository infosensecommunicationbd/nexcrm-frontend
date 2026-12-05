import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Badge, Button, InlineField, RecordDetailShell, RelatedRecordsCard, EmptyState, LoadingState, ErrorState, PageHeader } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Tooltip from '../../components/ui/Tooltip';
import SubscriptionFormModal from '../../components/products/SubscriptionFormModal';
import subscriptionBillingService from '../../services/subscriptionBillingService';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { updated, duplicated, deleted } from '../../constants/messages';
import { SUBSCRIPTION_STATUS_BADGE_COLOR, SUBSCRIPTION_STATUS_OPTIONS, BILLING_CYCLE_OPTIONS } from '../../constants/crmOptions';
import { INVOICE_STATUS_COLORS } from '../../constants/financeColors';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const num = (v) => (v == null || v === '' ? 0 : Number(v));
const INVOICE_STATUS_KEY = { draft: 'draft', sent: 'sent', overdue: 'overdue', partially_paid: 'partiallyPaid', paid: 'paid', cancelled: 'cancelled' };

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  invoices: 'M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z',
  deal: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2z',
  contact: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  company: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
};

export default function SubscriptionDetail() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const statusLabel = (v) => t(`status.subscriptionStatus.${v}`, { defaultValue: cap(v) });
  const cycleLabel = (v) => t(`status.billingCycle.${v}`, { defaultValue: v });
  const cycleSuffix = (v) => t(`status.billingCycleSuffix.${v}`, { defaultValue: '' });
  const invoiceStatusLabel = (v) => (INVOICE_STATUS_KEY[v] ? t(`status.invoiceStatus.${INVOICE_STATUS_KEY[v]}`) : cap(String(v).replace('_', ' ')));
  // `expired` is set by the billing scheduler — never offered as a manual choice.
  const MANUAL_STATUS_OPTIONS = useMemo(() => SUBSCRIPTION_STATUS_OPTIONS.filter((o) => o.value !== 'expired').map((o) => ({ ...o, label: statusLabel(o.value) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const CYCLE_OPTIONS = useMemo(() => BILLING_CYCLE_OPTIONS.map((o) => ({ ...o, label: cycleLabel(o.value) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [actingInvoiceId, setActingInvoiceId] = useState(null); // 'pdf-{id}' / 'send-{id}' while that request is in flight
  const [confirm, ConfirmDialogEl] = useConfirm();
  // Bumped to remount the Status InlineField after a cancelled confirm, so its
  // internal draft resets to the original value (no error, no toast).
  const [statusFieldRev, setStatusFieldRev] = useState(0);

  const load = async () => {
    try { setLoading(true); setError(null); const res = await subscriptionBillingService.get(id); setSub(res.data); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the subscription' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const act = async (fn, msg) => {
    try { await fn(id); toast.success(msg); load(); } catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the subscription' })); }
  };
  const generate = async () => {
    if (generating) return;
    setGenerating(true);
    try { const res = await subscriptionBillingService.generateInvoice(id); toast.success(res.message || t('subscription.invoiceGenerated', { number: res.data?.invoice_number })); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the invoice' })); }
    finally { setGenerating(false); }
  };
  const downloadInvoice = async (inv) => {
    if (actingInvoiceId) return;
    setActingInvoiceId(`pdf-${inv.id}`);
    try { await subscriptionBillingService.downloadInvoicePdf(id, inv.id, `${inv.invoice_number || `Invoice-${inv.id}`}.pdf`); }
    catch (err) { toast.error(getErrorMessage(err, { fallback: t('quoteDetail.pdfDownloadFailed') })); }
    finally { setActingInvoiceId(null); }
  };
  const resendInvoice = async (inv) => {
    if (actingInvoiceId) return;
    setActingInvoiceId(`send-${inv.id}`);
    try { const res = await subscriptionBillingService.resendInvoice(id, inv.id); toast.success(res.message || t('subscriptionDetail.emailSentToast')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { fallback: t('subscriptionDetail.emailPdfFailed') })); }
    finally { setActingInvoiceId(null); }
  };
  const duplicate = async () => {
    try { const res = await subscriptionBillingService.duplicate(id); toast.success(duplicated('Subscription')); navigate(`/products/subscriptions/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };
  const remove = async () => {
    const ok = await confirm({ title: t('subscription.deleteTitle'), message: t('subscription.deleteMessage', { name: sub.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await subscriptionBillingService.remove(id); toast.success(deleted('Subscription')); navigate('/products/subscriptions'); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the subscription' })); }
  };

  // Shared confirm for any path that changes the subscription's status (header
  // kebab + the inline Status field). Resolves true when no confirm is needed.
  const confirmStatusChange = (next) => {
    const who = sub?.contact?.name || sub?.company?.name || '';
    const target = who
      ? t('subscription.targetFor', { name: sub?.name || t('subscription.thisSubscription'), customer: who })
      : t('subscription.targetNamed', { name: sub?.name || t('subscription.thisSubscription') });
    if (next === 'cancelled') {
      return confirm({
        title: t('subscription.cancelTitle'),
        message: t('subscription.cancelMessage', { target }),
        confirmLabel: t('subscription.cancelConfirm'),
        cancelLabel: t('subscription.cancelLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (next === 'paused') {
      return confirm({
        title: t('subscription.pauseTitle'),
        message: t('subscription.pauseMessage', { target }),
        confirmLabel: t('subscription.pauseConfirm'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (next === 'active') {
      return confirm({
        title: t('subscription.resumeTitle'),
        message: t('subscription.resumeMessage', { target }),
        confirmLabel: t('subscription.resumeConfirm'),
        variant: 'info',
      });
    }
    return Promise.resolve(true);
  };
  const pauseSub = async () => {
    if (!(await confirmStatusChange('paused'))) return;
    act(subscriptionBillingService.pause, t('subscription.pausedToast'));
  };
  const resumeSub = async () => {
    if (!(await confirmStatusChange('active'))) return;
    act(subscriptionBillingService.resume, t('subscription.resumedToast'));
  };
  const cancelSub = async () => {
    if (!(await confirmStatusChange('cancelled'))) return;
    act(subscriptionBillingService.cancel, t('subscription.cancelledToast'));
  };

  // Inline single-field save (mirrors the Contact/Company/Deal detail pages).
  const saveField = async (field, value) => {
    await subscriptionBillingService.update(id, { [field]: value === '' ? null : value });
    await load();
  };
  const saveStatus = async (v) => {
    if (v !== sub?.status) {
      const ok = await confirmStatusChange(v);
      if (!ok) { setStatusFieldRev((n) => n + 1); return; } // field remounts showing the original value; no toast
    }
    await saveField('status', v);
  };

  const invoices = useMemo(() => (Array.isArray(sub?.invoices) ? sub.invoices : []), [sub]);
  const totals = useMemo(() => ({
    invoiced: invoices.reduce((s, i) => s + num(i.amount), 0),
    paid: invoices.reduce((s, i) => s + num(i.total_paid), 0),
  }), [invoices]);

  if (loading) return <div><PageHeader title={t('subscriptionDetail.pageTitle')} /><LoadingState /></div>;
  if (error) return <div><PageHeader title={t('subscriptionDetail.pageTitle')} /><ErrorState message={error} onRetry={load} /></div>;
  if (!sub) return null;

  const currency = sub.currency || 'USD';
  const customerName = sub.contact?.name || sub.company?.name || t('subscriptionDetail.noCustomerLinked');
  const isActive = sub.status === 'active';
  const isPaused = sub.status === 'paused';
  const canCancel = ['active', 'paused'].includes(sub.status);

  const badges = (
    <>
      <Badge color={SUBSCRIPTION_STATUS_BADGE_COLOR[sub.status] || 'gray'}>{statusLabel(sub.status)}</Badge>
      <span className="text-xs font-medium text-slate-500">{cycleLabel(sub.billing_cycle)}</span>
    </>
  );

  const actions = (
    <>
      <Tooltip title={t('subscriptionDetail.editTitle')} description={t('subscriptionDetail.editDescription')}>
        <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{tc('actions.edit')}</Button></span>
      </Tooltip>
      {isActive && (
        <Tooltip title={t('subscriptionDetail.generateTitle')} description={t('subscriptionDetail.generateDescription')}>
          <span className="inline-flex"><Button size="sm" onClick={generate} disabled={generating}>{generating ? t('actions.generating') : t('actions.generateInvoice')}</Button></span>
        </Tooltip>
      )}
    </>
  );

  const menuItems = [
    ...(isActive ? [{ label: t('actions.pause'), onClick: pauseSub }] : []),
    ...(isPaused ? [{ label: t('actions.resume'), onClick: resumeSub }] : []),
    ...(canCancel ? [{ label: t('actions.cancelSubscription'), onClick: cancelSub }] : []),
    { label: t('actions.duplicate'), onClick: duplicate },
    { label: tc('actions.delete'), danger: true, onClick: remove },
  ];

  const tabs = [
    { key: 'overview', label: t('subscriptionDetail.overview'), icon: ICONS.overview },
    { key: 'invoices', label: t('subscriptionDetail.invoicesCount'), icon: ICONS.invoices, count: invoices.length },
  ];

  const subtitle = (
    <span>
      {customerName}
      {sub.next_billing_date ? t('subscriptionDetail.nextBillSubtitle', { date: formatDate(sub.next_billing_date) }) : ''}
    </span>
  );

  const cycleSuffixText = cycleSuffix(sub.billing_cycle);

  const invoiceLink = (inv) => (sub.deal_id ? `/finance/invoices/${sub.deal_id}/${inv.id}` : null);

  return (
    <>
      <RecordDetailShell
        pageTitle={sub.name}
        title={sub.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/products/subscriptions')}
        backLabel={t('subscriptionsPage.title')}
        actions={actions}
        menuItems={menuItems}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'overview' ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
              <Card>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('subscriptionDetail.recurringAmount')}</p>
                    <p className="mt-1 text-3xl font-bold text-slate-900">{formatCurrency(sub.amount, currency)}<span className="text-base font-medium text-slate-400">{cycleSuffixText}</span></p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('subscriptionsPage.mrr')}</p>
                    <p className="mt-1 text-xl font-bold text-slate-700">{formatCurrency(sub.monthly_value, currency)}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 md:grid-cols-4">
                  <InlineField
                    label={t('fields.name')}
                    value={sub.name || ''}
                    type="text"
                    onSave={(v) => saveField('name', v)}
                  />
                  <InlineField
                    key={statusFieldRev}
                    label={t('fields.status')}
                    value={sub.status || ''}
                    options={MANUAL_STATUS_OPTIONS}
                    display={() => <Badge color={SUBSCRIPTION_STATUS_BADGE_COLOR[sub.status] || 'gray'}>{statusLabel(sub.status)}</Badge>}
                    onSave={saveStatus}
                  />
                  <InlineField
                    label={t('fields.cycle')}
                    value={sub.billing_cycle || ''}
                    options={CYCLE_OPTIONS}
                    display={() => <span className="font-medium text-slate-700">{cycleLabel(sub.billing_cycle)}</span>}
                    onSave={(v) => saveField('billing_cycle', v)}
                  />
                  <InlineField
                    label={t('subscriptionDetail.start')}
                    value={sub.start_date ? String(sub.start_date).slice(0, 10) : ''}
                    type="date"
                    display={() => (sub.start_date ? formatDate(sub.start_date) : <span className="text-slate-400">—</span>)}
                    onSave={(v) => saveField('start_date', v)}
                  />
                  <InlineField
                    label={t('fields.nextBill')}
                    value={sub.next_billing_date ? String(sub.next_billing_date).slice(0, 10) : ''}
                    type="date"
                    display={() => (sub.next_billing_date ? formatDate(sub.next_billing_date) : <span className="text-slate-400">—</span>)}
                    onSave={(v) => saveField('next_billing_date', v)}
                  />
                  <InlineField
                    label={t('subscriptionDetail.ends')}
                    value={sub.end_date ? String(sub.end_date).slice(0, 10) : ''}
                    type="date"
                    display={() => (sub.end_date ? formatDate(sub.end_date) : <span className="text-slate-400">—</span>)}
                    onSave={(v) => saveField('end_date', v)}
                  />
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${sub.auto_generate_invoice ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                    {sub.auto_generate_invoice ? t('subscriptionDetail.autoInvoicesOn') : t('subscriptionDetail.manualInvoicing')}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${sub.auto_email_invoice ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                    {sub.auto_email_invoice ? t('subscriptionDetail.autoEmailOn') : t('subscriptionDetail.manualSend')}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${sub.send_reminders ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                    {sub.send_reminders ? t('subscriptionDetail.remindersOn', { days: sub.reminder_days_before }) : t('subscriptionDetail.noReminders')}
                  </span>
                </div>
              </Card>

              <Card>
                <h3 className="text-sm font-semibold text-slate-800">{t('subscriptionDetail.lineItemsEachCycle')}</h3>
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr><th className="px-3 py-2">{t('fields.item')}</th><th className="px-3 py-2 text-end">{t('fields.qty')}</th><th className="px-3 py-2 text-end">{t('fields.price')}</th><th className="px-3 py-2 text-end">{t('fields.tax')}</th><th className="px-3 py-2 text-end">{t('fields.total')}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(sub.items || []).map((it) => (
                        <tr key={it.id}>
                          <td className="px-3 py-2"><p className="font-medium text-slate-700">{it.name}</p>{it.description ? <p className="text-xs text-slate-400">{it.description}</p> : null}</td>
                          <td className="px-3 py-2 text-end text-slate-600">{num(it.quantity)}</td>
                          <td className="px-3 py-2 text-end text-slate-600">{formatCurrency(it.unit_price, currency)}</td>
                          <td className="px-3 py-2 text-end text-slate-500">{num(it.tax_rate) ? `${num(it.tax_rate)}%` : '—'}</td>
                          <td className="px-3 py-2 text-end font-medium text-slate-800">{formatCurrency(it.line_total, currency)}</td>
                        </tr>
                      ))}
                      {(sub.items || []).length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-sm text-slate-400">{t('subscriptionDetail.noLineItems')}</td></tr>}
                    </tbody>
                  </table>
                </div>
                {sub.notes ? <div className="mt-4"><p className="text-xs font-semibold uppercase text-slate-400">{t('fields.notes')}</p><p className="text-sm text-slate-600 whitespace-pre-line">{sub.notes}</p></div> : null}
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <h3 className="text-sm font-semibold text-slate-800">{t('subscriptionDetail.billing')}</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div><p className="text-slate-400">{t('subscriptionDetail.lastInvoiced')}</p><p className="font-medium text-slate-700">{sub.last_invoiced_at ? formatDateTime(sub.last_invoiced_at) : '—'}</p></div>
                  <div><p className="text-slate-400">{t('subscriptionDetail.invoicesCount')}</p><p className="font-medium text-slate-700">{invoices.length}</p></div>
                  <div><p className="text-slate-400">{t('subscriptionDetail.totalInvoiced')}</p><p className="font-medium text-slate-700">{formatCurrency(totals.invoiced, currency)}</p></div>
                  <div><p className="text-slate-400">{t('subscriptionDetail.totalPaid')}</p><p className="font-medium text-green-700">{formatCurrency(totals.paid, currency)}</p></div>
                </div>
                {totals.invoiced - totals.paid > 0 && (
                  <p className="mt-3 rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">{t('subscriptionDetail.outstanding', { amount: formatCurrency(totals.invoiced - totals.paid, currency) })}</p>
                )}
              </Card>

              {sub.deal && (
                <RelatedRecordsCard
                  title={t('fields.deal')} count={1} icon={ICONS.deal}
                  items={[sub.deal]} onItemClick={() => navigate(`/deals/${sub.deal.id}`)}
                  renderItem={(d) => <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>}
                />
              )}
              {sub.contact && (
                <RelatedRecordsCard
                  title={t('fields.contact')} count={1} icon={ICONS.contact}
                  items={[sub.contact]} onItemClick={() => navigate(`/contacts/${sub.contact.id}`)}
                  renderItem={(c) => <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>}
                />
              )}
              {sub.company && (
                <RelatedRecordsCard
                  title={t('fields.company')} count={1} icon={ICONS.company}
                  items={[sub.company]} onItemClick={() => navigate(`/companies/${sub.company.id}`)}
                  renderItem={(c) => <p className="truncate text-sm font-semibold text-slate-800">{c.name}</p>}
                />
              )}
            </div>
          </div>
        ) : (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">{t('subscriptionDetail.generatedInvoices')}</h3>
              {isActive && (
                <Tooltip title={t('subscriptionDetail.generateTitle')} description={t('subscriptionDetail.generateDescription')}>
                  <span className="inline-flex"><Button size="sm" onClick={generate} disabled={generating}>{generating ? t('actions.generating') : t('actions.generateInvoiceNow')}</Button></span>
                </Tooltip>
              )}
            </div>
            {invoices.length === 0 ? (
              <EmptyState title={t('subscriptionDetail.noInvoicesTitle')} description={t('subscriptionDetail.noInvoicesDescription')} />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2">{t('fields.invoice')}</th><th className="px-3 py-2">{t('fields.date')}</th><th className="px-3 py-2">{t('fields.due')}</th>
                      <th className="px-3 py-2 text-end">{t('fields.amount')}</th><th className="px-3 py-2 text-end">{t('fields.paid')}</th><th className="px-3 py-2 text-end">{t('fields.balance')}</th>
                      <th className="px-3 py-2">{t('fields.status')}</th><th className="px-3 py-2">{t('fields.emailed')}</th><th className="px-3 py-2 text-end">{t('fields.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((inv) => {
                      const link = invoiceLink(inv);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-medium">
                            {link ? <button type="button" onClick={() => navigate(link)} className="text-primary-600 hover:underline">{inv.invoice_number}</button>
                              : <span className="text-slate-700">{inv.invoice_number}</span>}
                          </td>
                          <td className="px-3 py-2 text-slate-500">{inv.invoice_date ? formatDate(inv.invoice_date) : '—'}</td>
                          <td className="px-3 py-2 text-slate-500">{inv.due_date ? formatDate(inv.due_date) : '—'}</td>
                          <td className="px-3 py-2 text-end text-slate-700">{formatCurrency(inv.amount, currency)}</td>
                          <td className="px-3 py-2 text-end text-slate-600">{formatCurrency(inv.total_paid, currency)}</td>
                          <td className="px-3 py-2 text-end text-slate-600">{formatCurrency(inv.remaining_balance, currency)}</td>
                          <td className="px-3 py-2"><Badge color={INVOICE_STATUS_COLORS[inv.status] || 'gray'}>{invoiceStatusLabel(inv.status)}</Badge></td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {inv.sent_at
                              ? <span className="text-xs font-medium text-green-700" title={formatDateTime(inv.sent_at)}>✓ {formatDate(inv.sent_at)}</span>
                              : <span className="text-xs text-slate-400">{t('subscriptionDetail.notSent')}</span>}
                          </td>
                          <td className="px-3 py-2 text-end whitespace-nowrap">
                            <Tooltip title={t('subscriptionDetail.downloadPdfTitle')} description={t('subscriptionDetail.downloadPdfDescription')}>
                              <button type="button" onClick={() => downloadInvoice(inv)} disabled={actingInvoiceId != null} className="text-xs font-medium text-primary-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50">PDF</button>
                            </Tooltip>
                            <Tooltip title={inv.sent_at ? t('subscriptionDetail.resendTitle') : t('subscriptionDetail.emailInvoiceTitle')} description={t('subscriptionDetail.emailInvoiceDescription')}>
                              <button type="button" onClick={() => resendInvoice(inv)} disabled={actingInvoiceId != null} className="ms-3 text-xs font-medium text-primary-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50">
                                {actingInvoiceId === `send-${inv.id}` ? t('subscriptionDetail.sending') : inv.sent_at ? t('subscriptionDetail.resend') : t('subscriptionDetail.emailAction')}
                              </button>
                            </Tooltip>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </RecordDetailShell>

      {editing && (
        <SubscriptionFormModal
          subscription={sub}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); toast.success(updated('Subscription')); load(); }}
        />
      )}

      <ConfirmDialogEl />
    </>
  );
}
