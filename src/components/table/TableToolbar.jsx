import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';

const VIEW_TYPES = [
  { id: 'table', label: 'Table View', labelKey: 'table.tableView', icon: (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M3 18h18M3 6h18" />
    </svg>
  )},
  { id: 'board', label: 'Board View', labelKey: 'table.boardView', icon: (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
    </svg>
  )},
  { id: 'report', label: 'Report View', labelKey: 'table.reportView', icon: (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  )},
  { id: 'calendar', label: 'Calendar View', labelKey: 'table.calendarView', icon: (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  )},
];

export default function TableToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  filters = [],
  filterValues = {},
  onFilterChange,
  quickFilters = [],
  onExport,
  onEditColumns,
  onOpenSettings,
  selectedCount = 0,
  bulkActions = [],
  onSelectAll,
  onDeselectAll,
  totalCount = 0,
  viewType = 'table',
  onViewTypeChange,
  onSaveView,
}) {
  const { t } = useTranslation('common');
  const resolvedSearchPlaceholder = searchPlaceholder ?? `${t('actions.search')}...`;
  const viewLabel = (vt) => (vt.labelKey ? t(vt.labelKey, { defaultValue: vt.label }) : vt.label);
  const [showFilters, setShowFilters] = useState(false);
  const [showViewType, setShowViewType] = useState(false);
  const filterRef = useRef(null);
  const viewTypeRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilters(false);
      if (viewTypeRef.current && !viewTypeRef.current.contains(e.target)) setShowViewType(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const hasActiveFilters = Object.values(filterValues).some((v) => v !== '' && v !== undefined && v !== null);
  const activeViewType = VIEW_TYPES.find((v) => v.id === viewType) || VIEW_TYPES[0];

  return (
    <div className="border-b border-slate-200 bg-white">
      {/* Main toolbar row — wraps on small screens so nothing is clipped */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4 md:flex-nowrap">
        {/* Search — full width on its own row below md */}
        <div className="w-full min-w-0 md:max-w-sm md:flex-1">
          <div className="relative">
            <svg className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={resolvedSearchPlaceholder}
              className="block w-full rounded-lg border border-slate-200 py-2.5 ps-9 pe-3 text-base text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 md:py-1.5 md:text-sm"
            />
          </div>
        </div>

        {/* View Type dropdown */}
        <div className="relative" ref={viewTypeRef}>
          <button
            onClick={() => setShowViewType(!showViewType)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            {activeViewType.icon}
            <span className="hidden sm:inline">{viewLabel(activeViewType)}</span>
            <svg className="w-3 h-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {showViewType && (
            <div className="absolute start-0 top-full mt-1 w-56 max-w-[calc(100vw-1rem)] bg-white border border-slate-200 rounded-lg shadow-lg z-20 py-1">
              <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {t('actions.viewType')}
              </div>
              {VIEW_TYPES.map((vt) => (
                <button
                  key={vt.id}
                  onClick={() => { onViewTypeChange?.(vt.id); setShowViewType(false); }}
                  className={`flex items-center gap-2.5 w-full text-start px-3 py-2 text-sm hover:bg-slate-50 ${
                    viewType === vt.id ? 'text-primary-600 font-medium bg-primary-50' : 'text-slate-700'
                  }`}
                >
                  {vt.icon}
                  {viewLabel(vt)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Settings gear icon */}
        {onOpenSettings && (
          <Tooltip title={t('actions.tableSettings')}>
            <button
              onClick={onOpenSettings}
              className="inline-flex items-center justify-center w-8 h-8 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </Tooltip>
        )}

        <div className="hidden h-6 w-px bg-slate-200 md:block" />

        {/* Edit Columns */}
        {onEditColumns && (
          <button
            onClick={onEditColumns}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7" />
            </svg>
            {t('actions.editColumns')}
          </button>
        )}

        {/* Filters toggle */}
        {filters.length > 0 && (
          <div className="relative" ref={filterRef}>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border ${
                hasActiveFilters
                  ? 'text-primary-700 bg-primary-50 border-primary-200'
                  : 'text-slate-600 bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              {t('actions.filters')}
              {hasActiveFilters && (
                <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-primary-600 rounded-full">
                  {Object.values(filterValues).filter((v) => v !== '' && v !== undefined && v !== null).length}
                </span>
              )}
            </button>

            {showFilters && (
              <div className="absolute end-0 top-full mt-1 w-72 max-w-[calc(100vw-1rem)] bg-white border border-slate-200 rounded-lg shadow-lg z-20 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">{t('actions.filters')}</h3>
                  {hasActiveFilters && (
                    <button
                      onClick={() => {
                        const cleared = {};
                        filters.forEach((f) => { cleared[f.key] = ''; });
                        onFilterChange(cleared);
                      }}
                      className="text-xs text-primary-600 hover:text-primary-700 font-medium"
                    >
                      {t('actions.clearAll')}
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {filters.map((filter) => (
                    <div key={filter.key}>
                      <label className="block text-xs font-medium text-slate-600 mb-1">{filter.label}</label>
                      <select
                        value={filterValues[filter.key] || ''}
                        onChange={(e) => onFilterChange({ ...filterValues, [filter.key]: e.target.value })}
                        className="block w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      >
                        {filter.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sort indicator */}
        <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
          </svg>
          {t('actions.sort')}
        </button>

        <div className="hidden h-6 w-px bg-slate-200 md:block" />

        {/* Export */}
        {onExport && (
          <button
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {t('actions.export')}
          </button>
        )}

        {/* Save View */}
        {onSaveView && (
          <button
            onClick={onSaveView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            {t('actions.saveView')}
          </button>
        )}
      </div>

      {/* Quick filter chips row */}
      {quickFilters.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-2 border-t border-slate-100 overflow-x-auto">
          {quickFilters.map((qf) => (
            <div key={qf.key} className="relative shrink-0">
              <select
                value={filterValues[qf.key] || ''}
                onChange={(e) => onFilterChange({ ...filterValues, [qf.key]: e.target.value })}
                className={`appearance-none rounded-full border ps-3 pe-7 py-1 text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  filterValues[qf.key]
                    ? 'border-primary-200 bg-primary-50 text-primary-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {qf.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.value === '' ? qf.label : opt.label}</option>
                ))}
              </select>
              <svg
                className="absolute end-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none"
                fill="none" viewBox="0 0 24 24" stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          ))}

          <button className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-slate-500 hover:text-slate-700 rounded-full hover:bg-slate-50 shrink-0">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {t('actions.more')}
          </button>

          <button className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-slate-500 hover:text-slate-700 rounded-full hover:bg-slate-50 shrink-0">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            {t('actions.advancedFilters')}
          </button>
        </div>
      )}

      {/* Bulk actions bar */}
      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-4">
          <span className="text-sm font-semibold text-slate-700 shrink-0">
            {t('table.selected', { count: selectedCount })}
          </span>

          {onSelectAll && totalCount > selectedCount && (
            <button
              onClick={onSelectAll}
              className="text-sm font-medium text-primary-600 hover:text-primary-700 shrink-0"
            >
              {t('table.selectAllCount', { count: totalCount.toLocaleString() })}
            </button>
          )}

          {bulkActions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 sm:border-s sm:border-slate-300 sm:ps-4">
              {bulkActions.map((action) => (
                <button
                  key={action.label}
                  onClick={action.onClick}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                    action.variant === 'danger'
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {action.icon && <span className="w-4 h-4">{action.icon}</span>}
                  {action.label}
                </button>
              ))}
            </div>
          )}

          <div className="ms-auto">
            <button
              onClick={onDeselectAll}
              className="text-slate-400 hover:text-slate-600 p-1"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
