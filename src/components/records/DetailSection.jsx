import Card from '../ui/Card';

/**
 * Standard section card for record detail pages.
 * Compact title + optional right-side actions, consistent padding.
 */
export default function DetailSection({
  title,
  description,
  actions,
  children,
  className = '',
  bodyClassName = '',
  noPad = false,
}) {
  return (
    <Card className={`!p-0 overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <div className="min-w-0">
            {title ? (
              <h3 className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">
                {title}
              </h3>
            ) : null}
            {description ? (
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </div>
      )}
      <div className={noPad ? bodyClassName : `px-3 py-2.5 ${bodyClassName}`}>{children}</div>
    </Card>
  );
}

/**
 * Canonical detail body layout: main (2/3) + sidebar (1/3), compact gaps.
 */
export function DetailLayout({ main, sidebar, className = '' }) {
  return (
    <div className={`grid grid-cols-1 gap-3 lg:grid-cols-3 ${className}`}>
      <div className="min-w-0 space-y-3 lg:col-span-2">{main}</div>
      {sidebar != null ? <div className="min-w-0 space-y-3">{sidebar}</div> : null}
    </div>
  );
}

/**
 * Compact field grid used inside DetailSection bodies.
 */
export function DetailFieldGrid({ children, className = '' }) {
  return (
    <div className={`grid gap-x-5 gap-y-2.5 sm:grid-cols-2 ${className}`}>
      {children}
    </div>
  );
}
