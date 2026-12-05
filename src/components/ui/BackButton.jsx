import { useTranslation } from 'react-i18next';
import Tooltip from './Tooltip';

/**
 * Compact, icon-only back control used on every detail / secondary page.
 * Visual: single chevron in a tight hit target. Destination name lives in
 * the navy tooltip / `aria-label` only (no visible text) so headers stay consistent.
 *
 * @param {() => void} onClick
 * @param {string} [label='Back']  Destination hint for tooltip + screen readers
 * @param {string} [className]
 */
export default function BackButton({ onClick, label, className = '' }) {
  const { t } = useTranslation('common');
  const hint = !label || label === 'Back' ? t('actions.back') : t('ui.backTo', { label });

  return (
    <Tooltip title={hint}>
      <button
        type="button"
        onClick={onClick}
        aria-label={hint}
        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 md:h-7 md:w-7 ${className}`}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
    </Tooltip>
  );
}
