/**
 * Read-only label/value row used in detail "Information" cards and Record meta.
 * `value` may be a string or any node (Badge, link, etc.).
 */
export function FieldRow({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="text-sm font-medium text-slate-700">
        {value === null || value === undefined || value === '' ? <span className="text-slate-400">--</span> : value}
      </div>
    </div>
  );
}

/**
 * Responsive grid for FieldRows — tight row gap, generous column gap, matching
 * the Projects overview info grid.
 */
export function FieldGrid({ children, className = '' }) {
  return (
    <div className={`grid grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {children}
    </div>
  );
}

export default FieldRow;
