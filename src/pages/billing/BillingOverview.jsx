import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components';
import billingService from '../../services/billingService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { ROUTES } from '../../constants/routes';

const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-600',
  sent: 'bg-blue-50 text-blue-700',
  viewed: 'bg-indigo-50 text-indigo-700',
  accepted: 'bg-emerald-50 text-emerald-700',
  declined: 'bg-rose-50 text-rose-700',
  expired: 'bg-amber-50 text-amber-700',
  converted: 'bg-violet-50 text-violet-700',
  paid: 'bg-emerald-50 text-emerald-700',
  overdue: 'bg-rose-50 text-rose-700',
  void: 'bg-slate-100 text-slate-400',
};

export function StatusBadge({ status, t }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status] || STATUS_STYLES.draft}`}>
      {t(`hub.status.${status}`, { defaultValue: status })}
    </span>
  );
}

function StatCard({ label, value, accent }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${accent || 'text-slate-800'}`}>{value}</div>
    </div>
  );
}

export default function BillingOverview() {
  const { t } = useTranslation('billing');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await billingService.overview();
        setData(res.data);
      } catch (err) {
        setError(getErrorMessage(err, { action: 'load', entity: 'billing' }));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="p-6 text-sm text-slate-500">{t('hub.loading')}</div>;
  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>;
  if (!data) return null;

  const { quotes, invoices } = data;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">{t('hub.title')}</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-500">{t('hub.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate(ROUTES.QUOTE_NEW)}>{t('hub.newQuote')}</Button>
          <Button onClick={() => navigate(ROUTES.BILLING_INVOICE_NEW)}>{t('hub.newInvoice')}</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t('hub.stats.openQuoteValue')} value={formatCurrency(quotes.open_value)} />
        <StatCard label={t('hub.stats.awaitingResponse')} value={quotes.awaiting} />
        <StatCard label={t('hub.stats.outstanding')} value={formatCurrency(invoices.outstanding_total)} />
        <StatCard label={t('hub.stats.overdue')} value={invoices.overdue} accent={invoices.overdue > 0 ? 'text-rose-600' : 'text-slate-800'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-700">{t('hub.recentQuotes')}</h2>
            <Link className="text-sm font-medium text-indigo-600 hover:underline" to={ROUTES.PRODUCT_QUOTATIONS}>{t('hub.viewAll')}</Link>
          </header>
          <ul className="divide-y divide-slate-50">
            {data.recent_quotes.length === 0 && <li className="px-5 py-4 text-sm text-slate-400">{t('hub.emptyQuotes')}</li>}
            {data.recent_quotes.map((q) => (
              <li key={q.id}>
                <Link to={`/products/quotations/${q.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                  <span>
                    <span className="block text-sm font-medium text-slate-700">{q.title || q.quote_number}</span>
                    <span className="block text-xs text-slate-400">{q.quote_number}{q.company_name ? ` · ${q.company_name}` : ''} · {formatDate(q.created_at)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-medium text-slate-700">{formatCurrency(q.total)}</span>
                    <StatusBadge status={q.status} t={t} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-700">{t('hub.recentInvoices')}</h2>
            <Link className="text-sm font-medium text-indigo-600 hover:underline" to={ROUTES.BILLING_INVOICES}>{t('hub.viewAll')}</Link>
          </header>
          <ul className="divide-y divide-slate-50">
            {data.recent_invoices.length === 0 && <li className="px-5 py-4 text-sm text-slate-400">{t('hub.emptyInvoices')}</li>}
            {data.recent_invoices.map((inv) => (
              <li key={inv.id}>
                <Link to={`/billing/invoices/${inv.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                  <span>
                    <span className="block text-sm font-medium text-slate-700">{inv.invoice_number}</span>
                    <span className="block text-xs text-slate-400">{inv.company_name ? `${inv.company_name} · ` : ''}{t('hub.due')} {formatDate(inv.due_date)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-medium text-slate-700">{formatCurrency(inv.amount)}</span>
                    <StatusBadge status={inv.effective_status} t={t} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="text-xs text-slate-400">{t('hub.esignNote')}</p>
    </div>
  );
}
