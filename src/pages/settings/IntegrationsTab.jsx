import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Button, Spinner } from '../../components';
import { clearGmailReturn, peekGmailReturn } from '../../utils/gmailReturn';
import BrandLogo from '../../components/ui/BrandLogo';
import googleService from '../../services/googleService';
import todoGoalService from '../../services/todoGoalService';
import ApiAccessPanel from './ApiAccessPanel';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';

function LockIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 1 1 8 0v3" />
    </svg>
  );
}

/** A copyable URL row used by the MCP/API connector card. */
function UrlRow({ label, value, copied, onCopy }) {
  const { t } = useTranslation('settings');
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 ring-1 ring-slate-200">
          {value}
        </code>
        <Button type="button" size="sm" variant="secondary" className="shrink-0" onClick={onCopy}>
          {copied ? t('common:actions.copied') : t('common:actions.copy')}
        </Button>
      </div>
    </div>
  );
}

// nexCRM task stages the user maps onto their 2do statuses (must match the
// backend Task vocabulary: todo / pending / due / completed / failed / cancelled).
const CRM_TASK_STATUSES = [
  { value: 'todo', labelKey: 'integrations.taskStatus.todo' },
  { value: 'pending', labelKey: 'integrations.taskStatus.pending' },
  { value: 'due', labelKey: 'integrations.taskStatus.due' },
  { value: 'completed', labelKey: 'integrations.taskStatus.completed' },
  { value: 'failed', labelKey: 'integrations.taskStatus.failed' },
  { value: 'cancelled', labelKey: 'integrations.taskStatus.cancelled' },
];

// Auto-match each nexCRM stage to a 2do status by normalized name (with a few
// synonyms) so the mapping is pre-filled by default instead of "— not mapped —".
const STATUS_SYNONYMS = {
  todo: ['todo', 'open', 'backlog', 'new', 'notstarted', 'inbox'],
  pending: ['pending', 'inprogress', 'doing', 'active', 'started', 'wip', 'ongoing'],
  due: ['due', 'overdue', 'inreview', 'review', 'blocked', 'waiting'],
  completed: ['completed', 'complete', 'done', 'closed', 'finished'],
  failed: ['failed', 'fail', 'notdone', 'missed', 'unsuccessful'],
  cancelled: ['cancelled', 'canceled', 'wontdo', 'dropped', 'abandoned', 'archived'],
};
const normStatus = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
function autoMatchStatusMap(crmStatuses, tgStatuses) {
  const list = Array.isArray(tgStatuses) ? tgStatuses : [];
  const label = (s) => normStatus(s?.label ?? s?.name);
  const map = {};
  for (const crm of crmStatuses) {
    const wanted = STATUS_SYNONYMS[crm.value] || [normStatus(crm.value)];
    let hit = list.find((s) => label(s) === normStatus(i18n.t(crm.labelKey)) || label(s) === normStatus(crm.value));
    if (!hit) hit = list.find((s) => wanted.includes(label(s)));
    if (!hit && crm.value === 'completed') hit = list.find((s) => s?.isCompletedType);
    if (hit?.id != null) map[crm.value] = hit.id;
  }
  return map;
}

export default function IntegrationsTab() {
  const { t } = useTranslation('settings');
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [connecting, setConnecting] = useState(false);

  // ChatGPT / API connector — initiated from ChatGPT's side, so we surface the
  // connection URLs + a setup guide rather than a Connect button.
  const backendOrigin = (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/$/, '');
  const mcpUrl = `${backendOrigin}/mcp/nexcrm`;
  const openapiUrl = `${backendOrigin}/api/v1/openapi.json`;
  const [showSetup, setShowSetup] = useState(false);
  const [setupTab, setSetupTab] = useState('chatgpt');
  const [copied, setCopied] = useState(null);
  const copy = (text, key) => {
    if (!navigator.clipboard?.writeText) {
      toast.error(t('integrations.copyUnavailable'));
      return;
    }
    navigator.clipboard.writeText(text)
      .then(() => {
        setCopied(key);
        setTimeout(() => setCopied(null), 1500);
        toast.success(t('integrations.copiedToClipboard'));
      })
      .catch(() => toast.error(t('integrations.copyFailed')));
  };

  // Todo app (todo-goal)
  const [todoStatus, setTodoStatus] = useState(null);
  const [todoLoading, setTodoLoading] = useState(true);
  const [todoConnecting, setTodoConnecting] = useState(false);
  const [todoDisconnecting, setTodoDisconnecting] = useState(false);
  const [todoSavingScope, setTodoSavingScope] = useState(false);
  const [showStatusMap, setShowStatusMap] = useState(false);
  const [todoStatusList, setTodoStatusList] = useState(null);
  const [statusListLoading, setStatusListLoading] = useState(false);
  const [statusMap, setStatusMap] = useState({}); // { crmStatus: tgStatusId }
  const [savingStatusMap, setSavingStatusMap] = useState(false);
  const [resyncLoading, setResyncLoading] = useState(false);

  // Where to send the user back to once Google is connected (set by the Gmail
  // compose modal's Connect button; see utils/gmailReturn).
  const navigate = useNavigate();
  const [gmailReturn, setGmailReturn] = useState(null);
  const continueSending = () => {
    const target = gmailReturn?.url;
    clearGmailReturn();
    setGmailReturn(null);
    if (target) navigate(target);
  };

  useEffect(() => {
    // Unified Google connect (one consent for Gmail + Calendar + Drive). The old
    // per-service params are still honoured in case an old flow redirects back.
    const googleParam = searchParams.get('google');
    const gmailParam = searchParams.get('gmail');
    const calParam = searchParams.get('calendar');
    const driveParam = searchParams.get('drive');
    if ([googleParam, gmailParam, calParam, driveParam].includes('connected')) {
      toast.success(t('integrations.googleConnected'));
      // Sent here from a Send dialog (quote / invoice / record email) that needed
      // Gmail? Offer the way back instead of making them find the record again.
      setGmailReturn(peekGmailReturn());
    } else if ([googleParam, gmailParam, calParam, driveParam].includes('error')) {
      toast.error(t('integrations.googleConnectFailed'));
    }

    const todoParam = searchParams.get('todo_goal');
    if (todoParam === 'connected') toast.success(t('integrations.todoConnected'));
    else if (todoParam === 'error') toast.error(t('integrations.todoConnectFailed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Unified Google status (Gmail + Calendar + Drive in one connection).
  // A failed status fetch must be distinguishable from "not connected" — an
  // already-connected user shown a Connect button reads as disconnected.
  const [googleError, setGoogleError] = useState(false);
  const [todoError, setTodoError] = useState(false);

  const loadGoogleStatus = useCallback(() => {
    setLoading(true);
    setGoogleError(false);
    googleService.getStatus()
      .then((res) => setStatus(res.data?.data ?? res.data))
      .catch(() => { setStatus(null); setGoogleError(true); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadGoogleStatus(); }, [loadGoogleStatus]);

  const loadTodoStatus = useCallback(() => {
    setTodoLoading(true);
    setTodoError(false);
    todoGoalService.getStatus()
      .then((res) => setTodoStatus(res.data?.data ?? res.data))
      .catch(() => { setTodoStatus(null); setTodoError(true); })
      .finally(() => setTodoLoading(false));
  }, []);

  useEffect(() => { loadTodoStatus(); }, [loadTodoStatus]);

  const statusErrorBanner = (onRetry) => (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      <span>{t('integrations.statusLoadFailed')}</span>
      <button type="button" onClick={onRetry} className="font-medium underline">{t('common:actions.retry')}</button>
    </div>
  );

  // Deep-link to a specific integration card (?section=google|todo) — e.g. from
  // the account "Complete Your Setup" checklist — and scroll it into view.
  useEffect(() => {
    const section = searchParams.get('section');
    if (!section) return undefined;
    const t = setTimeout(() => {
      document.getElementById(`integration-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
    return () => clearTimeout(t);
  }, [searchParams]);

  const handleTodoConnect = async () => {
    setTodoConnecting(true);
    try {
      const res = await todoGoalService.getAuthorizeUrl();
      const url = res.data?.data?.authorize_url ?? res.data?.authorize_url;
      if (url) window.location.href = url;
      else { toast.error(t('integrations.todoStartFailed')); setTodoConnecting(false); }
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.todoStartFailed') }));
      setTodoConnecting(false);
    }
  };

  const handleTodoDisconnect = async () => {
    const ok = await confirm({
      title: t('integrations.disconnectTodoTitle'),
      message: t('integrations.disconnectTodoMessage'),
      confirmLabel: t('integrations.disconnect'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setTodoDisconnecting(true);
    try {
      await todoGoalService.disconnect();
      setTodoStatus((s) => ({ ...s, connected: false, needs_reconnect: false, account_label: null }));
      toast.success(t('integrations.todoDisconnected'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.todoDisconnectFailed') }));
    } finally {
      setTodoDisconnecting(false);
    }
  };

  const handleTodoScope = async (scope) => {
    const prevScope = todoStatus?.sync_scope;
    if (scope === prevScope) return;
    setTodoSavingScope(true);
    // Optimistically move the radio, then revert it on failure.
    setTodoStatus((s) => ({ ...s, sync_scope: scope }));
    try {
      await todoGoalService.updateSettings({ sync_scope: scope });
    } catch (err) {
      setTodoStatus((s) => ({ ...s, sync_scope: prevScope }));
      toast.error(getErrorMessage(err, { fallback: t('integrations.syncModeFailed') }));
    } finally {
      setTodoSavingScope(false);
    }
  };

  const toggleStatusMap = async () => {
    const next = !showStatusMap;
    setShowStatusMap(next);
    if (next && todoStatusList === null) {
      setStatusListLoading(true);
      try {
        const res = await todoGoalService.getStatuses();
        const raw = res.data?.data ?? res.data ?? [];
        const statuses = Array.isArray(raw) ? raw : (raw.items ?? raw.statuses ?? []);
        setTodoStatusList(statuses);
        // Pre-fill: the user's SAVED mapping wins; auto-match fills any unmapped
        // stage. (prev = edits made this session, kept on top.)
        const saved = (todoStatus?.status_map && typeof todoStatus.status_map === 'object') ? todoStatus.status_map : {};
        const auto = autoMatchStatusMap(CRM_TASK_STATUSES, statuses);
        setStatusMap((prev) => ({ ...auto, ...saved, ...prev }));
        // If the user has never saved a mapping, persist these sensible defaults
        // once so status sync works without them having to click Save.
        if (!todoStatus?.has_status_map && Object.keys(auto).length) {
          const tgToCrm = {};
          for (const [crm, tg] of Object.entries(auto)) { if (tg && !tgToCrm[tg]) tgToCrm[tg] = crm; }
          try {
            await todoGoalService.updateSettings({ status_map: { crm_to_tg: auto, tg_to_crm: tgToCrm } });
            setTodoStatus((s) => ({ ...s, has_status_map: true }));
          } catch { /* non-fatal — the user can still Save manually */ }
        }
      } catch (err) {
        setTodoStatusList([]);
        toast.error(getErrorMessage(err, { fallback: t('integrations.statusesLoadFailed') }));
      } finally {
        setStatusListLoading(false);
      }
    }
  };

  const handleResyncAll = async () => {
    setResyncLoading(true);
    try {
      const res = await todoGoalService.resyncAll();
      const data = res.data?.data ?? res.data;
      const p = data?.projects ?? 0;
      const taskCount = data?.tasks ?? 0;
      toast.success(`${t('integrations.resyncProjects', { count: p })} ${t('integrations.resyncTasks', { count: taskCount })} ${t('integrations.resyncSuffix')}`);
      loadTodoStatus(); // sync mode flips to "Sync all"
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.resyncFailed') }));
    } finally {
      setResyncLoading(false);
    }
  };

  const handleSaveStatusMap = async () => {
    setSavingStatusMap(true);
    try {
      // Build crm→tg, then derive the inverse tg→crm.
      const crmToTg = { ...statusMap };
      const tgToCrm = {};
      for (const [crm, tg] of Object.entries(crmToTg)) {
        if (tg && !tgToCrm[tg]) tgToCrm[tg] = crm;
      }
      await todoGoalService.updateSettings({ status_map: { crm_to_tg: crmToTg, tg_to_crm: tgToCrm } });
      setTodoStatus((s) => ({ ...s, has_status_map: true }));
      toast.success(t('integrations.mappingSaved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.mappingSaveFailed') }));
    } finally {
      setSavingStatusMap(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await googleService.getAuthorizeUrl();
      const url = res.data?.data?.authorize_url ?? res.data?.authorize_url;
      if (url) window.location.href = url;
      else { toast.error(t('integrations.googleStartFailed')); setConnecting(false); }
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.googleStartFailed') }));
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    const ok = await confirm({
      title: t('integrations.disconnectGoogleTitle'),
      message: t('integrations.disconnectGoogleMessage'),
      confirmLabel: 'Disconnect',
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setDisconnecting(true);
    try {
      await googleService.disconnect();
      toast.success(t('integrations.googleDisconnected'));
      loadGoogleStatus();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('integrations.googleDisconnectFailed') }));
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div className="w-full space-y-3">
      <div id="integration-google" className="scroll-mt-3">
      <Card>
        {googleError && statusErrorBanner(loadGoogleStatus)}
        {gmailReturn && status?.connected && status.can_send !== false && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-xs text-emerald-800">
              <span className="font-semibold">{t('integrations.gmailConnected')}</span> {t('integrations.gmailConnectedSend', { label: gmailReturn.label || t('integrations.yourEmail') })}
            </p>
            <Button type="button" size="sm" onClick={continueSending}>{t('integrations.continueSending')}</Button>
          </div>
        )}
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white p-2 shadow-sm">
            <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden="true">
              <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z" />
              <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z" />
              <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34A21.99 21.99 0 0 0 2 24c0 3.55.85 6.91 2.34 9.88l7.35-5.7z" />
              <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z" />
            </svg>
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900">{t('integrations.google')}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('integrations.googleDescription')}</p>

            {loading ? (
              <p className="mt-2 text-xs text-slate-400">{t('integrations.checkingConnection')}</p>
            ) : status && status.configured === false ? (
              <span className="mt-2 inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                {t('integrations.googleNotConfigured')}
              </span>
            ) : status?.connected ? (
              <div className="mt-2">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" />
                  <span className="text-sm font-semibold text-green-700">{t('integrations.connected')}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    className="ms-2"
                    onClick={handleDisconnect}
                    disabled={disconnecting}
                  >
                    {disconnecting ? t('integrations.disconnecting') : t('integrations.disconnect')}
                  </Button>
                </div>
                {status.google_email && (
                  <p className="mt-0.5 text-xs text-slate-500">{status.google_email}</p>
                )}
                <ul className="mt-3 space-y-1.5">
                  {[
                    { key: 'gmail', labelKey: 'integrations.capabilityGmail', icon: '/gmail.svg', ok: status.capabilities?.gmail },
                    { key: 'calendar', labelKey: 'integrations.capabilityCalendar', icon: '/google-calendar.svg', ok: status.capabilities?.calendar },
                    { key: 'drive', labelKey: 'integrations.capabilityDrive', icon: '/google-drive.svg', ok: status.capabilities?.drive },
                  ].map((c) => (
                    <li key={c.key} className="flex items-center gap-2 text-xs">
                      <img src={c.icon} alt="" className="h-4 w-4 object-contain" />
                      <span className="text-slate-600">{t(c.labelKey)}</span>
                      {c.ok ? <span className="font-semibold text-green-600">✓</span> : <span className="text-slate-300">—</span>}
                    </li>
                  ))}
                </ul>
                {(status.can_send === false || !status.capabilities?.calendar || !status.capabilities?.drive) && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                    <p className="text-xs text-amber-800">
                      {t('integrations.googleFeaturesMissing')}
                    </p>
                    <Button size="sm" variant="secondary" className="mt-2" onClick={handleConnect} disabled={connecting}>
                      {connecting ? t('integrations.redirecting') : t('integrations.reconnectGoogle')}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-2">
                <Button size="sm" onClick={handleConnect} disabled={connecting}>
                  {connecting ? t('integrations.redirectingToGoogle') : t('integrations.connectGoogle')}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
      </div>

      {/* Todo app (todo-goal) card */}
      <div id="integration-todo" className="scroll-mt-4">
      <Card>
        {todoError && statusErrorBanner(loadTodoStatus)}
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white p-1.5 shadow-sm">
            <img src="/2do-logo.png" alt="2do.tech" className="h-full w-full object-contain" />
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900">2do.tech</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('integrations.todoDescription')}</p>

            {todoLoading ? (
              <p className="mt-2 text-xs text-slate-400">Checking connection…</p>
            ) : todoStatus && todoStatus.configured === false ? (
              <span className="mt-2 inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                {t('integrations.notConfigured')}
              </span>
            ) : todoStatus?.needs_reconnect ? (
              <div className="mt-2">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                  <span className="text-sm font-semibold text-amber-700">{t('integrations.reconnectNeeded')}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{t('integrations.todoAuthExpired')}</p>
                <div className="mt-2">
                  <Button size="sm" onClick={handleTodoConnect} disabled={todoConnecting}>
                    {todoConnecting ? t('integrations.redirectingToTodo') : t('integrations.reconnectTodo')}
                  </Button>
                </div>
              </div>
            ) : todoStatus?.connected ? (
              <div className="mt-2">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" />
                  <span className="text-sm font-semibold text-green-700">Connected</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    className="ms-2"
                    onClick={handleTodoDisconnect}
                    disabled={todoDisconnecting}
                  >
                    {todoDisconnecting ? t('integrations.disconnecting') : t('integrations.disconnect')}
                  </Button>
                </div>
                {todoStatus.account_label && (
                  <p className="mt-0.5 text-xs text-slate-500">{todoStatus.account_label}</p>
                )}

                {/* Sync mode — master switch vs per-project sharing */}
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('integrations.syncMode')}</p>
                  <div className="mt-1.5 space-y-1.5">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="radio"
                        name="todo-sync-scope"
                        className="mt-0.5"
                        checked={todoStatus.sync_scope === 'all'}
                        disabled={todoSavingScope}
                        onChange={() => handleTodoScope('all')}
                      />
                      <span className="text-xs text-slate-600">
                        <b className="text-slate-800">{t('integrations.syncAll')}</b> {t('integrations.syncAllHint')}
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="radio"
                        name="todo-sync-scope"
                        className="mt-0.5"
                        checked={todoStatus.sync_scope !== 'all'}
                        disabled={todoSavingScope}
                        onChange={() => handleTodoScope('selected')}
                      />
                      <span className="text-xs text-slate-600">
                        <b className="text-slate-800">{t('integrations.syncSelected')}</b> {t('integrations.syncSelectedHint')}
                      </span>
                    </label>
                  </div>
                </div>

                {/* Resync everything — backfill all my projects + tasks into 2do */}
                <div className="mt-3">
                  <Button size="sm" onClick={handleResyncAll} disabled={resyncLoading}>
                    {resyncLoading ? t('integrations.resyncing') : t('integrations.resyncAll')}
                  </Button>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {t('integrations.resyncHint')}
                  </p>
                </div>

                {/* Status mapping */}
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={toggleStatusMap}
                    className="text-xs font-medium text-primary-600 hover:text-primary-800"
                  >
                    {showStatusMap ? t('integrations.hideMapping') : (todoStatus.has_status_map ? t('integrations.editMapping') : t('integrations.mapStatuses'))}
                  </button>

                  {showStatusMap && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-xs text-slate-500">{t('integrations.mappingDescription')}</p>
                      {statusListLoading ? (
                        <span className="mt-2 inline-flex items-center gap-2 text-xs text-slate-400"><Spinner className="h-3.5 w-3.5" />{t('integrations.loadingStatuses')}</span>
                      ) : !todoStatusList?.length ? (
                        <p className="mt-2 text-xs text-slate-400">{t('integrations.noStatuses')}</p>
                      ) : (
                        <>
                          <div className="mt-2 space-y-2">
                            {CRM_TASK_STATUSES.map((crm) => (
                              <div key={crm.value} className="flex items-center gap-2">
                                <span className="w-28 shrink-0 text-xs text-slate-600">{t(crm.labelKey)}</span>
                                <span className="text-slate-300">→</span>
                                <select
                                  aria-label={t('integrations.mapAria', { status: t(crm.labelKey) })}
                                  className="flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700"
                                  value={statusMap[crm.value] ?? ''}
                                  onChange={(e) => setStatusMap((m) => ({ ...m, [crm.value]: e.target.value }))}
                                >
                                  <option value="">{t('integrations.notMapped')}</option>
                                  {todoStatusList.map((s) => (
                                    <option key={s.id} value={s.id}>{s.label}{s.isCompletedType ? t('integrations.completedSuffix') : ''}</option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3">
                            <Button size="sm" onClick={handleSaveStatusMap} disabled={savingStatusMap}>
                              {savingStatusMap ? t('common:actions.saving') : t('integrations.saveMapping')}
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-2">
                <Button size="sm" onClick={handleTodoConnect} disabled={todoConnecting}>
                  {todoConnecting ? t('integrations.redirectingToTodo') : t('integrations.connectTodo')}
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
      </div>

      {/* API tokens & webhooks (ecosystem layer) */}
      <ApiAccessPanel />

      {/* MCP & API connector card */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white p-1.5 shadow-sm">
            <BrandLogo variant="mark" className="h-full w-full" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900">{t('integrations.mcpTitle')}</p>
              <span className="inline-flex items-center rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-600">OAuth 2.0</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" /> {t('integrations.available')}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {t('integrations.mcpDescription')}
            </p>

            {/* No-API-key reassurance — answers "where is the secret key?" */}
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-primary-50 px-3 py-2 ring-1 ring-primary-100">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
              <p className="text-[11px] leading-relaxed text-primary-800">
                {t('integrations.noApiKey')}
              </p>
            </div>

            {/* Connection endpoints */}
            <div className="mt-3 space-y-2.5">
              <UrlRow
                label={t('integrations.mcpUrlLabel')}
                value={mcpUrl}
                copied={copied === 'mcp'}
                onCopy={() => copy(mcpUrl, 'mcp')}
              />
              <UrlRow
                label={t('integrations.openapiUrlLabel')}
                value={openapiUrl}
                copied={copied === 'openapi'}
                onCopy={() => copy(openapiUrl, 'openapi')}
              />
            </div>

            <div className="mt-3">
              <Button size="sm" onClick={() => setShowSetup((s) => !s)}>
                {showSetup ? t('integrations.hideSetupGuide') : t('integrations.setupGuide')}
              </Button>
            </div>

            {showSetup && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                {/* Tabs */}
                <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                  {[
                    { key: 'chatgpt', label: 'ChatGPT' },
                    { key: 'claude', label: 'Claude' },
                    { key: 'developers', labelKey: 'integrations.developers' },
                  ].map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setSetupTab(option.key)}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                        setupTab === option.key ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {option.labelKey ? t(option.labelKey) : option.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 text-xs leading-relaxed text-slate-600">
                  {setupTab === 'chatgpt' && (
                    <div>
                      <p className="font-semibold text-slate-800">{t('integrations.chatgptTitle')}</p>
                      <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                        <li>{t('integrations.chatgptStep1')}</li>
                        <li>{t('integrations.chatgptStep2')}</li>
                        <li>{t('integrations.chatgptStep3')}</li>
                        <li>{t('integrations.chatgptStep4')}</li>
                      </ol>
                      <p className="mt-1.5 text-[11px] text-slate-400">{t('integrations.chatgptNote')}</p>
                    </div>
                  )}

                  {setupTab === 'claude' && (
                    <div>
                      <p className="font-semibold text-slate-800">{t('integrations.claudeTitle')}</p>
                      <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                        <li>{t('integrations.claudeStep1')}</li>
                        <li>{t('integrations.claudeStep2')}</li>
                        <li>{t('integrations.claudeStep3')}</li>
                        <li>{t('integrations.claudeStep4')}</li>
                      </ol>
                      <p className="mt-1.5 text-[11px] text-slate-400">{t('integrations.claudeNote')}</p>
                    </div>
                  )}

                  {setupTab === 'developers' && (
                    <div>
                      <p className="font-semibold text-slate-800">{t('integrations.devTitle')}</p>
                      <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                        <li>{t('integrations.devStep1')} <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">{backendOrigin}/api/v1</code>.</li>
                        <li>{t('integrations.devStep2')} <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">/oauth/authorize</code>, {t('integrations.devStep2Token')} <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">/oauth/token</code>. {t('integrations.devStep2Scopes')}</li>
                        <li>{t('integrations.devStep3')}</li>
                        <li>{t('integrations.devStep4')}</li>
                      </ol>
                      <p className="mt-1.5 text-[11px] text-slate-400">{t('integrations.devNote')}</p>
                    </div>
                  )}
                </div>

                <p className="mt-3 border-t border-slate-200 pt-2.5 text-[11px] text-slate-400">
                  {t('integrations.helpCenterNote')}
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>

      <ConfirmDialogEl />
    </div>
  );
}
