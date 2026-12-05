import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import FloatingPopover from '../ui/FloatingPopover';
import { useConfirm } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import todoGoalService from '../../services/todoGoalService';

/**
 * Interactive status chip shown in "sync all" mode: opens a popover with the
 * last-synced time, a Resync action, and a Disconnect action — so the indicator
 * is no longer a dead badge.
 */
function SyncAllStatus() {
  const { t } = useTranslation('automations');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [status, setStatus] = useState(null);
  const ref = useRef(null);
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const togglePanel = () => {
    setOpen((o) => !o);
    todoGoalService.getStatus().then((res) => setStatus(res.data?.data ?? res.data)).catch(() => {});
  };

  const resync = async () => {
    setBusy(true);
    try { await todoGoalService.resyncAll(); toast.success(t('todo.resyncQueued')); }
    catch { toast.error(t('todo.resyncFailed')); }
    finally { setBusy(false); }
  };

  const disconnect = async () => {
    const ok = await confirm({
      title: t('todo.disconnectTitle'),
      message: t('todo.disconnectMessage'),
      confirmLabel: t('todo.disconnectLabel'), variant: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try { await todoGoalService.disconnect(); toast.success(t('todo.disconnected')); setOpen(false); setHidden(true); }
    catch { toast.error(t('todo.disconnectFailed')); }
    finally { setBusy(false); }
  };

  if (hidden) return null;
  const lastSynced = status?.last_synced_at || status?.last_synced || status?.updated_at;

  return (
    <div className="inline-flex">
      <button
        ref={ref}
        type="button"
        onClick={togglePanel}
        title={t('todo.chipTitle')}
        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-100"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> {t('todo.syncingChip')}
        <svg className="h-3 w-3 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
      </button>
      <FloatingPopover open={open} anchorRef={ref} onClose={() => setOpen(false)} className="w-64 rounded-lg border border-slate-200 bg-white p-3 shadow-xl" group="todo-sync">
        <p className="text-sm font-semibold text-slate-800">{t('todo.syncingTitle')}</p>
        <p className="mt-0.5 text-xs text-slate-500">{t('todo.syncingBody')}</p>
        {lastSynced ? <p className="mt-1 text-[11px] text-slate-400">{t('todo.lastSynced', { date: new Date(lastSynced).toLocaleString() })}</p> : null}
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" onClick={resync} disabled={busy}>{busy ? '…' : t('todo.resyncNow')}</Button>
          <Button size="sm" variant="secondary" onClick={disconnect} disabled={busy}>{t('todo.disconnectLabel')}</Button>
        </div>
      </FloatingPopover>
      <ConfirmDialogEl />
    </div>
  );
}

/**
 * "Share with Todo" toggle for a project or task. Renders only when the user has
 * connected their Todo app. In "sync all" mode it shows a passive badge (nothing
 * to toggle); in "selected" mode it shares/unshares the individual record.
 *
 * Props: type ('project' | 'task'), id, shared (initial), unlinked (decoupled
 * by a delete on either side), onChange(nextShared)
 */
export default function ShareWithTodoButton({ type, id, shared: initialShared = false, unlinked: initialUnlinked = false, onChange }) {
  const { t } = useTranslation('automations');
  const [conn, setConn] = useState(null);
  const [loading, setLoading] = useState(true);
  const [shared, setShared] = useState(initialShared);
  const [unlinked, setUnlinked] = useState(initialUnlinked);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setShared(initialShared); }, [initialShared]);
  useEffect(() => { setUnlinked(initialUnlinked); }, [initialUnlinked]);

  useEffect(() => {
    let active = true;
    todoGoalService.getStatus()
      .then((res) => { if (active) setConn(res.data?.data ?? res.data); })
      .catch(() => { if (active) setConn(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading || !conn?.connected) return null;

  // Decoupled by a delete (removed on 2do, or this record deleted then restored).
  // Offer a reconnect — this takes precedence over the sync-all badge because a
  // decoupled record is NOT syncing until it's re-linked.
  if (unlinked) {
    const reconnect = async () => {
      setBusy(true);
      try {
        if (type === 'project') await todoGoalService.shareProject(id);
        else await todoGoalService.shareTask(id);
        setUnlinked(false);
        setShared(true);
        onChange?.(true);
      } catch {
        // best-effort
      } finally {
        setBusy(false);
      }
    };
    return (
      <span className="inline-flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={reconnect} disabled={busy} title={t('todo.reconnectTitle')}>
          {busy ? '…' : t('todo.reconnect')}
        </Button>
        <span className="text-[11px] text-slate-400">{t('todo.noLongerSynced')}</span>
      </span>
    );
  }

  // In "sync all" mode every project already syncs — show an interactive status
  // chip (last synced + Resync + Disconnect) instead of a dead badge.
  if (conn.sync_scope === 'all') {
    return <SyncAllStatus />;
  }

  const toggle = async () => {
    setBusy(true);
    try {
      if (shared) {
        if (type === 'project') await todoGoalService.unshareProject(id);
        else await todoGoalService.unshareTask(id);
        setShared(false);
        onChange?.(false);
      } else {
        if (type === 'project') await todoGoalService.shareProject(id);
        else await todoGoalService.shareTask(id);
        setShared(true);
        onChange?.(true);
      }
    } catch {
      // best-effort; the share toggle is non-critical UI
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" variant={shared ? 'secondary' : 'primary'} onClick={toggle} disabled={busy} title={t('todo.shareTitle')}>
      {busy ? '…' : shared ? t('todo.shared') : t('todo.share')}
    </Button>
  );
}
