import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Badge, Table, LoadingState, EmptyState, ErrorState, RecordDetailShell, InlineField } from '../../components';
import ErrorBoundary from '../../components/ErrorBoundary';
import ConfirmDialog, { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { LABELS } from '../../constants/labels';
import { formatDate, formatDateTime } from '../../utils/formatters';
import automationService from '../../services/automationService';
import SummarizeButton from '../../components/ai/SummarizeButton';
import {
  STATUS_COLORS, CATEGORY_COLORS, formatLabel, categoryLabel, isScheduledTrigger,
  STATUSES, CATEGORIES,
  LOG_STATUS_COLORS, LOG_STATUS_ICON_CLASS, LOG_STATUS_ICON_PATH,
} from './automationConstants';

import { summarizeWorkflow } from './builder/workflowSummary';
import { getErrorMessage } from '../../utils/apiError';
import lazyWithRetry from '../../utils/lazyWithRetry';

// Auto-recovers (one reload) if a stale deploy makes this code-split chunk 404, instead
// of surfacing the "Couldn't render the workflow diagram." error boundary.
const ReadOnlyWorkflowGraph = lazyWithRetry(() => import('./builder/ReadOnlyWorkflowGraph'), 'ReadOnlyWorkflowGraph');

// Config keys already rendered explicitly in the action preview; remaining keys
// are surfaced generically so every builder field round-trips visibly.
const KNOWN_ACTION_CONFIG_KEYS = [
  'to', 'subject', 'body', 'message', 'title', 'role', 'method', 'status', 'field', 'value',
  'email_address', 'priority', 'delay_minutes', 'delay_amount', 'delay_unit',
  // foreign-key ids would render as raw numbers (no names loaded on this view) — suppress them.
  'assigned_to', 'user_id', 'project_id',
];


// Email bodies can now be rich HTML (templates / signatures) — strip tags for the compact preview.
const stripHtml = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();

const Info = ({ text }) => (
  <span title={text} className="ms-1 inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border border-slate-300 text-[9px] font-bold text-slate-400">i</span>
);

// Static dot classes (Tailwind purges interpolated class names, so map them explicitly).
const STATUS_DOT = { draft: 'bg-gray-400', active: 'bg-green-400', inactive: 'bg-gray-400', paused: 'bg-yellow-400' };

// Clickable status pill with a dropdown — replaces the separate Activate/Pause buttons.
// The menu renders in a portal with fixed positioning so it is never clipped/covered by the
// sticky tab bar or the header's stacking context (all four statuses stay reachable).
function StatusMenu({ status, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: r.left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);

  return (
    <>
      <button ref={btnRef} type="button" disabled={disabled} onClick={() => (open ? setOpen(false) : openMenu())} className="inline-flex items-center gap-1 rounded-full focus:outline-none disabled:opacity-60">
        <Badge color={STATUS_COLORS[status] || 'gray'}>{formatLabel(status)}</Badge>
        <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div style={{ position: 'fixed', top: pos.top, left: pos.left }} className="z-[61] w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
            {STATUSES.map((s) => (
              <button key={s.value} type="button" onClick={() => { setOpen(false); if (s.value !== status) onChange(s.value); }} className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-sm hover:bg-slate-50 ${s.value === status ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                <span className={`h-2 w-2 rounded-full ${STATUS_DOT[s.value] || 'bg-gray-400'}`} />
                {s.label}
              </button>
            ))}
          </div>
        </>,
        document.body
      )}
    </>
  );
}

// Small visible toggle switch (clear interactive affordance for Run Once / Re-enrollment).
function Toggle({ on, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  );
}

export default function AutomationDetails() {
  const { t } = useTranslation('automations');
  const TEST_RUN_NOTICES = {
    success: { tone: 'success', text: t('details.testNoticeSuccess') },
    skipped: { tone: 'info', text: t('details.testNoticeSkipped') },
    failed: { tone: 'error', text: t('details.testNoticeFailed') },
  };
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [automation, setAutomation] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [highlightRunId, setHighlightRunId] = useState(null);
  const [hintSeen, setHintSeen] = useState(false);
  // Stable identity so the canvas's onSelect useCallback stays memoized (avoids node re-churn).
  const handleSelectNode = useCallback(() => setHintSeen(true), []);

  const fetchAutomation = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await automationService.getById(id);
      setAutomation(response.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the automation' }));
    } finally {
      setLoading(false);
    }
  }, [id]);

  const [logsError, setLogsError] = useState(null);
  const fetchLogs = useCallback(async () => {
    try {
      setLogsError(null);
      const response = await automationService.getLogs(id, { per_page: 50 });
      setLogs(response.data?.items || []);
    } catch (e) { setLogsError(getErrorMessage(e, { action: 'load', entity: 'the run history' })); }
  }, [id]);

  const [enrollmentCounts, setEnrollmentCounts] = useState({});
  const fetchStats = useCallback(async () => {
    try {
      const response = await automationService.getEnrollmentStats(id);
      setEnrollmentCounts(response.data?.counts || {});
    } catch (e) { console.error('Failed to load enrollment stats', e); }
  }, [id]);

  useEffect(() => {
    fetchAutomation();
    fetchLogs();
    fetchStats();
  }, [fetchAutomation, fetchLogs, fetchStats]);

  // Records enrolled in this workflow (the "Enrollments" tab). Loaded on mount so the tab's
  // count badge is accurate, and refreshed after an unenroll.
  const [enrollments, setEnrollments] = useState([]);
  const [enrollmentsTotal, setEnrollmentsTotal] = useState(0);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(false);
  const [enrollmentsError, setEnrollmentsError] = useState(null);
  const [unenrollBusyId, setUnenrollBusyId] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const fetchEnrollments = useCallback(async () => {
    try {
      setEnrollmentsLoading(true);
      setEnrollmentsError(null);
      const response = await automationService.getAutomationEnrollments(id, { per_page: 100 });
      const items = response.data?.items || [];
      setEnrollments(items);
      // True whole-set total for the tab badge (the list itself shows the first 100).
      setEnrollmentsTotal(response.data?.pagination?.total ?? items.length);
    } catch (e) { setEnrollmentsError(getErrorMessage(e, { action: 'load', entity: 'the enrollments' })); }
    finally { setEnrollmentsLoading(false); }
  }, [id]);

  useEffect(() => {
    fetchEnrollments();
  }, [fetchEnrollments]);

  const handleUnenroll = async (row) => {
    const ok = await confirm({
      title: t('details.removeTitle'),
      message: t('details.removeMessage', { name: row.enrollable_name || t('details.thisRecord') }),
      confirmLabel: t('details.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setUnenrollBusyId(row.id);
    try {
      await automationService.unenroll(id, { enrollable_type: row.enrollable_type, enrollable_id: row.enrollable_id });
      await Promise.all([fetchEnrollments(), fetchStats()]);
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'update', entity: 'the enrollment' }));
    } finally {
      setUnenrollBusyId(null);
    }
  };

  // Every status entry point (header pill dropdown, kebab "Deactivate", draft banner
  // "Activate →") funnels through handleStatusChange, so one confirm here covers them all.
  const confirmStatusChange = (nextStatus) => {
    const name = automation?.name || 'this automation';
    if (nextStatus === 'active') {
      return confirm({
        title: t('statusChange.activateTitle'),
        message: t('statusChange.activateMessage', { name }),
        confirmLabel: t('statusChange.activateLabel'),
        variant: 'info',
      });
    }
    if (nextStatus === 'paused') {
      return confirm({
        title: t('statusChange.pauseTitle'),
        message: t('statusChange.pauseMessage', { name }),
        confirmLabel: t('statusChange.pauseLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (nextStatus === 'inactive') {
      return confirm({
        title: t('statusChange.deactivateTitle'),
        message: t('statusChange.deactivateMessage', { name }),
        confirmLabel: t('statusChange.deactivateLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (nextStatus === 'draft') {
      return confirm({
        title: t('statusChange.draftTitle'),
        message: t('statusChange.draftMessage', { name }),
        confirmLabel: t('statusChange.draftLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    return Promise.resolve(true);
  };

  const handleStatusChange = async (newStatus) => {
    const ok = await confirmStatusChange(newStatus);
    if (!ok) return;
    try {
      setSaving(true);
      if (newStatus === 'active') await automationService.activate(id);
      else if (newStatus === 'paused') await automationService.pause(id);
      else if (newStatus === 'inactive') await automationService.deactivate(id);
      else await automationService.update(id, { status: newStatus });
      fetchAutomation();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'the automation' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    try {
      setSaving(true);
      const response = await automationService.duplicate(id);
      navigate(`/automation/${response.data.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (saving) return;
    try {
      setSaving(true);
      await automationService.delete(id);
      navigate('/automation');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'the automation' }));
    } finally {
      setSaving(false);
    }
  };

  const handleTestRun = async () => {
    try {
      setSaving(true);
      const res = await automationService.testRun(id);
      // A null log means the run produced no result (no runnable steps) — surface the
      // backend's message honestly instead of the generic "completed" notice.
      const notice = res.data
        ? (TEST_RUN_NOTICES[res.data.status] || { tone: 'info', text: t('details.testNoticeCompleted') })
        : { tone: 'info', text: res.message || t('details.testNoticeNoResult') };
      const noticeText = res.data?.error_message ? `${notice.text} ${res.data.error_message}` : notice.text;
      (toast[notice.tone] || toast.info)(noticeText);
      await Promise.all([fetchAutomation(), fetchLogs()]);
      // Land on the path view so the run is visible immediately.
      if (automation?.is_workflow) {
        setHighlightRunId(res.data?.id || null);
        setActiveTab('workflow');
      } else {
        setActiveTab('logs');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'the test run' }));
    } finally {
      setSaving(false);
    }
  };

  // Inline single-field save (mirrors the Contact/Company/Deal/Project detail pages).
  const saveField = async (field, value) => {
    await automationService.update(id, { [field]: value === '' ? null : value });
    await fetchAutomation();
  };

  // Derived run-path data — memoized (and declared before the early returns to keep hooks order
  // stable) so the canvas receives a stable executedNodeIds reference and doesn't churn.
  const highlightLog = useMemo(
    () => logs.find((l) => l.id === highlightRunId) || null,
    [logs, highlightRunId],
  );
  const executedNodeIds = useMemo(() => {
    if (!highlightLog || !automation) return [];
    // Anchor on the trigger so a run is always visibly marked (even a skipped run evaluated it);
    // action/branch/delay nodes come from the run log.
    const triggerId = (automation.graph?.nodes || []).find((n) => n.type === 'trigger')?.id;
    return Array.from(new Set([
      ...(triggerId ? [triggerId] : []),
      ...(highlightLog.actions_executed || []).map((a) => a.node_id).filter(Boolean),
    ]));
  }, [highlightLog, automation]);

  if (loading && !automation) return <LoadingState />;
  if (error && !automation) return <ErrorState message={error} onRetry={fetchAutomation} />;
  if (!automation) return <EmptyState title={t('details.notFound')} />;

  const isWorkflow = !!automation.is_workflow;
  // "Last Run" reflects the most recent activity incl. test runs (counters below are real-runs only).
  const lastActivity = logs[0]?.created_at || automation.last_run_at;
  const stepCount = isWorkflow
    ? (automation.graph?.nodes || []).filter((n) => ['action', 'branch', 'split', 'delay'].includes(n.type)).length
    : 0;
  const workflowSteps = isWorkflow ? summarizeWorkflow(automation) : [];

  const tabs = [
    { key: 'overview', label: t('details.tabOverview'), icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    ...(isWorkflow ? [{ key: 'workflow', label: t('details.tabWorkflow'), icon: 'M13 10V3L4 14h7v7l9-11h-7z' }] : []),
    ...(isWorkflow ? [{ key: 'enrollments', label: t('details.tabEnrollments'), icon: 'M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-2a4 4 0 10-4-4 4 4 0 004 4zm6 0a4 4 0 10-3-6.7', count: enrollmentsTotal || enrollments.length }] : []),
    { key: 'logs', label: t('details.tabLogs'), icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z', count: logs.length },
  ];

  const headerAvatar = (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
    </span>
  );
  const headerSubtitle = (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className="rounded-md bg-primary-50 px-2 py-0.5 font-medium text-primary-700">{formatLabel(automation.trigger_event)}</span>
      {automation.category ? <Badge color={CATEGORY_COLORS[automation.category] || 'gray'}>{categoryLabel(automation.category)}</Badge> : null}
      <span className="text-slate-300">·</span>
      {automation.run_count > 0 ? (
        <span className="text-slate-500" title={t('details.liveRunsTitle')}>{t('details.runsSummary', { runs: automation.run_count, ok: automation.success_count, failed: automation.failure_count })} <span className="text-slate-400">{t('details.exclTests')}</span></span>
      ) : (
        <span className="text-slate-400" title={t('details.testsNotCountedTitle')}>{t('details.noProductionRuns')}</span>
      )}
      {lastActivity ? (<><span className="text-slate-300">·</span><span className="text-slate-500">{t('details.lastActivity', { date: formatDateTime(lastActivity) })}</span></>) : null}
    </span>
  );
  // The visual builder is the single editor — it opens any automation (legacy ones convert on save).
  const handleEdit = () => navigate(`/automation/${id}/builder`);
  const headerActions = (
    <>
      <Button variant="secondary" size="sm" onClick={handleTestRun} disabled={saving}>{t('details.testRun')}</Button>
      <Button size="sm" onClick={handleEdit}>{isWorkflow ? t('details.editWorkflow') : LABELS.EDIT}</Button>
      <SummarizeButton entity="automation" id={id} />
    </>
  );
  const headerMenu = [
    ...(automation.status !== 'inactive' && automation.status !== 'draft' ? [{ label: t('details.deactivate'), onClick: () => handleStatusChange('inactive') }] : []),
    { label: LABELS.DUPLICATE, onClick: handleDuplicate },
    { label: LABELS.DELETE, danger: true, onClick: () => setShowDeleteModal(true) },
  ];

  const logColumns = [
    {
      key: 'status',
      label: t('details.statusCol'),
      render: (value) => (
        <div className="flex items-center gap-1.5">
          <svg className={`h-4 w-4 ${LOG_STATUS_ICON_CLASS[value] || 'text-gray-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d={LOG_STATUS_ICON_PATH[value] || LOG_STATUS_ICON_PATH.skipped} />
          </svg>
          <Badge color={LOG_STATUS_COLORS[value] || 'gray'}>{formatLabel(value)}</Badge>
        </div>
      ),
    },
    { key: 'trigger_event', label: t('details.triggerCol'), render: (value) => formatLabel(value) },
    {
      key: '_detail',
      label: t('details.detailCol'),
      sortable: false,
      render: (_, row) => {
        const reason = row.metadata?.reason || row.error_message;
        if (reason) {
          return <span title={reason} className="block max-w-xs truncate text-xs text-slate-500">{reason}</span>;
        }
        const n = row.actions_executed?.length || 0;
        return <span className="text-xs text-slate-400">{n ? t('details.actionsRan', { count: n }) : '—'}</span>;
      },
    },
    {
      key: 'duration_ms',
      label: t('details.durationCol'),
      // Skipped runs do no work; a 0 means the run finished in under a millisecond
      // (e.g. a side-effect-free Test Run), which is honest rather than "0ms".
      render: (value, row) => {
        if (row?.status === 'skipped') return '—';
        if (value == null) return '—';
        if (value === 0) return t('details.lessThanMs');
        return t('details.msValue', { value });
      },
    },
    {
      key: 'triggered_by_user',
      label: t('details.triggeredByCol'),
      render: (value) => value?.name || t('details.system'),
    },
    { key: 'created_at', label: t('details.timeCol'), render: (value) => (value ? formatDateTime(value) : '—') },
  ];

  if (isWorkflow) {
    logColumns.push({
      key: '_path', label: '', sortable: false,
      render: (_, row) => (
        <button type="button" onClick={() => { setHighlightRunId(row.id); setActiveTab('workflow'); }} className="text-xs font-medium text-primary-600 hover:underline">{t('details.viewPath')}</button>
      ),
    });
  }

  // Enrolled-records tab (workflow only): which records are currently running this workflow.
  // employee → the HR employee detail route (/employees/:id doesn't exist).
  const ENROLLABLE_LINK = { contact: 'contacts', lead: 'leads', deal: 'deals', company: 'companies', ticket: 'tickets', task: 'tasks', project: 'projects', employee: 'hr/employees' };
  const ENROLL_STATUS_COLOR = { active: 'blue', completed: 'green', cancelled: 'gray', failed: 'red' };
  const enrollmentColumns = [
    {
      key: 'enrollable_name', label: t('details.recordCol'), sortable: false,
      render: (_, row) => {
        const path = ENROLLABLE_LINK[row.enrollable_type];
        const name = row.enrollable_name || `#${row.enrollable_id}`;
        return path
          ? <button type="button" onClick={() => navigate(`/${path}/${row.enrollable_id}`)} className="font-medium text-primary-600 hover:underline">{name}</button>
          : <span className="text-slate-700">{name}</span>;
      },
    },
    { key: 'current_step', label: t('details.currentStepCol'), sortable: false, render: (value) => value || '—' },
    { key: 'status', label: t('details.statusCol'), sortable: false, render: (value) => <Badge color={ENROLL_STATUS_COLOR[value] || 'gray'}>{formatLabel(value)}</Badge> },
    { key: 'resume_at', label: t('details.resumesCol'), sortable: false, render: (value) => (value ? formatDateTime(value) : '—') },
    {
      key: '_unenroll', label: '', sortable: false,
      render: (_, row) => (row.status === 'active'
        ? <button type="button" onClick={() => handleUnenroll(row)} disabled={unenrollBusyId === row.id} className="text-xs font-medium text-rose-600 hover:underline disabled:opacity-50">{t('details.remove')}</button>
        : null),
    },
  ];

  // Summary + stats live on the Overview tab; for a classic automation they sit in the
  // sidebar next to its trigger/conditions/actions. Defined once and reused in both places.
  const summaryCard = (
    <Card className="!p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{LABELS.SUMMARY}</h3>
      <div className="space-y-2.5 text-sm">
        <InlineField
          label={t('details.nameLabel')}
          value={automation.name || ''}
          type="text"
          onSave={(v) => saveField('name', v)}
        />
        <InlineField
          label={t('details.categoryLabel')}
          value={automation.category || ''}
          options={CATEGORIES}
          display={() => (automation.category ? <Badge color={CATEGORY_COLORS[automation.category] || 'gray'}>{categoryLabel(automation.category)}</Badge> : <span className="text-slate-400">—</span>)}
          onSave={(v) => saveField('category', v)}
        />
        <InlineField
          label={t('details.descriptionLabel')}
          value={automation.description || ''}
          type="textarea"
          placeholder={t('details.descriptionPlaceholder')}
          onSave={(v) => saveField('description', v)}
        />
        <div>
          <p className="text-slate-500">{t('details.createdByLabel')}</p>
          <p className="font-medium text-slate-800">{automation.creator?.name || '—'}</p>
        </div>
        <div>
          <p className="text-slate-500">{LABELS.CREATED_AT}</p>
          <p className="font-medium text-slate-800">{formatDate(automation.created_at)}</p>
        </div>
        <div>
          <p className="text-slate-500">{t('details.lastRunLabel')}</p>
          <p className="font-medium text-slate-800">{lastActivity ? formatDateTime(lastActivity) : t('details.never')}</p>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center text-slate-500">{t('details.runOnce')}<Info text={t('details.runOnceInfo')} /></span>
          <Toggle on={!!automation.run_once} disabled={saving} onChange={(v) => saveField('run_once', v)} />
        </div>
        {isWorkflow && (
          <div className="flex items-center justify-between">
            <span className="flex items-center text-slate-500">{t('details.reenrollment')}<Info text={t('details.reenrollmentInfo')} /></span>
            <Toggle on={!!automation.allow_reenrollment} disabled={saving} onChange={(v) => saveField('allow_reenrollment', v)} />
          </div>
        )}
        {automation.cooldown_minutes > 0 && (
          <div>
            <p className="text-slate-500">{t('details.cooldown')}</p>
            <p className="font-medium text-slate-800">{t('details.cooldownValue', { count: automation.cooldown_minutes })}</p>
          </div>
        )}
      </div>
    </Card>
  );

  const statsCard = (
    <Card className="!p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('details.performedTitle')}</h3>
        <span className="text-[10px] text-slate-400">{t('details.performedNote')}</span>
      </div>
      {automation.run_count > 0 ? (
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-2 bg-slate-50 rounded-lg">
            <p className="text-lg font-bold text-slate-800">{automation.run_count}</p>
            <p className="text-xs text-slate-500">{t('details.total')}</p>
          </div>
          <div className="p-2 bg-green-50 rounded-lg">
            <p className="text-lg font-bold text-green-700">{automation.success_count}</p>
            <p className="text-xs text-slate-500">{t('details.success')}</p>
          </div>
          <div className="p-2 bg-red-50 rounded-lg">
            <p className="text-lg font-bold text-red-700">{automation.failure_count}</p>
            <p className="text-xs text-slate-500">{t('details.failed')}</p>
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-400">
          {t('details.noRunsNote')} <span className="font-medium text-slate-500">{t('details.testRun')}</span> {t('details.noRunsNote2')}
        </p>
      )}
    </Card>
  );

  return (
    <>
      <RecordDetailShell
        pageTitle={automation.name}
        avatar={headerAvatar}
        title={automation.name}
        badges={<StatusMenu status={automation.status} onChange={handleStatusChange} disabled={saving} />}
        subtitle={headerSubtitle}
        onBack={() => navigate('/automation')}
        backLabel={LABELS.AUTOMATIONS}
        actions={headerActions}
        menuItems={headerMenu}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
      {/* Tabs are kept mounted and toggled with CSS so the React Flow canvas mounts once
          (conditional unmount/remount on every tab switch leaked frames and froze the page). */}
      <div className={activeTab === 'overview' ? '' : 'hidden'}>
        {automation.status === 'draft' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-100 bg-primary-50 px-4 py-2.5 text-sm">
            <div className="min-w-0 text-primary-900">
              <p className="font-semibold">{t('details.draftTitle')}</p>
              <p className="mt-0.5 text-xs text-primary-800/80">
                {t('details.draftNext')} <button type="button" className="font-medium underline hover:no-underline" onClick={handleTestRun}>{t('details.draftTestRun')}</button>
                {' '}{t('details.draftNextBody')}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <button type="button" onClick={handleTestRun} disabled={saving} className="rounded-lg border border-primary-200 bg-white px-3 py-1.5 text-xs font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-60">{t('details.draftTestRun')}</button>
              <button type="button" onClick={() => handleStatusChange('active')} disabled={saving} className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-primary-700 disabled:opacity-60">{t('details.activate')}</button>
            </div>
          </div>
        )}
        {isWorkflow ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {summaryCard}
            {statsCard}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className="space-y-3 lg:col-span-2">
            <>
            {/* Trigger */}
            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">{t('details.triggerHeading')}</h3>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <span className="text-sm font-medium text-slate-800">{formatLabel(automation.trigger_event)}</span>
              </div>
              {isScheduledTrigger(automation.trigger_event) && (
                <p className="mt-2 text-xs text-slate-500">{t('details.scheduledNote')}</p>
              )}
            </Card>

            {/* Conditions */}
            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">{t('details.conditionsHeading')}</h3>
              {automation.conditions && automation.conditions.length > 0 ? (
                <div className="space-y-2">
                  {automation.conditions.map((c, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      {i > 0 && <Badge color="gray">{c.logic?.toUpperCase() || 'AND'}</Badge>}
                      <span className="font-medium text-slate-700">{c.field}</span>
                      <Badge color="blue">{formatLabel(c.operator)}</Badge>
                      {c.value && <span className="text-slate-600">"{c.value}"</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 italic">{t('details.noConditions')}</p>
              )}
            </Card>

            {/* Actions */}
            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">{t('details.actionsHeading')}</h3>
              {automation.actions && automation.actions.length > 0 ? (
                <div className="space-y-3">
                  {automation.actions.map((action, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg">
                      <span className="w-6 h-6 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 text-xs font-bold flex-shrink-0">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">{formatLabel(action.type)}</p>
                        {action.config?.to && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.toLabel', { value: formatLabel(action.config.to) })}</p>
                        )}
                        {action.config?.subject && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.subjectLabel', { value: action.config.subject })}</p>
                        )}
                        {action.config?.body && (
                          <p className="text-xs text-slate-400 mt-0.5 truncate max-w-md">{stripHtml(action.config.body)}</p>
                        )}
                        {action.config?.message && (
                          <p className="text-xs text-slate-500 mt-0.5">{action.config.message}</p>
                        )}
                        {action.config?.title && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.titleLabel', { value: action.config.title })}</p>
                        )}
                        {action.config?.role && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.roleLabel', { role: formatLabel(action.config.role), method: formatLabel(action.config.method || 'round_robin') })}</p>
                        )}
                        {action.config?.status && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.statusLabel', { value: action.config.status })}</p>
                        )}
                        {action.config?.field && (
                          <p className="text-xs text-slate-500 mt-0.5">{action.config.field} = {action.config.value}</p>
                        )}
                        {action.config?.email_address && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.emailLabel', { value: action.config.email_address })}</p>
                        )}
                        {action.config?.priority && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.priorityLabel', { value: formatLabel(action.config.priority) })}</p>
                        )}
                        {(action.config?.delay_amount != null || action.config?.delay_minutes != null) && (
                          <p className="text-xs text-slate-500 mt-0.5">{t('details.delayLabel', { amount: action.config.delay_amount ?? action.config.delay_minutes, unit: formatLabel(action.config.delay_unit || (action.config.delay_minutes != null ? 'minutes' : 'days')) })}</p>
                        )}
                        {action.config && Object.entries(action.config)
                          .filter(([k, v]) => !KNOWN_ACTION_CONFIG_KEYS.includes(k) && v !== '' && v != null && v !== false
                            && !(typeof v === 'object' && Object.keys(v).length === 0))
                          .map(([k, v]) => (
                            <p key={k} className="text-xs text-slate-500 mt-0.5">{formatLabel(k)}: {
                              v && typeof v === 'object'
                                ? Object.entries(v).map(([hk, hv]) => `${hk}: ${hv}`).join(', ')
                                : v === true ? t('details.yes') : String(v)
                            }</p>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 italic">{t('details.noActions')}</p>
              )}
            </Card>
            </>
            </div>
            <div className="space-y-3">
              {summaryCard}
              {statsCard}
            </div>
          </div>
        )}
      </div>

      {isWorkflow && (
        <div className={activeTab === 'workflow' ? '' : 'hidden'}>
          <div className="space-y-3">
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">{t('details.tabWorkflow')} <span className="font-normal text-slate-400">· {t('details.steps', { count: stepCount })} · {t('details.readOnly')}</span></h3>
                {highlightLog ? (
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-emerald-600">{t('details.showingRun', { date: formatDateTime(highlightLog.created_at) })}</span>
                    <button type="button" onClick={() => setHighlightRunId(null)} className="text-slate-500 hover:text-slate-700">{t('details.clearPath')}</button>
                  </div>
                ) : (
                  <button type="button" onClick={handleEdit} className="text-xs font-medium text-primary-600 hover:underline">{t('details.editToChange')}</button>
                )}
              </div>

              {workflowSteps.length ? (
                <div className="mb-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t('details.whatThisDoes')}</p>
                  <ol className="space-y-1 text-sm text-slate-600">
                    {workflowSteps.map((s, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="select-none font-medium text-slate-400">{i + 1}.</span>
                        <span className="min-w-0">{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
              <ErrorBoundary fallback={(err, reset) => (
                <div className="flex h-[62vh] flex-col items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-700">
                  <span>{t('details.renderError')}</span>
                  <button type="button" onClick={reset} className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-medium hover:bg-amber-100">{t('details.tryAgain')}</button>
                </div>
              )}>
                <Suspense fallback={<LoadingState message={t('details.loadingWorkflow')} className="py-16" spinnerClassName="h-8 w-8" />}>
                  <ReadOnlyWorkflowGraph automation={automation} executedNodeIds={executedNodeIds} counts={enrollmentCounts} onSelectNode={handleSelectNode} />
                </Suspense>
              </ErrorBoundary>
              {highlightLog ? (
                <p className="mt-2 text-xs text-slate-400">{t('details.pathHint')}</p>
              ) : null}
            </Card>
            {automation.exit_conditions?.length ? (
              <Card>
                <h3 className="text-sm font-semibold text-slate-900 mb-1">{t('details.exitHeading')}</h3>
                <p className="mb-3 text-xs text-slate-500">{t('details.exitBody')}</p>
                <div className="space-y-2">
                  {automation.exit_conditions.map((c, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      {i > 0 && <Badge color="gray">{c.logic?.toUpperCase() || 'AND'}</Badge>}
                      <span className="font-medium text-slate-700">{c.field}</span>
                      <Badge color="blue">{formatLabel(c.operator)}</Badge>
                      {c.value && <span className="text-slate-600">"{c.value}"</span>}
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>
        </div>
      )}

      {isWorkflow && (
        <div className={activeTab === 'enrollments' ? '' : 'hidden'}>
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('details.enrolledHeading')} <span className="font-normal text-slate-400">· {t('details.enrolledSub')}</span></h3>
              <button type="button" onClick={fetchEnrollments} className="text-xs font-medium text-primary-600 hover:underline">{t('details.refresh')}</button>
            </div>
            {enrollmentsLoading ? (
              <LoadingState message={t('details.loadingEnrollments')} className="py-10" spinnerClassName="h-8 w-8" />
            ) : enrollmentsError ? (
              <ErrorState message={enrollmentsError} onRetry={fetchEnrollments} />
            ) : enrollments.length === 0 ? (
              <EmptyState title={t('details.noEnrolledTitle')} description={t('details.noEnrolledDesc')} />
            ) : (
              <Table columns={enrollmentColumns} data={enrollments} />
            )}
          </Card>
        </div>
      )}

      <div className={activeTab === 'logs' ? '' : 'hidden'}>
        <Card>
          {logsError && logs.length === 0 ? (
            <ErrorState message={logsError} onRetry={fetchLogs} />
          ) : logs.length === 0 ? (
            <EmptyState title={t('details.noLogsTitle')} description={t('details.noLogsDesc')} />
          ) : (
            <Table columns={logColumns} data={logs} />
          )}
        </Card>
      </div>

      </RecordDetailShell>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={showDeleteModal}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteModal(false)}
        title={LABELS.DELETE_AUTOMATION}
        message={t('details.deleteMessage', { name: automation.name })}
        confirmLabel={LABELS.YES_DELETE}
        cancelLabel={LABELS.CANCEL}
        variant="danger"
      />
      <ConfirmDialogEl />
    </>
  );
}
