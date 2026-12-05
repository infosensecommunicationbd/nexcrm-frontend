import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LABELS } from '../../constants/labels';
import { usePageTitle } from '../../contexts/PageTitleContext';
import savedViewService from '../../services/savedViewService';
import { getErrorMessage } from '../../utils/apiError';

import { BoardView, CalendarView, GanttView, TableView } from '../../components/views';
import SearchBar from '../../components/records/SearchBar';
import QuickFilterDropdown from '../../components/records/QuickFilterDropdown';
import AdvancedFiltersDrawer from '../../components/records/AdvancedFiltersDrawer';
import ExportModal from '../../components/records/ExportModal';
import SpreadsheetImport from '../../components/imports/SpreadsheetImport';
import importService from '../../services/importService';
import MetricsPanel from '../../components/records/MetricsPanel';
import BulkActionBar from '../../components/records/BulkActionBar';
import BoardSettings from '../../components/records/BoardSettings';
import CalendarSettings from '../../components/records/CalendarSettings';
import ViewTabs from '../../components/records/ViewTabs';
import { getRecordsStorageKey, readRecordsJson, writeRecordsJson } from '../../components/records/storage';

import FloatingPopover from '../../components/ui/FloatingPopover';
import Tooltip from '../../components/ui/Tooltip';
import EmptyState from '../../components/ui/EmptyState';
import { usePrompt } from '../../components/ui/PromptDialog';

import {
  applyAdvancedFilters,
  computeEffectivePagination,
  computeEffectiveBoard,
  mergeBoardGroupOptions,
  exportCsv,
  viewFromApi,
  viewToApiPayload,
} from './tasksWorkspaceHelpers';

const DEFAULT_VIEW_ID = 'default';

// The Tasks page owns its OWN tab list — Report and List are intentionally
// dropped and a custom Gantt is added. NOT the shared VIEW_TYPE_OPTIONS, so
// Gantt never leaks into other modules that still use RecordsView.
const TABS = [
  { id: 'table', label: 'Table' },
  { id: 'board', label: 'Board' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'gantt', label: 'Gantt' },
];
const TAB_IDS = TABS.map((t) => t.id);
// The hierarchical "List" (tree) view is opt-in via the treeConfig prop. TaskList
// passes it on both the global Tasks page (every project) and the embedded project
// Tasks tab (scoped to that one project, shown auto-expanded).
const TREE_TAB = { id: 'tree', label: 'List' };

function safeViewType(value, fallback, validIds = TAB_IDS) {
  // 'report' is a removed view — fall back to the default (table).
  return validIds.includes(value) ? value : (validIds.includes(fallback) ? fallback : 'table');
}

// Resolve the persisted view for a storage key exactly as the workspace does on
// mount, so a parent can seed its own view-dependent state (which fetch shape to
// use) up front instead of waiting for onViewModeChange and refetching.
export function resolveStoredViewType(storageKey, defaultViewType = 'table', hasTree = false) {
  const validIds = hasTree ? [TABS[0].id, TREE_TAB.id, ...TABS.slice(1).map((t) => t.id)] : TAB_IDS;
  return safeViewType(
    readRecordsJson(getRecordsStorageKey(storageKey, 'view_type'), defaultViewType),
    defaultViewType,
    validIds
  );
}

function ViewIcon({ type }) {
  const { t } = useTranslation('projects');
  const cls = 'h-4 w-4';
  if (type === 'tree') {
    // Indented hierarchy icon (Project → Task → Subtask).
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M8 12h12M12 18h8" />
      </svg>
    );
  }
  if (type === 'board') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
      </svg>
    );
  }
  if (type === 'calendar') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v4m8-4v4M5 11h14M5 7h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }
  if (type === 'gantt') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <rect x="3" y="5" width="10" height="3.2" rx="1.6" />
        <rect x="8" y="10.4" width="11" height="3.2" rx="1.6" />
        <rect x="5" y="15.8" width="8" height="3.2" rx="1.6" />
      </svg>
    );
  }
  // table
  return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m6 10V7m-9 10h12a2 2 0 002-2V9a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
    </svg>
  );
}

function MoreIcon() {
  const { t } = useTranslation('projects');
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="6" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="12" cy="18" r="1.6" />
    </svg>
  );
}

function ChevronDown() {
  const { t } = useTranslation('projects');
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function FilterIcon() {
  const { t } = useTranslation('projects');
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
    </svg>
  );
}

function GearIcon() {
  const { t } = useTranslation('projects');
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </svg>
  );
}

function countActiveFilters(filterValues) {
  return Object.values(filterValues || {}).filter((v) => {
    if (Array.isArray(v)) return v.length > 0;
    return v !== '' && v !== null && v !== undefined;
  }).length;
}

export default function TasksWorkspace({
  moduleLabel,
  storageKey = 'tasks',
  totalCount = 0,
  data = [],
  loading = false,
  // True while re-fetching with rows already on screen (sort / filter / refresh):
  // views stay mounted and just dim instead of flashing a skeleton.
  refreshing = false,
  error = null,
  onRetry,
  emptyMessage,
  pagination = null,
  onPageChange,
  onPerPageChange,
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search tasks...',
  filters = [],
  filterValues = {},
  onFilterChange,
  sortBy = '',
  sortOrder = 'asc',
  onSort,
  columns = [],
  availableFields = [],
  metrics = [],
  actions = [],
  onRowClick,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
  bulkActions = [],
  onCellSave,
  boardConfig = null,
  calendarConfig = null,
  treeConfig = null,
  onMoveCard,
  onGanttReschedule,
  onGanttAddDependency,
  onGanttRemoveDependency,
  statusLabels,
  priorityLabels,
  primaryAction = null,
  onViewModeChange,
  defaultViewType = 'table',
  embedded = false,
  importConfig = null,
  // Active / Closed switch: closed (completed / failed / cancelled) tasks are
  // archived out of the active list. Rendered only when the parent wires it.
  completedView = false,
  onCompletedViewChange = null,
}) {
  const { t } = useTranslation('projects');
  if (!moduleLabel) moduleLabel = t('projects:tabs.tasks');
  // When embedded (e.g. inside the project Tasks tab) don't take over the host
  // page's title bar — the parent page owns it.
  usePageTitle(embedded ? undefined : moduleLabel);
  const [prompt, PromptDialogEl] = usePrompt();

  // The List (tree) view is gated on treeConfig; insert it right after Table.
  const hasTree = !!treeConfig;
  const tabs = useMemo(() => (hasTree ? [TABS[0], TREE_TAB, ...TABS.slice(1)] : TABS), [hasTree]);
  const validIds = useMemo(() => tabs.map((t) => t.id), [tabs]);

  /* ----- view type (persisted, with removed-view fallback) ----- */
  const viewTypeStorageKey = useMemo(() => getRecordsStorageKey(storageKey, 'view_type'), [storageKey]);
  const [viewType, setViewTypeRaw] = useState(() => resolveStoredViewType(storageKey, defaultViewType, hasTree));
  const setViewType = useCallback((next) => setViewTypeRaw(safeViewType(next, defaultViewType, validIds)), [defaultViewType, validIds]);
  useEffect(() => { writeRecordsJson(viewTypeStorageKey, viewType); }, [viewType, viewTypeStorageKey]);
  useEffect(() => { onViewModeChange?.(viewType); }, [onViewModeChange, viewType]);

  /* ----- popovers / drawers ----- */
  const [showMetrics, setShowMetrics] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importSource, setImportSource] = useState('upload');
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const [showCalendarSettings, setShowCalendarSettings] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const moreButtonRef = useRef(null);
  const viewButtonRef = useRef(null);
  const filtersButtonRef = useRef(null);
  const columnManagerApiRef = useRef(null);
  const settingsApiRef = useRef(null);

  /* ----- advanced filters (Tasks owns these internally) ----- */
  const [internalAdvancedFilters, setInternalAdvancedFilters] = useState([]);

  /* ----- calendar view settings (persisted) ----- */
  const calendarSettingsStorageKey = `nexcrm_calendar_settings_${storageKey}`;
  const [calendarSettings, setCalendarSettings] = useState(() => {
    const defaults = { dateField: '', showWeekends: true, itemsPerDay: 3, defaultPeriod: 'month' };
    try {
      const stored = localStorage.getItem(calendarSettingsStorageKey);
      if (stored) return { ...defaults, ...JSON.parse(stored) };
    } catch { /* ignore */ }
    return defaults;
  });
  const updateCalendarSettings = useCallback((patch) => {
    setCalendarSettings((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem(calendarSettingsStorageKey, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [calendarSettingsStorageKey]);

  /* ----- board view settings (persisted) ----- */
  const boardGroupByStorageKey = `nexcrm_board_groupby_${storageKey}`;
  const boardCardFieldsStorageKey = `nexcrm_board_cards_${storageKey}`;
  const [boardGroupBy, setBoardGroupBy] = useState(() => {
    try { return localStorage.getItem(boardGroupByStorageKey) || null; } catch { return null; }
  });
  const handleBoardGroupByChange = useCallback((nextKey) => {
    setBoardGroupBy(nextKey);
    try { localStorage.setItem(boardGroupByStorageKey, nextKey); } catch { /* ignore */ }
  }, [boardGroupByStorageKey]);
  const [boardCardFields, setBoardCardFields] = useState(() => {
    const defaults = { title: true, subtitle: true, badge: true, count: true };
    try {
      const stored = localStorage.getItem(boardCardFieldsStorageKey);
      if (stored) return JSON.parse(stored);
    } catch { /* ignore */ }
    return defaults;
  });
  const handleBoardCardFieldsChange = useCallback((next) => {
    setBoardCardFields(next);
    try { localStorage.setItem(boardCardFieldsStorageKey, JSON.stringify(next)); } catch { /* ignore */ }
  }, [boardCardFieldsStorageKey]);

  /* ----- saved views (slim, explicit-save) ----- */
  const [savedViews, setSavedViews] = useState([]);
  const [activeViewId, setActiveViewId] = useState(DEFAULT_VIEW_ID);
  const [viewError, setViewError] = useState(null);

  useEffect(() => {
    if (!storageKey) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await savedViewService.list(storageKey);
        if (!cancelled) setSavedViews((res.data || []).map(viewFromApi));
      } catch (err) {
        if (!cancelled) setViewError(getErrorMessage(err, { action: 'load', entity: 'saved views' }));
      }
    })();
    return () => { cancelled = true; };
  }, [storageKey]);

  // Applying a view only mutates parent filter/sort/search/viewType state — never
  // fetches directly. The parent's debounced fetch effect refetches page 1.
  const selectView = useCallback((id) => {
    if (id === DEFAULT_VIEW_ID) {
      setActiveViewId(DEFAULT_VIEW_ID);
      onSearchChange?.('');
      const cleared = {};
      filters.forEach((f) => { cleared[f.key] = ''; });
      onFilterChange?.(cleared);
      onSort?.('', '');
      setInternalAdvancedFilters([]);
      setViewType(defaultViewType);
      return;
    }
    const view = savedViews.find((v) => v.id === id);
    if (!view) return;
    setActiveViewId(id);
    onSearchChange?.(view.search || '');
    onFilterChange?.(view.filterValues || {});
    onSort?.(view.sortBy || '', view.sortOrder || 'asc');
    setInternalAdvancedFilters(view.advancedFilters || []);
    setViewType(view.viewType || defaultViewType);
  }, [savedViews, filters, onSearchChange, onFilterChange, onSort, setViewType, defaultViewType]);

  const saveCurrentView = useCallback(async () => {
    const name = await prompt({
      title: activeViewId === DEFAULT_VIEW_ID ? 'Save view' : 'Update view',
      label: 'View name',
      placeholder: 'e.g. My open tasks',
      defaultValue: activeViewId === DEFAULT_VIEW_ID ? '' : (savedViews.find((v) => v.id === activeViewId)?.name || ''),
      confirmLabel: t('common:actions.save'),
    });
    if (!name) return;
    const snapshot = { viewType, search, filterValues, advancedFilters: internalAdvancedFilters, sortBy, sortOrder, name };
    try {
      if (activeViewId === DEFAULT_VIEW_ID || !savedViews.find((v) => v.id === activeViewId)) {
        const res = await savedViewService.create(viewToApiPayload(storageKey, snapshot));
        const created = viewFromApi(res.data);
        setSavedViews((cur) => [...cur, created]);
        setActiveViewId(created.id);
      } else {
        const res = await savedViewService.update(activeViewId, viewToApiPayload(storageKey, snapshot));
        const updated = viewFromApi(res.data);
        setSavedViews((cur) => cur.map((v) => (v.id === updated.id ? updated : v)));
      }
      setViewError(null);
    } catch (err) {
      setViewError(getErrorMessage(err, { action: 'save', entity: 'view' }));
    }
  }, [prompt, activeViewId, savedViews, viewType, search, filterValues, internalAdvancedFilters, sortBy, sortOrder, storageKey]);

  const deleteView = useCallback(async (id) => {
    if (id === DEFAULT_VIEW_ID) return;
    try {
      await savedViewService.remove(id);
      setSavedViews((cur) => cur.filter((v) => v.id !== id));
      setActiveViewId((cur) => (cur === id ? DEFAULT_VIEW_ID : cur));
      setViewError(null);
    } catch (err) {
      setViewError(getErrorMessage(err, { action: 'delete', entity: 'view' }));
    }
  }, []);

  const renameView = useCallback(async (id, nextName) => {
    if (id === DEFAULT_VIEW_ID || !nextName) return;
    try {
      const res = await savedViewService.update(id, { name: nextName });
      const updated = viewFromApi(res.data);
      setSavedViews((cur) => cur.map((v) => (v.id === updated.id ? updated : v)));
      setViewError(null);
    } catch (err) {
      setViewError(getErrorMessage(err, { action: 'update', entity: 'view' }));
    }
  }, []);

  const cloneView = useCallback(async (id) => {
    const source = savedViews.find((v) => v.id === id);
    if (!source) return;
    try {
      const res = await savedViewService.create(viewToApiPayload(storageKey, { ...source, name: `${source.name} (copy)` }));
      setSavedViews((cur) => [...cur, viewFromApi(res.data)]);
      setViewError(null);
    } catch (err) {
      setViewError(getErrorMessage(err, { action: 'create', entity: 'view' }));
    }
  }, [savedViews, storageKey]);

  /* ----- derived data ----- */
  const filteredData = useMemo(
    () => applyAdvancedFilters(data, internalAdvancedFilters),
    [data, internalAdvancedFilters]
  );
  const effectivePagination = useMemo(
    () => computeEffectivePagination(pagination, filteredData.length, internalAdvancedFilters.length),
    [pagination, filteredData.length, internalAdvancedFilters.length]
  );
  const effectiveBoard = useMemo(
    () => computeEffectiveBoard(boardConfig, boardGroupBy, filteredData),
    [boardConfig, boardGroupBy, filteredData]
  );
  const mergedBoardGroupOptions = useMemo(
    () => mergeBoardGroupOptions(availableFields, columns, boardConfig),
    [availableFields, columns, boardConfig]
  );
  const advFiltersActive = internalAdvancedFilters.length > 0;
  const activeFilterCount = useMemo(() => countActiveFilters(filterValues), [filterValues]);

  const handleExport = useCallback((config) => {
    exportCsv(columns, filteredData, config, storageKey);
  }, [columns, filteredData, storageKey]);

  const openSettingsForView = useCallback(() => {
    if (viewType === 'board') setShowBoardSettings(true);
    else if (viewType === 'calendar') setShowCalendarSettings(true);
    else if (viewType === 'table') settingsApiRef.current?.open?.();
  }, [viewType]);

  const showGear = viewType !== 'gantt' && viewType !== 'tree';
  const activeTab = tabs.find((t) => t.id === viewType) || tabs[0];

  const moreActions = useMemo(() => {
    const items = [];
    if (viewType === 'table') {
      items.push({ key: 'columns', label: t('common:actions.editColumns'), onClick: () => columnManagerApiRef.current?.open?.() });
    }
    items.push({ key: 'advanced', label: 'Advanced filters', onClick: () => setShowAdvancedFilters(true) });
    items.push({ key: 'metrics', label: showMetrics ? 'Hide metrics' : 'Metrics', onClick: () => setShowMetrics((c) => !c) });
    if (importConfig?.target) {
      items.push({ key: 'import-csv', label: 'Import (CSV)', onClick: () => { setImportSource('upload'); setShowImport(true); } });
      items.push({ key: 'import-demo', label: 'Download demo CSV', onClick: () => importService.downloadDemo(importConfig.target) });
      items.push({ key: 'import-sheet', label: 'Import from Sheet', onClick: () => { setImportSource('google'); setShowImport(true); } });
    }
    items.push({ key: 'export', label: t('common:actions.export'), onClick: () => setShowExportModal(true) });
    items.push({ key: 'save-view', label: activeViewId === DEFAULT_VIEW_ID ? 'Save as view' : 'Update view', onClick: saveCurrentView, divider: true });
    return items;
  }, [viewType, showMetrics, activeViewId, saveCurrentView, importConfig]);

  const clearFilters = () => {
    const cleared = {};
    filters.forEach((f) => { cleared[f.key] = f.multi ? [] : ''; });
    onFilterChange?.({ ...filterValues, ...cleared });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {/* Bulk-action bar — the shared toolbar is hidden in this workspace, so the
          selection bar is rendered here from the page's bulkActions. */}
      {selectable && selectedRows.length > 0 && bulkActions.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
          <BulkActionBar
            selectedCount={selectedRows.length}
            totalCount={totalCount}
            actions={bulkActions}
            onSelectAll={() => onSelectionChange?.(data.map((row) => row.id))}
            onClearSelection={() => onSelectionChange?.([])}
          />
        </div>
      ) : null}

      {/* ===================== ONE-LINE TOOLBAR ===================== */}
      <div className="rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
          {/* saved-view tabs — always visible, in the single toolbar line */}
          <div className="flex shrink-0 items-center gap-2">
            <ViewTabs
              savedViews={savedViews}
              activeViewId={activeViewId}
              defaultLabel={`All ${String(moduleLabel).toLowerCase()}`}
              onSelectView={selectView}
              onDeleteView={deleteView}
              onRenameView={renameView}
              onCloneView={cloneView}
            />
            {viewError ? <span className="text-xs font-medium text-red-600" title={viewError}>{viewError}</span> : null}
          </div>

          {/* search */}
          <div className="min-w-[10rem] flex-1 sm:max-w-xs">
            <SearchBar
              value={search}
              placeholder={searchPlaceholder}
              onDebouncedChange={onSearchChange}
              debounceMs={250}
            />
          </div>

          {/* filters (single button) */}
          {filters.length > 0 ? (
            <div className="shrink-0">
              <Tooltip title={t('common:actions.filters')} description={t('projects:workspace.filterTasksHint')}>
                <button
                  ref={filtersButtonRef}
                  type="button"
                  onClick={() => setFiltersOpen((c) => !c)}
                  aria-expanded={filtersOpen}
                  aria-haspopup="dialog"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
                    activeFilterCount > 0
                      ? 'border-primary-200 bg-primary-50 text-primary-700'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <FilterIcon />
                  <span className="hidden sm:inline">{t('common:actions.filters')}</span>
                  {activeFilterCount > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>
              </Tooltip>
              <FloatingPopover
                open={filtersOpen}
                anchorRef={filtersButtonRef}
                onClose={() => setFiltersOpen(false)}
                placement="bottom-start"
                className="w-[28rem] max-w-[90vw] overflow-visible rounded-xl border border-slate-200 bg-white shadow-xl"
                group="tasks-workspace"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <p className="text-sm font-semibold text-slate-900">{t('common:actions.filters')}</p>
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 transition-colors hover:text-red-700"
                      >
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>{t('common:actions.clearAll')}</button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-start gap-2 p-4">
                    {filters.map((filter) => (
                      <QuickFilterDropdown
                        key={filter.key}
                        label={filter.label}
                        options={filter.options || []}
                        value={filterValues[filter.key] || (filter.multi ? [] : '')}
                        onChange={(nextValue) => onFilterChange?.({ ...filterValues, [filter.key]: nextValue })}
                        multi={filter.multi}
                        searchPlaceholder={`Search ${filter.label.toLowerCase()}`}
                        popoverGroup="tasks-workspace-filters"
                      />
                    ))}
                  </div>
                </div>
              </FloatingPopover>
            </div>
          ) : null}

          {/* Active / Closed — the List (tree) view has its own Show-completed
              toggle and ignores the flat task data, so the switch hides there. */}
          {onCompletedViewChange && viewType !== 'tree' ? (
            <div
              role="group"
              aria-label="Show active or closed tasks"
              className="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-sm"
            >
              {[{ value: false, label: 'Active' }, { value: true, label: 'Closed' }].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={completedView === opt.value}
                  onClick={() => onCompletedViewChange(opt.value)}
                  className={`h-full rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
                    completedView === opt.value
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          {/* right cluster */}
          <div className="ms-auto flex shrink-0 items-center gap-2">
            {/* view dropdown */}
            <div>
              <button
                ref={viewButtonRef}
                type="button"
                onClick={() => setViewMenuOpen((c) => !c)}
                aria-expanded={viewMenuOpen}
                aria-haspopup="menu"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
              >
                <ViewIcon type={activeTab.id} />
                <span className="hidden sm:inline">{activeTab.label}</span>
                <ChevronDown />
              </button>
              <FloatingPopover
                open={viewMenuOpen}
                anchorRef={viewButtonRef}
                onClose={() => setViewMenuOpen(false)}
                placement="bottom-end"
                className="w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
                group="tasks-workspace"
              >
                <div className="py-1">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => { setViewType(tab.id); setViewMenuOpen(false); }}
                      className={`flex w-full items-center gap-2 px-4 py-2.5 text-start text-sm transition-colors hover:bg-primary-50 hover:text-primary-700 ${
                        tab.id === viewType ? 'bg-primary-50 text-primary-700' : 'text-slate-700'
                      }`}
                    >
                      <ViewIcon type={tab.id} />
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>
              </FloatingPopover>
            </div>

            {/* per-view settings gear */}
            {showGear ? (
              <Tooltip title="View settings" description="Display options for the current view.">
                <button
                  type="button"
                  onClick={openSettingsForView}
                  aria-label="View settings"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
                >
                  <GearIcon />
                </button>
              </Tooltip>
            ) : null}

            {/* primary action */}
            {primaryAction ? (
              <button
                type="button"
                onClick={primaryAction.onClick}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 focus-visible:ring-offset-2"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span className="hidden sm:inline">{primaryAction.label}</span>
              </button>
            ) : null}

            {/* more menu */}
            <Tooltip title="More actions" description="Export, metrics, advanced filters, and saved views.">
              <button
                ref={moreButtonRef}
                type="button"
                onClick={() => setMoreOpen((c) => !c)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label="More actions"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
              >
                <MoreIcon />
              </button>
            </Tooltip>
            <FloatingPopover
              open={moreOpen}
              anchorRef={moreButtonRef}
              onClose={() => setMoreOpen(false)}
              placement="bottom-end"
              className="w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              group="tasks-workspace"
            >
              <div className="py-1">
                {moreActions.map((action) => (
                  <div key={action.key}>
                    {action.divider ? <div className="my-1 h-px bg-slate-100" /> : null}
                    <button
                      type="button"
                      onClick={() => { action.onClick?.(); setMoreOpen(false); }}
                      className="flex w-full items-center px-4 py-2.5 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700"
                    >
                      {action.label}
                    </button>
                  </div>
                ))}
              </div>
            </FloatingPopover>
          </div>
        </div>
      </div>

      <MetricsPanel isOpen={showMetrics} metrics={metrics} />

      {/* ===================== VIEWS ===================== */}
      {viewType === 'table' ? (
        <TableView
          storageKey={`${storageKey}_${activeViewId}`}
          entityType={storageKey}
          viewKey={`${activeViewId}-table`}
          registerColumnManager={(api) => { columnManagerApiRef.current = api; }}
          registerSettingsManager={(api) => { settingsApiRef.current = api; }}
          columns={columns}
          data={filteredData}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRetry={onRetry}
          emptyMessage={emptyMessage}
          pagination={effectivePagination}
          onPageChange={advFiltersActive ? undefined : onPageChange}
          onPerPageChange={advFiltersActive ? undefined : onPerPageChange}
          search={search}
          onSearchChange={onSearchChange}
          searchPlaceholder={searchPlaceholder}
          filters={[]}
          filterValues={{}}
          onFilterChange={() => {}}
          quickFilters={[]}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={onSort}
          actions={actions}
          onRowClick={onRowClick}
          onFilterColumn={() => setShowAdvancedFilters(true)}
          selectable={selectable}
          selectedRows={selectedRows}
          onSelectionChange={onSelectionChange}
          onCellSave={onCellSave}
        />
      ) : null}

      {viewType === 'tree' ? (
        treeConfig?.render ? (
          // The List view manages its own scroll/borders, footer and selection;
          // it groups tasks under their projects (it ignores the flat task data).
          <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-xl border border-slate-200 bg-white">
            {treeConfig.render({ reload: onRetry, loading })}
          </div>
        ) : null
      ) : null}

      {viewType === 'board' ? (
        boardConfig && (filteredData.length > 0 || boardConfig.onAddColumn) ? (
          <BoardView
            data={filteredData}
            stages={effectiveBoard.stages}
            stageKey={effectiveBoard.stageKey}
            cardTitle={boardCardFields.title ? boardConfig.cardTitle : null}
            cardSubtitle={boardCardFields.subtitle ? boardConfig.cardSubtitle : null}
            cardBadge={boardCardFields.badge ? boardConfig.cardBadge : null}
            badgeColors={boardConfig.badgeColors}
            showColumnCount={boardCardFields.count !== false}
            onCardClick={onRowClick}
            onCardEdit={boardConfig.onCardEdit}
            onAddCardToStage={boardConfig.onAddCardToStage}
            onMoveCard={onMoveCard}
            cardType={boardConfig.cardType}
            loading={loading}
            onAddColumn={boardConfig.onAddColumn}
            onRenameColumn={boardConfig.onRenameColumn}
            onDeleteColumn={boardConfig.onDeleteColumn}
            unmanagedStageValues={boardConfig.unmanagedStageValues}
            hideColumnSummary={boardConfig.hideColumnSummary}
          />
        ) : (
          <EmptyState title={t('projects:tasks.empty')} description={emptyMessage} />
        )
      ) : null}

      {viewType === 'calendar' ? (
        calendarConfig && filteredData.length > 0 ? (() => {
          // Range placement (start → due) applies while the calendar is placed by
          // the config's default field; picking another date field in the gear
          // menu falls back to single-day placement on that field.
          const placedBy = calendarSettings.dateField || calendarConfig.dateKey;
          const rangeMode = !!calendarConfig.startKey && placedBy === calendarConfig.dateKey;
          const placedByLabel = (availableFields || columns).find((f) => f.key === placedBy)?.label
            || calendarConfig.dateFieldLabel || placedBy;
          return (
            <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white transition-opacity ${refreshing ? 'opacity-60' : ''}`} aria-busy={refreshing || undefined}>
              <CalendarView
                data={filteredData}
                dateKey={placedBy}
                startKey={rangeMode ? calendarConfig.startKey : undefined}
                endKey={rangeMode ? calendarConfig.endKey : undefined}
                dateFieldLabel={placedByLabel}
                titleKey={calendarConfig.titleKey}
                showWeekends={calendarSettings.showWeekends}
                itemsPerDay={calendarSettings.itemsPerDay}
                defaultPeriod={calendarSettings.defaultPeriod}
                getItemColor={calendarConfig.getItemColor}
                onItemClick={onRowClick}
                loading={loading}
              />
            </div>
          );
        })() : (
          <EmptyState title="No tasks to schedule" description={emptyMessage} />
        )
      ) : null}

      {viewType === 'gantt' ? (
        <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white transition-opacity ${refreshing ? 'opacity-60' : ''}`} aria-busy={refreshing || undefined}>
          <GanttView
            data={filteredData}
            titleKey="title"
            onItemClick={onRowClick}
            onTaskReschedule={onGanttReschedule}
            onAddDependency={onGanttAddDependency}
            onRemoveDependency={onGanttRemoveDependency}
            loading={loading}
            statusLabels={statusLabels}
            priorityLabels={priorityLabels}
          />
        </div>
      ) : null}

      {/* ===================== DRAWERS / MODALS ===================== */}
      <AdvancedFiltersDrawer
        isOpen={showAdvancedFilters}
        onClose={() => setShowAdvancedFilters(false)}
        availableFields={availableFields}
        activeFilters={internalAdvancedFilters}
        onFiltersChange={setInternalAdvancedFilters}
      />

      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExport}
        moduleLabel={moduleLabel}
        totalCount={effectivePagination?.total ?? filteredData.length}
      />

      {importConfig?.target ? (
        <SpreadsheetImport
          target={importConfig.target}
          label={importConfig.label || moduleLabel}
          defaultSource={importSource}
          isOpen={showImport}
          onClose={() => setShowImport(false)}
          onImported={(result) => importConfig.onImported?.(result)}
        />
      ) : null}

      <BoardSettings
        isOpen={showBoardSettings}
        onClose={() => setShowBoardSettings(false)}
        groupBy={boardGroupBy || boardConfig?.stageKey || ''}
        groupOptions={mergedBoardGroupOptions}
        onGroupByChange={handleBoardGroupByChange}
        cardFields={boardCardFields}
        onCardFieldsChange={handleBoardCardFieldsChange}
      />

      <CalendarSettings
        isOpen={showCalendarSettings}
        onClose={() => setShowCalendarSettings(false)}
        dateField={calendarSettings.dateField || calendarConfig?.dateKey || ''}
        dateFieldOptions={(availableFields || columns)
          .filter((c) => c.key !== 'actions')
          .filter((c) => {
            const k = String(c.key || '').toLowerCase();
            return k.includes('date') || k.includes('_at');
          })
          .map((c) => ({ value: c.key, label: c.label }))}
        onDateFieldChange={(f) => updateCalendarSettings({ dateField: f })}
        showWeekends={calendarSettings.showWeekends}
        onShowWeekendsChange={(v) => updateCalendarSettings({ showWeekends: v })}
        itemsPerDay={calendarSettings.itemsPerDay}
        onItemsPerDayChange={(v) => updateCalendarSettings({ itemsPerDay: v })}
        defaultPeriod={calendarSettings.defaultPeriod}
        onDefaultPeriodChange={(v) => updateCalendarSettings({ defaultPeriod: v })}
      />

      <PromptDialogEl />
    </div>
  );
}
