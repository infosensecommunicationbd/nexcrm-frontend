import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Card, Badge, EmptyState } from '../../../components';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import quoteService from '../../../services/quoteService';
import usePagePermissions from '../../../hooks/usePagePermissions';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { QUOTE_STATUS_BADGE_COLOR, QUOTE_STATUS_LABELS } from '../../../constants/crmOptions';
import { getErrorMessage } from '../../../utils/apiError';
import { useToast } from '../../../components/ui/Toast';
import { deleted, duplicated } from '../../../constants/messages';

/**
 * Quotations linked to a deal. Lists the deal's quotes with live status and lets
 * you create a quote pre-linked to this deal. The full quote actions (send,
 * convert, PDF…) live on the quote detail page.
 */
export default function QuotesSection({ dealId, dealTitle = '', quotes = [], onRefresh }) {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const { canCreate, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const duplicate = async (q) => {
    try {
      const res = await quoteService.duplicate(q.id);
      toast.success(duplicated('Quote'));
      navigate(`/products/quotations/${res.data.id}`);
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'create', entity: 'Quote' }));
    }
  };
  const remove = async (q) => {
    const ok = await confirm({ title: t('crm:sections.deleteQuote'), message: t('crm:sections.deleteQuoteMessage', { number: q.quote_number }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await quoteService.remove(q.id);
      toast.success(deleted('Quote'));
      onRefresh?.();
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'delete', entity: 'Quote' }));
    }
  };

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-800">{t('crm:sections.quotations')}</h3>
        {canCreate && (
          <Tooltip title={t('crm:sections.newQuoteTitle')} description={t('crm:sections.newQuoteDesc')}>
            <span className="inline-flex"><Button size="sm" onClick={() => navigate('/products/quotations/new', { state: { lockedDealId: dealId, dealLabel: dealTitle } })}>{t('crm:sections.newQuote')}</Button></span>
          </Tooltip>
        )}
      </div>

      {quotes.length === 0 ? (
        <EmptyState title={t('crm:sections.noQuotations')} description={t('crm:sections.noQuotationsDesc')} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-300">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-start">
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.quote')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.total')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.views')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.validUntil')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.status')}</th>
                  <th className="px-3 py-2 text-end text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((q) => (
                  <tr key={q.id} className="border-b border-slate-200 transition-colors hover:bg-slate-50">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Tooltip title={t('crm:sections.viewQuote')} description={t('crm:sections.viewQuoteDesc')}>
                        <button type="button" onClick={() => navigate(`/products/quotations/${q.id}`)} className="text-start">
                          <span className="block font-medium text-primary-600 hover:underline">{q.title}</span>
                          <span className="block text-xs text-slate-400">{q.quote_number}</span>
                        </button>
                      </Tooltip>
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{formatCurrency(q.total, q.currency)}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{q.view_count ?? 0}</td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{q.valid_until ? formatDate(q.valid_until) : '—'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Badge color={QUOTE_STATUS_BADGE_COLOR[q.status] || 'gray'}>{QUOTE_STATUS_LABELS[q.status] || q.status}</Badge>
                      {q.is_expired && q.status !== 'expired' && <span className="ms-1 text-[10px] font-semibold uppercase text-amber-600">{t('crm:fields.expired')}</span>}
                    </td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">
                      <div className="flex justify-end gap-1">
                        <Tooltip title={t('common:actions.view')} description={t('crm:sections.viewQuoteDesc')}>
                          <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => navigate(`/products/quotations/${q.id}`)}>{t('common:actions.view')}</Button></span>
                        </Tooltip>
                        {canCreate && (
                          <Tooltip title={t('crm:sections.duplicateTitle')} description={t('crm:sections.duplicateDesc')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => duplicate(q)}>{t('crm:shared.duplicate')}</Button></span>
                          </Tooltip>
                        )}
                        {canDelete && (
                          <Tooltip title={t('common:actions.delete')} description={t('crm:sections.deleteDescQuote')}>
                            <span className="inline-flex"><Button variant="danger" size="sm" onClick={() => remove(q)}>{t('common:actions.delete')}</Button></span>
                          </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialogEl />
    </Card>
  );
}
