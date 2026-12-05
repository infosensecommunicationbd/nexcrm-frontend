import { isValidElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LABELS } from '../../constants/labels';
import i18n from '../../i18n';
import LoadingState from '../ui/LoadingState';
import FloatingPopover from '../ui/FloatingPopover';
import { useAssistant } from '../../contexts/AssistantContext';
import TableColumnManager from './TableColumnManager';
import TableHeader from './TableHeader';
import Checkbox from '../ui/Checkbox';
import TablePagination from './TablePagination';
import TableSettings from './TableSettings';
import TableToolbar from './TableToolbar';
import TableViewTabs from './TableViewTabs';
import HoverQuickActions from './HoverQuickActions';
import CellEditor from './CellEditor';
import CrmQuickActionModals from '../records/CrmQuickActionModals';
import Tooltip from '../ui/Tooltip';
import useIsMobile from '../../hooks/useIsMobile';
import { getUiPreferences, updateUiPreference } from '../../services/uiPreferencesService';

const STORAGE_PREFIX = 'nexcrm_table_';

// ── Mobile card layout ────────────────────────────────────────────────────────
// Below `md` a wide table is unusable on a phone, so each row is rendered as a
// card built from the SAME column definitions the table already uses:
//   • the first "identity-ish" visible column becomes the card title,
//   • status/stage/priority-style columns become pills,
//   • the next few visible columns become label / value lines,
//   • the row action menu sits top-right and the checkbox on the left.
// No page has to pass anything new — the derivation is purely presentational.
const CARD_TITLE_KEYS = [
  'full_name', 'name', 'title', 'subject', 'label',
  'quote_number', 'invoice_number', 'number', 'code', 'reference', 'email',
];
const CARD_BADGE_KEY_RE = /(^|_)(status|stage|state|priority|type|lifecycle|health|visibility)(s)?(_|$)/i;
const CARD_MAX_BADGES = 3;
const CARD_MAX_LINES = 4;

/** Render a column's value for a card — same render fn, no table-cell chrome. */
function renderCardCell(column, row) {
  if (!column) return null;
  const raw = row?.[column.key];
  const value = column.render ? column.render(raw, row) : raw;
  if (value === null || value === undefined || value === '') return null;
  return value;
}

const ROW_HEIGHT_CLASSES = {
  compact: 'px-2.5 py-1 text-xs',
  default: 'px-2.5 py-1.5 text-sm',
  comfortable: 'px-3 py-2.5 text-sm',
};

const LINK_LIKE_COLUMNS = new Set(['name', 'title', 'full_name', 'email', 'phone', 'company']);
const GLOW_COLUMN_CLASS = {
  full_name: 'crm-glow-name',
  name: 'crm-glow-name',
  title: 'crm-glow-name',
  email: 'crm-glow-email',
  phone: 'crm-glow-phone',
  company: 'crm-glow-company',
};

// CRM record types (RecordsView storageKeys) whose NAME column gets the
// person/company hover quick-actions. Excludes records that merely reference a
// company but aren't customer-facing (e.g. projects carry a client company, so
// they'd otherwise light up). When entityType is unknown the email/phone gate
// alone decides, preserving behavior for non-RecordsView tables.
const CONTACTABLE_ENTITIES = new Set([
  'contacts', 'companies', 'leads', 'deals', 'tickets',
  'quotes', 'subscriptions', 'clients',
  'hr-employees', 'organization_admin', // Employees pages (HR records + team)
]);

// Resolve a contactable email/phone for a row — its own, else its linked
// contact, else its linked company. Lets the hover quick-actions work on any
// CRM record that reaches a person/company (deals, tickets, quotes, …), not
// just contacts that carry a direct email.
function contactEmail(row) {
  return row?.email || row?.contact?.email || row?.company?.email || '';
}

function contactPhone(row) {
  return row?.phone || row?.contact?.phone || row?.company?.phone || '';
}

function copyText(value) {
  if (!value) return false;
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value).then(() => true).catch(() => false);
  }

  return false;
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

function withCellTooltip(node, tip) {
  if (!tip || !node) return node;
  // Portal navy tooltip (Contacts-style) — never native browser title.
  return <Tooltip title={String(tip)}>{node}</Tooltip>;
}

/** Plain-text tip for a cell: prefer rendered string, else export of raw field. */
function cellTipText(column, row, renderedValue) {
  if (typeof renderedValue === 'string' || typeof renderedValue === 'number') {
    const s = String(renderedValue).trim();
    if (s && s !== '—') return s;
  }
  const raw = row?.[column.key];
  if (raw === null || raw === undefined || raw === '') return '';
  // Skip React elements
  if (typeof raw === 'object' && raw?.$$typeof) return '';
  const exported = getExportValue(raw);
  if (!exported || exported === '—') return '';
  // Avoid dumping huge JSON into tooltips
  if (exported.length > 200) return `${exported.slice(0, 197)}…`;
  return exported;
}

function renderCellValue(column, row, helpers = {}) {
  const rawValue = row[column.key];
  const renderedValue = column.render ? column.render(rawValue, row) : rawValue;

  if (renderedValue === null || renderedValue === undefined || renderedValue === '') {
    return <span className="text-slate-300">-</span>;
  }

  if (typeof renderedValue === 'string' || typeof renderedValue === 'number') {
    const textValue = String(renderedValue);
    const quickActions = helpers.getQuickActions?.(column.key, row) || [];
    const isNavigable = helpers.isNavigableCell?.(column.key, row);
    const isInteractive = quickActions.length > 0 || isNavigable;
    const glowClass = GLOW_COLUMN_CLASS[column.key] || '';
    const textClass = `crm-glow-text ${glowClass} min-w-0 flex-shrink truncate text-left font-medium text-slate-700`;
    // Always show the navy full-value tip on hover (Contacts-style details).
    // Hover quick-actions sit beside the text; both must work together.
    const tip = textValue && textValue !== '—' ? textValue : '';

    if (isInteractive) {
      const textEl = isNavigable ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            helpers.onInteractiveCellClick?.(column.key, row);
          }}
          className={`${textClass} focus-visible:outline-none`}
        >
          {textValue}
        </button>
      ) : (
        <span className={textClass}>{textValue}</span>
      );

      return (
        <span className="relative flex min-w-0 max-w-full items-center gap-2">
          {withCellTooltip(textEl, tip)}
          <HoverQuickActions actions={quickActions} />
        </span>
      );
    }

    return withCellTooltip(
      <span className={`block max-w-[18rem] truncate ${LINK_LIKE_COLUMNS.has(column.key) ? 'font-medium text-slate-700' : ''}`}>{textValue}</span>,
      tip,
    );
  }

  // Custom JSX cells (e.g. Companies avatar+name, PhoneCell) — keep hover
  // quick-actions AND a navy tip when we can resolve a plain-text value.
  const quickActions = helpers.getQuickActions?.(column.key, row) || [];
  const tip = cellTipText(column, row, renderedValue);

  if (quickActions.length > 0) {
    return (
      <span className="relative flex min-w-0 max-w-full items-center gap-2">
        {withCellTooltip(
          <span className="min-w-0 flex-shrink truncate">{renderedValue}</span>,
          tip,
        )}
        <HoverQuickActions actions={quickActions} />
      </span>
    );
  }

  if (tip) {
    return withCellTooltip(
      <div className="min-w-0 max-w-[18rem] truncate">{renderedValue}</div>,
      tip,
    );
  }

  return <div className="min-w-0">{renderedValue}</div>;
}

// "Companies" -> "Company", "Invoices" -> "Invoice", "Deals" -> "Deal" — for the
// row-menu tooltip only, so an unknown plural just falls back to the label as-is.
// Overrides cover module labels that don't name the row's record type.
const ENTITY_LABEL_OVERRIDES = {
  'App Vault': 'Vault Item',
  Inventory: 'Product',
};

function singularizeLabel(label) {
  if (!label) return '';
  if (ENTITY_LABEL_OVERRIDES[label]) return ENTITY_LABEL_OVERRIDES[label];
  if (/ies$/i.test(label)) return label.replace(/ies$/i, 'y');
  if (/(xes|zes|ches|shes)$/i.test(label)) return label.replace(/es$/i, '');
  if (/s$/i.test(label) && !/ss$/i.test(label)) return label.replace(/s$/i, '');
  return label;
}

// Lowercase for mid-sentence use, preserving acronym tokens
// ("HR Employee" -> "HR employee", "Client PO" -> "client PO").
function lowercaseEntity(label) {
  return label
    .split(' ')
    .map((word) => (/^[A-Z0-9]{2,}s?$/.test(word) ? word : word.toLowerCase()))
    .join(' ');
}

// ── Row action strip ──────────────────────────────────────────────────────────
// The Actions cell is an inline strip, not just a kebab. Actions whose label is
// View / View Details / Edit / Delete (case-insensitive) — or any action that
// carries an explicit `icon` — render as always-visible icon buttons; every
// other action stays in the "more" kebab rendered after them, and the kebab is
// omitted when nothing overflows. Pages keep passing the same
// `{ label, onClick, variant?, hidden?, icon?, inline? }` shape; `inline: false`
// forces an action into the kebab, `hidden(row)` is honoured per row.
const INLINE_ACTION_KINDS = {
  view: 'view',
  'view details': 'view',
  edit: 'edit',
  delete: 'delete',
};

const INLINE_ACTION_ICONS = {
  view: (
    <>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </>
  ),
  edit: (
    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.688-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" />
  ),
  delete: (
    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
  ),
};

/** 'view' | 'edit' | 'delete' | 'custom' for an inline-able action, else null. */
function inlineActionKind(action) {
  if (!action || action.inline === false) return null;
  const label = String(action.label ?? '').trim().toLowerCase();
  if (INLINE_ACTION_KINDS[label]) return INLINE_ACTION_KINDS[label];
  if (action.icon) return 'custom';
  return null;
}

/** Split a row's visible actions into inline icon buttons + kebab overflow. */
function splitRowActions(actions, row) {
  const inline = [];
  const overflow = [];
  actions.forEach((action) => {
    if (action.hidden?.(row)) return;
    const kind = inlineActionKind(action);
    if (kind) inline.push({ action, kind });
    else overflow.push(action);
  });
  return { inline, overflow };
}

// Size the Actions column from the WIDEST row on the page: `hidden(row)`
// predicates vary per row (Events hide Edit/Delete on virtual rows, Automations
// swap Activate/Pause, …), so the column must fit the row that shows the most.
// 24px cell padding + 30px per icon button + 32px for the kebab.
function actionsColumnWidth(actions, data) {
  let maxInline = 0;
  let hasOverflow = false;
  const tally = (row, applyHidden) => {
    let inline = 0;
    actions.forEach((action) => {
      if (applyHidden && action.hidden?.(row)) return;
      if (inlineActionKind(action)) inline += 1;
      else hasOverflow = true;
    });
    maxInline = Math.max(maxInline, inline);
  };
  // No rows → no row to feed the predicates; size for the full action list.
  if (data.length === 0) tally(null, false);
  else data.forEach((row) => tally(row, true));
  return 24 + 30 * maxInline + (hasOverflow ? 32 : 0);
}

function RowActionButton({ action, kind, row, size = 'table' }) {
  const danger = kind === 'delete' || action.variant === 'danger';
  const icon = kind === 'custom' ? action.icon : INLINE_ACTION_ICONS[kind];
  const isSvg = isValidElement(icon) && icon.type === 'svg';
  const dims = size === 'touch' ? 'h-9 w-9' : 'h-7 w-7 md:h-[26px] md:w-[26px]';

  return (
    <Tooltip title={action.label}>
      <button
        type="button"
        aria-label={action.label}
        // Stop BOTH mousedown and click so onRowClick / row drag never fire.
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          action.onClick(row);
        }}
        className={`inline-flex shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 ${dims} ${
          danger ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-slate-100 hover:text-slate-700'
        }`}
      >
        {isSvg ? icon : (
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
            {typeof icon === 'string' ? <path strokeLinecap="round" strokeLinejoin="round" d={icon} /> : icon}
          </svg>
        )}
      </button>
    </Tooltip>
  );
}

function RowActionStrip({ actions, row, entityLabel, size = 'table' }) {
  const { inline, overflow } = splitRowActions(actions, row);
  if (inline.length === 0 && overflow.length === 0) return null;

  return (
    <div
      className="flex items-center justify-end gap-0.5"
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {inline.map(({ action, kind }) => (
        <RowActionButton key={action.label} action={action} kind={kind} row={row} size={size} />
      ))}
      {overflow.length > 0 ? (
        <RowActionMenu actions={overflow} row={row} entityLabel={entityLabel} />
      ) : null}
    </div>
  );
}

function RowActionMenu({ actions, row, entityLabel }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const tooltipTitle = entityLabel ? i18n.t('common:table.entityActions', { label: entityLabel }) : i18n.t('common:table.rowActions');
  const tooltipDescription = entityLabel ? i18n.t('common:table.moreActionsFor', { entity: lowercaseEntity(entityLabel) }) : i18n.t('common:table.moreActionsForRecord');

  return (
    <div
      className="relative"
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <Tooltip title={tooltipTitle} description={tooltipDescription} disabled={open}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100 md:h-8 md:w-8"
          aria-label={i18n.t('common:table.moreActions')}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="6" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="12" cy="18" r="1.5" />
          </svg>
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
        group="records-table-row-actions"
      >
        <div>
          {actions.map((action) => {
            if (action.hidden?.(row)) {
              return null;
            }

            return (
              <button
                type="button"
                key={action.label}
                onClick={() => {
                  action.onClick(row);
                  setOpen(false);
                }}
                className={`block w-full px-4 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
                  action.variant === 'danger'
                    ? 'text-red-600 hover:bg-red-50 focus-visible:ring-red-100'
                    : 'text-slate-700 hover:bg-slate-50 focus-visible:ring-primary-100'
                }`}
              >
                {action.label}
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </div>
  );
}

function MobileRecordCard({
  row,
  index,
  layout,
  actions,
  pageActionsColumn = null,
  entityLabel,
  selectable,
  selected,
  onToggleSelect,
  onRowClick,
  quickActions = [],
}) {
  const title = renderCardCell(layout.titleColumn, row);
  const badges = layout.badgeColumns
    .map((column) => ({ column, value: renderCardCell(column, row) }))
    .filter((entry) => entry.value !== null);
  const lines = layout.lineColumns
    .map((column) => ({ column, value: renderCardCell(column, row) }))
    .filter((entry) => entry.value !== null);

  return (
    <div
      role={onRowClick ? 'button' : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      onClick={() => onRowClick?.(row)}
      onKeyDown={(event) => {
        if (!onRowClick) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onRowClick(row);
        }
      }}
      className={`flex gap-2 border-b border-slate-100 px-3 py-3 transition-colors last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100 ${
        onRowClick ? 'cursor-pointer active:bg-primary-50/60' : ''
      } ${selected ? 'bg-primary-50/70' : 'bg-white'}`}
    >
      {selectable ? (
        <div
          className="-my-1 flex shrink-0 items-start p-1.5 pt-2.5"
          onClick={(event) => {
            event.stopPropagation();
            onToggleSelect();
          }}
        >
          <Checkbox
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Select row ${index + 1}`}
          />
        </div>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug text-slate-900">
            {title ?? <span className="text-slate-300">-</span>}
          </div>
          {actions.length > 0 ? (
            <div className="-mr-1 -mt-1 shrink-0">
              {/* Same View/Edit/Delete-inline + kebab split as the table, at 36px touch size. */}
              <RowActionStrip actions={actions} row={row} entityLabel={entityLabel} size="touch" />
            </div>
          ) : pageActionsColumn ? (
            <div className="-mr-1 shrink-0" onClick={(event) => event.stopPropagation()}>
              {pageActionsColumn.render(row.actions, row)}
            </div>
          ) : null}
        </div>

        {badges.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {badges.map(({ column, value }) => (
              <span key={column.key} className="inline-flex items-center">{value}</span>
            ))}
          </div>
        ) : null}

        {lines.length > 0 ? (
          <dl className="mt-2.5 space-y-1.5">
            {lines.map(({ column, value }) => (
              <div key={column.key} className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-xs font-medium text-slate-500">{column.label}</dt>
                <dd className="min-w-0 flex-1 break-words text-right text-sm text-slate-700">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {quickActions.length > 0 ? (
          <div className="mt-3 flex items-center gap-1.5">
            <HoverQuickActions actions={quickActions} always />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function DataTable({
  columns = [],
  data = [],
  loading = false,
  // Background re-fetch: keep the rows on screen (no skeleton), dim them and show
  // a thin indeterminate bar. Ignored while `loading` is true.
  refreshing = false,
  error = null,
  onRetry,
  emptyMessage,
  moduleLabel = '',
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
  // Optional React key for a row — a field name or `(row, index) => key`.
  // Defaults to row.id; lists whose rows can share an id (the Holidays table
  // shows one row per yearly occurrence of a recurring holiday) pass a
  // per-occurrence key so React never collides. Selection still uses row.id.
  rowKey,
  onExport,
  onFilterColumn,
  viewTabs = [],
  activeViewTab = 'all',
  onViewTabChange,
  onViewTabClose,
  onAddViewTab,
  viewType = 'table',
  onViewTypeChange,
  onSaveView,
  storageKey = '',
  entityType = '',
  registerColumnManager,
  registerSettingsManager,
  hideToolbar = false,
}) {
  const { openAssistant } = useAssistant();
  // Below `md` the same rows render as cards (see MobileRecordCard). Above it the
  // table renders exactly as before — this is a purely additive mobile branch.
  const isMobile = useIsMobile();
  const [showColumnManager, setShowColumnManager] = useState(false);
  // Inline cell editing — which cell's popover editor is open.
  const [editingCell, setEditingCell] = useState(null); // { row, key, anchorEl }
  const handleCellEditStart = useCallback((key, row, anchorEl) => {
    setEditingCell({ row, key, anchorEl });
  }, []);
  const closeCellEdit = useCallback(() => setEditingCell(null), []);
  const cellAnchorRef = useMemo(() => ({ current: editingCell?.anchorEl || null }), [editingCell]);
  const [showSettings, setShowSettings] = useState(false);
  const [frozenColumnKey, setFrozenColumnKey] = useState(() => {
    if (storageKey) {
      try {
        return localStorage.getItem(`${STORAGE_PREFIX}${storageKey}_frozen`) || null;
      } catch {
        // ignore
      }
    }
    return null;
  });
  const [visibleColumnKeys, setVisibleColumnKeys] = useState(() => {
    if (storageKey) {
      try {
        const saved = localStorage.getItem(`${STORAGE_PREFIX}${storageKey}_columns`);
        if (saved) {
          return JSON.parse(saved);
        }
      } catch {
        // Ignore malformed storage values.
      }
    }

    return columns.filter((column) => column.key !== 'actions' && column.hidden !== true).map((column) => column.key);
  });
  const [rowHeight, setRowHeight] = useState(() => {
    if (storageKey) {
      try {
        return localStorage.getItem(`${STORAGE_PREFIX}${storageKey}_rowHeight`) || 'default';
      } catch {
        // Ignore malformed storage values.
      }
    }

    return 'compact';
  });
  const [zebraStriping, setZebraStriping] = useState(() => {
    if (storageKey) {
      try {
        return localStorage.getItem(`${STORAGE_PREFIX}${storageKey}_zebra`) === 'true';
      } catch {
        // Ignore malformed storage values.
      }
    }

    return false;
  });
  const [quickAction, setQuickAction] = useState(null);
  const columnKeysSignature = useMemo(
    () => columns.filter((column) => column.key !== 'actions').map((column) => column.key).join('|'),
    [columns]
  );

  useEffect(() => {
    if (!storageKey) return;
    let cancelled = false;
    getUiPreferences().then((prefs) => {
      if (cancelled) return;
      const savedOrder = prefs?.[`table_${storageKey}_column_order`];
      if (!Array.isArray(savedOrder) || savedOrder.length === 0) return;
      setVisibleColumnKeys((current) => {
        const allowed = columns.filter((column) => column.key !== 'actions').map((column) => column.key);
        const visible = current.filter((key) => allowed.includes(key));
        const orderedVisible = savedOrder.filter((key) => visible.includes(key));
        const missing = visible.filter((key) => !orderedVisible.includes(key));
        return [...orderedVisible, ...missing];
      });
    });
    return () => {
      cancelled = true;
    };
    // `columns` is represented by columnKeysSignature so page-level inline
    // render functions do not cause preference hydration loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnKeysSignature, storageKey]);

  useEffect(() => {
    setVisibleColumnKeys((current) => {
      const allowedKeys = columns.filter((column) => column.key !== 'actions').map((column) => column.key);
      const nextVisible = current.filter((key) => allowedKeys.includes(key));
      const missingVisible = allowedKeys.filter(
        (key) => !nextVisible.includes(key) && columns.find((column) => column.key === key)?.hidden !== true
      );

      if (missingVisible.length === 0 && nextVisible.length === current.length) {
        return current;
      }

      return [...nextVisible, ...missingVisible];
    });
  }, [columns]);

  useEffect(() => {
    registerColumnManager?.({
      open: () => setShowColumnManager(true),
      close: () => setShowColumnManager(false),
    });
  }, [registerColumnManager]);

  useEffect(() => {
    registerSettingsManager?.({
      open: () => setShowSettings(true),
      close: () => setShowSettings(false),
    });
  }, [registerSettingsManager]);

  const manageableColumns = useMemo(
    () => columns.filter((column) => column.key !== 'actions'),
    [columns]
  );

  // Row actions normally come from the `actions` prop (the icon strip below).
  // Some screens still declare their own `actions` column with a custom
  // renderer (Approve/Reject, Assign Plan, …); when no `actions` prop is given,
  // keep that column pinned last instead of silently dropping it.
  const pageActionsColumn = useMemo(() => {
    if (actions.length > 0) return null;
    const column = columns.find((c) => c.key === 'actions' && typeof c.render === 'function');
    return column ? { ...column, sortable: false } : null;
  }, [actions.length, columns]);

  const actionsColumn = useMemo(() => {
    if (actions.length === 0) {
      return pageActionsColumn;
    }

    const entityLabel = singularizeLabel(moduleLabel);

    return {
      key: 'actions',
      label: LABELS.ACTIONS,
      sortable: false,
      width: `${actionsColumnWidth(actions, data)}px`,
      render: (_, row) => <RowActionStrip actions={actions} row={row} entityLabel={entityLabel} />,
    };
  }, [actions, data, moduleLabel, pageActionsColumn]);

  const displayColumns = useMemo(() => {
    const orderedColumns = visibleColumnKeys
      .map((key) => manageableColumns.find((column) => column.key === key))
      .filter(Boolean);

    if (actionsColumn) {
      orderedColumns.push(actionsColumn);
    }

    return orderedColumns;
  }, [actionsColumn, manageableColumns, visibleColumnKeys]);

  // Card field mapping, derived from the visible column definitions so it stays
  // in sync with the column manager (hide a column → it leaves the card too).
  const mobileCardLayout = useMemo(() => {
    const cardColumns = displayColumns.filter((column) => column.key !== 'actions');
    if (cardColumns.length === 0) {
      return null;
    }

    const titleColumn = CARD_TITLE_KEYS
      .map((key) => cardColumns.find((column) => column.key === key))
      .find(Boolean) || cardColumns[0];

    const rest = cardColumns.filter((column) => column.key !== titleColumn.key);
    const badgeColumns = rest.filter((column) => CARD_BADGE_KEY_RE.test(column.key)).slice(0, CARD_MAX_BADGES);
    const lineColumns = rest
      .filter((column) => !badgeColumns.includes(column))
      .slice(0, CARD_MAX_LINES);

    return { titleColumn, badgeColumns, lineColumns };
  }, [displayColumns]);

  const mobileSortColumns = useMemo(
    () => displayColumns.filter((column) => column.key !== 'actions' && column.sortable !== false),
    [displayColumns]
  );

  const handleColumnApply = useCallback((nextKeys) => {
    setVisibleColumnKeys(nextKeys);
    if (storageKey) {
      localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_columns`, JSON.stringify(nextKeys));
      updateUiPreference(`table_${storageKey}_column_order`, nextKeys);
    }
  }, [storageKey]);

  const handleFreezeColumn = useCallback((columnKey) => {
    const next = frozenColumnKey === columnKey ? null : columnKey;
    setFrozenColumnKey(next);
    if (storageKey) {
      if (next) {
        localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_frozen`, next);
      } else {
        localStorage.removeItem(`${STORAGE_PREFIX}${storageKey}_frozen`);
      }
    }
  }, [frozenColumnKey, storageKey]);

  const handleViewInsights = useCallback((columnKey) => {
    const col = displayColumns.find((c) => c.key === columnKey);
    if (!col) return;

    const values = data.map((row) => {
      const raw = row[col.key];
      if (raw === null || raw === undefined || raw === '') return null;
      return typeof raw === 'object' ? (raw.name || JSON.stringify(raw)) : String(raw);
    });

    const nonEmpty = values.filter(Boolean);
    const uniqueValues = [...new Set(nonEmpty)];
    const counts = {};
    nonEmpty.forEach((v) => {
      counts[v] = (counts[v] || 0) + 1;
    });
    const topValues = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const total = data.length;
    const fillRate = total > 0 ? Math.round((nonEmpty.length / total) * 100) : 0;
    const dominantValue = topValues[0];
    const dominantPct = dominantValue && nonEmpty.length > 0
      ? Math.round((dominantValue[1] / nonEmpty.length) * 100)
      : 0;

    // Build a narrative insight message (like HubSpot's column insights)
    let narrative = `## ${i18n.t('common:table.insightsTitle', { label: col.label })}\n\n`;

    if (total === 0) {
      narrative += i18n.t('common:table.noDataToAnalyze');
    } else {
      narrative += `${i18n.t('common:table.insightsAnalyzed', { count: total.toLocaleString(), rows: i18n.t('common:table.insightsRows', { count: total }) })}\n\n`;

      narrative += `${i18n.t('common:table.insightsFillRate', { pct: fillRate, filled: nonEmpty.length.toLocaleString(), empty: (total - nonEmpty.length).toLocaleString() })}\n\n`;

      narrative += `${i18n.t('common:table.insightsUnique', { count: uniqueValues.length.toLocaleString() })}\n\n`;

      if (dominantValue) {
        narrative += `${i18n.t('common:table.insightsMostCommon', { value: dominantValue[0], count: dominantValue[1], times: i18n.t('common:table.insightsTimes', { count: dominantValue[1] }), pct: dominantPct })}\n\n`;
      }

      if (topValues.length > 1) {
        narrative += `${i18n.t('common:table.insightsTopValues')}\n`;
        topValues.forEach(([value, count]) => {
          const pct = Math.round((count / nonEmpty.length) * 100);
          narrative += `- ${value} — ${count} (${pct}%)\n`;
        });
        narrative += `\n`;
      }

      // Contextual observations
      if (fillRate < 50) {
        narrative += `${i18n.t('common:table.insightsLowFill')}\n\n`;
      } else if (fillRate === 100) {
        narrative += `${i18n.t('common:table.insightsFullFill')}\n\n`;
      }

      if (uniqueValues.length === 1 && nonEmpty.length > 1) {
        narrative += `${i18n.t('common:table.insightsSameValue')}\n\n`;
      } else if (uniqueValues.length === nonEmpty.length && nonEmpty.length > 1) {
        narrative += `${i18n.t('common:table.insightsAllUnique')}\n\n`;
      }

      narrative += i18n.t('common:table.insightsDigDeeper');
    }

    openAssistant({
      messages: [
        { role: 'user', content: i18n.t('common:table.insightsTellMe', { label: col.label }) },
        { role: 'assistant', content: narrative },
      ],
    });
  }, [data, displayColumns, openAssistant]);

  const handleRemoveColumn = useCallback((columnKey) => {
    if (columnKey === 'actions') {
      return;
    }

    const nextKeys = visibleColumnKeys.filter((key) => key !== columnKey);
    setVisibleColumnKeys(nextKeys);
    if (storageKey) {
      localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_columns`, JSON.stringify(nextKeys));
      updateUiPreference(`table_${storageKey}_column_order`, nextKeys);
    }
  }, [storageKey, visibleColumnKeys]);

  const handleMoveColumn = useCallback((columnKey, directionOrTarget) => {
    if (columnKey === 'actions') return;
    setVisibleColumnKeys((current) => {
      const from = current.indexOf(columnKey);
      if (from < 0) return current;
      let to = from;
      if (directionOrTarget === 'left') to = Math.max(0, from - 1);
      else if (directionOrTarget === 'right') to = Math.min(current.length - 1, from + 1);
      else {
        const targetIndex = current.indexOf(directionOrTarget);
        if (targetIndex < 0) return current;
        to = targetIndex;
      }
      if (from === to) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      if (storageKey) {
        localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_columns`, JSON.stringify(next));
        updateUiPreference(`table_${storageKey}_column_order`, next);
      }
      return next;
    });
  }, [storageKey]);

  const handleSort = useCallback((key, direction) => {
    if (!onSort) {
      return;
    }

    if (direction) {
      onSort(key, direction);
      return;
    }

    if (sortBy === key) {
      onSort(key, sortOrder === 'asc' ? 'desc' : 'asc');
      return;
    }

    onSort(key, 'asc');
  }, [onSort, sortBy, sortOrder]);

  const frozenIndex = frozenColumnKey
    ? displayColumns.findIndex((col) => col.key === frozenColumnKey)
    : -1;

  const [measuredWidths, setMeasuredWidths] = useState({});
  const handleMeasureWidths = useCallback((widths) => {
    setMeasuredWidths((prev) => {
      // shallow compare
      const keys = Object.keys(widths);
      if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === widths[k])) {
        return prev;
      }
      return widths;
    });
  }, []);

  const frozenOffsets = useMemo(() => {
    if (frozenIndex < 0) return {};
    const offsets = {};
    let acc = 0;
    if (selectable) {
      acc += measuredWidths.__checkbox || 40;
    }
    for (let i = 0; i <= frozenIndex; i += 1) {
      const col = displayColumns[i];
      if (!col) break;
      offsets[col.key] = acc;
      acc += measuredWidths[col.key] || 0;
    }
    return offsets;
  }, [frozenIndex, displayColumns, measuredWidths, selectable]);

  const allSelected = selectable && data.length > 0 && selectedRows.length === data.length;
  const someSelected = selectable && selectedRows.length > 0 && selectedRows.length < data.length;

  const handleSelectAll = () => {
    if (allSelected) {
      onSelectionChange?.([]);
      return;
    }

    onSelectionChange?.(data.map((row) => row.id));
  };

  const handleSelectRow = (id) => {
    if (selectedRows.includes(id)) {
      onSelectionChange?.(selectedRows.filter((rowId) => rowId !== id));
      return;
    }

    onSelectionChange?.([...selectedRows, id]);
  };

  const handleExport = onExport || (() => {
    const headers = displayColumns.filter((column) => column.key !== 'actions').map((column) => column.label);
    const rows = data.map((row) =>
      displayColumns
        .filter((column) => column.key !== 'actions')
        .map((column) => getExportValue(row[column.key]).replace(/"/g, '""'))
    );

    const csv = [headers.join(','), ...rows.map((row) => row.map((value) => `"${value}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${storageKey || 'export'}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  });

  const handleRowHeightChange = (value) => {
    setRowHeight(value);
    if (storageKey) {
      localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_rowHeight`, value);
    }
  };

  const handleZebraChange = (value) => {
    setZebraStriping(value);
    if (storageKey) {
      localStorage.setItem(`${STORAGE_PREFIX}${storageKey}_zebra`, String(value));
    }
  };

  const openQuickAction = useCallback((type, row) => {
    setQuickAction({ type, contact: row });
  }, []);

  const getQuickActions = useCallback((columnKey, row) => {
    const email = contactEmail(row);
    const phone = contactPhone(row);

    if (columnKey === 'full_name' || columnKey === 'name' || columnKey === 'title') {
      // Restrict to CRM person/customer records. Excludes records that only
      // reference a company (e.g. projects) so they stay unchanged. When
      // entityType is unknown, fall through to the email/phone gate below.
      if (entityType && !CONTACTABLE_ENTITIES.has(entityType)) return [];
      // Show on records that have a person/company — a contactable email/phone,
      // or a linked contact/company (so Add Task is always available).
      const hasPerson = email || phone || row?.contact || row?.company;
      if (!hasPerson) return [];
      // A call log is a CRM activity on a contact/deal/company; the Employees
      // pages list colleagues, so there Add Task is the useful action.
      const isEmployeeList = entityType === 'hr-employees' || entityType === 'organization_admin';
      return [
        email ? { key: 'send-email', icon: 'email', label: i18n.t('common:table.sendEmail'), onClick: () => openQuickAction('email', row) } : null,
        phone && !isEmployeeList ? { key: 'log-call', icon: 'phone', label: i18n.t('labels:LOG_CALL'), onClick: () => openQuickAction('call', row) } : null,
        { key: 'add-task', icon: 'task', label: i18n.t('labels:ADD_TASK'), onClick: () => openQuickAction('task', row) },
      ].filter(Boolean);
    }

    if (columnKey === 'email' && email) {
      return [
        { key: 'compose-email', icon: 'external', label: i18n.t('common:table.sendEmail'), onClick: () => openQuickAction('email', row) },
        { key: 'copy-email', icon: 'copy', label: i18n.t('common:table.copyEmail'), onClick: () => copyText(email) },
      ];
    }

    if (columnKey === 'phone' && phone) {
      return [
        { key: 'copy-phone', icon: 'copy', label: i18n.t('common:table.copyPhone'), onClick: () => copyText(phone) },
      ];
    }

    return [];
  }, [openQuickAction, entityType]);

  const isNavigableCell = useCallback((columnKey, row) => {
    if (columnKey === 'email' && contactEmail(row)) return true;
    if (columnKey === 'phone' && contactPhone(row)) return false;
    if (columnKey === 'company') return !!row?.company?.id;
    return columnKey === 'full_name' || columnKey === 'name' || columnKey === 'title';
  }, []);

  const handleInteractiveCellClick = useCallback((columnKey, row) => {
    if (columnKey === 'email' && contactEmail(row)) {
      openQuickAction('email', row);
      return;
    }

    if (columnKey === 'company' && row?.company?.id) {
      onRelatedRecordClick?.('company', row.company, row);
      return;
    }

    onRowClick?.(row);
  }, [onRelatedRecordClick, onRowClick, openQuickAction]);

  const tdClass = ROW_HEIGHT_CLASSES[rowHeight] || ROW_HEIGHT_CLASSES.default;
  // `loading` (skeleton) always wins; `refreshing` only applies to a background
  // re-fetch where the previous rows stay on screen.
  const isRefreshing = Boolean(refreshing) && !loading;

  return (
    <div className={hideToolbar ? 'flex min-h-0 min-w-0 flex-1 flex-col' : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm'}>
      {!hideToolbar ? (
        <TableViewTabs
          moduleLabel={moduleLabel}
          totalCount={pagination?.total || data.length}
          tabs={viewTabs}
          activeTabId={activeViewTab}
          onTabChange={onViewTabChange}
          onTabClose={onViewTabClose}
          onAddTab={onAddViewTab}
        />
      ) : null}

      {!hideToolbar ? (
        <TableToolbar
          search={search}
          onSearchChange={onSearchChange}
          searchPlaceholder={searchPlaceholder}
          filters={filters}
          filterValues={filterValues}
          onFilterChange={onFilterChange}
          quickFilters={quickFilters}
          onExport={handleExport}
          onEditColumns={() => setShowColumnManager(true)}
          onOpenSettings={() => setShowSettings(true)}
          selectedCount={selectedRows.length}
          bulkActions={bulkActions}
          onSelectAll={() => onSelectionChange?.(data.map((row) => row.id))}
          onDeselectAll={() => onSelectionChange?.([])}
          totalCount={pagination?.total || data.length}
          viewType={viewType}
          onViewTypeChange={onViewTypeChange}
          onSaveView={onSaveView}
        />
      ) : null}

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {isRefreshing ? (
          // 2px indeterminate bar pinned to the top edge of the scroll area
          // (outside the scrolling content so it never scrolls away).
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-30 h-0.5 overflow-hidden bg-primary-100"
            role="progressbar"
            aria-label={LABELS.LOADING}
          >
            <div className="crm-refresh-bar h-full w-1/3 bg-primary-500" />
          </div>
        ) : null}

      <div
        className="thin-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain"
        aria-busy={isRefreshing || undefined}
      >
        {loading ? (
          <LoadingState message={LABELS.LOADING} className="py-16" spinnerClassName="h-8 w-8" />
        ) : error ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <svg className="h-10 w-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <p className="text-sm text-slate-600">{error}</p>
            {onRetry ? (
              <button onClick={onRetry} className="px-4 py-2 text-sm font-medium text-primary-600 hover:text-primary-700">
                {i18n.t('common:table.tryAgain')}
              </button>
            ) : null}
          </div>
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <svg className="h-12 w-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
            </svg>
            <p className="text-sm text-slate-500">{emptyMessage || LABELS.NO_RESULTS}</p>
          </div>
        ) : isMobile && mobileCardLayout ? (
          <div className={`min-w-0 transition-opacity duration-200 ${isRefreshing ? 'opacity-60' : ''}`}>
            {selectable || (onSort && mobileSortColumns.length > 0) ? (
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2">
                {selectable ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={handleSelectAll}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleSelectAll();
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-2 text-xs font-medium text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
                  >
                    <Checkbox
                      checked={allSelected}
                      indeterminate={someSelected}
                      onChange={handleSelectAll}
                      aria-label={i18n.t('common:table.selectAllRows')}
                    />
                    <span>{allSelected ? i18n.t('common:table.clearSelection') : i18n.t('common:actions.selectAll')}</span>
                  </div>
                ) : null}

                {onSort && mobileSortColumns.length > 0 ? (
                  <div className="ms-auto flex min-w-0 items-center gap-1.5">
                    <select
                      value={sortBy || ''}
                      onChange={(event) => {
                        if (!event.target.value) {
                          onSort('', '');
                          return;
                        }
                        handleSort(event.target.value, sortOrder || 'asc');
                      }}
                      aria-label={i18n.t('common:table.sortBy')}
                      className="min-w-0 max-w-[9.5rem] truncate rounded-lg border border-slate-200 bg-white px-2 py-2 text-base text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    >
                      <option value="">{i18n.t('common:table.sortBy')}</option>
                      {mobileSortColumns.map((column) => (
                        <option key={column.key} value={column.key}>{column.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleSort(sortBy || mobileSortColumns[0].key, sortOrder === 'asc' ? 'desc' : 'asc')}
                      aria-label={sortOrder === 'desc' ? i18n.t('common:table.sortAscendingShort') : i18n.t('common:table.sortDescendingShort')}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
                    >
                      <svg
                        className={`h-4 w-4 transition-transform ${sortOrder === 'desc' ? 'rotate-180' : ''}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m0 0-6 6m6-6 6 6" />
                      </svg>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {data.map((row, index) => (
              <MobileRecordCard
                key={(rowKey ? (typeof rowKey === 'function' ? rowKey(row, index) : row[rowKey]) : undefined) ?? row.id ?? index}
                row={row}
                index={index}
                layout={mobileCardLayout}
                actions={actions}
                pageActionsColumn={pageActionsColumn}
                entityLabel={singularizeLabel(moduleLabel)}
                selectable={selectable}
                selected={selectedRows.includes(row.id)}
                onToggleSelect={() => handleSelectRow(row.id)}
                onRowClick={onRowClick}
                quickActions={(() => {
                  const own = getQuickActions(mobileCardLayout.titleColumn.key, row);
                  return own.length > 0 ? own : getQuickActions('email', row);
                })()}
              />
            ))}
          </div>
        ) : (
          <table className="crm-data-table min-w-full border-separate border-spacing-0">
            <TableHeader
              columns={displayColumns}
              sortBy={sortBy}
              sortOrder={sortOrder}
              onSort={handleSort}
              selectable={selectable}
              allSelected={allSelected}
              someSelected={someSelected}
              onSelectAll={handleSelectAll}
              onColumnInsights={handleViewInsights}
              onFreezeColumn={handleFreezeColumn}
              frozenColumnKey={frozenColumnKey}
              frozenOffsets={frozenOffsets}
              onMeasureWidth={handleMeasureWidths}
              onAddColumn={() => setShowColumnManager(true)}
              onRemoveColumn={handleRemoveColumn}
              onMoveColumn={handleMoveColumn}
              onFilterColumn={onFilterColumn}
            />
            <tbody className={`bg-white transition-opacity duration-200 ${isRefreshing ? 'opacity-60' : ''}`}>
              {data.map((row, index) => (
                <tr
                  key={(rowKey ? (typeof rowKey === 'function' ? rowKey(row, index) : row[rowKey]) : undefined) ?? row.id ?? index}
                  onClick={() => onRowClick?.(row)}
                  onKeyDown={(event) => {
                    if (!onRowClick) {
                      return;
                    }

                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  }}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={`crm-table-row transition-all duration-150 ease-in-out ${
                    onRowClick ? 'group/row cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100' : 'group/row'
                  } ${
                    selectedRows.includes(row.id)
                      ? 'crm-table-row-selected'
                      : zebraStriping && index % 2 === 1
                        ? 'bg-slate-50/60'
                        : ''
                  }`}
                >
                  {selectable ? (
                    <td
                      className={`${tdClass} w-10 border-b border-slate-200 ${
                        frozenIndex >= 0 ? 'sticky left-0 z-[5] bg-inherit' : ''
                      }`}
                      style={frozenIndex >= 0 ? { backgroundColor: 'inherit' } : undefined}
                    >
                      <Checkbox
                        checked={selectedRows.includes(row.id)}
                        onChange={() => handleSelectRow(row.id)}
                        aria-label={`Select row ${index + 1}`}
                        className={`transition-opacity duration-150 group-hover/row:opacity-100 group-focus-within/row:opacity-100 ${
                          selectedRows.includes(row.id) ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </td>
                  ) : null}

                  {displayColumns.map((column, colIndex) => {
                    const cellContent = renderCellValue(column, row, {
                      getQuickActions,
                      isNavigableCell,
                      onInteractiveCellClick: handleInteractiveCellClick,
                    });
                    const editable = !!(onCellSave && column.editable);
                    const isFrozen = frozenIndex >= 0 && colIndex <= frozenIndex && column.key !== 'actions';
                    const isLastFrozen = isFrozen && colIndex === frozenIndex;
                    const leftOffset = isFrozen ? (frozenOffsets[column.key] ?? 0) : undefined;

                    return (
                      <td
                        key={column.key}
                        className={`${tdClass} whitespace-nowrap border-b border-slate-200 text-slate-700 ${
                          isFrozen ? 'sticky z-[5]' : ''
                        } ${isLastFrozen ? 'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]' : ''}`}
                        style={{
                          ...(column.width ? { width: column.width, minWidth: column.width } : {}),
                          ...(isFrozen ? { left: `${leftOffset}px`, backgroundColor: 'inherit' } : {}),
                        }}
                      >
                        {editable ? (
                          column.editType === 'select' ? (
                            <Tooltip title={i18n.t('common:table.clickToEdit')}>
                              <button
                                type="button"
                                onClick={(event) => { event.stopPropagation(); handleCellEditStart(column.key, row, event.currentTarget); }}
                                className="group/edit -mx-1 flex w-full min-w-0 items-center justify-between gap-1 rounded px-1 py-0.5 text-start hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
                              >
                                <span className="min-w-0 truncate">{cellContent}</span>
                                <svg className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus/edit:opacity-100" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                                </svg>
                              </button>
                            </Tooltip>
                          ) : (
                            <span className="group/edit flex min-w-0 items-center gap-1">
                              <span className="min-w-0 flex-shrink truncate">{cellContent}</span>
                              <Tooltip title={i18n.t('common:table.editColumn', { label: column.label })}>
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); handleCellEditStart(column.key, row, event.currentTarget); }}
                                  className="shrink-0 rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 group-hover/edit:opacity-100 focus-visible:opacity-100"
                                  aria-label={i18n.t('common:table.editColumn', { label: column.label })}
                                >
                                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.688-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" />
                                  </svg>
                                </button>
                              </Tooltip>
                            </span>
                          )
                        ) : cellContent}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </div>

      {pagination && !loading && !error && data.length > 0 ? (
        <TablePagination
          currentPage={pagination.current_page}
          lastPage={pagination.last_page}
          perPage={pagination.per_page}
          total={pagination.total}
          onPageChange={onPageChange}
          onPerPageChange={onPerPageChange}
        />
      ) : null}

      <TableColumnManager
        isOpen={showColumnManager}
        onClose={() => setShowColumnManager(false)}
        allColumns={manageableColumns}
        visibleColumnKeys={visibleColumnKeys}
        onApply={handleColumnApply}
        entityType={entityType || storageKey}
      />

      <TableSettings
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        perPage={pagination?.per_page || 25}
        onPerPageChange={onPerPageChange}
        rowHeight={rowHeight}
        onRowHeightChange={handleRowHeightChange}
        zebraStriping={zebraStriping}
        onZebraStripingChange={handleZebraChange}
      />

      <CrmQuickActionModals
        action={quickAction?.type}
        contact={quickAction?.contact}
        entityType={entityType || storageKey}
        onClose={() => setQuickAction(null)}
      />

      {editingCell ? (() => {
        const col = columns.find((c) => c.key === editingCell.key);
        if (!col) return null;
        return (
          <FloatingPopover
            open
            anchorRef={cellAnchorRef}
            onClose={closeCellEdit}
            placement="bottom-start"
            group="cell-editor"
            zIndex={90}
          >
            <CellEditor
              editType={col.editType || 'text'}
              label={col.label || ''}
              options={col.editOptions || []}
              initialValue={
                col.editType === 'name'
                  ? { first_name: editingCell.row.first_name, last_name: editingCell.row.last_name }
                  : editingCell.row[editingCell.key]
              }
              onSave={async (value) => {
                await onCellSave(editingCell.row, editingCell.key, value);
                setEditingCell(null);
              }}
              onCancel={closeCellEdit}
            />
          </FloatingPopover>
        );
      })() : null}
    </div>
  );
}
