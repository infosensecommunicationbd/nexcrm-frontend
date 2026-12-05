import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Badge, Button, BackButton, LoadingState, ErrorState, Modal, Input, Select, Textarea } from '../../components';
import { formatCurrency, formatDate, todayInput } from '../../utils/formatters';
import { invoiceService, clientPaymentService } from '../../services/dealLifecycleService';
import SendInvoiceEmailModal from '../../components/finance/SendInvoiceEmailModal';
import Tooltip from '../../components/ui/Tooltip';
import {
  DocumentPaperShell,
  DocumentSellerBlock,
  DocumentTitleBlock,
  DocumentMetaRow,
  DocumentPartyBlock,
  DocumentTable,
  DocumentTotals,
  DocumentNoteBlock,
  DocumentFooter,
  documentPrintStyle,
} from '../../components/finance/DocumentPaper';
import usePagePermissions from '../../hooks/usePagePermissions';
import { useToast } from '../../components/ui/Toast';
import { INVOICE_STATUS_COLORS, PAYMENT_METHOD_COLORS } from '../../constants/financeColors';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

// Statuses that can't take a payment: settled/cancelled, and draft (the backend
// rejects payments on drafts — the invoice must be sent first).
const NO_PAYMENT_STATUSES = ['paid', 'cancelled', 'draft'];

// A rotated corner stamp for terminal/notable statuses — a small premium flourish.
// DOCUMENT LANGUAGE NOTE: the stamp text (like the rest of this printed document
// view) follows the active UI language. The downloaded PDF is generated
// server-side (invoiceService.pdf — backend/dompdf) and is NOT affected by the
// UI language; arguably the customer's language should govern both.
const STAMP_CLS = {
  paid: 'border-emerald-500/60 text-emerald-600',
  overdue: 'border-rose-500/60 text-rose-600',
  cancelled: 'border-slate-400/60 text-slate-400',
};
const STAMP_KEY = { paid: 'document.stampPaid', overdue: 'document.stampOverdue', cancelled: 'document.stampCancelled' };

function buyerAddressLines(company) {
  if (!company) return [];
  const cityLine = [company.city, company.state, company.zip_code].filter(Boolean).join(', ');
  return [company.address, cityLine, company.country].filter(Boolean);
}

export default function InvoiceDocument() {
  const { t } = useTranslation('finance');
  const { dealId, invoiceId } = useParams();
  const navigate = useNavigate();
  const { canCreate, canEdit } = usePagePermissions('finance-invoices');
  const toast = useToast();
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showSend, setShowSend] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Record-a-payment modal (against this invoice).
  const [showPay, setShowPay] = useState(false);
  const [payForm, setPayForm] = useState({ amount: '', payment_date: todayInput(), payment_method: 'bank_transfer', payment_reference: '', notes: '' });
  const [payErrors, setPayErrors] = useState({});
  const [paySaving, setPaySaving] = useState(false);

  const fetchDoc = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await invoiceService.getDocument(dealId, invoiceId);
      setDoc(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('entities.theInvoice') }));
    } finally { setLoading(false); }
  }, [dealId, invoiceId]);

  useEffect(() => { fetchDoc(); }, [fetchDoc]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchDoc} />;
  if (!doc) return null;

  const invoice = doc.invoice || {};
  const seller = doc.seller || {};
  const buyer = doc.buyer || {};
  const status = { color: INVOICE_STATUS_COLORS[invoice.status] || 'gray', label: t(`status.invoice.${invoice.status}`, { defaultValue: invoice.status }) };
  // The stored status only flips to `overdue` on a recompute; `is_overdue` is
  // derived server-side so a past-due `sent` invoice still gets its stamp.
  const stampStatus = STAMP_CLS[invoice.status] ? invoice.status : (invoice.is_overdue ? 'overdue' : undefined);
  const stamp = stampStatus ? { text: t(STAMP_KEY[stampStatus]), cls: STAMP_CLS[stampStatus] } : undefined;
  const methodLabel = (v) => (v ? t(`paymentMethod.${v}`, { defaultValue: v }) : v);
  const methodOptions = Object.keys(PAYMENT_METHOD_COLORS).map((value) => ({ value, label: methodLabel(value) }));

  const items = invoice.items || [];
  // Prefer the invoice's stored totals (they carry any coupon/document discount);
  // fall back to a from-items computation for legacy invoices without them.
  const computedSubtotal = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_price || 0), 0);
  const computedTax = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.unit_price || 0) * (Number(i.tax_rate || 0) / 100), 0);
  const subtotal = invoice.subtotal != null ? Number(invoice.subtotal) : computedSubtotal;
  const discountTotal = Number(invoice.discount_total || 0);
  const taxTotal = invoice.tax_total != null ? Number(invoice.tax_total) : computedTax;
  const total = Number(invoice.amount || 0);
  const paid = Number(invoice.total_paid || 0);
  const balance = Number(invoice.remaining_balance ?? (total - paid));
  const payments = invoice.payments || [];

  const openPay = () => {
    setPayForm({ amount: balance > 0 ? String(balance) : '', payment_date: todayInput(), payment_method: 'bank_transfer', payment_reference: '', notes: '' });
    setPayErrors({});
    setShowPay(true);
  };

  const submitPay = async () => {
    const errs = {};
    const amt = Number(payForm.amount);
    if (!payForm.amount || amt <= 0) errs.amount = t('validation.amountGreaterThanZero');
    else if (amt > balance + 0.001) errs.amount = t('validation.amountExceedsBalance', { amount: formatCurrency(balance) }); // same epsilon as the server guard
    if (!payForm.payment_date) errs.payment_date = t('validation.paymentDateRequired');
    if (Object.keys(errs).length) { setPayErrors(errs); return; }
    setPaySaving(true);
    try {
      const payload = { amount: amt, payment_date: payForm.payment_date, payment_method: payForm.payment_method };
      if (payForm.payment_reference.trim()) payload.payment_reference = payForm.payment_reference.trim();
      if (payForm.notes.trim()) payload.notes = payForm.notes.trim();
      await clientPaymentService.create(invoiceId, payload);
      setShowPay(false);
      toast.success(t('payments.paymentRecorded'));
      fetchDoc();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setPayErrors(Object.keys(fieldErrors).length ? fieldErrors : { amount: getErrorMessage(err, { action: 'create', entity: t('entities.payment') }) });
    } finally { setPaySaving(false); }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const blob = await invoiceService.pdf(dealId, invoiceId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${invoice.invoice_number || `invoice-${invoice.id}`}.pdf`;
      // A detached anchor's click() does not trigger a download in Firefox.
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'download', entity: t('entities.invoicePdf') }));
    } finally { setDownloading(false); }
  };

  const canRecordPayment = canCreate && !NO_PAYMENT_STATUSES.includes(invoice.status);

  // When the invoice has no line items, synthesize a single line from its
  // PRE-discount base (subtotal) so a Discount row still adds up to the total.
  const rows = items.length
    ? items
    : [{ name: invoice.deal?.title || t('fallbacks.professionalServices'), description: '', quantity: 1, unit_price: subtotal || total, tax_rate: 0, line_total: subtotal || total }];

  const buyerLines = buyerAddressLines(buyer.company);

  // Show the Subtotal row whenever anything (discount/tax) separates it from the
  // Total — including amount-only invoices — so the math on the page always adds up.
  // DOCUMENT LANGUAGE NOTE: these totals labels land IN the printed invoice
  // document (window.print view below), so they follow the active UI language.
  // The customer's/recipient's language arguably should govern document
  // language instead — flagged for a product decision, not silently decided.
  // (The downloadable PDF is generated server-side and unaffected.)
  const totalRows = [
    ...(items.length > 0 || discountTotal > 0 || taxTotal > 0 ? [{ label: t('document.subtotal'), value: formatCurrency(subtotal) }] : []),
    ...(discountTotal > 0
      ? [{
          label: invoice.coupon_code ? t('document.discountWithCode', { code: invoice.coupon_code }) : t('document.discount'),
          value: `−${formatCurrency(discountTotal)}`,
          tone: 'danger',
        }]
      : []),
    ...(taxTotal > 0 ? [{ label: t('fields.tax'), value: formatCurrency(taxTotal) }] : []),
    { label: t('fields.total'), value: formatCurrency(total), bold: true },
    ...(paid > 0 ? [{ label: t('document.amountPaid'), value: `−${formatCurrency(paid)}`, tone: 'success' }] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-4xl px-2 py-3 sm:px-3 sm:py-4">
      {/* Toolbar — hidden when printing */}
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
        <Tooltip title={t('document.backToDealTitle')} description={t('document.backToDealDescription')}>
          <span className="inline-flex">
            <BackButton onClick={() => navigate(dealId ? `/deals/${dealId}` : -1)} label={t('fields.deal')} />
          </span>
        </Tooltip>
        <div className="flex flex-wrap items-center gap-1.5">
          {canRecordPayment && (
            <Tooltip title={t('document.recordPaymentTitle')} description={t('document.recordPaymentDescription')}>
              <span className="inline-flex">
                <Button size="sm" onClick={openPay}>
                  <span className="inline-flex items-center gap-1.5">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    {t('actions.recordPayment')}
                  </span>
                </Button>
              </span>
            </Tooltip>
          )}
          <Tooltip title={t('document.downloadPdfTitle')} description={t('document.downloadPdfDescription')}>
            <span className="inline-flex">
              <Button size="sm" variant="secondary" onClick={handleDownloadPdf} disabled={downloading}>
                <span className="inline-flex items-center gap-1.5">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  {downloading ? t('common:actions.loading') : t('actions.downloadPdf')}
                </span>
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={t('document.printTitle')} description={t('document.printDescription')}>
            <span className="inline-flex">
              <Button size="sm" variant="secondary" onClick={() => window.print()}>
                <span className="inline-flex items-center gap-1.5">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-12 0v4h12v-4m-12 0h12" /></svg>
                  {t('actions.print')}
                </span>
              </Button>
            </span>
          </Tooltip>
          {canEdit && (
            <Tooltip title={t('document.sendToCustomerTitle')} description={t('document.sendToCustomerDescription')}>
              <span className="inline-flex">
                <Button size="sm" variant="secondary" onClick={() => setShowSend(true)}>
                  <span className="inline-flex items-center gap-1.5">
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" /></svg>
                    {t('actions.sendToCustomer')}
                  </span>
                </Button>
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      <DocumentPaperShell id="invoice-print" stamp={stamp}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <DocumentSellerBlock seller={seller} />
          <DocumentTitleBlock
            title={t('document.title')}
            number={invoice.invoice_number || `#${invoice.id}`}
            badge={<Badge color={status.color}>{status.label}</Badge>}
            sentLabel={invoice.sent_at ? t('document.sentOn', { date: formatDate(invoice.sent_at) }) : null}
          />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <DocumentPartyBlock
            label={t('document.billTo')}
            primary={
              buyer.company?.id ? (
                <button type="button" className="text-primary-700 hover:underline no-print-link" onClick={() => navigate(`/companies/${buyer.company.id}`)}>
                  {buyer.company.name}
                </button>
              ) : buyer.contact?.id ? (
                <button type="button" className="text-primary-700 hover:underline no-print-link" onClick={() => navigate(`/contacts/${buyer.contact.id}`)}>
                  {buyer.contact.full_name}
                </button>
              ) : (
                buyer.company?.name || buyer.contact?.full_name || '—'
              )
            }
            secondary={
              buyer.company?.name && buyer.contact?.full_name ? (
                buyer.contact?.id ? (
                  <button type="button" className="text-primary-600 hover:underline no-print-link" onClick={() => navigate(`/contacts/${buyer.contact.id}`)}>
                    {buyer.contact.full_name}
                  </button>
                ) : buyer.contact.full_name
              ) : null
            }
            lines={buyerLines}
            email={buyer.contact?.email || buyer.company?.email}
            phone={buyer.contact?.phone || buyer.company?.phone}
          />
          <div className="space-y-1 sm:text-end">
            <DocumentMetaRow label={t('fields.invoiceDate')} value={invoice.invoice_date ? formatDate(invoice.invoice_date) : '—'} />
            <DocumentMetaRow label={t('fields.dueDate')} value={invoice.due_date ? formatDate(invoice.due_date) : '—'} />
            <DocumentMetaRow
              label={t('fields.deal')}
              value={
                (invoice.deal?.id || dealId) ? (
                  <button type="button" className="font-medium text-primary-600 hover:underline no-print-link" onClick={() => navigate(`/deals/${invoice.deal?.id || dealId}`)}>
                    {invoice.deal?.title || t('fallbacks.dealNumber', { id: invoice.deal?.id || dealId })}
                  </button>
                ) : null
              }
            />
            {invoice.project?.id ? (
              <DocumentMetaRow
                label={t('fields.project')}
                value={
                  <button type="button" className="font-medium text-primary-600 hover:underline no-print-link" onClick={() => navigate(`/projects/${invoice.project.id}`)}>
                    {invoice.project.name || t('fallbacks.projectNumber', { id: invoice.project.id })}
                  </button>
                }
              />
            ) : null}
          </div>
        </div>

        <DocumentTable
          headers={[
            { key: 'desc', label: t('fields.description') },
            { key: 'qty', label: t('fields.qty'), align: 'right' },
            { key: 'price', label: t('fields.unitPrice'), align: 'right' },
            { key: 'tax', label: t('fields.tax'), align: 'right' },
            { key: 'amt', label: t('fields.amount'), align: 'right' },
          ]}
        >
          {rows.map((it, i) => (
            <tr key={it.id ?? i} className="border-t border-slate-100">
              <td className="px-3 py-2 text-slate-800">
                <p className="font-medium">{it.name || t('fallbacks.item')}</p>
                {it.description && <p className="mt-0.5 text-[11px] text-slate-400">{it.description}</p>}
              </td>
              <td className="px-3 py-2 text-end tabular-nums text-slate-600">{Number(it.quantity || 0)}</td>
              <td className="px-3 py-2 text-end tabular-nums text-slate-600">{formatCurrency(it.unit_price)}</td>
              <td className="px-3 py-2 text-end tabular-nums text-slate-500">
                {Number(it.tax_rate) ? `${Number(it.tax_rate)}%` : '—'}
              </td>
              <td className="px-3 py-2 text-end font-medium tabular-nums text-slate-800">
                {formatCurrency(it.line_total ?? Number(it.quantity || 0) * Number(it.unit_price || 0))}
              </td>
            </tr>
          ))}
        </DocumentTable>

        <DocumentTotals
          rows={totalRows}
          emphasis={{ label: t('document.balanceDue'), value: formatCurrency(balance) }}
        />

        <DocumentNoteBlock title={t('fields.notes')}>{invoice.notes}</DocumentNoteBlock>

        {payments.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('document.paymentsReceived')}</p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-xs sm:text-sm">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5 text-start font-semibold">{t('fields.date')}</th>
                    <th className="px-3 py-1.5 text-start font-semibold">{t('fields.method')}</th>
                    <th className="px-3 py-1.5 text-start font-semibold">{t('fields.reference')}</th>
                    <th className="px-3 py-1.5 text-end font-semibold">{t('fields.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-3 py-1.5 text-slate-600">{p.payment_date ? formatDate(p.payment_date) : '—'}</td>
                      <td className="px-3 py-1.5 text-slate-600">{methodLabel(p.payment_method) || '—'}</td>
                      <td className="px-3 py-1.5 text-slate-500">{p.payment_reference || '—'}</td>
                      <td className="px-3 py-1.5 text-end font-medium tabular-nums text-emerald-600">{formatCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DocumentFooter>{t('document.thankYou')}</DocumentFooter>
      </DocumentPaperShell>

      <style>{documentPrintStyle('invoice-print')}</style>

      <Modal
        isOpen={showPay}
        onClose={() => setShowPay(false)}
        title={t('actions.recordPayment')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowPay(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitPay} disabled={paySaving}>{paySaving ? t('common:actions.loading') : t('actions.recordPayment')}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">{t('fields.invoice')}</span><span className="font-medium text-slate-800">{invoice.invoice_number || `#${invoice.id}`}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">{t('document.balanceDue')}</span><span className="font-semibold text-slate-900">{formatCurrency(balance)}</span></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label={`${t('fields.amount')} *`} id="pay-amount" type="number" step="0.01" min="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} error={payErrors.amount} placeholder="0.00" />
            <Input label={`${t('fields.paymentDate')} *`} id="pay-date" type="date" value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} error={payErrors.payment_date} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label={t('fields.paymentMethod')} id="pay-method" value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} options={methodOptions} error={payErrors.payment_method} />
            <Input label={t('fields.reference')} id="pay-ref" value={payForm.payment_reference} onChange={(e) => setPayForm({ ...payForm, payment_reference: e.target.value })} error={payErrors.payment_reference} placeholder={t('payments.referencePlaceholder')} />
          </div>
          <Textarea label={t('fields.notes')} id="pay-notes" rows={3} value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} error={payErrors.notes} placeholder={t('payments.notesPlaceholder')} />
        </div>
      </Modal>

      <SendInvoiceEmailModal
        open={showSend}
        onClose={() => setShowSend(false)}
        dealId={dealId}
        invoiceId={invoiceId}
        defaultTo={buyer.contact?.email || buyer.company?.email || ''}
        invoiceNumber={invoice.invoice_number}
        sellerName={seller.name}
        onSent={fetchDoc}
      />
    </div>
  );
}
