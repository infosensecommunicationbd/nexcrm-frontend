/**
 * Shared chrome for every chart: a bordered white card with a title/subtitle
 * row, an optional right-hand slot (badge, legend toggle, total), and a
 * centered empty state. Keeps all charts visually consistent with
 * AdvancedDashboardChart.
 */
export default function ChartCard({ title, subtitle, headerRight, empty = false, emptyHint = 'Not enough data', minHeight = 180, className = '', children }) {
  return (
    <div className={`flex flex-col rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm ${className}`}>
      {(title || headerRight) && (
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            {title ? <h3 className="text-xs font-semibold text-slate-900">{title}</h3> : null}
            {subtitle ? <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p> : null}
          </div>
          {headerRight ? <div className="flex shrink-0 items-center gap-1.5">{headerRight}</div> : null}
        </div>
      )}

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 text-slate-400" style={{ minHeight }}>
          <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18M7 14l4-4 4 4 5-5" />
          </svg>
          <p className="text-xs">{emptyHint}</p>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
