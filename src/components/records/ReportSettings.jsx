import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';

const CHART_TYPES = [
  {
    id: 'horizontal_bar',
    labelKey: 'settings.chart.horizontalBar',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" d="M3 6h10M3 12h16M3 18h7" />
      </svg>
    ),
  },
  {
    id: 'vertical_bar',
    labelKey: 'settings.chart.verticalBar',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" d="M6 20V10m6 10V4m6 16v-8" />
      </svg>
    ),
  },
  {
    id: 'line',
    labelKey: 'settings.chart.line',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8" />
      </svg>
    ),
  },
  {
    id: 'area',
    labelKey: 'settings.chart.area',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8v11H3z" />
      </svg>
    ),
  },
  {
    id: 'donut',
    labelKey: 'settings.chart.donut',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4" />
      </svg>
    ),
  },
  {
    id: 'pie',
    labelKey: 'settings.chart.pie',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v9h9A9 9 0 1 1 12 3z" />
      </svg>
    ),
  },
  {
    id: 'number',
    labelKey: 'settings.chart.kpiNumber',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <text x="12" y="17" textAnchor="middle" fontSize="14" fill="currentColor" stroke="none">1</text>
        <rect x="3" y="3" width="18" height="18" rx="9" />
      </svg>
    ),
  },
  {
    id: 'gauge',
    labelKey: 'settings.chart.gauge',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <path strokeLinecap="round" d="M4 15a8 8 0 0 1 16 0M12 15l4-5" />
      </svg>
    ),
  },
  {
    id: 'matrix',
    labelKey: 'settings.chart.matrix',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-5 w-5">
        <rect x="4" y="4" width="6" height="6" />
        <rect x="14" y="4" width="6" height="6" />
        <rect x="4" y="14" width="6" height="6" />
        <rect x="14" y="14" width="6" height="6" />
      </svg>
    ),
  },
];

const AGGREGATIONS = [
  { value: 'count', labelKey: 'settings.agg.count' },
  { value: 'sum', labelKey: 'settings.agg.sum' },
  { value: 'average', labelKey: 'settings.agg.average' },
  { value: 'min', labelKey: 'settings.agg.minimum' },
  { value: 'max', labelKey: 'settings.agg.maximum' },
];

function InfoIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
    </svg>
  );
}

function SectionHeader({ title }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">
      <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
        <path strokeLinecap="round" d="M19 9l-7 7-7-7" />
      </svg>
      {title}
    </div>
  );
}

export default function ReportSettings({
  isOpen,
  onClose,
  chartType = 'horizontal_bar',
  onChartTypeChange,
  metrics = [{ field: '__count__', aggregation: 'count' }],
  onMetricsChange,
  dimension = '',
  onDimensionChange,
  breakdownBy = '',
  onBreakdownByChange,
  dimensionOptions = [],
  metricFieldOptions = [],
}) {
  const { t } = useTranslation('records');
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (e) => e.key === 'Escape' && onClose?.();
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateMetric = (index, patch) => {
    const next = metrics.map((m, i) => (i === index ? { ...m, ...patch } : m));
    onMetricsChange?.(next);
  };

  const removeMetric = (index) => {
    if (metrics.length <= 1) return;
    onMetricsChange?.(metrics.filter((_, i) => i !== index));
  };

  const addMetric = () => {
    onMetricsChange?.([...metrics, { field: '__count__', aggregation: 'count' }]);
  };

  const fieldOptions = [
    { value: '__count__', label: t('settings.countRecords') },
    ...metricFieldOptions,
  ];

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex w-full max-w-[28rem] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-slate-900">{t('settings.reportSettings')}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('settings.closeReport')}
              className="text-slate-400 transition-colors hover:text-slate-600"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <p className="mb-5 text-sm text-slate-500">{t('settings.reportSubtitle')}</p>

            {/* Define */}
            <section className="mb-6">
              <SectionHeader title={t('settings.define')} />
              <div className="mt-4">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{t('settings.chartType')}</h4>
                <div className="grid grid-cols-5 gap-2">
                  {CHART_TYPES.map((type) => {
                    const active = chartType === type.id;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => onChartTypeChange?.(type.id)}
                        title={t(type.labelKey)}
                        className={`flex aspect-square items-center justify-center rounded-lg border transition-colors ${
                          active
                            ? 'border-primary-400 bg-primary-50 text-primary-600'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600'
                        }`}
                      >
                        {type.icon}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5">
                <h4 className="text-sm font-semibold text-slate-900">{t('settings.properties')}</h4>
                <p className="mb-3 text-xs text-slate-500">{t('settings.propertiesHint')}</p>
                <div className="space-y-3">
                  {metrics.map((metric, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={metric.field}
                          onChange={(e) => updateMetric(idx, { field: e.target.value })}
                          className="flex-1 rounded-lg border border-slate-200 bg-primary-50/60 px-3 py-2 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        >
                          {fieldOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {metrics.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeMetric(idx)}
                            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            aria-label={t('settings.removeMetric')}
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                            </svg>
                          </button>
                        ) : null}
                      </div>
                      <select
                        value={metric.aggregation}
                        onChange={(e) => updateMetric(idx, { aggregation: e.target.value })}
                        disabled={metric.field === '__count__'}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:cursor-not-allowed"
                      >
                        {AGGREGATIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.labelKey ? t(opt.labelKey) : opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addMetric}
                  className="mt-3 text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  {t('settings.addProperty')}
                </button>
              </div>
            </section>

            {/* Group */}
            <section>
              <SectionHeader title={t('settings.group')} />
              <div className="mt-4 space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <label htmlFor="dimension" className="text-sm font-medium text-slate-800">{t('settings.dimension')}</label>
                    <InfoIcon />
                  </div>
                  <select
                    id="dimension"
                    value={dimension}
                    onChange={(e) => onDimensionChange?.(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">{t('settings.none')}</option>
                    {dimensionOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <label htmlFor="breakdown" className="text-sm font-medium text-slate-800">{t('settings.breakDownBy')}</label>
                    <InfoIcon />
                  </div>
                  <select
                    id="breakdown"
                    value={breakdownBy}
                    onChange={(e) => onBreakdownByChange?.(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">{t('settings.none')}</option>
                    {dimensionOptions
                      .filter((opt) => opt.value !== dimension)
                      .map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
