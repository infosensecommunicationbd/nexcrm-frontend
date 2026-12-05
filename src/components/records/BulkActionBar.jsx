import { useTranslation } from 'react-i18next';

export default function BulkActionBar({
  selectedCount = 0,
  totalCount = 0,
  actions = [],
  onSelectAll,
  onClearSelection,
  selectAllLabel,
}) {
  const { t } = useTranslation('records');
  const resolvedSelectAllLabel = selectAllLabel ?? t('common:actions.selectAll');
  if (selectedCount <= 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-primary-100 bg-primary-50/70 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="shrink-0 text-xs font-semibold text-primary-800">
        {t('bulk.selected', { count: selectedCount })}
      </span>

      {onSelectAll && totalCount > selectedCount ? (
        <button
          type="button"
          onClick={onSelectAll}
          className="shrink-0 text-xs font-medium text-primary-600 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        >
          {resolvedSelectAllLabel} {totalCount.toLocaleString()}
        </button>
      ) : null}

      <div className="order-last flex w-full flex-wrap items-center gap-1 sm:order-none sm:w-auto sm:flex-1 sm:gap-0.5 sm:border-s sm:border-primary-100 sm:ps-2.5">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            onClick={action.onClick}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border border-primary-100 bg-white/70 px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 sm:h-7 sm:border-0 sm:bg-transparent sm:px-2.5 ${
              action.variant === 'danger'
                ? 'text-red-600 hover:bg-red-50 focus-visible:ring-red-100'
                : 'text-slate-700 hover:bg-white/80 focus-visible:ring-primary-100'
            }`}
          >
            {action.icon ? <span className="h-3.5 w-3.5">{action.icon}</span> : null}
            {action.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onClearSelection}
        className="ms-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 sm:ms-0 sm:h-7 sm:w-7"
        aria-label={t('bulk.clearSelection')}
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
