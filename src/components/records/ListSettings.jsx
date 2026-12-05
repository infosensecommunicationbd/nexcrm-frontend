import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';
import Select from '../ui/Select';

function LayoutIcon({ type }) {
  if (type === 'board') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
      </svg>
    );
  }
  if (type === 'calendar') {
    return (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v4m8-4v4M5 11h14M5 7h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="4" width="18" height="4.5" rx="1.5" strokeLinejoin="round" />
      <rect x="3" y="10" width="18" height="4.5" rx="1.5" strokeLinejoin="round" />
      <rect x="3" y="16" width="18" height="4" rx="1.5" strokeLinejoin="round" />
    </svg>
  );
}

const LAYOUT_OPTIONS = [
  { id: 'list', label: 'List', labelKey: 'settings.list' },
  { id: 'board', label: 'Board', labelKey: 'settings.board' },
  { id: 'calendar', label: 'Calendar', labelKey: 'settings.calendar' },
];

const GROUPING_OPTIONS = [
  { value: 'none', label: 'None', labelKey: 'settings.none' },
  { value: 'status', label: 'Status', labelKey: 'settings.status' },
  { value: 'priority', label: 'Priority', labelKey: 'settings.priority' },
  { value: 'assignee', label: 'Assignee', labelKey: 'settings.assignee' },
];

const SORTING_OPTIONS = [
  { value: 'smart', label: 'Smart', labelKey: 'settings.smart' },
  { value: 'due_date', label: 'Due Date', labelKey: 'settings.dueDate' },
  { value: 'created_date', label: 'Created Date', labelKey: 'settings.createdDate' },
  { value: 'priority', label: 'Priority', labelKey: 'settings.priority' },
];

const PRIORITY_OPTIONS = [
  { value: '', label: 'All', labelKey: 'settings.all' },
  { value: 'low', label: 'Low', labelKey: 'settings.low' },
  { value: 'medium', label: 'Medium', labelKey: 'settings.medium' },
  { value: 'high', label: 'High', labelKey: 'settings.high' },
  { value: 'urgent', label: 'Urgent', labelKey: 'settings.urgent' },
];

const ASSIGNEE_OPTIONS_BASE = [
  { value: 'me_unassigned', label: 'Me and unassigned', labelKey: 'settings.meAndUnassigned' },
  { value: 'all', label: 'All', labelKey: 'settings.all' },
];

const DUE_DATE_OPTIONS = [
  { value: '', label: 'Any', labelKey: 'settings.any' },
  { value: 'overdue', label: 'Overdue', labelKey: 'settings.overdue' },
  { value: 'today', label: 'Today', labelKey: 'settings.today' },
  { value: 'next_7_days', label: 'Next 7 days', labelKey: 'settings.next7Days' },
  { value: 'no_date', label: 'No date', labelKey: 'settings.noDate' },
];

const DEFAULTS = {
  grouping: 'none',
  sorting: 'smart',
  assigneeFilter: 'all',
  priorityFilter: '',
  dueDateFilter: '',
};

export default function ListSettings({
  isOpen,
  onClose,
  viewType = 'list',
  onLayoutChange,
  grouping = 'none',
  onGroupingChange,
  sorting = 'smart',
  onSortingChange,
  assigneeFilter = 'me_unassigned',
  onAssigneeFilterChange,
  priorityFilter = '',
  onPriorityFilterChange,
  dueDateFilter = '',
  onDueDateFilterChange,
  assigneeOptions = [],
}) {
  const { t } = useTranslation('records');
  const withLabels = (opts) => opts.map((o) => (o.labelKey ? { ...o, label: t(o.labelKey) } : o));
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const fullAssigneeOptions = [
    ...withLabels(ASSIGNEE_OPTIONS_BASE),
    ...assigneeOptions,
  ];

  const isDirty =
    grouping !== DEFAULTS.grouping ||
    sorting !== DEFAULTS.sorting ||
    assigneeFilter !== DEFAULTS.assigneeFilter ||
    priorityFilter !== DEFAULTS.priorityFilter ||
    dueDateFilter !== DEFAULTS.dueDateFilter;

  const resetAll = () => {
    onGroupingChange?.(DEFAULTS.grouping);
    onSortingChange?.(DEFAULTS.sorting);
    onAssigneeFilterChange?.(DEFAULTS.assigneeFilter);
    onPriorityFilterChange?.(DEFAULTS.priorityFilter);
    onDueDateFilterChange?.(DEFAULTS.dueDateFilter);
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex max-h-[100dvh] w-full max-w-[26rem] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              {t('settings.layout')}
              {isDirty ? <span className="h-1.5 w-1.5 rounded-full bg-orange-500" /> : null}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('settings.closeDisplay')}
              className="-me-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 sm:-me-1"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            {/* Layout switcher */}
            <div className="grid grid-cols-3 gap-2">
              {LAYOUT_OPTIONS.map((option) => {
                const active = option.id === viewType;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onLayoutChange?.(option.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border px-3 py-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary-600 bg-primary-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <LayoutIcon type={option.id} />
                    <span>{option.labelKey ? t(option.labelKey) : option.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sort section */}
            <div className="mt-6">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('settings.sort')}</h3>
              <div className="space-y-3">
                <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <label className="text-sm text-slate-600">{t('settings.grouping')}</label>
                  <div className="w-full sm:w-44">
                    <Select
                      options={withLabels(GROUPING_OPTIONS)}
                      value={grouping}
                      onChange={(event) => onGroupingChange?.(event.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <label className="text-sm text-slate-600">{t('settings.sorting')}</label>
                  <div className="w-full sm:w-44">
                    <Select
                      options={withLabels(SORTING_OPTIONS)}
                      value={sorting}
                      onChange={(event) => onSortingChange?.(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Filter section */}
            <div className="mt-6">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('settings.filter')}</h3>
              <div className="space-y-3">
                <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <label className="text-sm text-slate-600">{t('settings.assignee')}</label>
                  <div className="w-full sm:w-44">
                    <Select
                      options={fullAssigneeOptions}
                      value={assigneeFilter}
                      onChange={(event) => onAssigneeFilterChange?.(event.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <label className="text-sm text-slate-600">{t('settings.priority')}</label>
                  <div className="w-full sm:w-44">
                    <Select
                      options={withLabels(PRIORITY_OPTIONS)}
                      value={priorityFilter}
                      onChange={(event) => onPriorityFilterChange?.(event.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <label className="text-sm text-slate-600">{t('settings.dueDate')}</label>
                  <div className="w-full sm:w-44">
                    <Select
                      options={withLabels(DUE_DATE_OPTIONS)}
                      value={dueDateFilter}
                      onChange={(event) => onDueDateFilterChange?.(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-end sm:px-6">
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-red-600 hover:text-red-700 sm:h-auto sm:px-0"
            >
              {t('settings.resetAll')}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
