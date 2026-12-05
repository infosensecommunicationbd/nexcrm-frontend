import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useActiveTimer } from '../../../contexts/ActiveTimerContext';
import { useAttendance } from '../../../contexts/AttendanceContext';
import useAuth from '../../../hooks/useAuth';
import timeLogService from '../../../services/timeLogService';
import projectService from '../../../services/projectService';
import { CheckInOutCard } from '../../dashboard/DashboardTodayWidgets';
import { getErrorMessage } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';
import { useToast } from '../../../components/ui/Toast';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { Button, Input, Select, Checkbox, LoadingState } from '../../../components';
import Modal from '../../../components/ui/Modal';
import Tooltip from '../../../components/ui/Tooltip';
import EmptyState from '../../../components/ui/EmptyState';
import StartTimerModal from '../../../components/time/StartTimerModal';
import { formatHMS, formatHM, formatDateTime, toLocalInputValue } from '../../../utils/timeFormat';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';

const MANAGER_ROLES = ['super-admin', 'organization'];

/* ----------------------------- date-range helpers ----------------------------- */
function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function startOfWeek(d) {
  const x = new Date(d);
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - dow);
  x.setHours(0, 0, 0, 0);
  return x;
}
function rangeFor(mode, anchor) {
  if (mode === 'month') {
    const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { from: ymd(s), to: ymd(e), label: s.toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' }) };
  }
  const s = startOfWeek(anchor);
  const e = new Date(s);
  e.setDate(s.getDate() + 6);
  const fmt = (x) => x.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
  return { from: ymd(s), to: ymd(e), label: `${fmt(s)} – ${fmt(e)}` };
}
function shiftAnchor(mode, anchor, dir) {
  const x = new Date(anchor);
  if (mode === 'month') x.setMonth(x.getMonth() + dir);
  else x.setDate(x.getDate() + dir * 7);
  return x;
}
function dayLabel(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' });
}
function timeOnly(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
}



/**
 * MyTimePanel — the personal time-tracking hub, rendered as the "My Time" tab inside
 * the HR → Attendance page. Self-contained: reads only /time-logs + /projects (open to
 * all internal roles), so it works for non-admin staff who can't touch HR attendance data.
 */
export default function MyTimePanel() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const BILLABLE_OPTIONS = [
    { value: '', label: t('myTime.allTime') },
    { value: 'billable', label: t('myTime.billableOnly') },
    { value: 'non', label: t('myTime.nonBillableOnly') },
  ];
  const { user } = useAuth();
  const toast = useToast();
  const { activeTimer, refresh: refreshActiveTimer, setActiveTimer } = useActiveTimer();
  // Shared with the global header pill — one source of truth for presence.
  const { meToday, setMeToday, refresh: refreshMeToday } = useAttendance();

  const isManager = MANAGER_ROLES.includes(user?.role?.slug);
  const [scope, setScope] = useState('me'); // 'me' | 'team'
  const [mode, setMode] = useState('week'); // 'week' | 'month'
  const [anchor, setAnchor] = useState(() => new Date());
  const { from, to, label } = useMemo(() => rangeFor(mode, anchor), [mode, anchor]);

  const [summary, setSummary] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState([]);
  const [showLog, setShowLog] = useState(false);
  const [editLog, setEditLog] = useState(null);
  const [showStart, setShowStart] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [confirm, ConfirmDialogEl] = useConfirm();

  // Client-side filters over the loaded period (the list, not the period totals).
  const [filterProject, setFilterProject] = useState('');
  const [filterBillable, setFilterBillable] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  // Personal scope always pins to the caller; managers can flip to org-wide ("Team").
  const scopeParams = useMemo(
    () => (scope === 'team' && isManager ? {} : { user_id: user?.id }),
    [scope, isManager, user?.id]
  );

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [sumRes, listRes] = await Promise.all([
        timeLogService.summary({ from, to, ...scopeParams }),
        timeLogService.list({ from, to, ...scopeParams }),
      ]);
      setSummary(sumRes?.data ?? null);
      setLogs(Array.isArray(listRes?.data) ? listRes.data : []);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'time' }));
    } finally {
      setLoading(false);
    }
  }, [from, to, scopeParams, toast]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    // Page through every project (the API caps per_page at 100).
    fetchAllPages(projectService.getAll)
      .then(setProjects)
      .catch(() => setProjects([]));
  }, []);

  // Live ticker while a timer runs or a clock-in session is open.
  useEffect(() => {
    if (!activeTimer && !meToday?.session_open) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTimer, meToday?.session_open]);

  // Today's unified picture: Worked (presence) vs Tracked (project time) and the
  // Untracked gap between them, both ticking live.
  const todayStats = useMemo(() => {
    const required = typeof meToday?.required_seconds === 'number' ? meToday.required_seconds : null;
    const closed = meToday?.closed_seconds ?? 0;
    const openStartMs = meToday?.open_started_at ? new Date(meToday.open_started_at).getTime() : null;
    let worked = meToday?.session_open && openStartMs != null
      ? closed + Math.max(0, Math.floor((now - openStartMs) / 1000))
      : (meToday?.worked_seconds ?? 0);
    if (required != null && required > 0 && worked > required) worked = required;

    const todayStr = ymd(new Date());
    let tracked = meToday?.tracked_today_seconds ?? 0;
    if (activeTimer?.started_at) {
      const st = new Date(activeTimer.started_at);
      if (ymd(st) === todayStr) tracked += Math.max(0, Math.floor((now - st.getTime()) / 1000));
    }
    return { worked, tracked, untracked: Math.max(0, worked - tracked), hasEmployee: !!meToday?.has_employee };
  }, [meToday, activeTimer, now]);

  const projectOptions = useMemo(
    () => [{ value: '', label: t('status.noProject') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))],
    [projects]
  );
  const projectFilterOptions = useMemo(
    () => [{ value: '', label: t('myTime.allProjects') }, { value: 'none', label: t('status.noProject') }, ...projects.map((p) => ({ value: String(p.id), label: p.name }))],
    [projects]
  );

  const stats = useMemo(() => {
    const total = summary?.total_seconds ?? 0;
    const billable = summary?.billable_seconds ?? 0;
    return { total, billable, nonBillable: Math.max(0, total - billable) };
  }, [summary]);

  const filteredLogs = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (filterProject === 'none' && l.project_id != null) return false;
      if (filterProject && filterProject !== 'none' && Number(l.project_id) !== Number(filterProject)) return false;
      if (filterBillable === 'billable' && !l.billable) return false;
      if (filterBillable === 'non' && l.billable) return false;
      if (q) {
        const hay = `${l.description || ''} ${l.task || ''} ${l.project || ''} ${l.user || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, filterProject, filterBillable, filterSearch]);

  const filtersActive = filterProject !== '' || filterBillable !== '' || filterSearch.trim() !== '';

  const grouped = useMemo(() => {
    const map = new Map();
    [...filteredLogs]
      .filter((l) => l.started_at)
      .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
      .forEach((l) => {
        const key = ymd(new Date(l.started_at));
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(l);
      });
    return [...map.entries()].map(([date, rows]) => ({
      date,
      rows,
      seconds: rows.reduce((a, l) => a + (Number(l.duration_seconds) || 0), 0),
    }));
  }, [filteredLogs]);

  const canEdit = (l) => Number(l.user_id) === Number(user?.id) || isManager;

  // Row selection (checkbox column + bulk delete). Only deletable rows
  // (your own / a manager's, and not invoiced) can be selected.
  const deletableIds = useMemo(
    () => filteredLogs.filter((l) => canEdit(l) && !l.invoice_id).map((l) => l.id),
    [filteredLogs, user?.id, isManager] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const allSelected = deletableIds.length > 0 && deletableIds.every((id) => selectedIds.has(id));
  const someSelected = deletableIds.some((id) => selectedIds.has(id)) && !allSelected;

  // Drop selections that fall out of the current filtered set.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(filteredLogs.map((l) => l.id));
      const next = new Set([...prev].filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [filteredLogs]);

  const toggleOne = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleAll = () => setSelectedIds(allSelected ? new Set() : new Set(deletableIds));

  const handleBulkDelete = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    const ok = await confirm({
      title: t('myTime.deleteEntriesTitle'),
      message: t('myTime.deleteEntriesMessage', { count: ids.length }),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await Promise.all(ids.map((id) => timeLogService.remove(id)));
      toast.success(t('myTime.entriesDeleted', { count: ids.length }));
      setSelectedIds(new Set());
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'time entries' }));
    }
  };

  const handleStop = async () => {
    if (!activeTimer?.id) return;
    try {
      await timeLogService.stop(activeTimer.id);
      setActiveTimer(null);
      refreshActiveTimer();
      toast.success(t('myTime.timerStopped'));
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'timer' }));
    }
  };

  const handleDelete = async (l) => {
    if (!l?.id) return;
    const ok = await confirm({
      title: t('myTime.deleteEntryTitle'),
      message: t('myTime.deleteEntryMessage'),
      confirmLabel: tc('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await timeLogService.remove(l.id);
      toast.success(t('myTime.entryDeleted'));
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'time entry' }));
    }
  };

  return (
    <div className="space-y-4">
      {/* Top: today's presence (left) sits beside the timesheet controls + totals
          (right) so the row reads as one balanced band instead of a lonely card. */}
      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <CheckInOutCard meToday={meToday} onChange={setMeToday} compact />
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2">
          {/* period scope + primary actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                <Tooltip title={t('myTime.previous')} description={t('myTime.previousDescription')}>
                  <button type="button" onClick={() => setAnchor((a) => shiftAnchor(mode, a, -1))} className="flex h-8 w-8 items-center justify-center rounded-s-lg text-slate-500 hover:bg-slate-50" aria-label={t('myTime.previous')}>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                  </button>
                </Tooltip>
                <span className="min-w-[8.5rem] border-x border-slate-200 px-2 text-center text-sm font-semibold text-slate-800">{label}</span>
                <Tooltip title={t('myTime.next')} description={t('myTime.nextDescription')}>
                  <button type="button" onClick={() => setAnchor((a) => shiftAnchor(mode, a, 1))} className="flex h-8 w-8 items-center justify-center rounded-e-lg text-slate-500 hover:bg-slate-50" aria-label={t('myTime.next')}>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                  </button>
                </Tooltip>
              </div>
              <Tooltip title={t('myTime.today')} description={t('myTime.todayDescription')}>
                <button type="button" onClick={() => setAnchor(new Date())} className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50">{t('myTime.today')}</button>
              </Tooltip>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {['week', 'month'].map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${mode === m ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{t(`myTime.${m}`)}</button>
                ))}
              </div>
              {isManager ? (
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {[['me', t('myTime.me')], ['team', t('myTime.team')]].map(([v, lbl]) => (
                    <button key={v} type="button" onClick={() => setScope(v)} className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${scope === v ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{lbl}</button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {!activeTimer && (
                <Tooltip title={t('myTime.startTimerTitle')} description={t('myTime.startTimerDescription')}>
                  <span className="inline-flex">
                    <Button variant="secondary" size="sm" onClick={() => setShowStart(true)}>{t('myTime.startTimer')}</Button>
                  </span>
                </Tooltip>
              )}
              <Tooltip title={t('myTime.logTime')} description={t('myTime.logTimeDescription')}>
                <span className="inline-flex">
                  <Button size="sm" onClick={() => { setEditLog(null); setShowLog(true); }}>{t('myTime.logTime')}</Button>
                </span>
              </Tooltip>
            </div>
          </div>
          {/* totals for the selected period */}
          <div className="grid flex-1 content-center grid-cols-2 gap-2 p-4 sm:grid-cols-4">
            <StatTile label={t('status.total')} value={formatHM(stats.total)} tone="slate" />
            <StatTile label={t('myTime.billable')} value={formatHM(stats.billable)} tone="emerald" />
            <StatTile label={t('myTime.nonBillable')} value={formatHM(stats.nonBillable)} tone="amber" />
            <StatTile label={t('myTime.entries')} value={String(logs.length)} tone="primary" />
          </div>
        </div>
      </div>

      {/* Today — one clock: presence (Worked) vs project time (Tracked) and the gap */}
      {todayStats.hasEmployee ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800">{t('myTime.today')}</h3>
            <span className="text-[11px] text-slate-400">{t('myTime.presenceVsTracked')}</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <StatTile label={t('myTime.worked')} value={formatHM(todayStats.worked)} tone="slate" />
            <StatTile label={t('myTime.tracked')} value={formatHM(todayStats.tracked)} tone="emerald" />
            <StatTile label={t('myTime.untracked')} value={formatHM(todayStats.untracked)} tone="amber" />
          </div>
        </div>
      ) : null}

      {/* active timer */}
      {activeTimer && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/60 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 animate-ping" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>
            <div className="min-w-0">
              <div className="font-mono text-lg font-semibold tabular-nums text-slate-900">{formatHMS((now - new Date(activeTimer.started_at).getTime()) / 1000)}</div>
              <div className="truncate text-xs text-slate-500">
                {activeTimer.project ? activeTimer.project : t('status.noProject')}
                {activeTimer.task ? ` · ${activeTimer.task}` : ''}
                {activeTimer.description ? ` — ${activeTimer.description}` : ''}
              </div>
            </div>
          </div>
          <Tooltip title={t('myTime.stop')} description={t('myTime.stopDescription')}>
            <button type="button" onClick={handleStop} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700">
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1" /></svg>{t('myTime.stop')}
            </button>
          </Tooltip>
        </div>
      )}

      {/* by-project breakdown */}
      {summary?.by_project?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-800">{t('myTime.byProject')}</h3>
          <ul className="space-y-1.5">
            {summary.by_project.map((p) => {
              const pct = stats.total > 0 ? Math.round((p.seconds / stats.total) * 100) : 0;
              return (
                <li key={p.project_id ?? 'none'} className="flex items-center gap-3 text-sm">
                  <span className="w-40 truncate text-slate-700">{p.project || t('status.noProject')}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full rounded-full bg-primary-500" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-16 text-end font-medium tabular-nums text-slate-700">{formatHM(p.seconds)}</span>
                  {p.billable_seconds > 0 ? <span className="w-20 text-end text-xs text-emerald-600">{t('myTime.billableShort', { time: formatHM(p.billable_seconds) })}</span> : <span className="w-20" />}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* team breakdown (manager scope) */}
      {scope === 'team' && summary?.by_user?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-800">{t('myTime.byTeammate')}</h3>
          <ul className="space-y-1.5">
            {summary.by_user.map((u) => (
              <li key={u.user_id} className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-slate-700">{u.user || t('status.unknown')}</span>
                <span className="font-medium tabular-nums text-slate-700">{formatHM(u.seconds)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* entries: filters + day-grouped list */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-4 py-3">
          <div className="w-44">
            <Select label={t('myTime.project')} id="mt-f-project" options={projectFilterOptions} value={filterProject} onChange={(e) => setFilterProject(e.target.value)} />
          </div>
          <div className="w-40">
            <Select label={t('myTime.billable')} id="mt-f-billable" options={BILLABLE_OPTIONS} value={filterBillable} onChange={(e) => setFilterBillable(e.target.value)} />
          </div>
          <div className="min-w-[12rem] flex-1">
            <Input label={tc('actions.search')} id="mt-f-search" value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} placeholder={t('myTime.searchPlaceholder')} />
          </div>
          {filtersActive ? (
            <Tooltip title={tc('actions.clearFilters')} description={t('myTime.clearFiltersDescription')}>
              <span className="inline-flex">
                <Button variant="secondary" size="sm" onClick={() => { setFilterProject(''); setFilterBillable(''); setFilterSearch(''); }}>{tc('actions.clearAll')}</Button>
              </span>
            </Tooltip>
          ) : null}
        </div>

        {selectedIds.size > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-primary-50/60 px-4 py-2">
            <span className="text-sm font-medium text-slate-700">{t('myTime.selectedCount', { count: selectedIds.size })}</span>
            <div className="flex items-center gap-2">
              <Tooltip title={t('myTime.clearSelection')} description={t('myTime.clearSelectionDescription')}>
                <button type="button" onClick={() => setSelectedIds(new Set())} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">{tc('actions.clearAll')}</button>
              </Tooltip>
              <Tooltip title={tc('actions.delete')} description={t('myTime.deleteDescription')}>
                <button type="button" onClick={handleBulkDelete} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  {tc('actions.delete')}
                </button>
              </Tooltip>
            </div>
          </div>
        ) : null}

        {loading ? (
          <LoadingState message={tc('actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
        ) : grouped.length === 0 ? (
          <EmptyState
            title={filtersActive ? t('myTime.noEntriesMatch') : t('myTime.noTimeLogged')}
            description={filtersActive ? t('myTime.tryClearingFilters') : t('myTime.startOrLog')}
          />
        ) : (
          <div className="thin-scrollbar overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-slate-50/95">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="w-10 border-b border-slate-200 px-3 py-2 text-start">
                    <Checkbox checked={allSelected} indeterminate={someSelected} onChange={toggleAll} aria-label={t('myTime.selectAllEntries')} />
                  </th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start">{t('myTime.description')}</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start">{t('myTime.project')}</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start">{t('myTime.when')}</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-start">{t('status.statusLabel')}</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-end">{t('myTime.duration')}</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-end"><span className="sr-only">{t('myTime.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {grouped.map((g) => (
                  <Fragment key={g.date}>
                    {/* day separator + subtotal, spanning the full row */}
                    <tr>
                      <th colSpan={7} className="border-b border-slate-200 bg-slate-50/70 px-3 py-1.5 text-start">
                        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <span>{dayLabel(g.date)}</span>
                          <span className="tabular-nums text-slate-600">{formatHM(g.seconds)}</span>
                        </div>
                      </th>
                    </tr>
                    {g.rows.map((l) => {
                      const editable = canEdit(l) && !l.invoice_id;
                      return (
                        <tr key={l.id} className="crm-table-row">
                          <td className="w-10 border-b border-slate-100 px-3 py-2 align-top">
                            {editable ? (
                              <Checkbox checked={selectedIds.has(l.id)} onChange={() => toggleOne(l.id)} aria-label={t('myTime.selectEntry')} />
                            ) : null}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-2 align-top">
                            <p className="font-medium text-slate-800">{l.task || l.description || l.project || '—'}</p>
                            {scope === 'team' && l.user ? <p className="text-xs text-slate-400">{l.user}</p> : null}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-2 text-slate-600">{l.project || t('status.noProject')}</td>
                          <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2 text-slate-500">
                            {formatDateTime(l.started_at)}{l.ended_at ? ` – ${timeOnly(l.ended_at)}` : ''}
                          </td>
                          <td className="border-b border-slate-100 px-3 py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {l.billable ? <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">{t('myTime.billable')}</span> : null}
                              {l.invoice_id ? <span className="rounded bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">{t('myTime.invoiced')}</span> : null}
                              {!l.billable && !l.invoice_id ? <span className="text-xs text-slate-300">—</span> : null}
                            </div>
                          </td>
                          <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2 text-end font-medium tabular-nums text-slate-700">
                            {l.ended_at ? formatHM(l.duration_seconds) : <span className="text-emerald-600">{t('myTime.running')}</span>}
                          </td>
                          <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2 text-end">
                            {l.invoice_id ? (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-300" title={t('myTime.invoicedLocked')}>
                                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 11v4m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zM8 9V7a4 4 0 118 0v2" /></svg>
                                {t('myTime.locked')}
                              </span>
                            ) : editable ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <Tooltip title={tc('actions.edit')} description={t('myTime.editDescription')}>
                                  <button type="button" onClick={() => { setEditLog(l); setShowLog(true); }} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-primary-50 hover:text-primary-600">{tc('actions.edit')}</button>
                                </Tooltip>
                                <Tooltip title={tc('actions.delete')} description={t('myTime.deleteEntryDescription')}>
                                  <button type="button" onClick={() => handleDelete(l)} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-rose-50 hover:text-rose-600">{tc('actions.delete')}</button>
                                </Tooltip>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <StartTimerModal
        isOpen={showStart}
        onClose={() => setShowStart(false)}
        projectOptions={projectOptions}
        onStarted={(started) => { setActiveTimer(started); setShowStart(false); toast.success(t('myTime.timerStarted')); fetchData(); refreshMeToday(); }}
        onError={(m) => toast.error(m)}
      />
      <LogTimeModal
        isOpen={showLog}
        onClose={() => { setShowLog(false); setEditLog(null); }}
        editLog={editLog}
        isManager={isManager}
        projectOptions={projectOptions}
        onSaved={() => { setShowLog(false); toast.success(editLog ? t('myTime.entryUpdated') : t('myTime.timeLogged')); setEditLog(null); fetchData(); }}
        onError={(m) => toast.error(m)}
      />
      <ConfirmDialogEl />
    </div>
  );
}

function StatTile({ label, value, tone }) {
  const tones = {
    slate: 'text-slate-900', emerald: 'text-emerald-700', amber: 'text-amber-700', primary: 'text-primary-700',
  };
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums ${tones[tone] || tones.slate}`}>{value}</p>
    </div>
  );
}


function LogTimeModal({ isOpen, onClose, editLog, isManager, projectOptions, onSaved, onError }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const isEdit = !!editLog;
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [startedAt, setStartedAt] = useState('');
  const [endedAt, setEndedAt] = useState('');
  const [billable, setBillable] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const nowD = new Date();
    const hourAgo = new Date(nowD.getTime() - 3600 * 1000);
    if (editLog) {
      setProjectId(editLog.project_id ? String(editLog.project_id) : '');
      setDescription(editLog.description || '');
      setStartedAt(editLog.started_at ? toLocalInputValue(editLog.started_at) : toLocalInputValue(hourAgo));
      setEndedAt(editLog.ended_at ? toLocalInputValue(editLog.ended_at) : toLocalInputValue(nowD));
      setBillable(!!editLog.billable);
    } else {
      setProjectId('');
      setDescription('');
      setStartedAt(toLocalInputValue(hourAgo));
      setEndedAt(toLocalInputValue(nowD));
      setBillable(false);
    }
    setSubmitting(false);
  }, [isOpen, editLog]);

  const save = async () => {
    if (submitting) return;
    if (!startedAt || !endedAt) { onError?.(t('myTime.bothTimesRequired')); return; }
    const s = new Date(startedAt); const e = new Date(endedAt);
    if (e < s) { onError?.(t('myTime.endAfterStart')); return; }
    setSubmitting(true);
    const payload = {
      project_id: projectId ? Number(projectId) : null,
      description: description.trim() || null,
      started_at: s.toISOString(),
      ended_at: e.toISOString(),
      billable,
    };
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

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? t('myTime.editEntry') : t('myTime.logTime')} size="lg" placement="right"
      footer={<><Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button><Button onClick={save} disabled={submitting}>{submitting ? tc('actions.saving') : (isEdit ? t('myTime.saveChanges') : t('myTime.logTime'))}</Button></>}>
      <div className="space-y-4">
        <Select label={t('myTime.projectOptional')} id="mt-log-project" options={projectOptions} value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        <Input label={t('myTime.description')} id="mt-log-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('myTime.workedOnPlaceholder')} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={t('myTime.startedAt')} id="mt-log-start" type="datetime-local" required value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
          <Input label={t('myTime.endedAt')} id="mt-log-end" type="datetime-local" required value={endedAt} onChange={(e) => setEndedAt(e.target.value)} />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700"><Checkbox checked={billable} onChange={(e) => setBillable(e.target.checked)} aria-label={t('myTime.billable')} />{t('myTime.billable')}</label>
      </div>
    </Modal>
  );
}
