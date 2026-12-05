import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Modal from '../../../components/ui/Modal';
import Tooltip from '../../../components/ui/Tooltip';
import UserAvatar from '../../../components/ui/UserAvatar';
import { DataTable } from '../../../components/table';
import { Badge, Button, Input, Select, Checkbox, ErrorState, LoadingState, StatTile } from '../../../components';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { created, updated, deleted } from '../../../constants/messages';
import timeLogService from '../../../services/timeLogService';
import { getErrorMessage } from '../../../utils/apiError';
import { useActiveTimer } from '../../../contexts/ActiveTimerContext';
import useAuth from '../../../hooks/useAuth';

function formatHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

function formatHM(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function toLocalInputValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Rendered inside the project Finance hub (FinanceTab passes `onChanged` so the
// Summary re-totals) AND standalone by ProjectContextPage (no `onChanged`, no
// `?tab=` in the URL) — never depend on onFlash/onTabChange here.
const TimeLogsTab = ({ project, projectId, employees = [], onChanged }) => {
  const { t } = useTranslation('projects');
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  // Inside ProjectDetails the Finance hub keeps `tab=finance` in the URL; the
  // standalone page has no tab context, so we only toast there.
  const inFinanceHub = searchParams.get('tab') === 'finance';
  const { activeTimer, refresh: refreshActiveTimer, setActiveTimer } = useActiveTimer();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [editLog, setEditLog] = useState(null);
  const [showStartPopover, setShowStartPopover] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const toast = useToast();
  const [now, setNow] = useState(Date.now());
  const [confirm, ConfirmDialogEl] = useConfirm();

  const currentUserId = currentUser?.id;
  const isProjectManager = useMemo(() => {
    const globalRoles = ['super-admin', 'organization'];
    if (currentUser?.role?.slug && globalRoles.includes(currentUser.role.slug)) return true;
    const memberRoles = ['project_owner', 'project_manager'];
    // ProjectResource flattens members to {id, name, email, role}; `pivot` is
    // only kept as a fallback for raw Eloquent payloads.
    return Array.isArray(project?.members) && project.members.some(
      (m) => Number(m.id) === Number(currentUserId)
        && memberRoles.includes(m.role ?? m.pivot?.role)
    );
  }, [currentUser, project, currentUserId]);

  const projectTasks = useMemo(() => (Array.isArray(project?.tasks) ? project.tasks : []), [project]);
  const memberOptions = useMemo(
    () => (Array.isArray(project?.members) && project.members.length > 0 ? project.members : employees),
    [project, employees]
  );

  const fetchLogs = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      const res = await timeLogService.list({ project_id: projectId });
      setLogs(Array.isArray(res?.data) ? res.data : []);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'time logs' }));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  // Live ticker for active timer counter (only when timer is on THIS project)
  const timerOnThisProject = activeTimer && Number(activeTimer.project_id) === Number(projectId);
  const timerOnOtherProject = activeTimer && !timerOnThisProject;
  useEffect(() => {
    if (!timerOnThisProject) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timerOnThisProject]);

  // Headline numbers. The list is a single page (≤200 rows) and, for a
  // non-manager, caller-only — so a page sum is only ever "your time". Managers
  // get the project-wide totals the ProjectResource already carries
  // (time_logged_hours / billable_hours), falling back to the page sum when the
  // payload doesn't include them; the entry count always comes from the list.
  const summary = useMemo(() => {
    const totalSec = logs.reduce((a, l) => a + (Number(l.duration_seconds) || 0), 0);
    const billableSec = logs.filter((l) => l.billable).reduce((a, l) => a + (Number(l.duration_seconds) || 0), 0);
    const pageTotal = totalSec / 3600;
    const pageBillable = billableSec / 3600;
    const useProjectTotals = isProjectManager && project?.time_logged_hours != null;
    const total = useProjectTotals ? Number(project.time_logged_hours) : pageTotal;
    const billable = useProjectTotals && project?.billable_hours != null ? Number(project.billable_hours) : pageBillable;
    return {
      totalHours: total.toFixed(1),
      billableHours: billable.toFixed(1),
      entries: logs.length,
      scope: isProjectManager ? 'Project Time' : 'Your Time',
    };
  }, [logs, isProjectManager, project]);

  const handleStartTimer = async (payload) => {
    try {
      const res = await timeLogService.start({
        project_id: projectId,
        task_id: payload.task_id || null,
        description: payload.description || null,
        billable: !!payload.billable,
        started_at: new Date().toISOString(),
      });
      setActiveTimer(res?.data ?? null);
      setShowStartPopover(false);
      toast.success(t('projects:time.timerStarted'));
      fetchLogs();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'timer' }));
    }
  };

  const handleStopTimer = async () => {
    if (!activeTimer?.id) return;
    try {
      await timeLogService.stop(activeTimer.id);
      setActiveTimer(null);
      toast.success(t('projects:time.timerStopped'));
      fetchLogs();
      refreshActiveTimer();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'timer' }));
      // The server may already have stopped it (or it was stopped elsewhere) —
      // re-sync the pill instead of leaving a phantom running timer.
      refreshActiveTimer();
    }
  };

  const handleDelete = async (log) => {
    if (!log?.id) return;
    const ok = await confirm({
      title: 'Delete Time Entry',
      message: 'Delete this time entry? This cannot be undone.',
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await timeLogService.remove(log.id);
      toast.success(deleted('Time entry'));
      fetchLogs();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'time entry' }));
    }
  };

  // An invoiced entry is locked server-side (422 on update/delete) — never offer
  // Edit/Delete on it; the Billable cell shows the "Invoiced" lock instead.
  const canEditLog = (log) => !log.invoice_id && (Number(log.user_id) === Number(currentUserId) || isProjectManager);

  const rowActions = [
    { label: t('common:actions.edit'), onClick: (log) => { setEditLog(log); setShowLogModal(true); }, hidden: (log) => !canEditLog(log) },
    { label: t('common:actions.delete'), variant: 'danger', onClick: handleDelete, hidden: (log) => !canEditLog(log) },
  ];

  const columns = [
    {
      key: 'user', label: 'User', sortable: false,
      render: (_, log) => (
        <div className="flex items-center gap-2">
          <UserAvatar user={{ name: log.user, avatar_url: log.user_avatar }} size={24} />
          <span className="text-slate-700">{log.user || 'Unknown'}</span>
        </div>
      ),
    },
    {
      key: 'task', label: 'Task / Description', sortable: false,
      render: (_, log) => (
        <div>
          {log.task && <div className="font-medium text-slate-800 truncate max-w-xs">{log.task}</div>}
          {log.description && <div className="text-xs text-slate-500 truncate max-w-xs">{log.description}</div>}
          {!log.task && !log.description && <span className="text-slate-400 italic">—</span>}
        </div>
      ),
    },
    { key: 'started_at', label: 'Started', sortable: false, render: (v) => <span className="whitespace-nowrap text-slate-600">{formatDateTime(v)}</span> },
    {
      key: 'duration', label: t('projects:fields.duration'), sortable: false,
      render: (_, log) => (log.ended_at ? <span className="font-medium whitespace-nowrap text-slate-700">{formatHM(log.duration_seconds)}</span> : <span className="text-emerald-600">Running</span>),
    },
    {
      key: 'billable', label: t('projects:fields.billable'), sortable: false,
      render: (v, log) => (
        <div className="flex items-center gap-1.5">
          {v ? <Badge color="green">{t('common:actions.yes')}</Badge> : <span className="text-xs text-slate-400">{t('common:actions.no')}</span>}
          {log.invoice_id ? (
            <Tooltip title={t('projects:finance.invoiced')} description="This entry has been billed on an invoice and is locked — it can no longer be edited or deleted.">
              <span className="inline-flex"><Badge color="blue">{t('projects:finance.invoiced')}</Badge></span>
            </Tooltip>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-800">{t('projects:tabs.timeLogs')}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isProjectManager
              ? 'All time logged on this project. Billable time can be turned into a draft invoice.'
              : 'Your time on this project. Start a timer or log completed work.'}
          </p>
        </div>
        <div className="flex items-center gap-2 relative">
          {!activeTimer && (
            <div className="relative">
              <Tooltip title={t('projects:actions.startTimer')} description="Start a live timer to track work on this project." disabled={showStartPopover}>
                <span className="inline-flex">
                  <Button variant="secondary" size="sm" onClick={() => setShowStartPopover((v) => !v)}>
                    <svg className="h-3.5 w-3.5 text-emerald-500" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>{t('projects:actions.startTimer')}</Button>
                </span>
              </Tooltip>
              {showStartPopover && (
                <StartTimerPopover
                  tasks={projectTasks}
                  onCancel={() => setShowStartPopover(false)}
                  onConfirm={handleStartTimer}
                />
              )}
            </div>
          )}
          <Tooltip title={t('projects:actions.logTime')} description="Manually log a completed time entry on this project.">
            <span className="inline-flex">
              <Button size="sm" onClick={() => { setEditLog(null); setShowLogModal(true); }}>
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>{t('projects:actions.logTime')}</Button>
            </span>
          </Tooltip>
          {isProjectManager && (
            <Tooltip title={t('projects:finance.generateInvoice')} description="Create a draft invoice from unbilled billable time.">
              <span className="inline-flex">
                <Button variant="secondary" size="sm" onClick={() => setShowInvoiceModal(true)}>
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m-6 4h6m-6 4h4M5 3h14a2 2 0 012 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 012-2z" />
                  </svg>{t('projects:finance.generateInvoice')}</Button>
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Headline tiles — project-wide for managers, the caller's own time otherwise. */}
      <div className="grid grid-cols-3 gap-2">
        <StatTile label={`${summary.scope} · Total`} value={`${summary.totalHours}h`} />
        <StatTile label={`${summary.scope} · Billable`} value={`${summary.billableHours}h`} />
        <StatTile label="Entries" value={summary.entries} />
      </div>

      {/* Active timer panel */}
      {timerOnThisProject && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50/60 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <div className="min-w-0">
              <div className="text-lg font-mono font-semibold tabular-nums text-slate-900">
                {formatHMS((now - new Date(activeTimer.started_at).getTime()) / 1000)}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {activeTimer.task ? `On task "${activeTimer.task}"` : 'On project'}
                {activeTimer.description ? ` — ${activeTimer.description}` : ''}
                {' · started '}{formatDateTime(activeTimer.started_at)}
              </div>
            </div>
          </div>
          <Tooltip title={t('projects:actions.stopTimer')} description="Stop the running timer and save the time entry.">
            <span className="inline-flex">
              <Button variant="danger" size="sm" onClick={handleStopTimer}>
                <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1" /></svg>
                Stop
              </Button>
            </span>
          </Tooltip>
        </div>
      )}

      {timerOnOtherProject && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          Timer running on <span className="font-semibold">{activeTimer.project || 'another project'}</span> — stop it before starting one here.
        </div>
      )}

      {/* Table */}
      {error ? (
        <ErrorState message={error} onRetry={fetchLogs} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={logs}
            loading={loading}
            actions={rowActions}
            moduleLabel="Time Entries"
            emptyMessage="No time logged yet. Start a timer or log time manually to track work on this project."
            hideToolbar
          />
        </div>
      )}

      <LogTimeModal
        isOpen={showLogModal}
        onClose={() => { setShowLogModal(false); setEditLog(null); }}
        editLog={editLog}
        project={project}
        projectId={projectId}
        tasks={projectTasks}
        memberOptions={memberOptions}
        currentUserId={currentUserId}
        isProjectManager={isProjectManager}
        onSaved={() => {
          setShowLogModal(false);
          setEditLog(null);
          toast.success(editLog ? updated('Time entry') : created('Time entry'));
          fetchLogs();
        }}
        onError={(msg) => toast.error(msg)}
      />

      <GenerateInvoiceModal
        isOpen={showInvoiceModal}
        onClose={() => setShowInvoiceModal(false)}
        projectId={projectId}
        onError={(msg) => toast.error(msg)}
        onCreated={(res) => {
          setShowInvoiceModal(false);
          toast.success(created(`Draft invoice ${res.invoice_number || ''}`.trim()));
          fetchLogs();
          // The draft now counts toward the project's AR — re-total the Summary.
          onChanged?.();
          // In the Finance hub, land on the project's own Invoices list (the global
          // /finance/invoices row link needs a deal id → broken for deal-less projects).
          if (inFinanceHub) {
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.set('tab', 'finance');
              next.set('sub', 'invoices');
              return next;
            }, { replace: true });
          }
        }}
      />

      <ConfirmDialogEl />
    </div>
  );
};

function StartTimerPopover({ tasks, onCancel, onConfirm }) {
  const { t } = useTranslation('projects');
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [billable, setBillable] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onCancel();
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onCancel]);

  const taskOptions = [
    { value: '', label: 'No Task' },
    ...tasks.map((t) => ({ value: String(t.id), label: t.title })),
  ];

  return (
    <div ref={ref} className="absolute end-0 top-full mt-2 w-72 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-200 bg-white shadow-lg z-50 p-3 space-y-2">
      <Select
        label="Task (Optional)"
        id="start-timer-task"
        options={taskOptions}
        value={taskId}
        onChange={(e) => setTaskId(e.target.value)}
      />
      <Input
        label="Description (Optional)"
        id="start-timer-desc"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={t('projects:time.whatWorkingOn')}
      />
      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
        <Checkbox checked={billable} onChange={(e) => setBillable(e.target.checked)} aria-label={t('projects:fields.billable')} />{t('projects:fields.billable')}</label>
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="secondary" size="sm" onClick={onCancel}>{t('common:actions.cancel')}</Button>
        <Button
          variant="success"
          size="sm"
          onClick={() => onConfirm({ task_id: taskId || null, description, billable })}
        >
          Start
        </Button>
      </div>
    </div>
  );
}

function LogTimeModal({ isOpen, onClose, editLog, project, projectId, tasks, memberOptions, currentUserId, isProjectManager, onSaved, onError }) {
  const { t } = useTranslation('projects');
  const isEdit = !!editLog;
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [startedAt, setStartedAt] = useState('');
  const [endedAt, setEndedAt] = useState('');
  const [billable, setBillable] = useState(false);
  const [userId, setUserId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    if (editLog) {
      setTaskId(editLog.task_id ? String(editLog.task_id) : '');
      setDescription(editLog.description || '');
      setStartedAt(editLog.started_at ? toLocalInputValue(editLog.started_at) : toLocalInputValue(oneHourAgo));
      setEndedAt(editLog.ended_at ? toLocalInputValue(editLog.ended_at) : toLocalInputValue(now));
      setBillable(!!editLog.billable);
      setUserId(editLog.user_id ? String(editLog.user_id) : String(currentUserId || ''));
    } else {
      // Default to the project's task when there's exactly one — otherwise leave
      // "No task" rather than guessing which of several tasks the time belongs to.
      setTaskId(tasks && tasks.length === 1 ? String(tasks[0].id) : '');
      setDescription('');
      setStartedAt(toLocalInputValue(oneHourAgo));
      setEndedAt(toLocalInputValue(now));
      setBillable(false);
      setUserId(String(currentUserId || ''));
    }
    setSubmitting(false);
    // `tasks` is intentionally NOT a dependency: the single-task default is read
    // fresh each time the modal opens (isOpen flips true). Adding `tasks` would
    // re-run this effect — and reset an in-progress entry — whenever a background
    // project refresh changes the tasks array identity while the modal is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editLog, currentUserId]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return;
    if (!startedAt || !endedAt) {
      onError?.('Both start and end times are required');
      return;
    }
    const start = new Date(startedAt);
    const end = new Date(endedAt);
    if (end < start) {
      onError?.('End time must be after start time');
      return;
    }
    setSubmitting(true);
    const payload = {
      project_id: projectId ? Number(projectId) : null,
      task_id: taskId ? Number(taskId) : null,
      description: description.trim() || null,
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
      billable,
    };
    // The update endpoint has no user_id rule — reassigning on edit would be a
    // silent no-op — so an owner is only ever chosen for a NEW manual entry.
    if (!isEdit && isProjectManager && userId) payload.user_id = Number(userId);
    try {
      if (isEdit) {
        await timeLogService.update(editLog.id, payload);
      } else {
        await timeLogService.create(payload);
      }
      onSaved?.();
    } catch (err) {
      onError?.(getErrorMessage(err, { action: 'save', entity: 'time log' }));
      setSubmitting(false);
    }
  };

  const taskOptions = [
    { value: '', label: 'No Task' },
    ...tasks.map((t) => ({ value: String(t.id), label: t.title })),
  ];
  const userOptions = memberOptions.map((m) => ({ value: String(m.id), label: m.name }));
  // User picker: managers only, and only when creating (see handleSubmit).
  const showUserPicker = isProjectManager && !isEdit;

  // Duration is derived from start/end so the field always reflects them; editing
  // it moves the end time (start + N hours), giving a quick "I worked 2.5h" path
  // without forcing the user to compute an end time.
  const durationHours = (startedAt && endedAt)
    ? Math.round(((new Date(endedAt) - new Date(startedAt)) / 3600000) * 100) / 100
    : null;
  const durationValue = durationHours == null || Number.isNaN(durationHours) || durationHours < 0 ? '' : String(durationHours);
  const handleDurationChange = (raw) => {
    const h = parseFloat(raw);
    if (startedAt && !Number.isNaN(h) && h >= 0) {
      setEndedAt(toLocalInputValue(new Date(new Date(startedAt).getTime() + h * 3600000)));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Time Entry' : 'Log Time'}
      size="lg"
      placement="right"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : (isEdit ? 'Save Changes' : 'Log Time')}
          </Button>
        </>
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className={`grid gap-3 ${showUserPicker ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Select
            label={t('projects:fields.task')}
            id="log-time-task"
            options={taskOptions}
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
          />
          {showUserPicker && (
            <Select
              label="User"
              id="log-time-user"
              options={userOptions}
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            />
          )}
        </div>

        <Input
          label={t('projects:fields.description')}
          id="log-time-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('projects:time.whatWorkedOn')}
        />

        <div>
          <Input
            label="Duration (hours)"
            id="log-time-duration"
            type="number"
            min="0"
            step="0.25"
            value={durationValue}
            onChange={(e) => handleDurationChange(e.target.value)}
            placeholder="e.g. 2.5"
          />
          <p className="mt-1 text-xs text-slate-400">Adjusting duration moves the end time. You can also set start/end directly below.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Started At"
            id="log-time-started"
            type="datetime-local"
            required
            value={startedAt}
            onChange={(e) => setStartedAt(e.target.value)}
          />
          <Input
            label="Ended At"
            id="log-time-ended"
            type="datetime-local"
            required
            value={endedAt}
            onChange={(e) => setEndedAt(e.target.value)}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <Checkbox checked={billable} onChange={(e) => setBillable(e.target.checked)} aria-label={t('projects:fields.billable')} />{t('projects:fields.billable')}</label>

        <div className="pt-2 border-t border-slate-100">
          <label className="block text-xs font-medium text-slate-500 mb-1">Project</label>
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            <span className="flex items-center justify-center w-6 h-6 rounded-md bg-primary-600 text-white text-xs font-bold">
              {project?.name?.charAt(0)?.toUpperCase() || '?'}
            </span>
            <span className="text-sm text-slate-700">{project?.name || 'Current project'}</span>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function GenerateInvoiceModal({ isOpen, onClose, projectId, onCreated, onError }) {
  const { t } = useTranslation('projects');
  const [loading, setLoading] = useState(true);
  const [lines, setLines] = useState([]); // { user_id, user, hours, rate }
  const [taxRate, setTaxRate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSubmitting(false);
    setTaxRate('');
    setDueDate('');
    setLoading(true);
    timeLogService.billablePreview(projectId)
      .then((res) => {
        const data = res?.data?.lines || [];
        setLines(data.map((l) => ({ ...l, rate: l.default_rate != null ? String(l.default_rate) : '' })));
      })
      .catch((err) => { onError?.(getErrorMessage(err, { action: 'load', entity: 'billable time' })); onClose?.(); })
      .finally(() => setLoading(false));
  }, [isOpen, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const estTotal = useMemo(
    () => lines.reduce((a, l) => a + (Number(l.hours) || 0) * (Number(l.rate) || 0), 0),
    [lines]
  );

  const submit = async () => {
    if (submitting) return;
    const payloadLines = lines
      .filter((l) => Number(l.rate) > 0)
      .map((l) => ({ user_id: l.user_id, rate: Number(l.rate) }));
    if (payloadLines.length === 0) {
      onError?.('Set a rate for at least one member to bill their time.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await timeLogService.generateInvoice(projectId, {
        lines: payloadLines,
        tax_rate: taxRate === '' ? null : Number(taxRate),
        due_date: dueDate || null,
      });
      onCreated?.(res?.data ?? {});
    } catch (err) {
      onError?.(getErrorMessage(err, { action: 'create', entity: 'invoice' }));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Generate Invoice From Billable Time"
      size="lg"
      placement="right"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button onClick={submit} disabled={submitting || loading || lines.length === 0}>
            {submitting ? 'Creating…' : 'Create Draft Invoice'}
          </Button>
        </>
      )}
    >
      {loading ? (
        <LoadingState message={t('projects:loading.billableTime')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : lines.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No unbilled billable time on this project.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">One line per member: hours × rate. Already-invoiced time is excluded.</p>
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="grid grid-cols-12 gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <div className="col-span-6">{t('projects:members.member')}</div>
              <div className="col-span-2 text-end">Hours</div>
              <div className="col-span-4 text-end">Rate</div>
            </div>
            {lines.map((l, i) => (
              <div key={l.user_id} className="grid grid-cols-12 items-center gap-2 px-3 py-2 text-sm">
                <div className="col-span-6 truncate text-slate-700">{l.user || `User #${l.user_id}`}</div>
                <div className="col-span-2 text-end tabular-nums text-slate-600">{l.hours}h</div>
                <div className="col-span-4">
                  <Input
                    id={`inv-rate-${l.user_id}`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.rate}
                    placeholder="0.00"
                    onChange={(e) => setLines((prev) => prev.map((x, xi) => (xi === i ? { ...x, rate: e.target.value } : x)))}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tax %" id="inv-tax" type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} placeholder="0" />
            <Input label={t('projects:fields.dueDate')} id="inv-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span className="text-slate-500">Estimated Subtotal</span>
            <span className="font-semibold tabular-nums text-slate-800">{estTotal.toFixed(2)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default TimeLogsTab;
