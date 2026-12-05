import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Badge, DataTable, EmptyState, LoadingState } from '../../../../components';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import Tooltip from '../../../../components/ui/Tooltip';
import quoteService from '../../../../services/quoteService';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import { QUOTE_STATUS_BADGE_COLOR, QUOTE_STATUS_LABELS } from '../../../../constants/crmOptions';
import { deleted, duplicated } from '../../../../constants/messages';
import { getErrorMessage } from '../../../../utils/apiError';

// Heroicon "document-duplicate" — an explicit icon keeps Duplicate inline in the
// DataTable action strip (only View/Edit/Delete are inline by default).
const DUPLICATE_ICON = 'M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75';

/**
 * Quotations raised against a project. Lists the project's quotes (filtered by
 * project_id) and creates a quote pre-linked to this project. Full quote actions
 * (send, convert, PDF…) live on the quote detail page.
 */
export default function ProjectQuotationsSection({ projectId, projectName = '', onChanged }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  // The /quotes API is gated by the Products → Quotations page key, not the
  // Projects key this section is mounted under.
  const { canCreate, canDelete } = usePagePermissions('products-quotations');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchQuotes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await quoteService.list({ project_id: projectId });
      setQuotes(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(getErrorMessage(e, { action: 'load', entity: 'quotes' }));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchQuotes(); }, [fetchQuotes]);

  const refresh = () => { fetchQuotes(); onChanged?.(); };

  const duplicate = async (q) => {
    try {
      const res = await quoteService.duplicate(q.id);
      toast.success(duplicated('Quote'));
      navigate(`/products/quotations/${res.data.id}`);
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'create', entity: 'quote' }));
    }
  };
  const remove = async (q) => {
    const ok = await confirm({ title: t('projects:finance.deleteQuoteTitle'), message: t('projects:finance.deleteQuoteMessage', { number: q.quote_number }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await quoteService.remove(q.id);
      toast.success(deleted('Quote'));
      refresh();
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'delete', entity: 'quote' }));
    }
  };

  const columns = [
    {
      key: 'quote', label: 'Quote', sortable: false,
      render: (_, q) => (
        <button type="button" onClick={() => navigate(`/products/quotations/${q.id}`)} className="text-start">
          <span className="block font-medium text-primary-600 hover:underline">{q.title}</span>
          <span className="block text-xs text-slate-400">{q.quote_number}</span>
        </button>
      ),
    },
    { key: 'total', label: 'Total', sortable: false, render: (v, q) => formatCurrency(v, q.currency) },
    { key: 'view_count', label: 'Views', sortable: false, render: (v) => String(v ?? 0) },
    { key: 'valid_until', label: 'Valid Until', sortable: false, render: (v) => (v ? formatDate(v) : '—') },
    {
      key: 'status', label: t('projects:fields.status'), sortable: false,
      render: (v) => <Badge color={QUOTE_STATUS_BADGE_COLOR[v] || 'gray'}>{QUOTE_STATUS_LABELS[v] || v}</Badge>,
    },
  ];

  const rowActions = [
    { label: t('common:actions.view'), onClick: (q) => navigate(`/products/quotations/${q.id}`) },
    { label: t('projects:actions.duplicate'), icon: DUPLICATE_ICON, onClick: duplicate },
    { label: t('common:actions.delete'), variant: 'danger', onClick: remove, hidden: () => !canDelete },
  ];

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">{t('projects:finance.quotations')}</h3>
          <p className="text-xs text-slate-500 mt-0.5">Quotes raised for this project. Send and track them from the quote page.</p>
        </div>
        {canCreate && (
          <Tooltip title={t('projects:finance.newQuote')} description="Create a new quotation pre-linked to this project.">
            <span className="inline-flex">
              <Button size="sm" onClick={() => navigate('/products/quotations/new', { state: { lockedProjectId: projectId, projectLabel: projectName, initialTitle: projectName ? `${projectName} — Quotation` : '' } })}>{t('projects:finance.newQuote')}</Button>
            </span>
          </Tooltip>
        )}
      </div>

      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : quotes.length === 0 ? (
        <EmptyState title="No quotations" description="Create a quote for this project, send it to the customer, and track when it's opened or accepted." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={quotes}
            actions={rowActions}
            moduleLabel="Quotes"
            emptyMessage="No quotations yet."
            hideToolbar
          />
        </div>
      )}

      <ConfirmDialogEl />
    </Card>
  );
}
