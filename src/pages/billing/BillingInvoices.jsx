import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import billingService from '../../services/billingService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { ROUTES } from '../../constants/routes';
import { StatusBadge } from './BillingOverview';

const FILTERS = ['', 'draft', 'sent', 'overdue', 'paid', 'void'];

export default function BillingInvoices() {
  const { t } = useTranslation('billing');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await billingService.listInvoices({ search: search || undefined, status: status || undefined, per_page: 50 });
      setRows(res.data.invoices || []);
      setTotal(res.data.pagination?.total || 0);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'invoices' }));
    } finally { setLoading(false); }
  }, [search, status]);

  useEffect(() => { const h = setTimeout(load, 250); return () => clearTimeout(h); }, [load]);

  const act = async (fn, okMsg) => {
    try { await fn(); toast.success(okMsg); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the invoice' })); }
  };

  const copyLink = async (inv) => {
    try {
      const res = await billingService.publicLink(inv.id);
      const url = `${window.location.origin}${res.data.path}`;
      await navigator.clipboard.writeText(url);
      toast.success(t('hub.linkCopied'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the link' })); }
  };

  const remove = async (inv) => {
    const ok = await confirm({ title: t('hub.deleteTitle'), message: t('hub.deleteMessage', { number: inv.invoice_number }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (ok) act(() => billingService.removeInvoice(inv.id), t('hub.deleted'));
  };

  return (
    <div className="space-y-5 p-6">
      {ConfirmDialogEl}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800">{t('hub.invoicesTitle')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('hub.invoicesSubtitle', { count: total })}</p>
        </div>
        <Button onClick={() => navigate(ROUTES.BILLING_INVOICE_NEW)}>{t('hub.newInvoice')}</Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t('hub.searchPlaceholder')}
          className="w-64 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
          {FILTERS.map((s) => <option key={s} value={s}>{s === '' ? t('hub.allStatuses') : t(`hub.status.${s}`)}</option>)}
        </select>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-medium">{t('hub.colNumber')}</th>
              <th className="px-5 py-3 font-medium">{t('hub.colClient')}</th>
              <th className="px-5 py-3 font-medium">{t('hub.colDue')}</th>
              <th className="px-5 py-3 text-right font-medium">{t('hub.colAmount')}</th>
              <th className="px-5 py-3 font-medium">{t('hub.colStatus')}</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {loading && <tr><td colSpan={6} className="px-5 py-6 text-slate-400">{t('hub.loading')}</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-5 py-6 text-slate-400">{t('hub.emptyInvoices')}</td></tr>}
            {rows.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50">
                <td className="px-5 py-3 font-medium text-slate-700">
                  <Link className="hover:underline" to={`/billing/invoices/${inv.id}`}>{inv.invoice_number}</Link>
                </td>
                <td className="px-5 py-3 text-slate-600">{inv.company?.name || inv.contact?.name || '—'}</td>
                <td className="px-5 py-3 text-slate-600">{formatDate(inv.due_date)}</td>
                <td className="px-5 py-3 text-right font-medium text-slate-700">{formatCurrency(inv.amount)}</td>
                <td className="px-5 py-3"><StatusBadge status={inv.effective_status} t={t} /></td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-1 text-xs">
                    <button className="rounded-md px-2 py-1 text-indigo-600 hover:bg-indigo-50" onClick={() => copyLink(inv)}>{t('hub.copyLink')}</button>
                    {inv.status === 'draft' && <button className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100" onClick={() => act(() => billingService.sendInvoice(inv.id), t('hub.sent'))}>{t('hub.markSent')}</button>}
                    {(inv.status === 'sent') && <button className="rounded-md px-2 py-1 text-emerald-600 hover:bg-emerald-50" onClick={() => act(() => billingService.markPaid(inv.id), t('hub.paidToast'))}>{t('hub.markPaid')}</button>}
                    {inv.status !== 'paid' && inv.status !== 'void' && <button className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={() => act(() => billingService.voidInvoice(inv.id), t('hub.voided'))}>{t('hub.void')}</button>}
                    {inv.status === 'draft' && <button className="rounded-md px-2 py-1 text-rose-600 hover:bg-rose-50" onClick={() => remove(inv)}>{tc('actions.delete')}</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
