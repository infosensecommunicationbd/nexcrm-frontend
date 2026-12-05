import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import billingService from '../../services/billingService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { StatusBadge } from './BillingOverview';

const PRINT_CSS = `
@media print {
  body * { visibility: hidden; }
  #billing-invoice-print, #billing-invoice-print * { visibility: visible; }
  #billing-invoice-print { position: absolute; inset: 0; width: 100%; }
}
`;

export function InvoicePaper({ invoice, t }) {
  const status = invoice.effective_status || invoice.status;
  return (
    <div id="billing-invoice-print" className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">{t('hub.invoice')}</div>
          <div className="mt-1 text-2xl font-semibold text-slate-800">{invoice.invoice_number}</div>
          {invoice.organization?.name && <div className="mt-1 text-sm text-slate-500">{invoice.organization.name}</div>}
        </div>
        <StatusBadge status={status} t={t} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 text-sm">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.billedTo')}</div>
          <div className="mt-1 font-medium text-slate-700">{invoice.company?.name || invoice.contact?.name || '—'}</div>
          {invoice.contact?.email && <div className="text-slate-500">{invoice.contact.email}</div>}
          {invoice.deal?.title && <div className="text-slate-500">{invoice.deal.title}</div>}
        </div>
        <div className="text-right">
          <div className="text-slate-500">{t('hub.invoiceDate')}: <span className="text-slate-700">{formatDate(invoice.invoice_date)}</span></div>
          <div className="text-slate-500">{t('hub.colDue')}: <span className="text-slate-700">{formatDate(invoice.due_date)}</span></div>
          {invoice.quote?.quote_number && <div className="text-slate-500">{t('hub.fromQuote')}: <span className="text-slate-700">{invoice.quote.quote_number}</span></div>}
        </div>
      </div>

      <table className="mt-6 w-full text-sm">
        <thead>
          <tr className="border-y border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
            <th className="py-2 font-medium">{t('hub.itemName')}</th>
            <th className="py-2 text-right font-medium">{t('hub.qty')}</th>
            <th className="py-2 text-right font-medium">{t('hub.unitPrice')}</th>
            <th className="py-2 text-right font-medium">{t('hub.taxPct')}</th>
            <th className="py-2 text-right font-medium">{t('hub.colAmount')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {(invoice.items || []).map((it) => (
            <tr key={it.id || it.name}>
              <td className="py-2">
                <div className="font-medium text-slate-700">{it.name}</div>
                {it.description && <div className="text-xs text-slate-400">{it.description}</div>}
              </td>
              <td className="py-2 text-right text-slate-600">{Number(it.quantity)}</td>
              <td className="py-2 text-right text-slate-600">{formatCurrency(it.unit_price)}</td>
              <td className="py-2 text-right text-slate-600">{it.tax_rate ? `${Number(it.tax_rate)}%` : '—'}</td>
              <td className="py-2 text-right font-medium text-slate-700">{formatCurrency(it.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-5 ml-auto w-56 space-y-1 text-sm">
        <div className="flex justify-between text-slate-500"><span>{t('hub.subtotal')}</span><span>{formatCurrency(invoice.subtotal)}</span></div>
        <div className="flex justify-between text-slate-500"><span>{t('hub.tax')}</span><span>{formatCurrency(invoice.tax_total)}</span></div>
        {Number(invoice.discount_total) > 0 && (
          <div className="flex justify-between text-slate-500"><span>{t('hub.discount')}</span><span>−{formatCurrency(invoice.discount_total)}</span></div>
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-800"><span>{t('hub.total')}</span><span>{formatCurrency(invoice.amount)}</span></div>
      </div>

      {invoice.notes && (
        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.notes')}</div>
          <p className="whitespace-pre-wrap">{invoice.notes}</p>
        </div>
      )}
    </div>
  );
}

export default function BillingInvoiceView() {
  const { t } = useTranslation('billing');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await billingService.getInvoice(id);
      setInvoice(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'the invoice' }));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const act = async (fn, okMsg) => {
    try { const res = await fn(); setInvoice((prev) => ({ ...prev, ...res.data })); toast.success(okMsg); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the invoice' })); }
  };

  const copyLink = async () => {
    try {
      const res = await billingService.publicLink(id);
      await navigator.clipboard.writeText(`${window.location.origin}${res.data.path}`);
      toast.success(t('hub.linkCopied'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the link' })); }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">{t('hub.loading')}</div>;
  if (!invoice) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <style>{PRINT_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="text-sm font-medium text-indigo-600 hover:underline" onClick={() => navigate('/billing/invoices')}>← {t('hub.backToInvoices')}</button>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copyLink}>{t('hub.copyLink')}</Button>
          <Button variant="secondary" onClick={() => window.print()}>{t('hub.print')}</Button>
          {invoice.status === 'draft' && <Button variant="secondary" onClick={() => navigate(`/billing/invoices/${id}/edit`)}>{t('hub.edit')}</Button>}
          {invoice.status === 'draft' && <Button onClick={() => act(() => billingService.sendInvoice(id), t('hub.sent'))}>{t('hub.markSent')}</Button>}
          {invoice.status === 'sent' && <Button onClick={() => act(() => billingService.markPaid(id), t('hub.paidToast'))}>{t('hub.markPaid')}</Button>}
        </div>
      </div>
      <InvoicePaper invoice={invoice} t={t} />
      <p className="text-xs text-slate-400">{t('hub.publicViewNote')}</p>
    </div>
  );
}
