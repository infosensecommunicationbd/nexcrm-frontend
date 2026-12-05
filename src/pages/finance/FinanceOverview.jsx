import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Card, Badge, PageHeader, LoadingState, ErrorState } from '../../components';
import { formatCurrency, formatDate } from '../../utils/formatters';
import financeService from '../../services/financeService';
import { INVOICE_STATUS_COLORS, outstandingColor } from '../../constants/financeColors';
import { getErrorMessage } from '../../utils/apiError';
import Tooltip from '../../components/ui/Tooltip';

const MetricCard = ({ label, value, color, onClick, tooltip }) => {
  const card = (
    <Card className={onClick ? 'cursor-pointer transition-colors hover:border-primary-300' : undefined}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${color || 'text-slate-800'}`}>{formatCurrency(value || 0)}</p>
    </Card>
  );
  return onClick ? (
    <Tooltip title={tooltip?.title} description={tooltip?.description}>
      <button type="button" onClick={onClick} className="text-start w-full">{card}</button>
    </Tooltip>
  ) : card;
};

// Aging buckets, by days past due, shown for receivables (AR) and payables (AP).
// Day-range labels are numerals and stay as-is; only 'current' is a word.
const AGING_BUCKET_KEYS = ['current', 'days_1_30', 'days_31_60', 'days_61_90', 'days_90_plus'];
const AGING_BUCKET_LABELS = { days_1_30: '1–30', days_31_60: '31–60', days_61_90: '61–90', days_90_plus: '90+' };

function AgingRow({ label, data, onClick, tooltip }) {
  const { t } = useTranslation('finance');
  const d = data || {};
  return (
    <tr className="border-t border-slate-100">
      <td className="py-2 pe-2">
        <Tooltip title={tooltip?.title} description={tooltip?.description}>
          <button type="button" onClick={onClick} className="text-sm font-medium text-primary-600 hover:underline">{label}</button>
        </Tooltip>
      </td>
      {AGING_BUCKET_KEYS.map((key) => (
        <td key={key} className="py-2 px-2 text-end text-sm text-slate-700">{formatCurrency(d[key] || 0)}</td>
      ))}
      <td className="py-2 ps-2 text-end text-sm font-semibold text-slate-900">{formatCurrency(d.total || 0)}</td>
    </tr>
  );
}

export default function FinanceOverview() {
  const { t } = useTranslation('finance');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await financeService.getOverview();
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('entities.financeOverview') }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchData} />;
  if (!data) return null;

  const m = data?.metrics || {};
  const aging = data?.aging || {};

  return (
    <div>
      <PageHeader title={t('module.overview')} />

      {/* Metric Cards — each opens the matching list (Outstanding cards pre-filter it) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        <MetricCard label={t('overview.totalPoValue')} value={m.total_po_amount} onClick={() => navigate('/finance/client-pos')} tooltip={{ title: t('overview.tooltips.viewClientPos'), description: t('overview.tooltips.viewClientPosDescription') }} />
        <MetricCard label={t('overview.totalVendorCost')} value={m.total_vendor_cost} onClick={() => navigate('/finance/vendor-costs')} tooltip={{ title: t('overview.tooltips.viewVendorCosts'), description: t('overview.tooltips.viewVendorCostsDescription') }} />
        <MetricCard label={t('overview.totalInvoiced')} value={m.total_invoiced} onClick={() => navigate('/finance/invoices')} tooltip={{ title: t('overview.tooltips.viewInvoices'), description: t('overview.tooltips.viewInvoicesDescription') }} />
        <MetricCard label={t('overview.totalClientPaid')} value={m.total_client_paid} color="text-green-600" onClick={() => navigate('/finance/client-payments')} tooltip={{ title: t('overview.tooltips.viewClientPayments'), description: t('overview.tooltips.viewClientPaymentsDescription') }} />
        <MetricCard label={t('overview.vendorPaid')} value={m.total_vendor_paid} onClick={() => navigate('/finance/vendor-payments')} tooltip={{ title: t('overview.tooltips.viewVendorPayments'), description: t('overview.tooltips.viewVendorPaymentsDescription') }} />
        <MetricCard label={t('overview.outstandingVendor')} value={m.outstanding_vendor} color={outstandingColor(m.outstanding_vendor)} onClick={() => navigate('/finance/vendor-costs?status=unpaid')} tooltip={{ title: t('overview.tooltips.viewUnpaidCosts'), description: t('overview.tooltips.viewUnpaidCostsDescription') }} />
        <MetricCard label={t('overview.outstandingReceivable')} value={m.outstanding_receivable} color={outstandingColor(m.outstanding_receivable)} onClick={() => navigate('/finance/invoices?status=overdue')} tooltip={{ title: t('overview.tooltips.viewOverdueInvoices'), description: t('overview.tooltips.viewOverdueInvoicesDescription') }} />
        <MetricCard label={t('overview.grossMargin')} value={m.gross_margin} color={m.gross_margin >= 0 ? 'text-green-600' : 'text-red-600'} onClick={() => navigate('/finance/summary')} tooltip={{ title: t('overview.tooltips.viewFinancialReport'), description: t('overview.tooltips.viewFinancialReportDescription') }} />
      </div>

      {/* Aging — how overdue the open balances are, on both sides */}
      <Card className="mt-4">
        <h3 className="text-lg font-semibold text-slate-800 mb-3">{t('overview.aging')}</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-1 pe-2 text-start font-semibold"> </th>
                {AGING_BUCKET_KEYS.map((key) => (
                  <th key={key} className="py-1 px-2 text-end font-semibold">{key === 'current' ? t('overview.agingCurrent') : AGING_BUCKET_LABELS[key]}</th>
                ))}
                <th className="py-1 ps-2 text-end font-semibold">{t('fields.total')}</th>
              </tr>
            </thead>
            <tbody>
              <AgingRow label={t('overview.receivables')} data={aging.receivable} onClick={() => navigate('/finance/invoices?status=overdue')} tooltip={{ title: t('overview.tooltips.viewOverdueInvoices'), description: t('overview.tooltips.viewOverdueInvoicesDescription') }} />
              <AgingRow label={t('overview.payables')} data={aging.payable} onClick={() => navigate('/finance/vendor-costs?status=unpaid')} tooltip={{ title: t('overview.tooltips.viewUnpaidCosts'), description: t('overview.tooltips.viewUnpaidCostsDescription') }} />
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">{t('overview.agingNote')}</p>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        {/* Overdue Invoices */}
        <Card>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-lg font-semibold text-slate-800">{t('overview.overdueInvoices')}</h3>
            <Tooltip title={t('overview.tooltips.viewAll')} description={t('overview.tooltips.viewAllOverdueDescription')}>
              <button className="text-sm text-primary-600 hover:underline" onClick={() => navigate('/finance/invoices?status=overdue')}>{t('common:actions.viewAll')}</button>
            </Tooltip>
          </div>
          {data.overdue_invoices?.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('overview.noOverdueInvoices')}</p>
          ) : (
            <div className="space-y-2">
              {data.overdue_invoices?.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{inv.invoice_number}</p>
                    <p className="text-xs text-slate-400">{t('overview.due', { date: inv.due_date ? formatDate(inv.due_date) : '—' })}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-semibold text-red-600">{formatCurrency(inv.remaining_balance)}</p>
                    <Badge color="red">{t('status.invoice.overdue')}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Unpaid Vendor Costs */}
        <Card>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-lg font-semibold text-slate-800">{t('overview.unpaidVendorCosts')}</h3>
            <Tooltip title={t('overview.tooltips.viewAll')} description={t('overview.tooltips.viewAllUnpaidDescription')}>
              <button className="text-sm text-primary-600 hover:underline" onClick={() => navigate('/finance/vendor-costs?status=unpaid')}>{t('common:actions.viewAll')}</button>
            </Tooltip>
          </div>
          {data.unpaid_vendor_costs?.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('overview.noUnpaidVendorCosts')}</p>
          ) : (
            <div className="space-y-2">
              {data.unpaid_vendor_costs?.map((vc) => (
                <div key={vc.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{vc.vendor_name}</p>
                    <p className="text-xs text-slate-400">{vc.vendor_po_number || t('overview.noPoNumber')}</p>
                  </div>
                  <p className="text-sm font-semibold text-yellow-600">{formatCurrency(vc.cost_amount)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Recent Invoices */}
        <Card>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-lg font-semibold text-slate-800">{t('overview.recentInvoices')}</h3>
            <Tooltip title={t('overview.tooltips.viewAll')} description={t('overview.tooltips.viewAllInvoicesDescription')}>
              <button className="text-sm text-primary-600 hover:underline" onClick={() => navigate('/finance/invoices')}>{t('common:actions.viewAll')}</button>
            </Tooltip>
          </div>
          {data.recent_invoices?.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('overview.noInvoicesYet')}</p>
          ) : (
            <div className="space-y-2">
              {data.recent_invoices?.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{inv.invoice_number}</p>
                    <p className="text-xs text-slate-400">{inv.invoice_date ? formatDate(inv.invoice_date) : '—'}</p>
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-semibold">{formatCurrency(inv.amount)}</p>
                    <Badge color={INVOICE_STATUS_COLORS[inv.status] || 'gray'}>{t(`status.invoice.${inv.status}`, { defaultValue: inv.status })}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Top Deals */}
        <Card>
          <h3 className="text-lg font-semibold text-slate-800 mb-3">{t('overview.topDealsByValue')}</h3>
          {data.top_deals?.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('overview.noDealsWithPos')}</p>
          ) : (
            <div className="space-y-2">
              {data.top_deals?.map((deal) => (
                <div key={deal.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <Tooltip title={t('overview.tooltips.openDeal')} description={t('overview.tooltips.openDealDescription')}>
                      <button className="text-sm font-medium text-primary-600 hover:underline" onClick={() => navigate(`/deals/${deal.id}`)}>
                        {deal.title}
                      </button>
                    </Tooltip>
                    <p className="text-xs text-slate-400">{deal.company || '—'}</p>
                  </div>
                  <p className="text-sm font-semibold">{formatCurrency(deal.value)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
