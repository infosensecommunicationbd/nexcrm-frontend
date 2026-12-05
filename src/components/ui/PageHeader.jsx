import { usePageTitle } from '../../contexts/PageTitleContext';

/**
 * Compact page chrome: optional BackButton (via leftActions), title, and
 * right-side actions. When nothing visual is provided, still sets the browser
 * title via `usePageTitle` and renders nothing.
 */
export default function PageHeader({ title, description, actions, leftActions }) {
  usePageTitle(title);

  const hasVisual = Boolean(actions || leftActions || title);
  if (!hasVisual) return null;

  // Title-only callers only need the browser tab title (no visual band).
  if (!actions && !leftActions) return null;

  return (
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {leftActions}
        {title ? (
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900">{title}</h1>
            {description ? <p className="truncate text-xs text-slate-500">{description}</p> : null}
          </div>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div> : null}
    </div>
  );
}
