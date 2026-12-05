import { useTranslation } from 'react-i18next';

// Default illustration — an inbox/envelope. Callers should pass a context-relevant
// `icon` (an SVG path `d`) so a Leads/Deals/Tickets empty state doesn't show an
// envelope. Kept as the default for backwards compatibility.
const DEFAULT_ICON = 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4';

export default function EmptyState({ title, description, icon = DEFAULT_ICON, action }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-200/80">
        <svg className="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={icon} />
        </svg>
      </div>
      <h3 className="text-base font-semibold text-slate-800 md:text-sm">{title || t('states.noData')}</h3>
      {description && <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500 md:text-xs">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
