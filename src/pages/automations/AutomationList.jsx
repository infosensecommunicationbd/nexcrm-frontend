import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Badge, RecordsView } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { duplicated } from '../../constants/messages';
import { LABELS } from '../../constants/labels';
import { formatDate, formatDateTime } from '../../utils/formatters';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import automationService from '../../services/automationService';
import {
  CATEGORIES, STATUSES, SCOPES, STATUS_COLORS, CATEGORY_COLORS, ACTION_TYPES, formatLabel, categoryLabel, scopeLabel,
} from './automationConstants';
import { getErrorMessage } from '../../utils/apiError';



const AutomationList = () => {
  const { t } = useTranslation('automations');
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [automations, setAutomations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ category: '', status: '', scope: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [saving, setSaving] = useState(false);
  // Org-wide status breakdown from the API (not page-derived) so the metric cards are accurate.
  const [summary, setSummary] = useState({ total: 0, active: 0, draft: 0, paused: 0 });

  const fetchAutomations = useCallback(async (page = 1, perPage = pagination.per_page) => {
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (search) params.search = search;
      if (filterValues.category) params.category = filterValues.category;
      if (filterValues.status) params.status = filterValues.status;
      if (filterValues.scope) params.scope = filterValues.scope;
      const response = await automationService.getAll(params);
      setAutomations(response.data?.items || []);
      if (response.data?.pagination) setPagination(response.data.pagination);
      if (response.data?.summary) setSummary(response.data.summary);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'automations' }));
    } finally {
      setLoading(false);
    }
  }, [search, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Fetch directly — the search box is already debounced upstream (SearchBar ~250ms) and
  // filters/sort are discrete selections, so the extra timer here only stacked latency.
  useEffect(() => {
    fetchAutomations(1);
  }, [fetchAutomations]);

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => fetchAutomations(pagination.current_page),
    remove: (id) => automationService.delete(id),
    entityLabel: 'automations',
    confirm,
    toast,
  });
  const categoryFilterOptions = [
    { value: '', label: t('list.allCategories') },
    ...CATEGORIES,
  ];

  const statusFilterOptions = [
    { value: '', label: t('list.allStatuses') },
    ...STATUSES,
  ];

  const bulkActions = [{ label: LABELS.DELETE, variant: 'danger', onClick: bulk.handleBulkDelete }];

  const handleDelete = async (automation) => {
    if (saving || !automation) return;
    const ok = await confirm({
      title: LABELS.DELETE_AUTOMATION,
      message: t('statusChange.deleteMessage', { name: automation.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await automationService.delete(automation.id);
      toast.success(t('statusChange.deleted'));
      fetchAutomations(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the automation' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (automation) => {
    try {
      await automationService.duplicate(automation.id);
      toast.success(duplicated('Automation'));
      fetchAutomations(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' }));
    }
  };

  // One confirm for every status-change entry point (row kebab, board drag, inline cell edit).
  // Resolves true/false; callers early-return on cancel before any optimistic update.
  const confirmStatusChange = (automation, nextStatus) => {
    if (nextStatus === 'active') {
      return confirm({
        title: t('statusChange.activateTitle'),
        message: t('statusChange.activateMessage', { name: automation.name }),
        confirmLabel: t('statusChange.activateLabel'),
        variant: 'info',
      });
    }
    if (nextStatus === 'paused') {
      return confirm({
        title: t('statusChange.pauseTitle'),
        message: t('statusChange.pauseMessage', { name: automation.name }),
        confirmLabel: t('statusChange.pauseLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (nextStatus === 'inactive') {
      return confirm({
        title: t('statusChange.deactivateTitle'),
        message: t('statusChange.deactivateMessage', { name: automation.name }),
        confirmLabel: t('statusChange.deactivateLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (nextStatus === 'draft') {
      return confirm({
        title: t('statusChange.draftTitle'),
        message: t('statusChange.draftMessage', { name: automation.name }),
        confirmLabel: t('statusChange.draftLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    return Promise.resolve(true);
  };

  const handleActivate = async (automation) => {
    const ok = await confirmStatusChange(automation, 'active');
    if (!ok) return;
    try {
      await automationService.activate(automation.id);
      toast.success(t('statusChange.activated'));
      fetchAutomations(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the automation' }));
    }
  };

  const handlePause = async (automation) => {
    const ok = await confirmStatusChange(automation, 'paused');
    if (!ok) return;
    try {
      await automationService.pause(automation.id);
      toast.success(t('statusChange.paused'));
      fetchAutomations(pagination.current_page);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the automation' }));
    }
  };

  // Route status changes through activate/pause/deactivate so empty graphs can't
  // become "Active" via board drag or inline edit (those endpoints validate the graph).
  const applyStatusChange = async (automation, nextStatus) => {
    if (nextStatus === 'active') await automationService.activate(automation.id);
    else if (nextStatus === 'paused') await automationService.pause(automation.id);
    else if (nextStatus === 'inactive') await automationService.deactivate(automation.id);
    else await automationService.update(automation.id, { status: nextStatus });
    // Keep the metric cards truthful after an optimistic board-drag / inline status edit
    // (these paths don't refetch, so move the count between status buckets locally).
    const prev = automation.status;
    if (prev !== nextStatus) {
      setSummary((s) => ({
        ...s,
        ...(prev in s ? { [prev]: Math.max(0, (s[prev] || 0) - 1) } : {}),
        ...(nextStatus in s ? { [nextStatus]: (s[nextStatus] || 0) + 1 } : {}),
      }));
    }
  };

  const handleMoveAutomation = async (automation, nextStatus, previousStatus = automation.status) => {
    // Resolve (not throw) on cancel: BoardView then drops its optimistic override and the
    // card snaps back to the unchanged data — no moveError banner, no toast.
    const ok = await confirmStatusChange(automation, nextStatus);
    if (!ok) return;
    setAutomations((current) =>
      current.map((item) => (item.id === automation.id ? { ...item, status: nextStatus } : item))
    );
    try {
      await applyStatusChange(automation, nextStatus);
    } catch (err) {
      setAutomations((current) =>
        current.map((item) => (item.id === automation.id ? { ...item, status: previousStatus } : item))
      );
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the automation' }));
      throw err;
    }
  };

  const handleCellSave = async (row, key, value) => {
    if (key === 'status') {
      // Resolve (not throw) on cancel: the cell editor closes cleanly and the cell keeps
      // its unchanged value — no inline error, no toast.
      const ok = await confirmStatusChange(row, value);
      if (!ok) return;
    }
    const v = value;
    const prev = { [key]: row[key] };
    setAutomations((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try {
      if (key === 'status') await applyStatusChange(row, v);
      else await automationService.update(row.id, { [key]: v });
    } catch (err) {
      setAutomations((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r)));
      throw err;
    }
  };

  const columns = [
    { key: 'name', label: LABELS.NAME, editable: true, editType: 'text' },
    {
      key: 'category',
      label: t('list.category'),
      editable: true,
      editType: 'select',
      editOptions: CATEGORIES,
      render: (value) => value ? <Badge color={CATEGORY_COLORS[value] || 'gray'}>{categoryLabel(value)}</Badge> : '—',
    },
    {
      key: 'trigger_event',
      label: t('list.whenTrigger'),
      render: (value) => value
        ? <span className="inline-block rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700" title={t('list.triggerTitle')}>{formatLabel(value)}</span>
        : <span className="text-slate-400">{t('list.notSet')}</span>,
    },
    {
      key: 'actions_summary',
      label: t('list.thenActions'),
      sortable: false,
      render: (_, row) => {
        const types = row.actions?.length ? row.actions.map((a) => a.type) : (row.action_type ? [row.action_type] : []);
        if (!types.length) return <span className="text-slate-400">{t('list.noActionsYet')}</span>;
        const labels = types.map((tp) => ACTION_TYPES.find((a) => a.value === tp)?.label || formatLabel(tp));
        const full = labels.join(' · ');
        const shown = labels.slice(0, 3);
        return (
          <div className="flex flex-wrap items-center gap-1" title={full}>
            {shown.map((label, i) => (
              <span key={i} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                {label}
              </span>
            ))}
            {labels.length > 3 ? <span title={full} className="text-[11px] text-slate-400">{t('list.more', { count: labels.length - 3 })}</span> : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: LABELS.STATUS,
      editable: true,
      editType: 'select',
      editOptions: STATUSES,
      render: (value) => <Badge color={STATUS_COLORS[value] || 'gray'}>{formatLabel(value)}</Badge>,
    },
    {
      key: 'scope',
      label: t('list.module'),
      render: (value) => value ? <span className="text-slate-600">{scopeLabel(value)}</span> : <span className="text-slate-400">—</span>,
    },
    {
      key: 'creator',
      label: LABELS.CREATED_BY,
      sortable: false,
      render: (_, row) => row.creator?.name || <span className="text-slate-400">—</span>,
    },
    {
      key: 'last_run_at',
      label: t('list.lastRan'),
      render: (value) => value
        ? <span className="text-slate-600">{formatDateTime(value)}</span>
        : <span className="text-slate-400">{t('list.never')}</span>,
    },
    {
      key: 'created_at',
      label: LABELS.CREATED_AT,
      render: (value) => formatDate(value),
      hidden: true,
    },
  ];

  const actions = [
    { label: LABELS.VIEW_DETAILS, onClick: (row) => navigate(`/automation/${row.id}`) },
    // Single editor: the visual builder. (It opens any automation — legacy ones are
    // converted to the workflow format on first save.)
    { label: LABELS.EDIT, onClick: (row) => navigate(`/automation/${row.id}/builder`) },
    { label: LABELS.DUPLICATE, onClick: (row) => handleDuplicate(row) },
    {
      label: t('statusChange.activateLabel'),
      onClick: (row) => handleActivate(row),
      hidden: (row) => row.status === 'active',
    },
    {
      label: t('statusChange.pauseLabel'),
      onClick: (row) => handlePause(row),
      hidden: (row) => row.status !== 'active',
    },
    {
      label: LABELS.DELETE,
      variant: 'danger',
      onClick: (row) => handleDelete(row),
    },
  ];

  const scopeFilterOptions = [
    { value: '', label: t('list.allModules') },
    ...SCOPES,
  ];

  const filters = [
    { key: 'category', label: t('list.category'), options: categoryFilterOptions },
    { key: 'status', label: LABELS.STATUS, options: statusFilterOptions },
    { key: 'scope', label: t('list.module'), options: scopeFilterOptions },
  ];

  const metrics = [
    { label: t('list.allAutomations'), value: summary.total ?? pagination.total },
    { label: t('list.activeLive'), value: summary.active ?? 0 },
    { label: t('list.drafts'), value: summary.draft ?? 0 },
    { label: t('list.pausedMetric'), value: summary.paused ?? 0 },
  ];

  const boardConfig = {
    stages: STATUSES.map((s) => ({ value: s.value, label: s.label })),
    stageKey: 'status',
    cardTitle: 'name',
    cardSubtitle: (a) => formatLabel(a.trigger_event),
    badgeColors: STATUS_COLORS,
  };

  const reportConfig = {
    stages: STATUSES.map((s) => ({ value: s.value, label: s.label })),
    stageKey: 'status',
    stageColors: STATUS_COLORS,
  };

  const calendarConfig = {
    dateKey: 'created_at',
    titleKey: 'name',
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {/* Quick orientation — templates first */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <p className="max-w-2xl text-xs text-slate-500">
          <span className="font-semibold text-slate-700">{t('list.introTitle')}</span>
          {' '}{t('list.introBody')}
          <span className="font-medium text-primary-700">{t('list.introTemplate')}</span>
          {' '}{t('list.introBody2')} <span className="font-medium text-emerald-700">{t('list.introActive')}</span> {t('list.introBody3')}
        </p>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => navigate('/automation/templates')}
            className="inline-flex h-7 items-center rounded-lg border border-primary-200 bg-primary-50 px-2.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100"
          >
            {t('list.browseTemplates')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/automation/new')}
            className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            {t('list.blankWorkflow')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/automation/logs')}
            className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            {t('list.runHistory')}
          </button>
        </div>
      </div>

      <RecordsView
        columns={columns}
        data={automations}
        loading={loading}
        error={error}
        onRetry={() => fetchAutomations(pagination.current_page)}
        emptyMessage={t('list.emptyMessage')}
        moduleLabel={LABELS.AUTOMATIONS}
        primaryAction={{ label: t('list.browseTemplates'), onClick: () => navigate('/automation/templates') }}
        importConfig={{
          target: 'automation',
          label: t('list.importLabel'),
          onImported: () => fetchAutomations(pagination.current_page, pagination.per_page),
        }}
        menuActions={[
          { label: t('list.blankWorkflow'), onClick: () => navigate('/automation/new') },
          { label: t('list.viewRunHistory'), onClick: () => navigate('/automation/logs') },
        ]}
        pagination={pagination}
        onPageChange={(page) => fetchAutomations(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('list.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/automation/${row.id}`)}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        reportConfig={reportConfig}
        calendarConfig={calendarConfig}
        onMoveCard={handleMoveAutomation}
        storageKey="automations"
        availableFields={[
          { key: 'name', label: LABELS.NAME },
          { key: 'category', label: t('list.category') },
          { key: 'trigger_event', label: LABELS.TRIGGER_EVENT },
          { key: 'actions_summary', label: t('list.actionsLabel') },
          { key: 'status', label: LABELS.STATUS },
          { key: 'scope', label: t('list.module') },
          { key: 'creator', label: LABELS.CREATED_BY },
          { key: 'last_run_at', label: t('list.lastRun') },
          { key: 'created_at', label: LABELS.CREATED_AT },
        ]}
      />

      <ConfirmDialogEl />
    </div>
  );
};

export default AutomationList;
