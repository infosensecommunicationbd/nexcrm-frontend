import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LABELS } from '../../constants/labels';
import Checkbox from '../ui/Checkbox';
import Input from '../ui/Input';
import OverlayPortal from '../ui/OverlayPortal';
import { entityForStorageKey } from '../custom-fields/entityRegistry';

// Section order in the manager. Ungrouped (page-defined) columns come first,
// then the record's other built-in fields, then the org's custom fields.
const GROUP_ORDER = ['Default Columns', 'More Fields', 'Custom Fields'];

// Display labels for the known section groups (the group VALUES above are
// data keys set by column definitions, so they stay English internally).
const GROUP_LABEL_KEYS = {
  'Default Columns': 'table.groupDefault',
  'More Fields': 'table.groupMore',
  'Custom Fields': 'table.groupCustom',
};

function groupOf(column) {
  return column?.group || 'Default Columns';
}

/**
 * Resolve the custom-field entity for the "Manage Custom Fields" deep-link.
 * Definition-driven columns carry their definition (with `entity_type`), which
 * is the most reliable signal; otherwise fall back to the storage key mapping.
 */
function resolveEntity(entityType, allColumns) {
  const fromColumns = (allColumns || []).find((column) => column?.definition?.entity_type)?.definition?.entity_type;
  return fromColumns || entityForStorageKey(entityType);
}

export default function TableColumnManager({
  isOpen,
  onClose,
  allColumns,
  visibleColumnKeys,
  onApply,
  entityType = '',
}) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const customFieldEntity = resolveEntity(entityType, allColumns);
  const [selected, setSelected] = useState(visibleColumnKeys);
  const [dragItem, setDragItem] = useState(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSelected(visibleColumnKeys);
      setQuery('');
    }
  }, [isOpen, visibleColumnKeys]);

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

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  // Sections: within each group the selected columns come first, in their
  // selected (drag) order, followed by the unselected ones. Search filters by
  // label and hides empty sections.
  const sections = useMemo(() => {
    const columns = (allColumns || []).filter((column) => column && column.key);
    const matches = (column) => !isSearching || String(column.label ?? column.key).toLowerCase().includes(normalizedQuery);

    const byGroup = new Map();
    for (const column of columns) {
      const group = groupOf(column);
      if (!byGroup.has(group)) byGroup.set(group, []);
      byGroup.get(group).push(column);
    }

    const order = [
      ...GROUP_ORDER.filter((group) => byGroup.has(group)),
      ...Array.from(byGroup.keys()).filter((group) => !GROUP_ORDER.includes(group)).sort(),
    ];

    return order
      .map((group) => {
        const groupColumns = byGroup.get(group) || [];
        const ordered = [
          ...selected.map((key) => groupColumns.find((column) => column.key === key)).filter(Boolean),
          ...groupColumns.filter((column) => !selected.includes(column.key)),
        ];
        return { group, columns: ordered.filter(matches), total: groupColumns.length };
      })
      .filter((section) => section.columns.length > 0);
  }, [allColumns, selected, isSearching, normalizedQuery]);

  if (!isOpen) {
    return null;
  }

  const toggleColumn = (key) => {
    setSelected((current) =>
      current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]
    );
  };

  const handleDragStart = (index) => setDragItem(index);

  const handleDragOver = (event, index) => {
    event.preventDefault();

    if (dragItem === null || dragItem === index) {
      return;
    }

    const nextItems = [...selected];
    const [draggedKey] = nextItems.splice(dragItem, 1);
    nextItems.splice(index, 0, draggedKey);
    setSelected(nextItems);
    setDragItem(index);
  };

  const showMultipleSections = sections.length > 1 || (sections[0] && sections[0].group !== 'Default Columns');

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />

        <div className="relative flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{LABELS.EDIT_COLUMNS}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('table.dragHint')}</p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 transition-colors hover:text-slate-600" aria-label={LABELS.CLOSE || 'Close'}>
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="space-y-2 border-b border-slate-100 px-6 py-3">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('table.searchColumns')}
              aria-label={t('table.searchColumns')}
              autoFocus
            />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelected((allColumns || []).map((column) => column.key))}
                className="text-sm font-medium text-primary-600 hover:text-primary-700"
              >
                {t('table.showAll')}
              </button>
              <span className="text-xs text-slate-400">
                {t('table.shownCount', { selected: selected.length, total: (allColumns || []).length })}
              </span>
              <button
                type="button"
                onClick={() => setSelected([])}
                className="text-sm font-medium text-slate-500 hover:text-slate-700"
              >
                {t('table.hideAll')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {sections.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">{LABELS.NO_RESULTS}</p>
            ) : (
              <div className="space-y-4">
                {sections.map((section) => (
                  <section key={section.group}>
                    {showMultipleSections ? (
                      <h3 className="mb-1 flex items-center justify-between px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <span>{t(GROUP_LABEL_KEYS[section.group] || section.group)}</span>
                        <span className="font-normal normal-case tracking-normal text-slate-400">
                          {isSearching ? t('table.shownCount', { selected: section.columns.length, total: section.total }) : section.total}
                        </span>
                      </h3>
                    ) : null}
                    <div className="space-y-1">
                      {section.columns.map((column) => {
                        const isVisible = selected.includes(column.key);
                        const selectedIndex = selected.indexOf(column.key);
                        // Reordering while a search filter hides neighbours would be
                        // confusing, so drag is only live on the unfiltered list.
                        const canDrag = isVisible && !isSearching;

                        return (
                          <div
                            key={column.key}
                            draggable={canDrag}
                            onDragStart={() => canDrag && handleDragStart(selectedIndex)}
                            onDragOver={(event) => canDrag && handleDragOver(event, selectedIndex)}
                            onDragEnd={() => setDragItem(null)}
                            className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                              isVisible ? `${canDrag ? 'cursor-grab' : ''} bg-white hover:bg-slate-50` : 'bg-slate-50/80 opacity-70'
                            } ${isVisible && dragItem === selectedIndex ? 'ring-2 ring-primary-300' : ''}`}
                          >
                            {canDrag ? (
                              <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                              </svg>
                            ) : (
                              <div className="w-4 shrink-0" />
                            )}

                            <div className="flex flex-1 cursor-pointer items-center gap-2" onClick={() => toggleColumn(column.key)}>
                              <Checkbox checked={isVisible} onChange={() => toggleColumn(column.key)} />
                              <span className="truncate text-sm text-slate-700" title={column.label}>{column.label}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
            {customFieldEntity ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/settings?tab=custom_fields&entity=${customFieldEntity}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-primary-600 transition-colors hover:border-primary-200 hover:bg-primary-50"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                </svg>
                {t('table.manageCustomFields')}
              </button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                {LABELS.CANCEL}
              </button>
              <button
                type="button"
                onClick={() => {
                  onApply(selected);
                  onClose();
                }}
                className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
              >
                {LABELS.SAVE_CHANGES}
              </button>
            </div>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
