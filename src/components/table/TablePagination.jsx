import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';

const PER_PAGE_OPTIONS = [10, 25, 50, 100];

export default function TablePagination({
  currentPage,
  lastPage,
  perPage,
  total,
  onPageChange,
  onPerPageChange,
}) {
  const { t } = useTranslation('common');
  if (total === 0) {
    return null;
  }

  const from = (currentPage - 1) * perPage + 1;
  const to = Math.min(currentPage * perPage, total);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 7;

    if (lastPage <= maxVisible) {
      for (let page = 1; page <= lastPage; page += 1) {
        pages.push(page);
      }

      return pages;
    }

    pages.push(1);

    if (currentPage > 3) {
      pages.push('...');
    }

    const start = Math.max(2, currentPage - 1);
    const end = Math.min(lastPage - 1, currentPage + 1);

    for (let page = start; page <= end; page += 1) {
      pages.push(page);
    }

    if (currentPage < lastPage - 2) {
      pages.push('...');
    }

    pages.push(lastPage);

    return pages;
  };

  return (
    <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2 lg:flex-row lg:items-center lg:justify-between lg:py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-row sm:items-center sm:gap-3">
        <p className="text-xs text-slate-600">
          {t('pagination.showing', { from, to, total: total.toLocaleString() })} {t('pagination.results')}
        </p>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-600">{t('pagination.rowsPerPage')}:</label>
          <Tooltip title={t('pagination.rowsPerPage')} description={t('pagination.rowsPerPageDescription')}>
            <select
              value={perPage}
              onChange={(event) => onPerPageChange(Number(event.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-base text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500 md:px-1.5 md:py-0.5 md:text-xs"
              aria-label={t('pagination.rowsPerPage')}
            >
              {PER_PAGE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Tooltip>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Tooltip title={t('pagination.previous')} description={t('pagination.previousPageDescription')}>
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="inline-flex h-11 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:opacity-40 md:h-auto md:px-2 md:py-0.5 md:text-xs"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            {t('actions.previous')}
          </button>
        </Tooltip>

        {getPageNumbers().map((page, index) =>
          page === '...' ? (
            <span key={`ellipsis-${index}`} className="px-1.5 py-0.5 text-xs text-slate-400">
              ...
            </span>
          ) : (
            <Tooltip key={page} title={t('pagination.page', { page })} description={t('pagination.goToPage', { page })}>
              <button
                type="button"
                onClick={() => onPageChange(page)}
                className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-sm font-medium md:h-6 md:w-6 md:text-xs ${
                  page === currentPage
                    ? 'bg-primary-600 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100'
                }`}
              >
                {page}
              </button>
            </Tooltip>
          )
        )}

        <Tooltip title={t('pagination.next')} description={t('pagination.nextPageDescription')}>
          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= lastPage}
            className="inline-flex h-11 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:opacity-40 md:h-auto md:px-2 md:py-0.5 md:text-xs"
          >
            {t('actions.next')}
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
