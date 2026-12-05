import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';
import { OPERATOR_OPTIONS } from './advancedFilterRules';

export default function AdvancedFiltersDrawer({
  isOpen,
  onClose,
  availableFields = [],
  activeFilters = [],
  onFiltersChange,
}) {
  const { t } = useTranslation('records');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(activeFilters);

  useEffect(() => {
    if (isOpen) {
      setFilters(activeFilters);
    }
  }, [activeFilters, isOpen]);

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

  const filteredFields = useMemo(
    () => availableFields.filter((field) => field.label.toLowerCase().includes(search.toLowerCase())),
    [availableFields, search]
  );

  if (!isOpen) {
    return null;
  }

  const addFilter = (field) => {
    const nextFilters = [
      ...filters,
      {
        id: Date.now(),
        field: field.key,
        label: field.label,
        operator: 'is',
        value: '',
        logic: filters.length > 0 ? 'AND' : undefined,
      },
    ];

    setFilters(nextFilters);
    onFiltersChange?.(nextFilters);
  };

  const removeFilter = (id) => {
    const nextFilters = filters.filter((filter) => filter.id !== id);
    setFilters(nextFilters);
    onFiltersChange?.(nextFilters);
  };

  const updateFilter = (id, key, value) => {
    const nextFilters = filters.map((filter) => (filter.id === id ? { ...filter, [key]: value } : filter));
    setFilters(nextFilters);
    onFiltersChange?.(nextFilters);
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[92]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex max-h-[100dvh] w-full max-w-[28rem] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">{t('common:actions.advancedFilters')}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('filters.drawerSubtitle')}</p>
            </div>
            <button
              onClick={onClose}
              aria-label={t('filters.closeDrawer')}
              className="-me-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 sm:-me-1"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div className="space-y-6">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold text-slate-900">{t('filters.filterRules')}</p>
                  {/* Compact info: the full explanation lives in a hover tooltip
                      so the panel stays short and uncluttered. */}
                  <span className="group relative inline-flex">
                    <svg
                      className="h-4 w-4 cursor-help text-slate-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path strokeLinecap="round" d="M12 11v5M12 8h.01" />
                    </svg>
                    <span className="sr-only">{t('filters.howItWorks')}</span>
                    <span className="pointer-events-none absolute start-1/2 top-6 z-10 hidden w-60 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-normal leading-relaxed text-white shadow-lg group-hover:block">
                      {t('filters.howItWorksBody')}
                    </span>
                  </span>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {t('filters.activeCount', { count: filters.length })}
                </span>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">{t('filters.activeFilters')}</h3>
                  {filters.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFilters([]);
                        onFiltersChange?.([]);
                      }}
                      className="text-sm font-medium text-slate-500 hover:text-slate-700"
                    >
                      {t('common:actions.clearAll')}
                    </button>
                  ) : null}
                </div>

                {filters.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
                    <p className="text-sm text-slate-500">{t('filters.noFiltersYet')}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filters.map((filter, index) => (
                      <div key={filter.id} className="rounded-xl border border-slate-200 bg-white p-4">
                        {index > 0 ? (
                          <div className="mb-3 flex items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('filters.logic')}</span>
                            <select
                              value={filter.logic || 'AND'}
                              onChange={(event) => updateFilter(filter.id, 'logic', event.target.value)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-2 text-base font-medium text-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-500 md:py-1 md:text-xs"
                            >
                              <option value="AND">AND</option>
                              <option value="OR">OR</option>
                            </select>
                          </div>
                        ) : null}

                        <div className="space-y-3">
                          <p className="text-sm font-medium text-slate-900">{filter.label}</p>

                          <div className="grid gap-3 sm:grid-cols-[9rem,1fr]">
                            <select
                              value={filter.operator}
                              onChange={(event) => updateFilter(filter.id, 'operator', event.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100 md:py-2 md:text-sm"
                            >
                              {OPERATOR_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.labelKey ? t(option.labelKey) : option.label}
                                </option>
                              ))}
                            </select>

                            {!['is_empty', 'is_not_empty'].includes(filter.operator) ? (
                              <input
                                type="text"
                                value={filter.value}
                                onChange={(event) => updateFilter(filter.id, 'value', event.target.value)}
                                placeholder={t('filters.enterValue')}
                                className="rounded-lg border border-slate-200 px-3 py-2.5 text-base text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100 md:py-2 md:text-sm"
                              />
                            ) : (
                              <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-sm text-slate-400">
                                {t('filters.noValueNeeded')}
                              </div>
                            )}
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeFilter(filter.id)}
                              className="text-sm font-medium text-red-600 hover:text-red-700"
                            >
                              {t('filters.removeFilter')}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-semibold text-slate-900">{t('filters.addFilter')}</h3>
                </div>
                <div className="space-y-4 p-4">
                  <div className="relative">
                    <input
                      type="text"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={t('filters.searchProperties')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2.5 pe-10 text-base text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100 md:text-sm"
                    />
                    <svg className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>

                  <div className="max-h-72 overflow-y-auto">
                    {filteredFields.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
                        {t('filters.noMatchingProperties')}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {filteredFields.map((field) => (
                          <button
                            key={field.key}
                            onClick={() => addFilter(field)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 md:py-2"
                          >
                            <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                            </svg>
                            <span>{field.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Safe-area padding keeps "Apply Filters" clear of the iOS home indicator. */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
            <button
              onClick={() => {
                setFilters([]);
                onFiltersChange?.([]);
              }}
              className="inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-slate-600 hover:text-slate-800 sm:h-auto sm:px-0"
            >
              {t('common:actions.clearAll')}
            </button>
            <button
              onClick={onClose}
              className="inline-flex h-11 items-center rounded-lg bg-primary-600 px-4 text-sm font-medium text-white hover:bg-primary-700 sm:h-auto sm:py-2"
            >
              {t('filters.applyFilters')}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
