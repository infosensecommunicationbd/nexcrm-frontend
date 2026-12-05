import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';

function InfoIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

/**
 * CalendarSettings — right-side drawer for calendar view.
 *
 * Props:
 *   isOpen, onClose
 *   dateField: string — field key used to place records on the calendar
 *   dateFieldOptions: Array<{ value, label }>
 *   onDateFieldChange(next)
 *   showWeekends: boolean
 *   onShowWeekendsChange(next)
 *   itemsPerDay: number (1..10)
 *   onItemsPerDayChange(next)
 *   defaultPeriod: 'month' | 'week'
 *   onDefaultPeriodChange(next)
 */
export default function CalendarSettings({
  isOpen,
  onClose,
  dateField = '',
  dateFieldOptions = [],
  onDateFieldChange,
  showWeekends = true,
  onShowWeekendsChange,
  itemsPerDay = 3,
  onItemsPerDayChange,
  defaultPeriod = 'month',
  onDefaultPeriodChange,
}) {
  const { t } = useTranslation('records');
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (e) => e.key === 'Escape' && onClose?.();
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex w-full max-w-[26rem] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-slate-900">{t('settings.calendarSettings')}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('settings.closeCalendar')}
              className="text-slate-400 transition-colors hover:text-slate-600"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {/* Calendar configuration */}
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.calendarConfiguration')}</h3>
                <InfoIcon />
              </div>
              <div className="relative">
                <select
                  value={dateField}
                  onChange={(e) => onDateFieldChange?.(e.target.value)}
                  className="w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 py-2 pe-9 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100"
                >
                  {dateFieldOptions.length === 0 ? (
                    <option value={dateField}>{dateField || t('settings.noDateFields')}</option>
                  ) : (
                    dateFieldOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))
                  )}
                </select>
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2">
                  <ChevronDownIcon />
                </span>
              </div>
            </div>

            {/* Default period */}
            <div className="mt-5">
              <div className="mb-2 flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.defaultView')}</h3>
                <InfoIcon />
              </div>
              <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                {['month', 'week'].map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => onDefaultPeriodChange?.(period)}
                    className={`px-4 py-1.5 text-xs font-medium capitalize transition-colors ${
                      defaultPeriod === period
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {period === 'month' ? t('settings.month') : t('settings.week')}
                  </button>
                ))}
              </div>
            </div>

            {/* Items per day */}
            <div className="mt-5">
              <div className="mb-2 flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.itemsPerDay')}</h3>
                <InfoIcon />
              </div>
              <input
                type="number"
                min={1}
                max={10}
                value={itemsPerDay}
                onChange={(e) => {
                  const next = Math.max(1, Math.min(10, Number(e.target.value) || 1));
                  onItemsPerDayChange?.(next);
                }}
                className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              <p className="mt-1 text-xs text-slate-500">{t('settings.itemsPerDayHint')}</p>
            </div>

            {/* Weekends */}
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-5">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.weekends')}</h3>
                <InfoIcon />
              </div>
              <button
                type="button"
                onClick={() => onShowWeekendsChange?.(!showWeekends)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  showWeekends ? 'bg-primary-600' : 'bg-slate-200'
                }`}
                aria-pressed={showWeekends}
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform"
                  style={{ transform: showWeekends ? 'translateX(18px)' : 'translateX(2px)' }}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
