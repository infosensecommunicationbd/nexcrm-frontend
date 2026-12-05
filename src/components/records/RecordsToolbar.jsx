import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from '../ui/FloatingPopover';
import { VIEW_TYPE_OPTIONS, getDefaultViewName } from './constants';
import { describeFilterRule } from './advancedFilterRules';
import BulkActionBar from './BulkActionBar';
import CreateViewMenu from './CreateViewMenu';
import QuickFilterDropdown from './QuickFilterDropdown';
import QuickFiltersBar from './QuickFiltersBar';
import RecordsObjectSelector from './RecordsObjectSelector';
import SearchBar from './SearchBar';
import ViewTabs from './ViewTabs';
import Tooltip from '../ui/Tooltip';

function ToolbarButton({
  children,
  active = false,
  onClick,
  buttonRef,
  className = '',
  ariaLabel,
  ariaExpanded,
  ariaHaspopup,
  tooltip,
}) {
  const button = (
    <button
      type="button"
      ref={buttonRef}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHaspopup}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
        active
          ? 'border-primary-200 bg-primary-50 text-primary-700'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
      } ${className}`}
    >
      {children}
    </button>
  );

  return tooltip ? <Tooltip {...tooltip}>{button}</Tooltip> : button;
}

function ViewTypeIcon({ type }) {
  if (type === 'board') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
      </svg>
    );
  }

  if (type === 'report') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 19h16M7 16V8m5 8V4m5 12v-6" />
      </svg>
    );
  }

  if (type === 'calendar') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v4m8-4v4M5 11h14M5 7h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }

  if (type === 'list') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <rect x="3" y="4" width="18" height="4.5" rx="1.5" strokeLinejoin="round" />
        <rect x="3" y="10" width="18" height="4.5" rx="1.5" strokeLinejoin="round" />
        <rect x="3" y="16" width="18" height="4" rx="1.5" strokeLinejoin="round" />
      </svg>
    );
  }

  if (type === 'tree') {
    // Indented hierarchy icon (Project → Task → Subtask).
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M8 12h12M12 18h8" />
      </svg>
    );
  }

  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
    </svg>
  );
}

function SortIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
    </svg>
  );
}

function ColumnsIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m6 10V7m-9 10h12a2 2 0 002-2V9a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
}

function MetricsIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 19V5m0 14h16M8 16V9m4 7V7m4 9v-4" />
    </svg>
  );
}

function singularModuleLabel(moduleLabel) {
  const normalized = String(moduleLabel || 'record').toLowerCase();
  if (normalized === 'companies') return 'company';
  if (normalized === 'leads') return 'lead';
  if (normalized === 'deals') return 'deal';
  if (normalized === 'contacts') return 'contact';
  return normalized.replace(/s$/, '') || 'record';
}

function SaveIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5h11l3 3v11H5z" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="6" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="12" cy="18" r="1.5" />
    </svg>
  );
}

function ActionMenu({ actions = [], tooltip }) {
  const { t } = useTranslation('records');
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);

  if (actions.length === 0) {
    return null;
  }

  const tip = tooltip || { title: t('toolbar.moreActions'), description: t('toolbar.moreActionsDesc') };

  return (
    <div className="shrink-0">
      <Tooltip title={tip.title} description={tip.description}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
          aria-label={tip.title}
        >
          <MenuIcon />
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => {
                action.onClick?.();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
            >
              {action.icon ? <span className="h-4 w-4">{action.icon}</span> : null}
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </FloatingPopover>
    </div>
  );
}

function SortMenu({
  columns = [],
  sortBy,
  sortOrder,
  onSort,
}) {
  const { t } = useTranslation('records');
  const [open, setOpen] = useState(false);
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const [columnSearch, setColumnSearch] = useState('');
  const buttonRef = useRef(null);
  const columnPickerRef = useRef(null);

  const sortableColumns = useMemo(
    // Exclude hidden columns: they aren't shown as table headers, and several are
    // computed/relational keys with no server sort, so offering them here would
    // silently no-op (the picked column falls back to the default sort).
    () => columns.filter((column) => column.sortable !== false && column.key !== 'actions' && !column.hidden),
    [columns]
  );

  const filteredColumns = useMemo(() => {
    const q = columnSearch.trim().toLowerCase();
    if (!q) return sortableColumns;
    return sortableColumns.filter((col) => col.label.toLowerCase().includes(q));
  }, [sortableColumns, columnSearch]);

  const selectedColumn = useMemo(
    () => sortableColumns.find((col) => col.key === sortBy) || null,
    [sortableColumns, sortBy]
  );
  const sortTooltip = sortBy && selectedColumn
    ? {
        title: t('toolbar.sortActive'),
        description: t('toolbar.sortActiveDesc', { column: selectedColumn.label, order: sortOrder === 'desc' ? t('toolbar.descending') : t('toolbar.ascending') }),
      }
    : {
        title: t('toolbar.sort'),
        description: t('toolbar.sortDesc'),
      };

  useEffect(() => {
    if (!open) {
      setColumnPickerOpen(false);
      setColumnSearch('');
    }
  }, [open]);

  if (sortableColumns.length === 0) {
    return null;
  }

  const handlePickColumn = (column) => {
    onSort?.(column.key, sortOrder || 'asc');
    // Keep the picker open so the user can continue interacting; they close it themselves
  };

  const handleDirection = (direction) => {
    if (!selectedColumn) {
      onSort?.(sortableColumns[0].key, direction);
      return;
    }
    onSort?.(selectedColumn.key, direction);
  };

  return (
    <div className="shrink-0">
      <ToolbarButton
        buttonRef={buttonRef}
        active={Boolean(sortBy)}
        onClick={() => setOpen((current) => !current)}
        ariaExpanded={open}
        ariaHaspopup="dialog"
        ariaLabel={t('toolbar.sort')}
        tooltip={sortTooltip}
      >
        <span className="inline-flex items-center gap-1.5">
          <SortIcon />
          <span>{t('toolbar.sort')}</span>
        </span>
      </ToolbarButton>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-96 max-w-[calc(100vw-1rem)] overflow-visible rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-semibold text-slate-900">{t('toolbar.sortBy')}</span>
            {sortBy ? (
              <button
                type="button"
                onClick={() => {
                  onSort?.('', '');
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 transition-colors hover:text-red-700"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                {t('toolbar.clear')}
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 p-4">
            {/* Column picker trigger */}
            <button
              ref={columnPickerRef}
              type="button"
              onClick={() => setColumnPickerOpen((c) => !c)}
              className="flex min-w-[9rem] flex-1 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base md:py-2 md:text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
            >
              <span className="truncate">
                {selectedColumn ? selectedColumn.label : t('toolbar.selectColumn')}
              </span>
              <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Asc / Desc pill group */}
            <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => handleDirection('asc')}
                className={`px-3 py-2 text-xs font-medium transition-colors ${
                  sortOrder === 'asc' && sortBy
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t('toolbar.ascending')}
              </button>
              <div className="w-px bg-slate-200" />
              <button
                type="button"
                onClick={() => handleDirection('desc')}
                className={`px-3 py-2 text-xs font-medium transition-colors ${
                  sortOrder === 'desc' && sortBy
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t('toolbar.descending')}
              </button>
            </div>
          </div>

          {/* Column picker popover */}
          <FloatingPopover
            open={columnPickerOpen}
            anchorRef={columnPickerRef}
            onClose={() => setColumnPickerOpen(false)}
            placement="bottom-start"
            matchTriggerWidth
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            group="records-toolbar-sort"
          >
            <div>
              <div className="border-b border-slate-100 p-3">
                <div className="relative">
                  <svg className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m21 21-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    type="text"
                    value={columnSearch}
                    onChange={(e) => setColumnSearch(e.target.value)}
                    placeholder={t('common:actions.search')}
                    className="w-full rounded-lg border border-slate-200 py-2.5 ps-9 pe-3 text-base text-slate-700 placeholder-slate-400 focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-100 md:py-2 md:text-sm"
                    autoFocus
                  />
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto py-1">
                {filteredColumns.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-slate-400">{t('toolbar.noMatchingColumns')}</p>
                ) : (
                  filteredColumns.map((column) => {
                    const isActive = sortBy === column.key;
                    return (
                      <button
                        key={column.key}
                        type="button"
                        onClick={() => handlePickColumn(column)}
                        className={`flex w-full items-center justify-between px-4 py-2.5 text-start text-sm transition-colors hover:bg-slate-50 ${
                          isActive ? 'bg-primary-50 text-primary-700' : 'text-slate-700'
                        }`}
                      >
                        <span className="truncate">{column.label}</span>
                        {isActive ? (
                          <svg className="h-4 w-4 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </FloatingPopover>
        </div>
      </FloatingPopover>
    </div>
  );
}

// Custom rules from the Advanced Filters drawer, shown under the toolbar so an
// active rule is always visible (and removable) without opening the drawer.
function CustomFilterChips({ rules = [], onRemove, onClear, onEdit }) {
  const { t } = useTranslation('records');
  if (rules.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-2.5 py-1.5">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
        <FilterIcon />
        {t('toolbar.customFilters')}
      </span>
      {rules.map((rule, index) => {
        const text = describeFilterRule(rule);
        return (
          <Fragment key={rule.id ?? index}>
            {index > 0 ? (
              <span className="text-[11px] font-semibold uppercase text-slate-400">
                {rule.logic === 'OR' ? t('toolbar.or') : t('toolbar.and')}
              </span>
            ) : null}
            <span className="inline-flex max-w-xs items-center gap-1 rounded-full bg-primary-50 py-1 ps-2.5 pe-1 text-xs font-medium text-primary-700 ring-1 ring-inset ring-primary-200">
              <button type="button" onClick={onEdit} title={text} className="truncate focus-visible:outline-none">
                {text}
              </button>
              <button
                type="button"
                onClick={() => onRemove?.(rule.id)}
                aria-label={t('toolbar.removeFilter', { text })}
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-primary-500 transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          </Fragment>
        );
      })}
      <button
        type="button"
        onClick={onEdit}
        className="ms-1 text-xs font-medium text-primary-600 transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
      >
        {t('common:actions.edit')}
      </button>
      <button
        type="button"
        onClick={onClear}
        className="text-xs font-medium text-red-600 transition-colors hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-100"
      >
        {t('toolbar.clear')}
      </button>
    </div>
  );
}

function FiltersMenu({
  filters = [],
  filterValues = {},
  onFilterChange,
  onEditQuickFilters,
  advancedFilterCount = 0,
  onClearAdvancedFilters,
  recordNoun = 'records',
  open = false,
  onOpenChange,
}) {
  const { t } = useTranslation('records');
  // Controlled: the parent owns the open state so the `F` keyboard shortcut can
  // toggle this popover. Accepts both a direct value and a functional updater so
  // the existing `setOpen((current) => !current)` call site keeps working.
  const setOpen = (next) => onOpenChange?.(typeof next === 'function' ? next(open) : next);
  const buttonRef = useRef(null);
  const activeCount = Object.values(filterValues).filter((value) => {
    if (Array.isArray(value)) {
      return value.length > 0;
    }

    return value !== '' && value !== null && value !== undefined;
  }).length + advancedFilterCount;

  if (filters.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0">
      <ToolbarButton
        buttonRef={buttonRef}
        active={activeCount > 0}
        onClick={() => setOpen((current) => !current)}
        ariaExpanded={open}
        ariaHaspopup="dialog"
        ariaLabel={t('common:actions.filters')}
        tooltip={{
          title: t('common:actions.filters'),
          description: t('toolbar.filtersDesc', { noun: recordNoun }),
          shortcut: 'F',
        }}
      >
        <span className="inline-flex items-center gap-1.5">
          <FilterIcon />
          <span>{t('common:actions.filters')}</span>
          {activeCount > 0 ? (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-bold text-white">
              {activeCount}
            </span>
          ) : null}
        </span>
      </ToolbarButton>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-[30rem] max-w-[calc(100vw-1rem)] overflow-visible rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">{t('common:actions.filters')}</p>
              <p className="text-xs text-slate-500">{t('toolbar.quickFilterControls')}</p>
            </div>
            <div className="flex items-center gap-3">
              {activeCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const cleared = filters.reduce((acc, filter) => {
                      acc[filter.key] = filter.multi ? [] : '';
                      return acc;
                    }, {});
                    onFilterChange?.({ ...filterValues, ...cleared });
                    if (advancedFilterCount > 0) onClearAdvancedFilters?.();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-600 transition-colors hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-100"
                >
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  {t('toolbar.clear')}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  onEditQuickFilters?.();
                  setOpen(false);
                }}
                className="text-xs font-medium text-primary-600 transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
              >
                {t('toolbar.editQuickFilters')}
              </button>
            </div>
          </div>
          <div className="max-h-96 overflow-auto p-5">
            <div className="flex flex-wrap items-start gap-3">
              {filters.map((filter) => (
                <QuickFilterDropdown
                  key={filter.key}
                  label={filter.label}
                  options={filter.options || []}
                  value={filterValues[filter.key] || (filter.multi ? [] : '')}
                  onChange={(nextValue) => onFilterChange?.({ ...filterValues, [filter.key]: nextValue })}
                  multi={filter.multi}
                  searchPlaceholder={t('toolbar.searchLabel', { label: String(filter.label || '').toLowerCase() })}
                  popoverGroup="records-toolbar-filter-panel"
                />
              ))}
            </div>
          </div>
        </div>
      </FloatingPopover>
    </div>
  );
}

export default function RecordsToolbar({
  moduleLabel = '',
  totalCount = 0,
  currentPath,
  activeViewId = 'default',
  savedViews = [],
  onSelectView,
  onCreateView,
  onAddView,
  onSaveView,
  onDeleteView,
  onRenameView,
  onCloneView,
  onManageSharing,
  viewError = null,
  viewType = 'table',
  onViewTypeChange,
  search = '',
  onSearchChange,
  searchPlaceholder,
  filters = [],
  filterValues = {},
  onFilterChange,
  onEditQuickFilters,
  onOpenAdvancedFilters,
  advancedFilters = [],
  onRemoveAdvancedFilter,
  onClearAdvancedFilters,
  onOpenExport,
  onOpenSettings,
  onToggleMetrics,
  showMetrics = false,
  hasMetrics = true,
  onEditColumns,
  columns = [],
  sortBy = '',
  sortOrder = 'asc',
  onSort,
  primaryAction,
  primaryActionLeading = null,
  menuActions = [],
  dataMenuActions = [],
  selectedCount = 0,
  bulkActions = [],
  onSelectAll,
  onDeselectAll,
  quickFilters = [],
  storageKey = '',
  className = '',
  quickFiltersTrailingContent = null,
  allowedViewTypes = null,
}) {
  const { t } = useTranslation('records');
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('common:actions.search');
  const [viewTypeOpen, setViewTypeOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const viewTypeButtonRef = useRef(null);

  const visibleViewTypes = useMemo(
    () => (allowedViewTypes && allowedViewTypes.length > 0
      ? VIEW_TYPE_OPTIONS.filter((option) => allowedViewTypes.includes(option.id))
      : VIEW_TYPE_OPTIONS),
    [allowedViewTypes]
  );

  const activeViewType = useMemo(
    () => visibleViewTypes.find((option) => option.id === viewType) || visibleViewTypes[0] || VIEW_TYPE_OPTIONS[0],
    [viewType, visibleViewTypes]
  );

  const activeQuickFilters = quickFilters.length > 0 ? quickFilters : filters;
  // "HR Employees" → "HR employees": lowercase ordinary words, keep acronyms.
  const recordNoun = (moduleLabel || 'records').replace(/\b[A-Z][a-z]+\b/g, (word) => word.toLowerCase());

  // Wire the keyboard-shortcut badges shown in the toolbar tooltips:
  //   N = trigger the primary "New record" action · F = toggle the Filters popover.
  // Bails while typing in a field, while any modal/dialog is open (so a second N
  // can't stack a create modal), or with a modifier held (leaves Ctrl/Cmd+K
  // search alone). The one-shot event flag stops two toolbars — rare, but a
  // composing page could mount two — from both firing on a single keypress.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.__nexcrmRecordsShortcut) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.target?.isContentEditable) return;
      if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
      const key = (e.key || '').toLowerCase();
      if (key === 'n' && primaryAction?.onClick) {
        e.preventDefault();
        e.__nexcrmRecordsShortcut = true;
        primaryAction.onClick();
      } else if (key === 'f' && activeQuickFilters.length > 0) {
        e.preventDefault();
        e.__nexcrmRecordsShortcut = true;
        setFiltersOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [primaryAction, activeQuickFilters.length]);

  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="space-y-1 border-b border-slate-100 px-2.5 py-1.5">
        {/* Horizontal saved-view tabs — one-click switching.
            Wraps below `md` so the primary action never clips off-screen. */}
        <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap">
          <RecordsObjectSelector label={moduleLabel} currentPath={currentPath} />
          <ViewTabs
            savedViews={savedViews}
            activeViewId={activeViewId}
            defaultLabel={getDefaultViewName(moduleLabel)}
            onSelectView={onSelectView}
            onDeleteView={onDeleteView}
            onRenameView={onRenameView}
            onCloneView={onCloneView}
            onManageSharing={onManageSharing}
          />
          <CreateViewMenu
            allowedViewTypes={allowedViewTypes}
            onCreateView={onCreateView}
            onAddView={onAddView}
            onSaveView={onSaveView}
            savedViews={savedViews}
            activeViewId={activeViewId}
            onSelectView={onSelectView}
            onDeleteView={onDeleteView}
            onRenameView={onRenameView}
          />
          {viewError && (
            <span className="ms-2 text-xs font-medium text-red-600" title={viewError}>
              {viewError}
            </span>
          )}
          <div className="ms-auto flex items-center gap-2">
            <ActionMenu actions={menuActions} />
            {primaryActionLeading}
            {primaryAction ? (
              <Tooltip title={primaryAction.label} description={t('toolbar.createRecordDesc', { noun: singularModuleLabel(moduleLabel) })} shortcut="N">
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  className="inline-flex h-8 items-center rounded-lg bg-primary-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:ring-offset-1"
                >
                  {primaryAction.label}
                </button>
              </Tooltip>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {/* Search takes its own full-width row below `md` so the control cluster
              beneath it has room to breathe instead of squeezing to nothing. */}
          <div className="flex w-full min-w-0 md:w-auto md:flex-1">
            <SearchBar
              value={search}
              placeholder={resolvedSearchPlaceholder}
              onDebouncedChange={onSearchChange}
              debounceMs={250}
            />
          </div>

          <div className="shrink-0">
            <ToolbarButton
              buttonRef={viewTypeButtonRef}
              onClick={() => setViewTypeOpen((current) => !current)}
              ariaExpanded={viewTypeOpen}
              ariaHaspopup="dialog"
              ariaLabel={t('common:actions.viewType')}
              tooltip={{
                title: t('common:table.tableView'),
                description: t('toolbar.tableViewDesc', { noun: recordNoun }),
              }}
            >
              <span className="inline-flex items-center gap-2">
                <ViewTypeIcon type={activeViewType.id} />
                <span className="hidden sm:inline">{activeViewType.labelKey ? t(activeViewType.labelKey) : activeViewType.label}</span>
                <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </span>
            </ToolbarButton>

            <FloatingPopover
              open={viewTypeOpen}
              anchorRef={viewTypeButtonRef}
              onClose={() => setViewTypeOpen(false)}
              className="w-52 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              group="records-toolbar"
            >
              <div>
                {visibleViewTypes.map((option) => {
                  const selected = option.id === viewType;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        onViewTypeChange?.(option.id);
                        setViewTypeOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 px-4 py-3 text-start text-sm transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100 ${
                        selected ? 'bg-primary-50 text-primary-700' : 'text-slate-700'
                      }`}
                    >
                      <ViewTypeIcon type={option.id} />
                      <span>{option.labelKey ? t(option.labelKey) : option.label}</span>
                    </button>
                  );
                })}
              </div>
            </FloatingPopover>
          </div>

          {onOpenSettings ? (
            <Tooltip title={t('common:actions.tableSettings')} description={t('toolbar.tableSettingsDesc')}>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label={t('common:actions.tableSettings')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                </svg>
              </button>
            </Tooltip>
          ) : null}

          {onEditColumns ? (
            <ToolbarButton
              onClick={onEditColumns}
              ariaLabel={t('common:actions.editColumns')}
              tooltip={{
                title: t('common:actions.editColumns'),
                description: t('toolbar.editColumnsDesc'),
              }}
            >
              <ColumnsIcon />
              <span className="hidden sm:inline">{t('common:actions.editColumns')}</span>
            </ToolbarButton>
          ) : null}

          <FiltersMenu
            filters={activeQuickFilters}
            filterValues={filterValues}
            onFilterChange={onFilterChange}
            onEditQuickFilters={onEditQuickFilters || onOpenAdvancedFilters}
            advancedFilterCount={advancedFilters.length}
            onClearAdvancedFilters={onClearAdvancedFilters}
            recordNoun={recordNoun}
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
          />

          <SortMenu
            columns={columns}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={onSort}
          />

          {hasMetrics ? (
            <ToolbarButton
              active={showMetrics}
              onClick={onToggleMetrics}
              ariaLabel={t('toolbar.toggleMetrics')}
              tooltip={{
                title: t('toolbar.metrics'),
                description: t('toolbar.metricsDesc'),
              }}
            >
              <MetricsIcon />
              <span className="hidden sm:inline">{t('toolbar.metrics')}</span>
            </ToolbarButton>
          ) : null}

          {dataMenuActions.length ? (
            <ActionMenu actions={dataMenuActions} tooltip={{ title: t('toolbar.importExport'), description: t('toolbar.importExportDesc') }} />
          ) : null}

          {onOpenExport && !dataMenuActions.length ? (
            <ToolbarButton
              onClick={onOpenExport}
              ariaLabel={t('common:actions.export')}
              tooltip={{
                title: t('common:actions.export'),
                description: t('toolbar.exportDesc', { noun: recordNoun }),
              }}
            >
              <ExportIcon />
              <span className="hidden sm:inline">{t('common:actions.export')}</span>
            </ToolbarButton>
          ) : null}

        </div>
      </div>

      <QuickFiltersBar
        filters={activeQuickFilters}
        values={filterValues}
        onChange={onFilterChange}
        onEditQuickFilters={onEditQuickFilters || onOpenAdvancedFilters}
        storageKey={storageKey}
        trailingContent={quickFiltersTrailingContent}
      />

      <CustomFilterChips
        rules={advancedFilters}
        onRemove={onRemoveAdvancedFilter}
        onClear={onClearAdvancedFilters}
        onEdit={onOpenAdvancedFilters || onEditQuickFilters}
      />

      <BulkActionBar
        selectedCount={selectedCount}
        totalCount={totalCount}
        actions={bulkActions}
        onSelectAll={onSelectAll}
        onClearSelection={onDeselectAll}
        selectAllLabel={t('common:actions.selectAll')}
      />
    </div>
  );
}
