import { useCallback, useEffect, useState } from 'react';
import { Button, RecordsView } from '../../components';
import Modal from '../../components/ui/Modal';
import StarRating from '../../components/ui/StarRating';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import feedbackService from '../../services/feedbackService';
import { useTranslation } from 'react-i18next';

const CATEGORY_KEYS = ['feature', 'bug', 'ux', 'performance', 'other'];

const categoryFilterOptions = (t) => [
  { value: '', label: t('feedback.allCategories') },
  ...CATEGORY_KEYS.map((value) => ({ value, label: t(`feedback.categories.${value}`) })),
];

const ratingFilterOptions = (t) => [
  { value: '', label: t('feedback.allRatings') },
  ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: t('feedback.stars', { count: n }) })),
];

function readList(res, page) {
  const payload = res?.data ?? {};
  const items = payload.items ?? payload.data ?? [];
  const p = payload.pagination ?? payload;
  return {
    items,
    pagination: {
      current_page: p.current_page ?? page,
      last_page: p.last_page ?? 1,
      per_page: p.per_page ?? items.length ?? 20,
      total: p.total ?? items.length,
    },
  };
}

export default function FeedbackList() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ category: '', rating: '' });
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);
  const [summary, setSummary] = useState(null);

  const fetchRows = useCallback(() => {
    setLoading(true);
    setError(null);
    feedbackService.adminList({ search, ...filterValues, page })
      .then((res) => {
        const { items, pagination: pg } = readList(res, page);
        setRows(items);
        setPagination(pg);
        setSummary(res?.data?.summary ?? null);
      })
      .catch((e) => setError(getErrorMessage(e, { action: 'load', entity: 'feedback' })))
      .finally(() => setLoading(false));
  }, [search, filterValues, page]);

  useEffect(() => {
    const t = setTimeout(fetchRows, 300);
    return () => clearTimeout(t);
  }, [fetchRows]);

  const columns = [
    { key: 'rating', label: t('feedback.rating'), sortable: false, render: (v) => <StarRating value={Number(v) || 0} readOnly showValue size={16} /> },
    { key: 'category', label: t('feedback.category'), sortable: false, render: (v) => (CATEGORY_KEYS.includes(v) ? t(`feedback.categories.${v}`) : v || '—') },
    { key: 'details', label: t('feedback.details'), sortable: false, render: (v) => <span className="line-clamp-2 text-sm text-gray-700">{v || '—'}</span> },
    {
      key: 'user', label: t('shared.user'), sortable: false,
      render: (_, r) => (
        <div>
          <p className="text-sm text-gray-700">{r.user?.name || '—'}</p>
          <p className="text-xs text-gray-400">{r.user?.email}</p>
        </div>
      ),
    },
    { key: 'organization', label: t('shared.organization'), sortable: false, render: (_, r) => r.organization?.name || '—' },
    { key: 'created_at', label: t('feedback.submitted'), sortable: false, render: (v) => formatDate(v) },
    {
      key: 'actions', label: '', sortable: false,
      render: (_, r) => (
        <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setActive(r); }}>
          {tc('actions.view')}
        </Button>
      ),
    },
  ];

  // Page-only fallback math (used when the backend `summary` is unavailable).
  const pageRatings = (rows || []).map((r) => Number(r.rating) || 0).filter((n) => n > 0);
  const pageAvgRating = pageRatings.length
    ? (pageRatings.reduce((sum, n) => sum + n, 0) / pageRatings.length).toFixed(1)
    : '—';

  // Whole-dataset, filter-aware totals from the backend `summary` (falls back to
  // current-page math only if the API is older). Never "this page" math.
  const avgRating = summary?.avg_rating != null
    ? Number(summary.avg_rating).toFixed(1)
    : pageAvgRating;
  const metrics = [
    { label: t('feedback.total'), value: summary?.total ?? pagination?.total ?? (rows || []).length },
    { label: t('feedback.avgRating'), value: avgRating },
    { label: t('feedback.bugReports'), value: summary?.bugs ?? (rows || []).filter((r) => r.category === 'bug').length },
    { label: t('feedback.featureRequests'), value: summary?.features ?? (rows || []).filter((r) => r.category === 'feature').length },
  ];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RecordsView
          moduleLabel={t('feedback.moduleLabel')}
          storageKey="super-admin-feedback"
          columns={columns}
          data={rows}
          loading={loading}
          error={error}
          onRetry={fetchRows}
          emptyMessage={t('feedback.emptyMessage')}
          pagination={pagination}
          onPageChange={(p) => setPage(p)}
          search={search}
          onSearchChange={(v) => { setSearch(v); setPage(1); }}
          searchPlaceholder={t('feedback.searchPlaceholder')}
          filters={[
            { key: 'category', label: t('feedback.category'), options: categoryFilterOptions(t) },
            { key: 'rating', label: t('feedback.rating'), options: ratingFilterOptions(t) },
          ]}
          filterValues={filterValues}
          onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
          allowedViewTypes={['table']}
          metrics={metrics}
        />
      </div>

      {active && (
        <Modal isOpen onClose={() => setActive(null)} title={t('feedback.modalTitle')} size="md">
          <div className="space-y-3">
            <StarRating value={Number(active.rating) || 0} readOnly showValue size={22} />
            <p className="text-xs text-gray-500">
              {(CATEGORY_KEYS.includes(active.category) ? t(`feedback.categories.${active.category}`) : active.category || t('feedback.uncategorized'))} · {active.context || '—'}
            </p>
            <p className="whitespace-pre-wrap text-sm text-gray-700">{active.details || t('feedback.noDetails')}</p>
            <p className="text-xs text-gray-400">
              {[active.user?.name, active.user?.email, active.organization?.name, formatDateTime(active.created_at)]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
