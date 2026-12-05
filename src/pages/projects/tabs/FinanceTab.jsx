import i18n from '../../../i18n';
import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ErrorState } from '../../../components';
import { getErrorMessage } from '../../../utils/apiError';
import projectFinanceService from '../../../services/projectFinanceService';
import ProjectFinanceSummary from './finance/ProjectFinanceSummary';
import ProjectQuotationsSection from './finance/ProjectQuotationsSection';
import ProjectPurchasesSection from './finance/ProjectPurchasesSection';
import ProjectInvoicesSection from './finance/ProjectInvoicesSection';
import ProjectExpensesSection from './finance/ProjectExpensesSection';
import TimeLogsTab from './TimeLogsTab';

const SUB_TABS = [
  { key: 'summary', label: 'Summary' },
  { key: 'quotations', label: i18n.t('projects:finance.quotations') },
  { key: 'purchases', label: i18n.t('projects:finance.purchases') },
  { key: 'invoices', label: i18n.t('projects:finance.invoices') },
  { key: 'expenses', label: i18n.t('projects:finance.expenses') },
  { key: 'time', label: 'Time & Billing' },
];

/**
 * Finance hub for a project — groups the money workflow (Summary · Quotations ·
 * Purchases · Invoices · Expenses · Time) under one tab. The Summary reads the
 * server-side /financial-summary aggregate; each section self-fetches and calls
 * onChanged so the summary re-totals after a mutation. Works whether or not the
 * project is linked to a deal.
 */
export default function FinanceTab(props) {
  const { t } = useTranslation('projects');
  const { projectId, project } = props;
  const [searchParams, setSearchParams] = useSearchParams();
  const sub = SUB_TABS.some((t) => t.key === searchParams.get('sub')) ? searchParams.get('sub') : 'summary';

  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const fetchSummary = useCallback(async () => {
    if (!projectId) return;
    setLoadingSummary(true);
    try {
      const res = await projectFinanceService.getSummary(projectId);
      setSummary(res.data || null);
      setSummaryError('');
    } catch (err) {
      // A 403/500 must read as a failure, not as "no financial data yet".
      setSummary(null);
      setSummaryError(getErrorMessage(err, { action: 'load', entity: 'financial summary' }));
    } finally {
      setLoadingSummary(false);
    }
  }, [projectId]);

  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  const setSub = (key) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'finance');
      next.set('sub', key);
      return next;
    }, { replace: true });
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab bar */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSub(t.key)}
            className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-medium transition-colors ${
              sub === t.key
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {sub === 'summary' && (
        summaryError && !loadingSummary
          ? <ErrorState message={summaryError} onRetry={fetchSummary} />
          : <ProjectFinanceSummary summary={summary} loading={loadingSummary} />
      )}
      {sub === 'quotations' && <ProjectQuotationsSection projectId={projectId} projectName={project?.name} onChanged={fetchSummary} />}
      {sub === 'purchases' && <ProjectPurchasesSection projectId={projectId} onChanged={fetchSummary} />}
      {sub === 'invoices' && <ProjectInvoicesSection projectId={projectId} onChanged={fetchSummary} onFlash={props.onFlash} />}
      {sub === 'expenses' && <ProjectExpensesSection projectId={projectId} onChanged={fetchSummary} />}
      {/* Generating an invoice from billable time changes the Summary too. */}
      {sub === 'time' && <TimeLogsTab {...props} onChanged={fetchSummary} />}
    </div>
  );
}
