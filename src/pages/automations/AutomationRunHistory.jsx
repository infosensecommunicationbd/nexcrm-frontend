/**
 * AutomationRunHistory — real-time log feed across all automations.
 *
 * Reads from GET /api/automation-logs, which returns AutomationLog rows written by
 * the backend AutomationEngine whenever a trigger fires (or a test run is invoked).
 */
import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Badge, BackButton } from '../../components';
import { formatDateTime } from '../../utils/formatters';
import automationService from '../../services/automationService';
import {
  formatLabel, LOG_STATUS_COLORS, LOG_STATUS_ICON_CLASS, LOG_STATUS_ICON_PATH,
} from './automationConstants';
import { getErrorMessage } from '../../utils/apiError';


export default function AutomationRunHistory() {
  const { t } = useTranslation('automations');
  const STATUS_FILTER = [
    { value: '', label: t('runHistory.allOutcomes') },
    { value: 'success', label: t('runHistory.succeeded') },
    { value: 'failed', label: t('runHistory.failed') },
    { value: 'skipped', label: t('runHistory.skipped') },
  ];
  const STATUS_PLAIN = {
    success: t('runHistory.succeeded'),
    failed: t('runHistory.failed'),
    skipped: t('runHistory.skippedShort'),
  };
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterValues, setFilterValues] = useState({ status: '', automation_id: '' });
  const [page, setPage] = useState(1);
  const [selectedRows, setSelectedRows] = useState([]);

  const filterStatus = filterValues.status || '';
  const filterAutomation = filterValues.automation_id || '';

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = { per_page: pagination.per_page, page };
      if (filterStatus) params.status = filterStatus;
      if (filterAutomation) params.automation_id = filterAutomation;

      const logsRes = await automationService.getAllLogs(params);

      setLogs(logsRes.data?.items || []);
      setPagination(logsRes.data?.pagination || { current_page: 1, last_page: 1, per_page: 25, total: 0 });
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'run history' }));
    } finally {
      setLoading(false);
    }
  }, [page, filterStatus, filterAutomation, pagination.per_page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Automations list is only needed for the filter dropdown + name fallback; it
  // doesn't change across pages/filters, so load it once on mount.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await automationService.getAll({ per_page: 100 });
        if (active) setAutomations(res.data?.items || []);
      } catch (e) {
        console.error('Failed to load automations list', e);
      }
    })();
    return () => { active = false; };
  }, []);

  const automationName = (log) => {
    if (log.automation?.name) return log.automation.name;
    const match = automations.find((a) => a.id === log.automation_id);
    return match?.name || t('runHistory.automationFallback', { id: log.automation_id });
  };

  const pageStats = {
    total: logs.length,
    success: logs.filter((l) => l.status === 'success').length,
    failed: logs.filter((l) => l.status === 'failed').length,
    skipped: logs.filter((l) => l.status === 'skipped').length,
  };

  const automationFilterOptions = [
    { value: '', label: t('runHistory.allAutomations') },
    ...automations.map((a) => ({ value: String(a.id), label: a.name })),
  ];

  const columns = [
    {
      key: 'automation',
      label: t('runHistory.workflow'),
      sortable: false,
      render: (_, log) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900">{automationName(log)}</div>
          {log.error_message && (
            <div className="mt-0.5 line-clamp-1 text-xs text-red-500" title={log.error_message}>
              {log.error_message}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'trigger_event',
      label: t('runHistory.whatTriggered'),
      sortable: false,
      render: (v) => (
        <span className="inline-block rounded-md bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
          {formatLabel(v)}
        </span>
      ),
    },
    {
      key: 'affected_record_type',
      label: t('runHistory.record'),
      sortable: false,
      render: (_, log) => (log.affected_record_type
        ? (
          <span className="text-xs text-slate-600">
            {formatLabel(log.affected_record_type)}
            {log.affected_record_id ? ` #${log.affected_record_id}` : ''}
          </span>
        )
        : <span className="text-slate-400">—</span>),
    },
    {
      key: 'status',
      label: t('runHistory.outcome'),
      render: (v) => (
        <div className="flex items-center gap-1.5">
          <svg className={`h-4 w-4 ${LOG_STATUS_ICON_CLASS[v] || 'text-gray-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d={LOG_STATUS_ICON_PATH[v] || LOG_STATUS_ICON_PATH.skipped} />
          </svg>
          <Badge color={LOG_STATUS_COLORS[v] || 'gray'}>{STATUS_PLAIN[v] || formatLabel(v)}</Badge>
        </div>
      ),
    },
    {
      key: 'duration_ms',
      label: t('runHistory.took'),
      render: (v) => (typeof v === 'number'
        ? <span className="font-mono text-xs text-slate-600">{v < 1000 ? t('runHistory.msValue', { value: v }) : t('runHistory.sValue', { value: (v / 1000).toFixed(1) })}</span>
        : '—'),
    },
    { key: 'created_at', label: t('runHistory.when'), render: (v) => (v ? formatDateTime(v) : '—') },
  ];

  const actions = [
    { label: t('runHistory.openWorkflow'), onClick: (log) => navigate(`/automation/${log.automation_id}`) },
  ];

  const filters = [
    { key: 'status', label: t('runHistory.outcome'), options: STATUS_FILTER },
    { key: 'automation_id', label: t('runHistory.workflow'), options: automationFilterOptions },
  ];

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const metrics = [
    { label: t('runHistory.allTimeRuns'), value: pagination.total },
    { label: t('runHistory.succeededPage'), value: pageStats.success },
    { label: t('runHistory.failedPage'), value: pageStats.failed },
    {
      label: t('runHistory.thisWeekPage'),
      value: (logs || []).filter((l) => l.created_at && new Date(l.created_at).getTime() >= weekAgo).length,
    },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <BackButton onClick={() => navigate('/automation')} label={t('runHistory.automationsLabel')} className="-ms-0.5 mt-0.5" />
        <p className="min-w-0 flex-1 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">{t('runHistory.title')}</span>
          {' '}{t('runHistory.intro')}
        </p>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard label={t('runHistory.onThisPage')} value={pageStats.total} tone="slate" />
        <StatCard label={t('runHistory.succeeded')} value={pageStats.success} tone="green" />
        <StatCard label={t('runHistory.failed')} value={pageStats.failed} tone="red" />
        <StatCard label={t('runHistory.skippedShort')} value={pageStats.skipped} tone="amber" />
      </div>

      <RecordsView
        moduleLabel={t('runHistory.moduleLabel')}
        storageKey="automation-logs"
        menuActions={[
          { label: t('runHistory.refresh'), onClick: fetchData },
          { label: t('runHistory.browseTemplates'), onClick: () => navigate('/automation/templates') },
        ]}
        columns={columns}
        data={logs}
        metrics={metrics}
        loading={loading}
        error={error}
        onRetry={fetchData}
        emptyMessage={t('runHistory.emptyMessage')}
        pagination={pagination}
        onPageChange={(p) => setPage(p)}
        onPerPageChange={(perPage) => { setPagination((c) => ({ ...c, per_page: perPage })); setPage(1); }}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={(vals) => { setFilterValues(vals); setPage(1); }}
        actions={actions}
        onRowClick={(log) => navigate(`/automation/${log.automation_id}`)}
        allowedViewTypes={['table']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
      />
    </div>
  );
}

function StatCard({ label, value, tone }) {
  const tones = {
    slate: 'text-slate-800',
    green: 'text-emerald-700',
    red: 'text-rose-700',
    amber: 'text-amber-700',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`mt-0.5 text-xl font-bold tabular-nums ${tones[tone] || tones.slate}`}>{value}</div>
    </div>
  );
}
