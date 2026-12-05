import { useTranslation } from 'react-i18next';

export default function TableFilters({
  filters = [],
  filterValues = {},
  onFilterChange,
  onClear,
}) {
  const { t } = useTranslation('common');
  if (filters.length === 0) return null;

  const hasActiveFilters = Object.values(filterValues).some(
    (v) => v !== '' && v !== undefined && v !== null
  );

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-slate-50 border-b border-slate-200">
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('actions.filters')}:</span>
      <div className="flex items-center gap-2 flex-wrap">
        {filters.map((filter) => (
          <select
            key={filter.key}
            value={filterValues[filter.key] || ''}
            onChange={(e) => onFilterChange({ ...filterValues, [filter.key]: e.target.value })}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
          >
            {filter.options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        ))}
        {hasActiveFilters && (
          <button
            onClick={onClear}
            className="text-xs text-primary-600 hover:text-primary-700 font-medium ms-1"
          >
            {t('actions.clearAll')}
          </button>
        )}
      </div>
    </div>
  );
}
