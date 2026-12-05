import i18n from '../../i18n';
/**
 * Pure helpers for the dedicated Tasks workspace.
 *
 * These are copied (intentionally, not imported) from RecordsView so the Tasks
 * page can be fully decoupled from the shared RecordsView orchestrator without
 * editing it — RecordsView still serves Contacts/Companies/Leads/Deals/etc.
 * Keep these behaviour-identical to their RecordsView counterparts.
 */

/* ------------------------------------------------------------------ */
/* Advanced filters (client-side AND/OR)                               */
/* ------------------------------------------------------------------ */

export function getExportValue(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map((entry) => getExportValue(entry)).join('; ');
  if (typeof value === 'object') {
    return value.name || value.full_name || value.title || value.label || JSON.stringify(value);
  }
  return String(value);
}

function getComparableValue(item, field) {
  const value = item?.[field];
  if (value === null || value === undefined) return '';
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

export function applyAdvancedFilters(data, filters) {
  if (!filters || filters.length === 0) return data;

  return data.filter((item) =>
    filters.reduce((result, filter, index) => {
      const matches = matchesAdvancedFilter(item, filter);
      if (index === 0) return matches;
      return filter.logic === 'OR' ? result || matches : result && matches;
    }, true)
  );
}

/* ------------------------------------------------------------------ */
/* List view client-side filtering (priority / assignee / due date)    */
/* ------------------------------------------------------------------ */

export function computeListFilteredData(filteredData, listConfig, listSettings, authUserId) {
  if (!listConfig) return filteredData;
  let rows = filteredData;

  if (listSettings.priorityFilter) {
    rows = rows.filter((row) => row?.priority === listSettings.priorityFilter);
  }

  if (listSettings.assigneeFilter && listSettings.assigneeFilter !== 'all') {
    if (listSettings.assigneeFilter === 'me_unassigned') {
      rows = rows.filter((row) => !row?.assigned_to || String(row?.assigned_to) === String(authUserId));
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
}

/* ------------------------------------------------------------------ */
/* Pagination — collapse to a single client-side page under adv filters */
/* ------------------------------------------------------------------ */

export function computeEffectivePagination(pagination, filteredLength, advancedFiltersLength) {
  if (!pagination) return null;
  if (advancedFiltersLength === 0) return pagination;
  return {
    current_page: 1,
    last_page: 1,
    per_page: Math.max(filteredLength, 1),
    total: filteredLength,
  };
}

/* ------------------------------------------------------------------ */
/* Board grouping                                                      */
/* ------------------------------------------------------------------ */

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

// Turn a raw enum/slug ("in_progress", "normal") into a Title Case label so
// auto-derived board column headers never leak raw DB values.
function humanizeLabel(value) {
  return String(value ?? '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function computeEffectiveBoard(boardConfig, boardGroupBy, filteredData) {
  if (!boardConfig) return { stages: [], stageKey: '' };

  const requestedKey = boardGroupBy || boardConfig.stageKey;
  const override = boardConfig.groupOptions?.find((g) => g.value === requestedKey);

  if (override) {
    return {
      stages: override.stages || boardConfig.stages || [],
      stageKey: override.stageKey || override.value,
    };
  }

  if (!requestedKey || requestedKey === boardConfig.stageKey) {
    return { stages: boardConfig.stages || [], stageKey: boardConfig.stageKey || '' };
  }

  const unique = new Map();
  (filteredData || []).forEach((item) => {
    const raw = item?.[requestedKey];
    let value;
    let label;
    if (raw == null || raw === '') {
      value = '__unassigned__';
      label = i18n.t('projects:tasks.unassigned');
    } else if (typeof raw === 'object') {
      value = String(raw.id ?? raw.value ?? raw.name ?? '');
      label = String(raw.name ?? raw.label ?? value);
    } else if (typeof raw === 'string' && ISO_DATETIME.test(raw)) {
      value = raw.slice(0, 10);
      label = value;
    } else {
      value = String(raw);
      // Humanize raw enum/slug values (e.g. "in_progress" -> "In Progress",
      // "normal" -> "Normal") so column headers never show raw DB values.
      label = humanizeLabel(value);
    }
    if (!unique.has(value)) unique.set(value, label);
  });

  return {
    stages: Array.from(unique.entries()).map(([value, label]) => ({ value, label })),
    stageKey: requestedKey,
  };
}

export function mergeBoardGroupOptions(availableFields, columns, boardConfig) {
  const base = (availableFields || columns || [])
    .filter((c) => c && c.key && c.key !== 'actions')
    .map((c) => ({ value: c.key, label: c.label }));

  const overrides = boardConfig?.groupOptions || [];
  const byValue = new Map();
  base.forEach((opt) => byValue.set(opt.value, opt));
  overrides.forEach((opt) => byValue.set(opt.value, { ...byValue.get(opt.value), ...opt }));
  return Array.from(byValue.values());
}

/* ------------------------------------------------------------------ */
/* CSV export (default path — matches RecordsView.handleExport)        */
/* ------------------------------------------------------------------ */

export function exportCsv(columns, rows, config, fallbackName) {
  const exportColumns = columns.filter((column) => column.key !== 'actions');
  const headers = exportColumns.map((column) => column.label);
  const body = rows.map((row) =>
    exportColumns.map((column) => getExportValue(row[column.key]).replace(/"/g, '""'))
  );

  const csv = [headers.join(','), ...body.map((r) => r.map((value) => `"${value}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${config?.name || fallbackName || 'export'}.csv`;
  // A detached anchor's click() does not trigger a download in Firefox.
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* Saved views — API <-> client shape mappers                          */
/* ------------------------------------------------------------------ */

export function viewFromApi(apiView) {
  const filters = apiView.filters || {};
  const sort = apiView.sort || {};
  return {
    id: String(apiView.id),
    name: apiView.name,
    viewType: apiView.view_type || 'list',
    search: filters.search || '',
    filterValues: filters.filter_values || {},
    advancedFilters: filters.advanced_filters || [],
    sortBy: sort.sort_by || '',
    sortOrder: sort.sort_order || 'asc',
    isDefault: !!apiView.is_default,
    createdAt: apiView.created_at,
    updatedAt: apiView.updated_at,
  };
}

export function viewToApiPayload(resource, view) {
  return {
    resource,
    name: view.name,
    view_type: view.viewType || 'list',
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
