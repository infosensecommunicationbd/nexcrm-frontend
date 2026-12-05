import { useTranslation } from 'react-i18next';
import Card from '../ui/Card';
import LoadingState from '../ui/LoadingState';

/**
 * Compact related-records summary card for record detail pages: a titled card
 * with a count chip, the top-N items, an optional "+ Add" action, and a
 * "View all →" footer that jumps to the full tab/list. The caller owns each
 * row's content via `renderItem` so badges/values/avatars stay entity-specific.
 *
 * Props:
 *  - title, count, icon (svg path d)
 *  - items, loading
 *  - renderItem(item, index) => ReactNode
 *  - onItemClick(item)            // makes rows clickable
 *  - keyField = 'id'
 *  - emptyText
 *  - onAdd, addLabel = '+ Add'
 *  - onViewAll, viewAllLabel = 'View all →'
 *  - maxRows = 5
 */
export default function RelatedRecordsCard({
  title,
  count,
  icon,
  items = [],
  loading = false,
  renderItem,
  onItemClick,
  keyField = 'id',
  emptyText,
  onAdd,
  addLabel,
  onViewAll,
  viewAllLabel,
  maxRows = 5,
}) {
  const { t } = useTranslation('records');
  const resolvedEmptyText = emptyText ?? t('detail.nothingHere');
  const resolvedAddLabel = addLabel ?? t('detail.addLabel');
  const resolvedViewAllLabel = viewAllLabel ?? t('detail.viewAllLabel');
  const shown = items.slice(0, maxRows);
  const hasMore = items.length > maxRows;
  const resolvedCount = count != null ? count : items.length;

  return (
    <Card className="!p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {icon && (
            <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
            </svg>
          )}
          <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
          {resolvedCount != null && (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600">{resolvedCount}</span>
          )}
        </div>
        {onAdd && (
          <button type="button" onClick={onAdd} className="shrink-0 text-xs font-medium text-primary-600 hover:text-primary-700">
            {resolvedAddLabel}
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-6" spinnerClassName="h-8 w-8" />
      ) : shown.length === 0 ? (
        <p className="py-2 text-xs text-slate-400">{resolvedEmptyText}</p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((item, i) => {
            const content = renderItem ? renderItem(item, i) : null;
            return (
              <li key={item?.[keyField] ?? i}>
                {onItemClick ? (
                  <button
                    type="button"
                    onClick={() => onItemClick(item)}
                    className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-slate-50"
                  >
                    {content}
                  </button>
                ) : (
                  <div className="px-2 py-1.5">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {(hasMore || onViewAll) && shown.length > 0 && onViewAll && (
        <button type="button" onClick={onViewAll} className="mt-2 text-xs font-medium text-primary-600 hover:text-primary-700">
          {resolvedViewAllLabel}
        </button>
      )}
    </Card>
  );
}
