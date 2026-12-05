import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import TableColumnMenu from './TableColumnMenu';
import Checkbox from '../ui/Checkbox';
import Tooltip from '../ui/Tooltip';

// Tooltip copy resolves through `common:table.*` in the active language.
const HEADER_TOOLTIPS = {
  full_name: { titleKey: 'table.thTitles.fullName', descriptionKey: 'table.tooltipSortByName' },
  email: { titleKey: 'table.thTitles.emailAddress', descriptionKey: 'table.tooltipSortByEmail' },
  phone: { titleKey: 'table.thTitles.phoneNumber', descriptionKey: 'table.tooltipPhone' },
  company: { titleKey: 'table.thTitles.company', descriptionKey: 'table.tooltipCompany' },
  creator: { titleKey: 'table.thTitles.owner', descriptionKey: 'table.tooltipOwner' },
  created_at: { titleKey: 'table.thTitles.createdDate', descriptionKey: 'table.tooltipCreated' },
  actions: { titleKey: 'table.thTitles.actions', descriptionKey: 'table.tooltipActions' },
};

function getHeaderTooltip(column) {
  const known = HEADER_TOOLTIPS[column.key];
  if (known) {
    return { title: i18n.t(`common:${known.titleKey}`), description: i18n.t(`common:${known.descriptionKey}`) };
  }
  return {
    title: column.label,
    description: column.sortable === false
      ? i18n.t('common:table.tooltipForRecord', { label: column.label })
      : i18n.t('common:table.tooltipSortBy', { label: column.label }),
  };
}

export default function TableHeader({
  columns,
  sortBy,
  sortOrder,
  onSort,
  selectable = false,
  allSelected = false,
  someSelected = false,
  onSelectAll,
  onColumnInsights,
  onFreezeColumn,
  frozenColumnKey = null,
  frozenOffsets = {},
  onMeasureWidth,
  onAddColumn,
  onRemoveColumn,
  onMoveColumn,
  onFilterColumn,
}) {
  const { t } = useTranslation('common');
  const frozenIndex = frozenColumnKey
    ? columns.findIndex((col) => col.key === frozenColumnKey)
    : -1;

  const checkboxRef = useRef(null);
  const thRefs = useRef({});
  const [draggedColumnKey, setDraggedColumnKey] = useState(null);

  useLayoutEffect(() => {
    if (!onMeasureWidth) return;
    if (frozenIndex < 0) return;

    const widths = {};
    if (selectable && checkboxRef.current) {
      widths.__checkbox = checkboxRef.current.getBoundingClientRect().width;
    }
    columns.forEach((col, idx) => {
      if (idx > frozenIndex) return;
      const el = thRefs.current[col.key];
      if (el) {
        widths[col.key] = el.getBoundingClientRect().width;
      }
    });
    onMeasureWidth(widths);
  }, [columns, frozenIndex, frozenColumnKey, selectable, onMeasureWidth]);

  return (
    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur supports-[backdrop-filter]:bg-slate-50/80">
      <tr>
        {selectable && (
          <th
            ref={checkboxRef}
            scope="col"
            className={`w-9 px-2 py-1.5 ${
              frozenIndex >= 0 ? 'sticky left-0 z-20 bg-slate-50' : ''
            }`}
          >
            <Tooltip title={t('actions.selectAll')} description={t('table.selectAllOnPage')}>
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected && !allSelected}
                onChange={onSelectAll}
                aria-label={t('table.selectAllRows')}
              />
            </Tooltip>
          </th>
        )}

        {columns.map((column, colIndex) => {
          const isSorted = sortBy === column.key;
          const sortable = column.sortable !== false;
          const isActionColumn = column.key === 'actions';
          const isFrozen = frozenIndex >= 0 && colIndex <= frozenIndex && !isActionColumn;
          const isLastFrozen = isFrozen && colIndex === frozenIndex;
          const leftOffset = isFrozen ? (frozenOffsets[column.key] ?? 0) : undefined;

          return (
            <th
              key={column.key}
              ref={(el) => {
                if (el) thRefs.current[column.key] = el;
              }}
              scope="col"
              aria-sort={
                !sortable
                  ? undefined
                  : isSorted
                    ? sortOrder === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
              }
              className={`group relative px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap text-slate-500 ${
                isActionColumn ? 'text-end' : 'text-start'
              } ${
                sortable ? 'cursor-pointer select-none hover:bg-slate-100 hover:text-slate-700' : ''
              } ${isFrozen ? 'sticky z-20 bg-slate-50' : ''} ${
                isLastFrozen ? 'shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]' : ''
              }`}
              onDragOver={(event) => {
                if (!draggedColumnKey || isActionColumn || draggedColumnKey === column.key) return;
                event.preventDefault();
              }}
              onDrop={(event) => {
                if (!draggedColumnKey || isActionColumn || draggedColumnKey === column.key) return;
                event.preventDefault();
                onMoveColumn?.(draggedColumnKey, column.key);
                setDraggedColumnKey(null);
              }}
              style={{
                ...(column.width ? { width: column.width, minWidth: column.width } : {}),
                ...(isFrozen ? { left: `${leftOffset}px` } : {}),
              }}
            >
              <div className={`flex items-center gap-2 ${isActionColumn ? 'justify-end' : ''}`}>
                {!isActionColumn ? (
                  <Tooltip title={t('table.dragToReorder')}>
                    <button
                      type="button"
                      draggable
                      onDragStart={(event) => {
                        setDraggedColumnKey(column.key);
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', column.key);
                      }}
                      onDragEnd={() => setDraggedColumnKey(null)}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex h-5 w-4 cursor-grab items-center justify-center rounded text-slate-300 opacity-0 transition-opacity hover:bg-primary-50 hover:text-primary-600 active:cursor-grabbing group-hover:opacity-100 focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
                      aria-label={t('table.dragColumn', { label: column.label })}
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                        <circle cx="5" cy="4" r="1.2" />
                        <circle cx="5" cy="8" r="1.2" />
                        <circle cx="5" cy="12" r="1.2" />
                        <circle cx="10.5" cy="4" r="1.2" />
                        <circle cx="10.5" cy="8" r="1.2" />
                        <circle cx="10.5" cy="12" r="1.2" />
                      </svg>
                    </button>
                  </Tooltip>
                ) : null}
                <Tooltip {...getHeaderTooltip(column)}>
                  <button
                    type="button"
                    onClick={() => sortable && onSort?.(column.key)}
                    className={`flex items-center gap-1.5 rounded-md text-start ${
                      sortable
                        ? 'hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100'
                        : 'cursor-default'
                    }`}
                  >
                    <span>{column.label}</span>
                    {sortable ? (
                      <span className="flex flex-col">
                        <svg
                          className={`-mb-1 h-3 w-3 ${isSorted && sortOrder === 'asc' ? 'text-primary-600' : 'text-slate-300'}`}
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M12 8l-6 6h12z" />
                        </svg>
                        <svg
                          className={`h-3 w-3 ${isSorted && sortOrder === 'desc' ? 'text-primary-600' : 'text-slate-300'}`}
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M12 16l-6-6h12z" />
                        </svg>
                      </span>
                    ) : null}
                  </button>
                </Tooltip>

                {!isActionColumn ? (
                  <TableColumnMenu
                    columnLabel={column.label}
                    columnKey={column.key}
                    onSort={onSort}
                    onFreeze={onFreezeColumn}
                    isFrozen={isFrozen}
                    onAddColumn={onAddColumn}
                    onRemove={onRemoveColumn}
                    onMoveLeft={() => onMoveColumn?.(column.key, 'left')}
                    onMoveRight={() => onMoveColumn?.(column.key, 'right')}
                    onFilter={() => onFilterColumn?.(column.key)}
                    onViewInsights={onColumnInsights}
                  />
                ) : null}
              </div>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
