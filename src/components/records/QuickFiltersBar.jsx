import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import FloatingPopover from '../ui/FloatingPopover';
import Checkbox from '../ui/Checkbox';
import QuickFilterDropdown from './QuickFilterDropdown';
import DurationFilterDropdown from './DurationFilterDropdown';
import Tooltip from '../ui/Tooltip';

function FilterIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}

function getStorageKey(storageKey) {
  return storageKey ? `nexcrm_quick_filters_${storageKey}` : null;
}

function getFilterTooltip(filter) {
  const key = filter.key || '';
  const label = filter.label || i18n.t('records:quickFilters.filter');
  // Contacts-style navy tooltips (title + description) for filters on every list.
  // Titles reuse the generic "Filter by {{label}}" pattern with a translated
  // field noun; descriptions are per-field keys in the records namespace.
  const nounKeyByKey = {
    email: 'email', full_name: 'name', name: 'name', phone: 'phone',
    company_id: 'company', company: 'company', owner: 'owner', owner_id: 'owner',
    assigned_to: 'assignee', status: 'status', type: 'type', stage: 'stage',
    priority: 'priority', pipeline: 'pipeline', source: 'source',
    industry: 'industry', category: 'category', year: 'year',
  };
  const descKeyByKey = {
    email: 'emailDesc', full_name: 'nameSearchDesc', name: 'nameMatchDesc',
    phone: 'phoneDesc', company_id: 'companyDesc', company: 'companyDesc',
    owner: 'ownerDesc', owner_id: 'ownerDesc', assigned_to: 'assigneeDesc',
    status: 'statusDesc', type: 'typeDesc', stage: 'stageDesc',
    priority: 'priorityDesc', pipeline: 'pipelineDesc', source: 'sourceDesc',
    industry: 'industryDesc', category: 'categoryDesc', year: 'yearDesc',
  };
  const nounKey = nounKeyByKey[key];
  if (nounKey) {
    return {
      title: i18n.t('records:quickFilters.filterBy', { label: i18n.t(`records:quickFilters.nouns.${nounKey}`) }),
      description: i18n.t(`records:quickFilters.${descKeyByKey[key]}`),
    };
  }
  return {
    title: i18n.t('records:quickFilters.filterBy', { label }),
    description: i18n.t('records:quickFilters.filterByValueDesc', { label: String(label).toLowerCase() }),
  };
}

export default function QuickFiltersBar({
  filters = [],
  values = {},
  onChange,
  onEditQuickFilters,
  storageKey = '',
  trailingContent = null,
}) {
  const { t } = useTranslation('records');
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef(null);

  // Load visible filter keys from localStorage, default to all filters visible
  const [visibleKeys, setVisibleKeys] = useState(() => {
    const key = getStorageKey(storageKey);
    if (key) {
      try {
        const stored = localStorage.getItem(key);
        if (stored) return JSON.parse(stored);
      } catch {
        // ignore
      }
    }
    return null; // null means "show all"
  });

  // Persist visible keys to localStorage
  useEffect(() => {
    const key = getStorageKey(storageKey);
    if (!key) return;
    if (visibleKeys === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(visibleKeys));
    }
  }, [visibleKeys, storageKey]);

  const visibleFilters = useMemo(() => {
    if (visibleKeys === null) return filters;
    return filters.filter((f) => visibleKeys.includes(f.key));
  }, [filters, visibleKeys]);

  const hiddenFiltersCount = useMemo(() => {
    if (visibleKeys === null) return 0;
    return filters.length - visibleFilters.length;
  }, [filters.length, visibleFilters.length, visibleKeys]);

  const allKeys = useMemo(() => filters.map((f) => f.key), [filters]);

  const isFilterVisible = useCallback(
    (key) => visibleKeys === null || visibleKeys.includes(key),
    [visibleKeys]
  );

  const toggleFilter = useCallback(
    (key) => {
      setVisibleKeys((prev) => {
        const current = prev === null ? [...allKeys] : [...prev];
        if (current.includes(key)) {
          return current.filter((k) => k !== key);
        }
        return [...current, key];
      });
    },
    [allKeys]
  );

  const showAll = useCallback(() => {
    setVisibleKeys(null);
  }, []);

  if (filters.length === 0 && !trailingContent) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-2.5 py-1">
      {visibleFilters.map((filter) => {
        if (filter.type === 'duration') {
          return (
            <DurationFilterDropdown
              key={filter.key}
              label={filter.label}
              value={values[filter.key] || ''}
              onChange={(nextValue) => onChange?.({ ...values, [filter.key]: nextValue })}
            />
          );
        }
        return (
          <QuickFilterDropdown
            key={filter.key}
            label={filter.label}
            options={filter.options || []}
            value={values[filter.key] || (filter.multi ? [] : '')}
            onChange={(nextValue) => onChange?.({ ...values, [filter.key]: nextValue })}
            multi={filter.multi}
            searchPlaceholder={t('toolbar.searchLabel', { label: String(filter.label || '').toLowerCase() })}
            tooltip={getFilterTooltip(filter)}
          />
        );
      })}

      <div className="shrink-0">
        <Tooltip title={t('quickFilters.moreFilters')} description={t('quickFilters.moreFiltersDesc')} disabled={moreOpen}>
          <button
            ref={moreButtonRef}
            type="button"
            onClick={() => setMoreOpen((c) => !c)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-primary-600 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
          >
            <PlusIcon />
            {t('common:actions.more')}
            {hiddenFiltersCount > 0 ? (
              <span className="ms-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white">
                {hiddenFiltersCount}
              </span>
            ) : null}
          </button>
        </Tooltip>

        <FloatingPopover
          open={moreOpen}
          anchorRef={moreButtonRef}
          onClose={() => setMoreOpen(false)}
          className="w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          group="records-toolbar"
        >
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">{t('quickFilters.addFilters')}</p>
              <button
                type="button"
                onClick={showAll}
                className="text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                {t('quickFilters.showAll')}
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2">
              {filters.map((filter) => (
                <label
                  key={filter.key}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Checkbox
                    checked={isFilterVisible(filter.key)}
                    onChange={() => toggleFilter(filter.key)}
                  />
                  <span>{filter.label}</span>
                </label>
              ))}
            </div>
          </div>
        </FloatingPopover>
      </div>

      <span className="hidden h-5 w-px bg-slate-200 lg:inline-flex" aria-hidden="true" />

      <Tooltip title={t('common:actions.advancedFilters')} description={t('quickFilters.advancedFiltersDesc')}>
        <button
          type="button"
          onClick={() => onEditQuickFilters?.()}
          className="inline-flex items-center gap-1 rounded-full border border-transparent px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        >
          <FilterIcon />
          {t('common:actions.advancedFilters')}
        </button>
      </Tooltip>

      {trailingContent ? (
        <div className="ms-auto flex items-center gap-2">{trailingContent}</div>
      ) : null}
    </div>
  );
}
