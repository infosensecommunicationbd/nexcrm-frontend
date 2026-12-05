import { useTranslation } from 'react-i18next';
import { Card, LoadingState, StatTile } from '../../../../components';
import { formatCurrency } from '../../../../utils/formatters';
import { outstandingColor } from '../../../../constants/financeColors';

const Row = ({ label, value, currency, color, bold, hint }) => (
  <div className="flex justify-between items-center py-1.5">
    <span className={`text-sm ${bold ? 'font-medium text-slate-700' : 'text-slate-500'}`}>
      {label}
      {hint ? <span className="ms-1.5 text-[11px] text-slate-400">{hint}</span> : null}
    </span>
    <span className={`text-sm font-semibold ${color || 'text-slate-800'}`}>{formatCurrency(value || 0, currency)}</span>
  </div>
);

/**
 * Project profitability rollup: budget vs actual, accounts payable, accounts
 * receivable and gross margin. Pure presentational — driven by the server-side
 * /financial-summary aggregate so the numbers are correct regardless of paging.
 */
export default function ProjectFinanceSummary({ summary, loading }) {
  const { t } = useTranslation('projects');
  if (loading && !summary) return <LoadingState message={t('projects:loading.financials')} className="py-12" spinnerClassName="h-8 w-8" />;
  if (!summary) return <p className="py-10 text-center text-sm text-slate-400">No financial data yet.</p>;

  const currency = summary.currency || 'USD';
  const margin = Number(summary.gross_margin) || 0;
  const marginColor = margin > 0 ? 'text-green-600' : margin < 0 ? 'text-red-600' : 'text-slate-800';
  const hasBudget = summary.budget != null;
  const budget = Number(summary.budget) || 0;
  const used = Number(summary.budget_used) || 0;
  const budgetPct = hasBudget && budget > 0 ? Math.min(100, Math.round((used / budget) * 100)) : 0;
  const overBudget = hasBudget && used > budget;

  return (
    <div className="space-y-4">
      {/* Headline stats — the shared StatTile; the margin keeps its tone via a coloured value node. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <StatTile label="Quoted" value={formatCurrency(summary.total_quoted || 0, currency)} />
        <StatTile label="Invoiced (AR)" value={formatCurrency(summary.total_invoiced || 0, currency)} />
        <StatTile label="Total Cost (AP + Expenses + Labour)" value={formatCurrency(summary.total_cost || 0, currency)} />
        <StatTile label={t('projects:finance.grossMargin')} value={<span className={marginColor}>{formatCurrency(margin, currency)}</span>} />
      </div>

      {/* Budget vs actual */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-slate-800">Budget vs Actual</h3>
          <span className="text-xs text-slate-500">
            {hasBudget ? (
              <>
                {formatCurrency(used, currency)} of {formatCurrency(budget, currency)}
                {' · '}
                <span className={overBudget ? 'text-red-600 font-semibold' : 'text-slate-500'}>
                  {overBudget ? `${formatCurrency(used - budget, currency)} over` : `${formatCurrency(budget - used, currency)} left`}
                </span>
              </>
            ) : 'No budget set — edit the project to add one.'}
          </span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-2.5">
          <div
            className={`h-2.5 rounded-full transition-all ${overBudget ? 'bg-rose-500' : budgetPct > 80 ? 'bg-orange-500' : 'bg-primary-600'}`}
            style={{ width: `${hasBudget ? budgetPct : 0}%` }}
          />
        </div>
        {summary.margin_pct != null && (
          <p className="mt-3 text-xs text-slate-500">Gross margin: <span className={`font-semibold ${marginColor}`}>{summary.margin_pct}%</span> of invoiced revenue.</p>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Accounts payable */}
        <Card>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">Costs (Accounts Payable)</p>
          <Row label="Vendor Bills" value={summary.total_vendor_cost} currency={currency} />
          <Row label="Vendor Paid" value={summary.total_vendor_paid} currency={currency} />
          <Row label="Outstanding to Vendors" value={summary.outstanding_vendor_balance} currency={currency} color={outstandingColor(Number(summary.outstanding_vendor_balance) || 0)} />
          <Row label="Internal Expenses" value={summary.total_expenses} currency={currency} />
          <Row label="Labour" value={summary.labour_cost} currency={currency} hint={summary.labour_hours != null ? `${Number(summary.labour_hours)}h logged` : undefined} />
          <div className="border-t border-slate-200 mt-2 pt-2"><Row label={t('projects:finance.totalCost')} value={summary.total_cost} currency={currency} bold /></div>
        </Card>

        {/* Accounts receivable */}
        <Card>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-1">Revenue (Accounts Receivable)</p>
          <Row label={t('projects:finance.invoiced')} value={summary.total_invoiced} currency={currency} />
          <Row label="Client Paid" value={summary.total_client_paid} currency={currency} />
          <Row label="Outstanding from Client" value={summary.outstanding_receivable} currency={currency} color={outstandingColor(Number(summary.outstanding_receivable) || 0)} />
          <div className="border-t border-slate-200 mt-2 pt-2"><Row label={t('projects:finance.grossMargin')} value={margin} currency={currency} color={marginColor} bold /></div>
        </Card>
      </div>
    </div>
  );
}
