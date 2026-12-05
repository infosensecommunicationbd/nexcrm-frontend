import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import billingService from '../../services/billingService';
import LoadingState from '../../components/ui/LoadingState';
import { formatCurrency, formatDate } from '../../utils/formatters';

const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-600',
  sent: 'bg-blue-50 text-blue-700',
  paid: 'bg-emerald-50 text-emerald-700',
  overdue: 'bg-rose-50 text-rose-700',
  void: 'bg-slate-100 text-slate-400',
};

function Centered({ children }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">{children}</div>;
}

export default function PublicInvoiceView() {
  const { t } = useTranslation('billing');
  const { token } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await billingService.getPublicInvoice(token);
        setInvoice(res.data);
      } catch (err) {
        setError(err?.response?.data?.message || t('hub.publicNotFound'));
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (loading) return <Centered><LoadingState /></Centered>;
  if (error || !invoice) return <Centered><div className="rounded-2xl bg-white p-8 text-center text-slate-600 shadow-sm">{error || t('hub.publicNotFound')}</div></Centered>;

  const org = invoice.organization || {};
  const status = invoice.status;

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-lg font-semibold text-slate-800">{org.name}</div>
            <div className="text-sm text-slate-400">{org.email}{org.phone ? ` · ${org.phone}` : ''}</div>
          </div>
          <span className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${STATUS_STYLES[status] || STATUS_STYLES.sent}`}>
            {t(`hub.status.${status}`, { defaultValue: status })}
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-semibold text-slate-800">{t('hub.invoice')} {invoice.invoice_number}</h1>
        <div className="mt-1 text-sm text-slate-500">
          {t('hub.invoiceDate')}: {formatDate(invoice.invoice_date)} · {t('hub.colDue')}: {formatDate(invoice.due_date)}
        </div>
        {(invoice.billed_to?.company_name || invoice.billed_to?.contact_name) && (
          <div className="mt-2 text-sm text-slate-500">{t('hub.billedTo')}: <span className="text-slate-700">{invoice.billed_to.company_name || invoice.billed_to.contact_name}</span></div>
        )}

        {status === 'overdue' && <div className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{t('hub.publicOverdue')}</div>}
        {status === 'paid' && <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{t('hub.publicPaid')}</div>}

        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 font-medium">{t('hub.itemName')}</th>
              <th className="py-2 text-right font-medium">{t('hub.qty')}</th>
              <th className="py-2 text-right font-medium">{t('hub.unitPrice')}</th>
              <th className="py-2 text-right font-medium">{t('hub.colAmount')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {(invoice.items || []).map((it, i) => (
              <tr key={i}>
                <td className="py-2">
                  <div className="font-medium text-slate-700">{it.name}</div>
                  {it.description && <div className="text-xs text-slate-400">{it.description}</div>}
                </td>
                <td className="py-2 text-right text-slate-600">{Number(it.quantity)}</td>
                <td className="py-2 text-right text-slate-600">{formatCurrency(it.unit_price)}</td>
                <td className="py-2 text-right font-medium text-slate-700">{formatCurrency(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-5 ml-auto w-56 space-y-1 text-sm">
          <div className="flex justify-between text-slate-500"><span>{t('hub.subtotal')}</span><span>{formatCurrency(invoice.subtotal)}</span></div>
          <div className="flex justify-between text-slate-500"><span>{t('hub.tax')}</span><span>{formatCurrency(invoice.tax_total)}</span></div>
          {Number(invoice.discount_total) > 0 && <div className="flex justify-between text-slate-500"><span>{t('hub.discount')}</span><span>−{formatCurrency(invoice.discount_total)}</span></div>}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-800"><span>{t('hub.total')}</span><span>{formatCurrency(invoice.amount)}</span></div>
        </div>

        {invoice.notes && (
          <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.howToPay')}</div>
            <p className="whitespace-pre-wrap">{invoice.notes}</p>
          </div>
        )}

        <p className="mt-8 border-t border-slate-100 pt-4 text-center text-xs text-slate-400">{t('hub.publicFooter', { name: org.name })}</p>
      </div>
    </div>
  );
}
