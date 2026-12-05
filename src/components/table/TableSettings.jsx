import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { LABELS } from '../../constants/labels';
import OverlayPortal from '../ui/OverlayPortal';

// Label getters so the options resolve in the active language at render
// time (a plain module-level snapshot would freeze the load-time language).
const ROW_HEIGHT_OPTIONS = [
  { value: 'compact', get label() { return LABELS.COMPACT; } },
  { value: 'default', get label() { return LABELS.DEFAULT; } },
  { value: 'comfortable', get label() { return LABELS.COMFORTABLE; } },
];

const PER_PAGE_OPTIONS = [25, 50, 100];

export default function TableSettings({
  isOpen,
  onClose,
  perPage = 25,
  onPerPageChange,
  rowHeight = 'default',
  onRowHeightChange,
  zebraStriping = false,
  onZebraStripingChange,
}) {
  const { t } = useTranslation('common');
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex max-h-[100dvh] w-full max-w-80 flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-slate-900">{LABELS.TABLE_SETTINGS}</h2>
            <button
              onClick={onClose}
              aria-label={t('table.closeTableSettings')}
              className="-me-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 sm:-me-1"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-6">
            <div>
              <h3 className="mb-1 flex items-center gap-1 text-sm font-semibold text-slate-900">
                {LABELS.ROWS_PER_PAGE}
              </h3>
              <div className="mt-3 space-y-2">
                {PER_PAGE_OPTIONS.map((option) => (
                  <label key={option} className="group flex min-h-[44px] cursor-pointer items-center gap-3 sm:min-h-0">
                    <input
                      type="radio"
                      name="perPage"
                      value={option}
                      checked={perPage === option}
                      onChange={() => onPerPageChange?.(option)}
                      className="h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-slate-700 group-hover:text-slate-900">{t('table.perPageOption', { count: option })}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-1 flex items-center gap-1 text-sm font-semibold text-slate-900">
                {LABELS.ROW_HEIGHT}
              </h3>
              <div className="mt-3 space-y-2">
                {ROW_HEIGHT_OPTIONS.map((option) => (
                  <label key={option.value} className="group flex min-h-[44px] cursor-pointer items-center gap-3 sm:min-h-0">
                    <input
                      type="radio"
                      name="rowHeight"
                      value={option.value}
                      checked={rowHeight === option.value}
                      onChange={() => onRowHeightChange?.(option.value)}
                      className="h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-slate-700 group-hover:text-slate-900">{option.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">{LABELS.ZEBRA_STRIPING}</h3>
                <button
                  onClick={() => onZebraStripingChange?.(!zebraStriping)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    zebraStriping ? 'bg-primary-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform"
                    style={{ transform: zebraStriping ? 'translateX(18px)' : 'translateX(2px)' }}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
