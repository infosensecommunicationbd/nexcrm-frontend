// Shared presentational primitives for document lists — used by the central
// Documents page and the per-record Documents tab so both render identically.

export function DocumentRow({ icon, title, subtitle, children }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800">{title}</p>
        <p className="truncate text-xs text-slate-400">{subtitle}</p>
      </div>
      <div className="flex items-center gap-3 text-xs">{children}</div>
    </div>
  );
}

export function DocumentAction({ children, onClick, danger }) {
  return (
    <button type="button" onClick={onClick} className={danger ? 'text-red-500 hover:text-red-700' : 'text-slate-500 hover:text-primary-600'}>{children}</button>
  );
}
