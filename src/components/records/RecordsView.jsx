import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { LABELS } from '../../constants/labels';
import { usePageTitle } from '../../contexts/PageTitleContext';
import useAuth from '../../hooks/useAuth';
import { permissionKeyForPath } from '../../config/navigation';
import savedViewService from '../../services/savedViewService';
import importService from '../../services/importService';
import SpreadsheetImport from '../imports/SpreadsheetImport';
import { BoardView, CalendarView, ListView, ReportView, TableView } from '../views';
import BoardSettings from './BoardSettings';
import CalendarSettings from './CalendarSettings';
import ListSettings from './ListSettings';
import ReportSettings from './ReportSettings';
import AdvancedFiltersDrawer from './AdvancedFiltersDrawer';
import { isActiveFilterRule } from './advancedFilterRules';
import { VIEW_TYPE_OPTIONS } from './constants';
import ExportModal from './ExportModal';
import ManageSharingModal from './ManageSharingModal';
import MetricsPanel from './MetricsPanel';
import RecordsToolbar from './RecordsToolbar';
import { getRecordsStorageKey, readRecordsJson, writeRecordsJson } from './storage';
import { useToast } from '../ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import useDefinitionColumns from '../custom-fields/useDefinitionColumns';
import { entityForStorageKey } from '../custom-fields/entityRegistry';

const DEFAULT_VIEW_ID = 'default';

/** Compact icons for the consolidated data menu (Import/Export). */
function DataMenuIcon({ name }) {
  const paths = {
    upload: 'M7 16a4 4 0 01-.88-7.9 5 5 0 019.9-1A4.5 4.5 0 0117 16M9 13l3-3m0 0l3 3m-3-3v9',
    download: 'M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    sheet: 'M9 17v-2m3 2v-4m3 4v-6M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
    export: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12',
  };
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={paths[name] || paths.export} />
    </svg>
  );
}

/**
 * API → client shape. The API stores `filters.filter_values`, `sort.sort_by`, etc.
 * RecordsView expects a flat snapshot with `viewType`, `filterValues`, `sortBy`, etc.
 */
function viewFromApi(apiView) {
  const filters = apiView.filters || {};
  const sort = apiView.sort || {};
  return {
    id: String(apiView.id),
    name: apiView.name,
    viewType: apiView.view_type || 'table',
    search: filters.search || '',
    filterValues: filters.filter_values || {},
    advancedFilters: filters.advanced_filters || [],
    sortBy: sort.sort_by || '',
    sortOrder: sort.sort_order || 'asc',
    isDefault: !!apiView.is_default,
    // Sharing: the owner can manage who a view is shared with; recipients see
    // a read-only shared copy with the owner's exact settings.
    visibility: apiView.visibility || 'private',
    isOwner: apiView.is_owner !== false, // default true for older payloads
    isShared: !!apiView.is_shared,
    sharedUserIds: apiView.shared_user_ids || [],
    ownerName: apiView.owner_name || '',
    createdAt: apiView.created_at,
    updatedAt: apiView.updated_at,
  };
}

/**
 * Client → API shape. Only send the editable fields.
 */
function viewToApiPayload(resource, view) {
  return {
    resource,
    name: view.name,
    view_type: view.viewType || 'table',
    filters: {
      search: view.search || '',
      filter_values: view.filterValues || {},
      advanced_filters: view.advancedFilters || [],
    },
    sort: {
      sort_by: view.sortBy || '',
      sort_order: view.sortOrder || 'asc',
    },
  };
}

function buildViewName(viewType, existingViews = []) {
  const option = VIEW_TYPE_OPTIONS.find((entry) => entry.id === viewType) || VIEW_TYPE_OPTIONS[0];
  const base = option.label.replace(/\s+View$/i, '');
  const count = existingViews.filter((view) => view.viewType === viewType).length + 1;
  return `${base} ${count}`;
}

function cloneFilters(filters) {
  if (filters === undefined || filters === null) {
    return Array.isArray(filters) ? [] : {};
  }
  return JSON.parse(JSON.stringify(filters));
}

function cloneAdvancedFilters(filters) {
  if (!Array.isArray(filters)) return [];
  return JSON.parse(JSON.stringify(filters));
}

function getExportValue(value) {
  if (value === null || value === undefined) {
    return '';
  }

  if (Array.isArray(value)) {
    return value.map((entry) => getExportValue(entry)).join('; ');
  }

  if (typeof value === 'object') {
    return value.name || value.full_name || value.title || value.label || JSON.stringify(value);
  }

  return String(value);
}

function getComparableValue(item, field) {
  const value = item?.[field];

  if (value === null || value === undefined) {
    return '';
  }

  if (Array.isArray(value)) {
    return value.map((entry) => getComparableValue({ value: entry }, 'value')).join(' ');
  }

  if (typeof value === 'object') {
    return value.name || value.full_name || value.title || value.label || '';
  }

  return String(value);
}

function matchesAdvancedFilter(item, filter) {
  const currentValue = getComparableValue(item, filter.field).toLowerCase();
  const compareValue = String(filter.value || '').toLowerCase();

  switch (filter.operator) {
    case 'is':
      return currentValue === compareValue;
    case 'is_not':
      return currentValue !== compareValue;
    case 'contains':
      return currentValue.includes(compareValue);
    case 'not_contains':
      return !currentValue.includes(compareValue);
    case 'is_empty':
      return currentValue === '';
    case 'is_not_empty':
      return currentValue !== '';
    default:
      return true;
  }
}

function applyAdvancedFilters(data, filters) {
  if (!filters || filters.length === 0) {
    return data;
  }

  return data.filter((item) =>
    filters.reduce((result, filter, index) => {
      const matches = matchesAdvancedFilter(item, filter);

      if (index === 0) {
        return matches;
      }

      return filter.logic === 'OR' ? result || matches : result && matches;
    }, true)
  );
}

function buildSnapshot({
  viewType,
  search,
  filterValues,
  advancedFilters,
  sortBy,
  sortOrder,
}) {
  return {
    viewType,
    search: search || '',
    filterValues: cloneFilters(filterValues || {}),
    advancedFilters: cloneAdvancedFilters(advancedFilters),
    sortBy: sortBy || '',
    sortOrder: sortOrder || 'asc',
  };
}

export default function RecordsView({
  moduleLabel = '',
  storageKey = '',
  currentPath,
  columns = [],
  data = [],
  loading = false,
  error = null,
  onRetry,
  emptyMessage,
  pagination = null,
  onPageChange,
  onPerPageChange,
  search = '',
  onSearchChange,
  searchPlaceholder,
  filters = [],
  filterValues = {},
  onFilterChange,
  quickFilters = [],
  availableFields = [],
  advancedFilters,
  onAdvancedFiltersChange,
  sortBy = '',
  sortOrder = 'asc',
  onSort,
  actions = [],
  onRowClick,
  onRelatedRecordClick,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
  onCellSave,
  bulkActions = [],
  onExport,
  metrics = [],
  boardConfig = null,
  reportConfig = null,
  calendarConfig = null,
  listConfig = null,
  // Custom hierarchical "tree" view (Project → Task → Subtask). A render-prop
  // `{ render: ({ data, reload }) => ReactNode }`; only enables the 'tree' view
  // type when present, so other pages are unaffected.
  treeConfig = null,
  primaryAction = null,
  primaryActionLeading = null,
  menuActions = [],
  importConfig = null,
  exportable = true,
  onMoveCard,
  quickFiltersTrailingContent = null,
  onViewModeChange,
  // Per-row React key for the table (field name or fn) when rows can share an
  // id — e.g. one row per yearly occurrence of a recurring holiday.
  rowKey,
  allowedViewTypes = null,
  defaultViewType = 'table',
  // Definition-driven columns: every visible system/custom field of the record
  // type (from /field-definitions) becomes a hidden-by-default column so "Edit
  // Columns" can offer it. Resolved from `storageKey` unless a page passes an
  // explicit `customFieldEntity`; `definitionColumns={false}` opts out entirely.
  customFieldEntity,
  definitionColumns = true,
}) {
  const { t } = useTranslation('records');
  const location = useLocation();
  const { user: authUser, can } = useAuth();
  const toast = useToast();
  usePageTitle(moduleLabel);

  const definitionEntity = definitionColumns === false
    ? null
    : (customFieldEntity ?? entityForStorageKey(storageKey));
  const definitionCols = useDefinitionColumns(definitionEntity, columns);
  // Stable when definitions are unchanged: `definitionCols` is memoised, so the
  // spread only re-runs when the page's own `columns` reference changes (which
  // DataTable already tolerates via its column-keys signature).
  const effectiveColumns = useMemo(
    () => (definitionCols.length ? [...columns, ...definitionCols] : columns),
    [columns, definitionCols]
  );
  const [internalAdvancedFilters, setInternalAdvancedFilters] = useState(advancedFilters || []);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importSource, setImportSource] = useState('upload'); // 'upload' | 'google'
  const [showMetrics, setShowMetrics] = useState(false);
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const [showReportSettings, setShowReportSettings] = useState(false);
  const [showCalendarSettings, setShowCalendarSettings] = useState(false);
  const [showListSettings, setShowListSettings] = useState(false);
  const columnManagerApiRef = useRef(null);
  const settingsApiRef = useRef(null);
  // Set when "Edit Columns" is clicked outside the table view; consumed once the
  // table mounts and registers its column manager (see registerColumnManager).
  const pendingOpenColumnsRef = useRef(false);

  // Board view settings persisted per storageKey
  const boardGroupByStorageKey = storageKey ? `nexcrm_board_groupby_${storageKey}` : null;
  const boardCardFieldsStorageKey = storageKey ? `nexcrm_board_cards_${storageKey}` : null;

  const [boardGroupBy, setBoardGroupBy] = useState(() => {
    if (!boardGroupByStorageKey) return null;
    try {
      return localStorage.getItem(boardGroupByStorageKey) || null;
    } catch {
      return null;
    }
  });

  const [boardCardFields, setBoardCardFields] = useState(() => {
    if (!boardCardFieldsStorageKey) {
      return { title: true, subtitle: true, badge: true, count: true };
    }
    try {
      const stored = localStorage.getItem(boardCardFieldsStorageKey);
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return { title: true, subtitle: true, badge: true, count: true };
  });

  const handleBoardGroupByChange = useCallback((nextKey) => {
    setBoardGroupBy(nextKey);
    if (boardGroupByStorageKey) {
      try {
        localStorage.setItem(boardGroupByStorageKey, nextKey);
      } catch {
        // ignore
      }
    }
  }, [boardGroupByStorageKey]);

  const handleBoardCardFieldsChange = useCallback((next) => {
    setBoardCardFields(next);
    if (boardCardFieldsStorageKey) {
      try {
        localStorage.setItem(boardCardFieldsStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, [boardCardFieldsStorageKey]);

  // Report view settings
  const reportSettingsStorageKey = storageKey ? `nexcrm_report_settings_${storageKey}` : null;
  const [reportSettings, setReportSettings] = useState(() => {
    const defaults = {
      chartType: 'horizontal_bar',
      metrics: [{ field: '__count__', aggregation: 'count' }],
      dimension: '',
      breakdownBy: '',
    };
    if (!reportSettingsStorageKey) return defaults;
    try {
      const stored = localStorage.getItem(reportSettingsStorageKey);
      if (stored) return { ...defaults, ...JSON.parse(stored) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const updateReportSettings = useCallback((patch) => {
    setReportSettings((prev) => {
      const next = { ...prev, ...patch };
      if (reportSettingsStorageKey) {
        try {
          localStorage.setItem(reportSettingsStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, [reportSettingsStorageKey]);

  // Calendar view settings
  const calendarSettingsStorageKey = storageKey ? `nexcrm_calendar_settings_${storageKey}` : null;
  const [calendarSettings, setCalendarSettings] = useState(() => {
    const defaults = {
      dateField: '',
      showWeekends: true,
      itemsPerDay: 3,
      defaultPeriod: 'month',
    };
    if (!calendarSettingsStorageKey) return defaults;
    try {
      const stored = localStorage.getItem(calendarSettingsStorageKey);
      if (stored) return { ...defaults, ...JSON.parse(stored) };
    } catch {
      // ignore
    }
    return defaults;
  });

  const updateCalendarSettings = useCallback((patch) => {
    setCalendarSettings((prev) => {
      const next = { ...prev, ...patch };
      if (calendarSettingsStorageKey) {
        try {
          localStorage.setItem(calendarSettingsStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, [calendarSettingsStorageKey]);

  // List view settings
  const listSettingsStorageKey = storageKey ? `nexcrm_list_settings_${storageKey}` : null;
  const [listSettings, setListSettings] = useState(() => {
    const defaults = {
      grouping: 'none',
      sorting: 'smart',
      assigneeFilter: 'all',
      priorityFilter: '',
      dueDateFilter: '',
    };
    if (!listSettingsStorageKey) return defaults;
    try {
      const stored = localStorage.getItem(listSettingsStorageKey);
      if (stored) {
        const merged = { ...defaults, ...JSON.parse(stored) };
        // One-time migration: the legacy default was 'me_unassigned' which
        // silently hid every task assigned to another teammate. Anyone who
        // never opened List Settings would still have it stored — flip those
        // users to 'all' once so they see the same data as Table View.
        const migrationFlag = `${listSettingsStorageKey}__assignee_default_v2`;
        if (!localStorage.getItem(migrationFlag)) {
          if (merged.assigneeFilter === 'me_unassigned') merged.assigneeFilter = 'all';
          try { localStorage.setItem(migrationFlag, '1'); } catch { /* ignore */ }
        }
        return merged;
      }
    } catch {
      // ignore
    }
    return defaults;
  });

  const updateListSettings = useCallback((patch) => {
    setListSettings((prev) => {
      const next = { ...prev, ...patch };
      if (listSettingsStorageKey) {
        try {
          localStorage.setItem(listSettingsStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, [listSettingsStorageKey]);

  // Only `active_view` and `view_type` are cached locally so the page remembers
  // which saved view was selected on reload. The saved views themselves live on the server.
  const activeViewStorageKey = useMemo(() => getRecordsStorageKey(storageKey, 'active_view'), [storageKey]);
  const viewTypeStorageKey = useMemo(() => getRecordsStorageKey(storageKey, 'view_type'), [storageKey]);

  // A non-table view only renders when its backing config is present (board →
  // boardConfig, calendar → calendarConfig, etc.). When a module doesn't pin
  // allowedViewTypes explicitly, derive the set from the configs it actually
  // provides so neither the view dropdown nor the "create view" menu offers a
  // view that would just render an empty state.
  const effectiveAllowedViewTypes = (allowedViewTypes && allowedViewTypes.length > 0)
    ? allowedViewTypes
    : [
        'table',
        ...(boardConfig ? ['board'] : []),
        ...(treeConfig ? ['tree'] : []),
        ...(listConfig ? ['list'] : []),
        ...(reportConfig ? ['report'] : []),
        ...(calendarConfig ? ['calendar'] : []),
      ];

  const resolveInitialViewType = () => {
    const stored = readRecordsJson(viewTypeStorageKey, defaultViewType);
    if (effectiveAllowedViewTypes.length > 0 && !effectiveAllowedViewTypes.includes(stored)) {
      return effectiveAllowedViewTypes.includes(defaultViewType) ? defaultViewType : effectiveAllowedViewTypes[0];
    }
    return stored;
  };

  const initialConfigRef = useRef({
    search,
    filterValues: cloneFilters(filterValues),
    advancedFilters: cloneAdvancedFilters(advancedFilters),
    sortBy,
    sortOrder,
    viewType: resolveInitialViewType(),
  });

  const [savedViews, setSavedViews] = useState([]);
  const [activeViewId, setActiveViewId] = useState(() => readRecordsJson(activeViewStorageKey, DEFAULT_VIEW_ID));
  const [viewType, setViewType] = useState(() => resolveInitialViewType());
  const [viewError, setViewError] = useState(null);
  // The saved view whose sharing dialog is open (null = closed).
  const [sharingView, setSharingView] = useState(null);

  useEffect(() => {
    onViewModeChange?.(viewType);
  }, [onViewModeChange, viewType]);

  // When the app shell reports the API is reachable again after an outage
  // (ServerStatusBanner's `nexcrm:server-online`), a list that is showing a
  // failed-request error refetches itself instead of waiting for Retry.
  const onRetryRef = useRef(onRetry);
  onRetryRef.current = onRetry;
  const errorRef = useRef(error);
  errorRef.current = error;
  useEffect(() => {
    const onServerOnline = () => {
      if (errorRef.current && typeof onRetryRef.current === 'function') onRetryRef.current();
    };
    window.addEventListener('nexcrm:server-online', onServerOnline);
    return () => window.removeEventListener('nexcrm:server-online', onServerOnline);
  }, []);

  // Load the user's saved views for this resource from the backend.
  // We only hit the API when `storageKey` is set (we use it as the resource identifier).
  useEffect(() => {
    if (!storageKey) return undefined;

    let cancelled = false;
    (async () => {
      try {
        const res = await savedViewService.list(storageKey);
        if (cancelled) return;
        const mapped = (res.data || []).map(viewFromApi);
        setSavedViews(mapped);
      } catch (err) {
        if (!cancelled) {
          setViewError(err.message || i18n.t('records:views.failedLoad'));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  // Still cache `activeViewId` and `viewType` in localStorage so the page remembers
  // which saved view was selected on reload. The saved views themselves come from the API.
  useEffect(() => {
    writeRecordsJson(activeViewStorageKey, activeViewId);
  }, [activeViewId, activeViewStorageKey]);

  useEffect(() => {
    writeRecordsJson(viewTypeStorageKey, viewType);
  }, [viewType, viewTypeStorageKey]);

  useEffect(() => {
    if (onAdvancedFiltersChange || advancedFilters === undefined) {
      return;
    }

    setInternalAdvancedFilters(advancedFilters);
  }, [advancedFilters, onAdvancedFiltersChange]);

  // Refs kept in sync via direct assignment during render (safe — no side effects).
  // Declared early so the restoration effect below can reference them.
  const syncLiveStateRef = useRef(null);
  const updateRemoteViewRef = useRef(null);

  // Track whether we've performed the initial restore so we only do it once.
  const initialRestoreDoneRef = useRef(false);

  useEffect(() => {
    if (savedViews.length === 0) {
      // No saved views — ensure we're on the default.
      if (!initialRestoreDoneRef.current) {
        initialRestoreDoneRef.current = true;
      }
      if (activeViewId !== DEFAULT_VIEW_ID) {
        setActiveViewId(DEFAULT_VIEW_ID);
      }
      return;
    }

    if (activeViewId !== DEFAULT_VIEW_ID && !savedViews.find((view) => view.id === activeViewId)) {
      // Remembered view no longer exists — fall back to default.
      setActiveViewId(DEFAULT_VIEW_ID);
      initialRestoreDoneRef.current = true;
      return;
    }

    // On the first time savedViews loads, if a saved view was remembered in
    // localStorage, restore its full state (filters, sort, search, viewType).
    if (!initialRestoreDoneRef.current) {
      initialRestoreDoneRef.current = true;
      if (activeViewId !== DEFAULT_VIEW_ID) {
        const view = savedViews.find((v) => v.id === activeViewId);
        if (view && syncLiveStateRef.current) {
          setViewType(view.viewType || 'table');
          syncLiveStateRef.current(view);
        }
      }
    }
  }, [activeViewId, savedViews]);

  const autoSaveTimerRef = useRef(null);

  const resolvedAdvancedFilters = onAdvancedFiltersChange ? (advancedFilters || []) : internalAdvancedFilters;
  // Only complete rules filter (and count as active in the toolbar); a rule that
  // was just added with no value yet is kept in the drawer but ignored here.
  const activeAdvancedFilters = useMemo(
    () => resolvedAdvancedFilters.filter(isActiveFilterRule),
    [resolvedAdvancedFilters]
  );
  const filteredData = useMemo(
    () => applyAdvancedFilters(data, activeAdvancedFilters),
    [data, activeAdvancedFilters]
  );

  // Auto-save filter/search/sort/viewType changes to the active saved view (debounced 1.5s).
  // This makes custom views work like HubSpot: any change while on a saved view is
  // persisted automatically. The initialRestoreDoneRef guard prevents false saves
  // triggered by the initial page-load restore above.
  useEffect(() => {
    if (activeViewId === DEFAULT_VIEW_ID) return;
    if (!initialRestoreDoneRef.current) return;

    clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      const existing = savedViews.find((v) => v.id === activeViewId);
      if (!existing || !updateRemoteViewRef.current) return;
      // Never auto-save onto a view shared TO us — it belongs to its owner.
      // Recipients can tweak filters locally and clone to keep their own copy.
      if (existing.isShared) return;
      updateRemoteViewRef.current(existing, {
        viewType,
        search,
        filterValues,
        advancedFilters: resolvedAdvancedFilters,
        sortBy,
        sortOrder,
      });
    }, 1500);

    return () => clearTimeout(autoSaveTimerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeViewId, viewType, search, filterValues, sortBy, sortOrder, resolvedAdvancedFilters]);

  const listFilteredData = useMemo(() => {
    if (!listConfig) return filteredData;
    let rows = filteredData;
    if (listSettings.priorityFilter) {
      rows = rows.filter((row) => row?.priority === listSettings.priorityFilter);
    }
    if (listSettings.assigneeFilter && listSettings.assigneeFilter !== 'all') {
      if (listSettings.assigneeFilter === 'me_unassigned') {
        const me = authUser?.id;
        rows = rows.filter((row) => !row?.assigned_to || String(row?.assigned_to) === String(me));
      } else {
        rows = rows.filter((row) => String(row?.assigned_to ?? '') === String(listSettings.assigneeFilter));
      }
    }
    if (listSettings.dueDateFilter) {
      const now = new Date();
      const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const weekFromNow = new Date(now);
      weekFromNow.setDate(weekFromNow.getDate() + 7);
      const weekISO = `${weekFromNow.getFullYear()}-${String(weekFromNow.getMonth() + 1).padStart(2, '0')}-${String(weekFromNow.getDate()).padStart(2, '0')}`;

      rows = rows.filter((row) => {
        const raw = row?.[listConfig.dateKey || 'due_date'];
        const due = raw ? String(raw).slice(0, 10) : null;
        switch (listSettings.dueDateFilter) {
          case 'overdue':
            return due && due < todayISO;
          case 'today':
            return due === todayISO;
          case 'next_7_days':
            return due && due >= todayISO && due <= weekISO;
          case 'no_date':
            return !due;
          default:
            return true;
        }
      });
    }
    return rows;
  }, [filteredData, listConfig, listSettings, authUser]);

  const effectivePagination = useMemo(() => {
    if (!pagination) {
      return null;
    }

    if (activeAdvancedFilters.length === 0) {
      return pagination;
    }

    return {
      current_page: 1,
      last_page: 1,
      per_page: Math.max(filteredData.length, 1),
      total: filteredData.length,
    };
  }, [filteredData.length, pagination, activeAdvancedFilters.length]);

  const totalCount = effectivePagination?.total ?? filteredData.length;

  // Compute effective board grouping: auto-derive stages from the selected
  // groupBy field unless boardConfig.groupOptions provides an override.
  const effectiveBoard = useMemo(() => {
    if (!boardConfig) {
      return { stages: [], stageKey: '' };
    }

    const requestedKey = boardGroupBy || boardConfig.stageKey;
    const override = boardConfig.groupOptions?.find((g) => g.value === requestedKey);

    if (override) {
      return {
        stages: override.stages || boardConfig.stages || [],
        stageKey: override.stageKey || override.value,
      };
    }

    // Fall back to the module default if no requested key is set.
    if (!requestedKey || requestedKey === boardConfig.stageKey) {
      return {
        stages: boardConfig.stages || [],
        stageKey: boardConfig.stageKey || '',
      };
    }

    // Auto-compute unique stages from filteredData for the requested field.
    const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
    const unique = new Map();
    (filteredData || []).forEach((item) => {
      const raw = item?.[requestedKey];
      let value;
      let label;
      if (raw == null || raw === '') {
        value = '__unassigned__';
        label = i18n.t('records:bulk.unassigned');
      } else if (typeof raw === 'object') {
        value = String(raw.id ?? raw.value ?? raw.name ?? '');
        label = String(raw.name ?? raw.label ?? value);
      } else if (typeof raw === 'string' && ISO_DATETIME.test(raw)) {
        value = raw.slice(0, 10);
        label = value;
      } else {
        value = String(raw);
        label = value;
      }
      if (!unique.has(value)) unique.set(value, label);
    });

    return {
      stages: Array.from(unique.entries()).map(([value, label]) => ({ value, label })),
      stageKey: requestedKey,
    };
  }, [boardConfig, boardGroupBy, filteredData]);

  // Merge module-declared group options with the available field list so
  // the BoardSettings dropdown always offers meaningful choices.
  const mergedBoardGroupOptions = useMemo(() => {
    const base = (availableFields || effectiveColumns || [])
      .filter((c) => c && c.key && c.key !== 'actions')
      .map((c) => ({ value: c.key, label: c.label }));

    const overrides = boardConfig?.groupOptions || [];
    const byValue = new Map();
    base.forEach((opt) => byValue.set(opt.value, opt));
    overrides.forEach((opt) => {
      byValue.set(opt.value, { ...byValue.get(opt.value), ...opt });
    });
    return Array.from(byValue.values());
  }, [availableFields, effectiveColumns, boardConfig]);

  // Column add/rename/delete only make sense when the board is grouped by the
  // module's *managed* field (e.g. Tasks → section_id). When the user regroups
  // by an auto-derived field like priority or status, hide those affordances:
  // "Add section" there would silently create an orphaned section that never
  // appears as a column, which reads as "nothing happens".
  const isManagedBoardGrouping = Boolean(boardConfig)
    && effectiveBoard.stageKey === (boardConfig.stageKey || '');

  const tableStorageKey = useMemo(
    () => (storageKey ? `${storageKey}_${activeViewId}` : ''),
    [activeViewId, storageKey]
  );

  const handleAdvancedFiltersChange = useCallback((nextFilters) => {
    if (!onAdvancedFiltersChange) {
      setInternalAdvancedFilters(nextFilters);
    }

    onAdvancedFiltersChange?.(nextFilters);
    onPageChange?.(1);
    onSelectionChange?.([]);
  }, [onAdvancedFiltersChange, onPageChange, onSelectionChange]);

  // Apply a view's advanced filters when SWITCHING views. Unlike
  // handleAdvancedFiltersChange, this deliberately does NOT call onPageChange.
  // onPageChange runs the module's fetch callback synchronously, and that
  // callback closes over the *previous* render's filterValues — so during a view
  // switch it fetches the OLD view's data and races the correct, debounced
  // refetch (with no ordering guard, the stale response can win, making the
  // table show the wrong view's rows). The page-1 reset and the correct refetch
  // are already handled by every module's debounced filterValues effect.
  const applyViewAdvancedFilters = useCallback((nextFilters) => {
    const cloned = cloneAdvancedFilters(nextFilters);
    if (!onAdvancedFiltersChange) {
      setInternalAdvancedFilters(cloned);
    }
    onAdvancedFiltersChange?.(cloned);
  }, [onAdvancedFiltersChange]);

  const syncLiveState = useCallback((snapshot) => {
    if (snapshot.viewType !== undefined && snapshot.viewType !== viewType) {
      setViewType(snapshot.viewType);
    }

    if (snapshot.search !== undefined && snapshot.search !== search) {
      onSearchChange?.(snapshot.search);
    }

    if (snapshot.filterValues !== undefined) {
      onFilterChange?.(cloneFilters(snapshot.filterValues));
    }

    if (snapshot.advancedFilters !== undefined) {
      applyViewAdvancedFilters(snapshot.advancedFilters);
    }

    if (snapshot.sortBy !== undefined) {
      onSort?.(snapshot.sortBy, snapshot.sortOrder || 'asc');
    }

    // No onPageChange here — the module's debounced filterValues effect refetches
    // page 1 with the freshly-synced filters. Calling it would fire a stale fetch.
    onSelectionChange?.([]);
  }, [
    applyViewAdvancedFilters,
    onFilterChange,
    onSearchChange,
    onSelectionChange,
    onSort,
    search,
    viewType,
  ]);
  // Keep ref current every render so restoration effect always calls latest version.
  syncLiveStateRef.current = syncLiveState;

  /**
   * Persist a brand new view to the API, then switch to it.
   */
  const createRemoteView = useCallback(async (snapshot, nextName) => {
    if (!storageKey) return null;

    try {
      const payload = viewToApiPayload(storageKey, { ...snapshot, name: nextName });
      const res = await savedViewService.create(payload);
      const created = viewFromApi(res.data);

      setSavedViews((current) => [...current, created]);
      setActiveViewId(created.id);
      setViewType(created.viewType || 'table');
      syncLiveState(created);
      setViewError(null);
      return created;
    } catch (err) {
      setViewError(err.message || i18n.t('records:views.failedSave'));
      return null;
    }
  }, [storageKey, syncLiveState]);

  /**
   * Update an existing view on the API and reflect the change in state.
   */
  const updateRemoteView = useCallback(async (existing, patch) => {
    if (!storageKey) return null;
    const merged = { ...existing, ...patch };
    try {
      const payload = viewToApiPayload(storageKey, merged);
      if (patch.name !== undefined) payload.name = patch.name;
      const res = await savedViewService.update(existing.id, payload);
      const updated = viewFromApi(res.data);

      setSavedViews((current) => current.map((view) => (view.id === updated.id ? updated : view)));
      setViewError(null);
      return updated;
    } catch (err) {
      setViewError(err.message || i18n.t('records:views.failedUpdate'));
      return null;
    }
  }, [storageKey]);
  // Keep ref current every render so auto-save always calls latest version.
  updateRemoteViewRef.current = updateRemoteView;

  const createViewFromSnapshot = useCallback((nextViewType = viewType, customName) => {
    const snapshot = buildSnapshot({
      viewType: nextViewType,
      search,
      filterValues,
      advancedFilters: resolvedAdvancedFilters,
      sortBy,
      sortOrder,
    });
    const name = customName || buildViewName(nextViewType, savedViews);
    createRemoteView(snapshot, name);
  }, [createRemoteView, filterValues, resolvedAdvancedFilters, savedViews, search, sortBy, sortOrder, viewType]);

  const saveCurrentView = useCallback((customName) => {
    const snapshot = buildSnapshot({
      viewType,
      search,
      filterValues,
      advancedFilters: resolvedAdvancedFilters,
      sortBy,
      sortOrder,
    });

    // "Save current view" always creates a brand-new view from the current
    // filters/columns/sort. Edits to an already-active view are persisted
    // automatically by the debounced auto-save effect, so this must never
    // overwrite or rename the active view — it adds a new one.
    const name = customName || buildViewName(viewType, savedViews);
    createRemoteView(snapshot, name);
  }, [
    createRemoteView,
    filterValues,
    resolvedAdvancedFilters,
    savedViews,
    search,
    sortBy,
    sortOrder,
    viewType,
  ]);

  const addView = useCallback(() => {
    const snapshot = buildSnapshot({
      viewType,
      search,
      filterValues,
      advancedFilters: resolvedAdvancedFilters,
      sortBy,
      sortOrder,
    });
    createRemoteView(snapshot, `Custom view ${savedViews.length + 1}`);
  }, [createRemoteView, filterValues, resolvedAdvancedFilters, savedViews.length, search, sortBy, sortOrder, viewType]);

  /**
   * Delete a saved view. Falls back to the default view if we deleted the active one.
   */
  const deleteView = useCallback(async (viewId) => {
    if (!storageKey || viewId === DEFAULT_VIEW_ID) return;
    try {
      await savedViewService.remove(viewId);
      setSavedViews((current) => current.filter((view) => view.id !== viewId));
      setActiveViewId((current) => (current === viewId ? DEFAULT_VIEW_ID : current));
      setViewError(null);
    } catch (err) {
      setViewError(err.message || i18n.t('records:views.failedDelete'));
    }
  }, [storageKey]);

  /**
   * Rename a saved view (backend only touches the name).
   */
  const renameView = useCallback(async (viewId, nextName) => {
    if (!storageKey || viewId === DEFAULT_VIEW_ID || !nextName) return;
    try {
      const res = await savedViewService.update(viewId, { name: nextName });
      const updated = viewFromApi(res.data);
      setSavedViews((current) => current.map((view) => (view.id === updated.id ? updated : view)));
      setViewError(null);
    } catch (err) {
      setViewError(err.message || i18n.t('records:views.failedRename'));
    }
  }, [storageKey]);

  const cloneView = useCallback(async (viewId) => {
    if (!storageKey || viewId === DEFAULT_VIEW_ID) return;
    const source = savedViews.find((view) => view.id === viewId);
    if (!source) return;
    const cloneName = `${source.name} (copy)`;
    const snapshot = {
      viewType: source.viewType || 'table',
      search: source.search || '',
      filterValues: cloneFilters(source.filterValues || {}),
      advancedFilters: cloneAdvancedFilters(source.advancedFilters),
      sortBy: source.sortBy || '',
      sortOrder: source.sortOrder || 'asc',
    };
    await createRemoteView(snapshot, cloneName);
  }, [storageKey, savedViews, createRemoteView]);

  /**
   * Owner-only: persist a view's sharing settings (visibility + recipients).
   * Throws on failure so the sharing dialog can surface the error inline.
   */
  const shareView = useCallback(async (viewId, payload) => {
    if (!storageKey || viewId === DEFAULT_VIEW_ID) return;
    const res = await savedViewService.share(viewId, payload);
    const updated = viewFromApi(res.data);
    setSavedViews((current) => current.map((view) => (view.id === updated.id ? updated : view)));
    setViewError(null);
  }, [storageKey]);

  const selectView = useCallback((viewId) => {
    if (viewId === DEFAULT_VIEW_ID) {
      setActiveViewId(DEFAULT_VIEW_ID);
      setViewType(initialConfigRef.current.viewType);
      onSearchChange?.(initialConfigRef.current.search);
      onFilterChange?.(cloneFilters(initialConfigRef.current.filterValues));
      applyViewAdvancedFilters(initialConfigRef.current.advancedFilters);
      onSort?.(initialConfigRef.current.sortBy, initialConfigRef.current.sortOrder);
      // No onPageChange here — see syncLiveState. The debounced filterValues
      // effect resets to page 1 and refetches with the restored default filters.
      onSelectionChange?.([]);
      return;
    }

    const nextView = savedViews.find((view) => view.id === viewId);
    if (!nextView) {
      return;
    }

    setActiveViewId(viewId);
    setViewType(nextView.viewType || 'table');
    syncLiveState(nextView);
  }, [
    applyViewAdvancedFilters,
    onFilterChange,
    onSearchChange,
    onSelectionChange,
    onSort,
    savedViews,
    syncLiveState,
  ]);

  const downloadCsv = useCallback((rows, name) => {
    // Definition-driven columns start hidden; only export the ones the user has
    // switched on in this view (DataTable persists that set per table key).
    let shownKeys = null;
    try {
      const saved = tableStorageKey ? localStorage.getItem(`nexcrm_table_${tableStorageKey}_columns`) : null;
      shownKeys = saved ? new Set(JSON.parse(saved)) : null;
    } catch {
      shownKeys = null;
    }
    const exportColumns = effectiveColumns.filter((column) => column.key !== 'actions'
      && (column.hidden !== true || shownKeys?.has(column.key)));
    const headers = exportColumns.map((column) => column.label);
    const body = rows.map((row) =>
      exportColumns.map((column) => {
        const raw = typeof column.exportValue === 'function' ? column.exportValue(row) : row[column.key];
        return getExportValue(raw).replace(/"/g, '""');
      })
    );
    const csv = [headers.join(','), ...body.map((row) => row.map((value) => `"${value}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name || storageKey || 'export'}.csv`;
    // A detached anchor's click() does not trigger a download in Firefox.
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [effectiveColumns, storageKey, tableStorageKey]);

  const handleExport = useCallback(async (config) => {
    if (onExport) {
      try {
        await onExport(config);
      } catch (err) {
        // A full-dataset export pages through the API and can fail mid-way;
        // surface it instead of silently downloading nothing.
        toast.error(getErrorMessage(err, { action: 'export', entity: 'records' }));
      }
      return;
    }
    downloadCsv(filteredData, config.name);
  }, [onExport, filteredData, downloadCsv, toast]);

  // "Export selected" — same client-side CSV, limited to the checked rows.
  const exportSelectedRows = useCallback(() => {
    downloadCsv(filteredData.filter((row) => selectedRows.includes(row.id)), `${storageKey || 'export'}_selected`);
  }, [downloadCsv, filteredData, selectedRows, storageKey]);

  const viewTypeConfig = useMemo(
    () => VIEW_TYPE_OPTIONS.find((option) => option.id === viewType) || VIEW_TYPE_OPTIONS[0],
    [viewType]
  );

  const renderEmptyState = () => (
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
      <p className="text-sm text-slate-500">{emptyMessage || t('common:states.noResults')}</p>
    </div>
  );

  // Permission gating — hide create / edit / delete controls the role can't use.
  // Standard View/Edit/Delete labels are inferred; any item may set an explicit
  // `requires: 'create'|'edit'|'delete'`. View and custom actions aren't gated.
  const permPageKey = permissionKeyForPath(currentPath || location.pathname);
  const actionRequirement = (item) => {
    if (item?.requires) return item.requires;
    if (item?.label === LABELS.EDIT) return 'edit';
    if (item?.label === LABELS.DELETE) return 'delete';
    return null;
  };
  const isActionAllowed = (item) => {
    const req = actionRequirement(item);
    return !req || can(permPageKey, req);
  };
  const gatedPrimaryAction = primaryAction && can(permPageKey, primaryAction.requires || 'create')
    ? primaryAction
    : null;
  const gatedActions = actions.filter(isActionAllowed);
  const gatedBulkActions = bulkActions.filter(isActionAllowed);
  // "Export selected" is universal — shown on every selectable table the moment a
  // subset is checked, ahead of the page's own bulk actions (Edit / Delete / …).
  const effectiveBulkActions = (selectable && selectedRows.length > 0)
    ? [{ label: t('toolbar.exportSelected'), icon: <DataMenuIcon name="export" />, onClick: exportSelectedRows }, ...gatedBulkActions]
    : gatedBulkActions;
  const gatedMenuActions = menuActions.filter((a) => (a.requires ? can(permPageKey, a.requires) : true));

  // Consolidated data actions for the 3-dot ("⋮") menu after Metrics. Export is
  // present on every table (it's client-side — built from the visible columns);
  // the Import trio appears only where the page opts in via importConfig (which
  // requires a backend import target). The toolbar renders the standalone Export
  // button only when this list is empty, so a single Export entry point — the
  // menu — wins everywhere. `exportable={false}` is an escape hatch for any
  // embedded consumer that shouldn't expose Export.
  const dataMenuActions = [
    ...(importConfig
      ? [
          { label: t('toolbar.importCsv'), icon: <DataMenuIcon name="upload" />, onClick: () => { setImportSource('upload'); setShowImport(true); } },
          { label: t('toolbar.downloadDemoCsv'), icon: <DataMenuIcon name="download" />, onClick: () => importService.downloadDemo(importConfig.target) },
          { label: t('toolbar.importFromSheet'), icon: <DataMenuIcon name="sheet" />, onClick: () => { setImportSource('google'); setShowImport(true); } },
        ]
      : []),
    ...(exportable
      ? [{ label: t('common:actions.export'), icon: <DataMenuIcon name="export" />, onClick: () => setShowExportModal(true) }]
      : []),
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <RecordsToolbar
        moduleLabel={moduleLabel}
        currentPath={currentPath || location.pathname}
        totalCount={totalCount}
        savedViews={savedViews}
        activeViewId={activeViewId}
        onSelectView={selectView}
        onCreateView={createViewFromSnapshot}
        onAddView={addView}
        onSaveView={saveCurrentView}
        viewType={viewType}
        onViewTypeChange={(nextViewType) => {
          setViewType(nextViewType);
          if (activeViewId !== DEFAULT_VIEW_ID) {
            const existing = savedViews.find((view) => view.id === activeViewId);
            // Don't write the view-type change back onto a view shared to us.
            if (existing && !existing.isShared) {
              updateRemoteView(existing, { viewType: nextViewType });
            }
          }
        }}
        onDeleteView={deleteView}
        onRenameView={renameView}
        onCloneView={cloneView}
        onManageSharing={(view) => setSharingView(view)}
        viewError={viewError}
        search={search}
        onSearchChange={onSearchChange}
        searchPlaceholder={searchPlaceholder || `Search ${moduleLabel.toLowerCase()}`}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={onFilterChange}
        onEditQuickFilters={() => setShowAdvancedFilters(true)}
        onOpenAdvancedFilters={() => setShowAdvancedFilters(true)}
        advancedFilters={activeAdvancedFilters}
        onRemoveAdvancedFilter={(id) => handleAdvancedFiltersChange(resolvedAdvancedFilters.filter((rule) => rule.id !== id))}
        onClearAdvancedFilters={() => handleAdvancedFiltersChange([])}
        onOpenExport={exportable ? () => setShowExportModal(true) : undefined}
        onOpenSettings={() => {
          if (viewType === 'board') {
            setShowBoardSettings(true);
          } else if (viewType === 'report') {
            setShowReportSettings(true);
          } else if (viewType === 'calendar') {
            setShowCalendarSettings(true);
          } else if (viewType === 'list') {
            setShowListSettings(true);
          } else {
            settingsApiRef.current?.open?.();
          }
        }}
        onToggleMetrics={() => setShowMetrics((current) => !current)}
        showMetrics={showMetrics}
        hasMetrics={metrics.length > 0}
        onEditColumns={effectiveAllowedViewTypes.includes('table') ? () => {
          // Columns only exist in the table view, and the column manager is
          // registered only while the table is mounted. From any other view
          // (board/calendar/report) switch to the table first, then open the
          // manager once it registers — otherwise the button is a dead click.
          if (viewTypeConfig.id === 'table') {
            columnManagerApiRef.current?.open?.();
          } else {
            pendingOpenColumnsRef.current = true;
            setViewType('table');
          }
        } : undefined}
        columns={effectiveColumns}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={onSort}
        primaryAction={gatedPrimaryAction}
        primaryActionLeading={primaryActionLeading}
        menuActions={gatedMenuActions}
        dataMenuActions={dataMenuActions}
        selectedCount={selectedRows.length}
        bulkActions={effectiveBulkActions}
        onSelectAll={() => onSelectionChange?.(filteredData.map((row) => row.id))}
        onDeselectAll={() => onSelectionChange?.([])}
        quickFilters={quickFilters}
        storageKey={storageKey}
        quickFiltersTrailingContent={quickFiltersTrailingContent}
        allowedViewTypes={effectiveAllowedViewTypes}
      />

      <MetricsPanel isOpen={showMetrics} metrics={metrics} />

      {viewTypeConfig.id === 'table' ? (
        <TableView
          storageKey={tableStorageKey}
          entityType={storageKey}
          viewKey={`${activeViewId}-${viewType}`}
          registerColumnManager={(api) => {
            columnManagerApiRef.current = api;
            // Fulfil a deferred "Edit Columns" click made from another view.
            if (api && pendingOpenColumnsRef.current) {
              pendingOpenColumnsRef.current = false;
              api.open?.();
            }
          }}
          registerSettingsManager={(api) => {
            settingsApiRef.current = api;
          }}
          columns={effectiveColumns}
          data={filteredData}
          loading={loading}
          error={error}
          onRetry={onRetry}
          emptyMessage={emptyMessage}
          pagination={effectivePagination}
          onPageChange={activeAdvancedFilters.length > 0 ? undefined : onPageChange}
          onPerPageChange={activeAdvancedFilters.length > 0 ? undefined : onPerPageChange}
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
          actions={gatedActions}
          onRowClick={onRowClick}
          onRelatedRecordClick={onRelatedRecordClick}
          onFilterColumn={() => setShowAdvancedFilters(true)}
          rowKey={rowKey}
          selectable={selectable}
          selectedRows={selectedRows}
          onSelectionChange={onSelectionChange}
          onCellSave={onCellSave}
          bulkActions={effectiveBulkActions}
        />
      ) : null}

      {viewTypeConfig.id === 'board' ? (
        boardConfig && (filteredData.length > 0 || (isManagedBoardGrouping && boardConfig.onAddColumn)) ? (
          (() => {
            const boardEl = (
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
                onCardEmail={boardConfig.onCardEmail}
                onCardFollowUp={boardConfig.onCardFollowUp}
                onAddCardToStage={boardConfig.onAddCardToStage}
                onRelatedRecordClick={onRelatedRecordClick}
                onMoveCard={onMoveCard}
                cardType={boardConfig.cardType}
                columnSummaryLabel={boardConfig.columnSummaryLabel}
                loading={loading}
                onAddColumn={isManagedBoardGrouping ? boardConfig.onAddColumn : undefined}
                onRenameColumn={isManagedBoardGrouping ? boardConfig.onRenameColumn : undefined}
                onDeleteColumn={isManagedBoardGrouping ? boardConfig.onDeleteColumn : undefined}
                unmanagedStageValues={boardConfig.unmanagedStageValues}
                hideColumnSummary={boardConfig.hideColumnSummary}
                selectable={selectable}
                selectedRows={selectedRows}
                onSelectionChange={onSelectionChange}
                cardRows={boardConfig.cardRows}
                cardMeta={boardConfig.cardMeta}
                cardAvatar={boardConfig.cardAvatar}
                flatBoard={boardConfig.flatBoard !== false}
              />
            );
            return boardConfig.hideOuterFrame
              ? boardEl
              : <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">{boardEl}</div>;
          })()
        ) : (
          renderEmptyState()
        )
      ) : null}

      {viewTypeConfig.id === 'report' ? (
        reportConfig && filteredData.length > 0 ? (
          // flex-1 + min-h-0 + overflow-auto: the report body (summary cards +
          // distribution chart + breakdown table) can easily exceed the viewport.
          // The RecordsView root is locked to viewport height (flex-1 under
          // AppLayout's overflow container), so the card must scroll *inside*
          // itself instead of being clipped by overflow-hidden — same pattern as
          // the calendar view below.
          <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-xl border border-slate-200 bg-white">
            <ReportView
              data={filteredData}
              stages={reportConfig.stages}
              stageKey={reportSettings.dimension || reportConfig.stageKey}
              stageColors={reportConfig.stageColors}
              valueKey={reportSettings.metrics?.[0]?.field && reportSettings.metrics[0].field !== '__count__' ? reportSettings.metrics[0].field : reportConfig.valueKey}
              chartType={reportSettings.chartType}
              metrics={reportSettings.metrics}
              breakdownBy={reportSettings.breakdownBy}
              columns={effectiveColumns}
              loading={loading}
              dimensionLabel={reportConfig.dimensionLabel}
            />
          </div>
        ) : (
          renderEmptyState()
        )
      ) : null}

      {viewTypeConfig.id === 'list' ? (
        listConfig ? (
          <ListView
            data={listFilteredData}
            loading={loading}
            onRowClick={onRowClick}
            listConfig={listConfig}
            grouping={listSettings.grouping}
            sorting={listSettings.sorting}
          />
        ) : (
          renderEmptyState()
        )
      ) : null}

      {viewTypeConfig.id === 'tree' ? (
        treeConfig?.render ? (
          // The custom view manages its own scroll/borders; it gets the
          // filtered+sorted dataset and a reload hook.
          <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-xl border border-slate-200 bg-white">
            {treeConfig.render({ data: filteredData, reload: onRetry, loading, pagination: effectivePagination })}
          </div>
        ) : (
          renderEmptyState()
        )
      ) : null}

      {viewTypeConfig.id === 'calendar' ? (
        calendarConfig && filteredData.length > 0 ? (
          // flex-1 + min-h-0 + overflow-auto: the calendar grid (6 weeks, ~700px tall)
          // claims the remaining viewport height and scrolls *inside* the card instead of
          // being clipped by overflow-hidden, so every week of the month is reachable.
          <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-xl border border-slate-200 bg-white">
            <CalendarView
              data={filteredData}
              dateKey={calendarSettings.dateField || calendarConfig.dateKey}
              startKey={calendarConfig.startKey}
              endKey={calendarConfig.endKey}
              titleKey={calendarConfig.titleKey}
              showWeekends={calendarSettings.showWeekends}
              itemsPerDay={calendarSettings.itemsPerDay}
              defaultPeriod={calendarSettings.defaultPeriod}
              onItemClick={onRowClick}
              loading={loading}
            />
          </div>
        ) : (
          renderEmptyState()
        )
      ) : null}

      <AdvancedFiltersDrawer
        isOpen={showAdvancedFilters}
        onClose={() => setShowAdvancedFilters(false)}
        availableFields={availableFields}
        activeFilters={resolvedAdvancedFilters}
        onFiltersChange={handleAdvancedFiltersChange}
      />

      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExport}
        moduleLabel={moduleLabel}
        totalCount={totalCount}
      />

      <ManageSharingModal
        isOpen={!!sharingView}
        onClose={() => setSharingView(null)}
        view={sharingView}
        onSave={(payload) => shareView(sharingView.id, payload)}
      />

      {importConfig ? (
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

      <ReportSettings
        isOpen={showReportSettings}
        onClose={() => setShowReportSettings(false)}
        chartType={reportSettings.chartType}
        onChartTypeChange={(t) => updateReportSettings({ chartType: t })}
        metrics={reportSettings.metrics}
        onMetricsChange={(m) => updateReportSettings({ metrics: m })}
        dimension={reportSettings.dimension || reportConfig?.stageKey || ''}
        onDimensionChange={(d) => updateReportSettings({ dimension: d })}
        breakdownBy={reportSettings.breakdownBy}
        onBreakdownByChange={(b) => updateReportSettings({ breakdownBy: b })}
        dimensionOptions={(availableFields || effectiveColumns)
          .filter((c) => c.key !== 'actions')
          .map((c) => ({ value: c.key, label: c.label }))}
        metricFieldOptions={(availableFields || effectiveColumns)
          .filter((c) => c.key !== 'actions')
          .map((c) => ({ value: c.key, label: c.label }))}
      />

      <ListSettings
        isOpen={showListSettings}
        onClose={() => setShowListSettings(false)}
        viewType={viewType}
        onLayoutChange={(nextViewType) => {
          setViewType(nextViewType);
          setShowListSettings(false);
          if (activeViewId !== DEFAULT_VIEW_ID) {
            const existing = savedViews.find((view) => view.id === activeViewId);
            // Don't write the layout change back onto a view shared to us.
            if (existing && !existing.isShared) {
              updateRemoteView(existing, { viewType: nextViewType });
            }
          }
        }}
        grouping={listSettings.grouping}
        onGroupingChange={(value) => updateListSettings({ grouping: value })}
        sorting={listSettings.sorting}
        onSortingChange={(value) => updateListSettings({ sorting: value })}
        assigneeFilter={listSettings.assigneeFilter}
        onAssigneeFilterChange={(value) => updateListSettings({ assigneeFilter: value })}
        priorityFilter={listSettings.priorityFilter}
        onPriorityFilterChange={(value) => updateListSettings({ priorityFilter: value })}
        dueDateFilter={listSettings.dueDateFilter || ''}
        onDueDateFilterChange={(value) => updateListSettings({ dueDateFilter: value })}
        assigneeOptions={listConfig?.assigneeOptions || []}
      />

      <CalendarSettings
        isOpen={showCalendarSettings}
        onClose={() => setShowCalendarSettings(false)}
        dateField={calendarSettings.dateField || calendarConfig?.dateKey || ''}
        dateFieldOptions={(availableFields || effectiveColumns)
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
    </div>
  );
}
