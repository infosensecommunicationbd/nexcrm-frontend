import { useTranslation } from 'react-i18next';

export default function MetricsPanel({
  isOpen,
  metrics = [],
  title,
  description,
  onConfigure,
}) {
  const { t } = useTranslation('records');
  const resolvedTitle = title ?? t('detail.metricsTitle');
  if (!isOpen || metrics.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{resolvedTitle}</p>
          {description ? <p className="truncate text-xs text-slate-400">{description}</p> : null}
        </div>
        {onConfigure ? (
          <button
            type="button"
            onClick={onConfigure}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 transition-colors hover:border-slate-300 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
            aria-label={t('detail.configureMetrics')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="min-w-0 rounded-lg border border-slate-100 bg-gradient-to-b from-slate-50 to-white px-3 py-2.5"
          >
            <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">{metric.label}</p>
            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums tracking-tight text-slate-900 sm:text-xl">
              {typeof metric.value === 'number' ? metric.value.toLocaleString() : metric.value}
            </p>
            {metric.change !== undefined ? (
              <p className={`mt-0.5 text-[11px] font-medium ${metric.change > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {metric.change > 0 ? '+' : ''}
                {metric.change}%
              </p>
            ) : null}
            {metric.hint ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{metric.hint}</p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
