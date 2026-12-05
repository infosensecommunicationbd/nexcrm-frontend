import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useState } from 'react';
import { LABELS } from '../../constants/labels';
import LoadingState from '../ui/LoadingState';

const DATASET_PAGE_SIZE = 10;
const BAR_COLORS = {
  blue: 'bg-primary-500',
  green: 'bg-green-500',
  yellow: 'bg-amber-500',
  red: 'bg-red-500',
  gray: 'bg-slate-400',
};

function getDisplayValue(value) {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (Array.isArray(value)) {
    return value.join(', ');
  }

  if (typeof value === 'object') {
    return value.name || value.full_name || value.title || value.label || '-';
  }

  return String(value);
}

function getDatasetValue(column, row) {
  if (!column.render) {
    return getDisplayValue(row[column.key]);
  }

  const rendered = column.render(row[column.key], row);
  if (typeof rendered === 'string' || typeof rendered === 'number') {
    return String(rendered);
  }

  return getDisplayValue(row[column.key]);
}

export default function ReportView({
  data = [],
  stages = [],
  stageKey = 'stage',
  stageColors = {},
  valueKey,
  chartType = 'horizontal_bar',
  metrics = [{ field: '__count__', aggregation: 'count' }],
  breakdownBy = '',
  columns = [],
  loading = false,
  // Noun for the grouping dimension (e.g. "stages", "industries", "categories").
  // Defaults to "stages" since most report views group by a pipeline stage.
  dimensionLabel = 'stages',
}) {
  const { t } = useTranslation('views');
  const [tab, setTab] = useState('summary');
  const [datasetPage, setDatasetPage] = useState(1);

  useEffect(() => {
    setDatasetPage(1);
  }, [data, tab]);

  // Effective stages: use provided stages if available, otherwise derive from data
  const effectiveStages = useMemo(() => {
    if (stages && stages.length > 0) return stages;
    const seen = new Map();
    data.forEach((item) => {
      const raw = item[stageKey];
      const key = raw === null || raw === undefined || raw === '' ? '(No value)' : String(raw);
      if (!seen.has(key)) {
        seen.set(key, { value: key, label: key });
      }
    });
    return Array.from(seen.values());
  }, [stages, data, stageKey]);

  const summary = useMemo(() => {
    const grouped = {};
    effectiveStages.forEach((stage) => {
      grouped[stage.value] = { label: stage.label, count: 0, total: 0 };
    });

    data.forEach((item) => {
      const raw = item[stageKey];
      const stageValue = raw === null || raw === undefined || raw === '' ? '(No value)' : String(raw);
      if (!grouped[stageValue]) {
        return;
      }

      grouped[stageValue].count += 1;
      if (valueKey) {
        grouped[stageValue].total += Number(item[valueKey]) || 0;
      }
    });

    return grouped;
  }, [data, stageKey, effectiveStages, valueKey]);

  const maxCount = Math.max(...Object.values(summary).map((entry) => entry.count), 1);
  const datasetColumns = (columns.length > 0 ? columns : Object.keys(data[0] || {}).map((key) => ({ key, label: key })))
    .filter((column) => column.key !== 'actions')
    .slice(0, 6);

  const datasetStart = (datasetPage - 1) * DATASET_PAGE_SIZE;
  const datasetRows = data.slice(datasetStart, datasetStart + DATASET_PAGE_SIZE);
  const datasetLastPage = Math.max(1, Math.ceil(data.length / DATASET_PAGE_SIZE));
  const totalValue = Object.values(summary).reduce((sum, entry) => sum + entry.total, 0);

  if (loading) {
    return <LoadingState message={t('common:actions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">{t('views:report.noRecords')}</p>
          <p className="mt-1 text-sm text-slate-500">{t('views:report.adjustFilters')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:report.totalRecords')}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{data.length.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Distinct {dimensionLabel}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{stages.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:report.largestSegment')}</p>
          <p className="mt-1 text-lg font-semibold text-slate-900">
            {Object.values(summary).sort((left, right) => right.count - left.count)[0]?.label || '-'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:cards.totalValue')}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{valueKey ? totalValue.toLocaleString() : '-'}</p>
        </div>
      </div>

      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
        <button
          type="button"
          onClick={() => setTab('summary')}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 ${
            tab === 'summary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          {t('views:report.summarized')}
        </button>
        <button
          type="button"
          onClick={() => setTab('dataset')}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 ${
            tab === 'dataset' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          {t('views:report.unsummarized')}
        </button>
      </div>

      {tab === 'summary' ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-900">Distribution by {stageKey}</h3>
            <div className="mt-6 space-y-4">
              {stages.map((stage) => {
                const entry = summary[stage.value] || { count: 0, total: 0 };
                const percentage = maxCount > 0 ? (entry.count / maxCount) * 100 : 0;
                const barColor = BAR_COLORS[stageColors[stage.value]] || BAR_COLORS.gray;

                return (
                  <div key={stage.value} className="grid gap-3 md:grid-cols-[11rem,1fr,6rem] md:items-center">
                    <span className="truncate text-sm text-slate-700">{stage.label}</span>
                    <div className="overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`flex h-6 items-center justify-end rounded-full pe-2 text-xs font-semibold text-white ${barColor}`}
                        style={{ width: `${Math.max(percentage, entry.count > 0 ? 6 : 0)}%` }}
                      >
                        {entry.count > 0 ? entry.count : ''}
                      </div>
                    </div>
                    <span className="text-end text-sm font-medium text-slate-500">
                      {valueKey ? entry.total.toLocaleString() : `${entry.count} items`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full border-separate border-spacing-0">
              <thead className="bg-slate-50">
                <tr>
                  <th className="border-b border-slate-200 px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:report.stage')}</th>
                  <th className="border-b border-slate-200 px-4 py-3 text-end text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:report.count')}</th>
                  <th className="border-b border-slate-200 px-4 py-3 text-end text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:report.ofTotal')}</th>
                  {valueKey ? (
                    <th className="border-b border-slate-200 px-4 py-3 text-end text-xs font-semibold uppercase tracking-wide text-slate-500">{t('views:cards.totalValue')}</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="bg-white">
                {stages.map((stage) => {
                  const entry = summary[stage.value] || { count: 0, total: 0 };
                  const percentage = data.length > 0 ? ((entry.count / data.length) * 100).toFixed(1) : '0.0';

                  return (
                    <tr key={stage.value} className="hover:bg-slate-50">
                      <td className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700">{stage.label}</td>
                      <td className="border-b border-slate-100 px-4 py-3 text-end text-sm font-medium text-slate-900">{entry.count}</td>
                      <td className="border-b border-slate-100 px-4 py-3 text-end text-sm text-slate-500">{percentage}%</td>
                      {valueKey ? (
                        <td className="border-b border-slate-100 px-4 py-3 text-end text-sm font-medium text-slate-900">
                          {entry.total.toLocaleString()}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">{t('views:report.unsummarized')}</p>
            <p className="mt-1 text-sm text-slate-500">
              Showing records {(datasetStart + 1).toLocaleString()}-{Math.min(datasetStart + DATASET_PAGE_SIZE, data.length).toLocaleString()} of {data.length.toLocaleString()}.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0">
              <thead className="bg-slate-50">
                <tr>
                  {datasetColumns.map((column) => (
                    <th key={column.key} className="border-b border-slate-200 px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white">
                {datasetRows.map((row, index) => (
                  <tr key={row.id || index} className="hover:bg-slate-50">
                    {datasetColumns.map((column) => (
                      <td key={column.key} className="border-b border-slate-100 px-4 py-3 text-sm text-slate-700">
                        <span className="block max-w-[16rem] truncate">
                          {getDatasetValue(column, row)}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3">
            <button
              type="button"
              onClick={() => setDatasetPage((current) => Math.max(1, current - 1))}
              disabled={datasetPage === 1}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('common:actions.previous')}
            </button>
            <p className="text-sm text-slate-600">
              Page <span className="font-medium">{datasetPage}</span> of <span className="font-medium">{datasetLastPage}</span>
            </p>
            <button
              type="button"
              onClick={() => setDatasetPage((current) => Math.min(datasetLastPage, current + 1))}
              disabled={datasetPage === datasetLastPage}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('common:actions.next')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
