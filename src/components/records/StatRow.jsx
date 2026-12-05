import Tooltip from '../ui/Tooltip';

/**
 * Compact clickable stat tile (icon + value + label, optional subtitle/progress).
 * Lifted from the Projects overview so every record page shows stats identically.
 *
 * stat = { key, label, value, subtitle, icon (svg path d), bg, iconColor,
 *          progress (0-100), onClick }
 */
export function StatTile({ label, value, subtitle, icon, bg = 'bg-primary-50', iconColor = 'text-primary-700', progress, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  const labelNode = (
    <p className="truncate text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
  );
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`rounded-xl border border-slate-200/90 bg-white p-2.5 text-start shadow-sm transition-all ${
        onClick ? 'hover:border-primary-300 hover:shadow focus:outline-none focus:ring-2 focus:ring-primary-100' : ''
      }`}
    >
      <div className="flex items-center gap-2">
        {icon && (
          <div className={`hidden rounded-lg p-1.5 sm:block ${bg}`}>
            <svg className={`h-3.5 w-3.5 ${iconColor}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
            </svg>
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-bold tabular-nums tracking-tight text-slate-800 sm:text-lg">{value}</p>
          {typeof label === 'string' ? <Tooltip title={label}>{labelNode}</Tooltip> : labelNode}
        </div>
      </div>
      {subtitle && <p className="mt-1 text-[10px] text-slate-400">{subtitle}</p>}
      {progress != null && (
        <div className="mt-1.5 h-1 w-full rounded-full bg-slate-100">
          <div className={`h-1 rounded-full ${progress > 90 ? 'bg-rose-500' : progress > 70 ? 'bg-orange-500' : 'bg-primary-500'}`} style={{ width: `${progress}%` }} />
        </div>
      )}
    </Tag>
  );
}

/**
 * Row of stat tiles. Default grid scales 2 → 4 → 6 columns; override via
 * `className` for entities with more/fewer tiles.
 */
export function StatRow({ stats = [], className = 'grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6' }) {
  if (!stats.length) return null;
  return (
    <div className={className}>
      {stats.map(({ key, ...rest }) => <StatTile key={key ?? rest.label} {...rest} />)}
    </div>
  );
}

export default StatRow;
