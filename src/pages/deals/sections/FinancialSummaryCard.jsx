import { useTranslation } from 'react-i18next';
import { Card } from '../../../components';
import { formatCurrency } from '../../../utils/formatters';
import { outstandingColor } from '../../../constants/financeColors';

const SummaryRow = ({ label, value, color, bold }) => (
  <div className="flex justify-between items-center py-1.5">
    <span className={`text-sm ${bold ? 'font-medium text-slate-700' : 'text-slate-500'}`}>{label}</span>
    <span className={`text-sm font-semibold ${color || 'text-slate-800'}`}>{formatCurrency(value || 0)}</span>
  </div>
);

export default function FinancialSummaryCard({ summary }) {
  const { t } = useTranslation('crm');
  if (!summary) return null;

  const margin = Number(summary.gross_margin) || 0;
  const marginColor = margin > 0 ? 'text-green-600' : margin < 0 ? 'text-red-600' : 'text-slate-800';

  return (
    <Card>
      <h3 className="text-lg font-semibold text-slate-800 mb-3">{t('crm:sections.financialSummary')}</h3>

      <div className="space-y-0.5">
        <SummaryRow label={t('crm:sections.totalPoAmount')} value={summary.total_po_amount} />
      </div>

      <div className="border-t border-slate-100 mt-2 pt-2 space-y-0.5">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">{t('crm:sections.vendorSide')}</p>
        <SummaryRow label={t('crm:sections.totalVendorCost')} value={summary.total_vendor_cost} />
        <SummaryRow label={t('crm:sections.vendorPaid')} value={summary.total_vendor_paid} />
        <SummaryRow label={t('crm:sections.outstandingVendor')} value={summary.outstanding_vendor_balance} color={outstandingColor(summary.outstanding_vendor_balance)} />
      </div>

      <div className="border-t border-slate-100 mt-2 pt-2 space-y-0.5">
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">{t('crm:sections.clientSide')}</p>
        <SummaryRow label={t('crm:sections.totalInvoiced')} value={summary.total_invoiced} />
        <SummaryRow label={t('crm:sections.clientPaid')} value={summary.total_client_paid} />
        <SummaryRow label={t('crm:sections.outstandingReceivable')} value={summary.outstanding_receivable} color={outstandingColor(summary.outstanding_receivable)} />
      </div>

      <div className="border-t border-slate-200 mt-2 pt-2">
        <SummaryRow label={t('crm:sections.grossMargin')} value={margin} color={marginColor} bold />
      </div>
    </Card>
  );
}
