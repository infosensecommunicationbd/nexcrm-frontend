import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { Badge, Button, Card, ErrorState, LoadingState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import sessionService from '../../services/sessionService';

/**
 * Settings → Active Sessions. Lists the user's signed-in sessions (Sanctum
 * tokens), flags the current one, and lets them revoke any other session or
 * sign out everywhere else. The current session can only be ended via sign-out.
 */
function formatWhen(iso) {
  if (!iso) return i18n.t('settings:sessions.neverUsed');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export default function ActiveSessionsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await sessionService.list();
      setSessions(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'sessions' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const others = sessions.filter((s) => !s.current);

  const revokeOne = async (session) => {
    const ok = await confirm({
      title: t('sessions.signOutTitle'),
      message: t('sessions.signOutMessage', { name: session.name || t('sessions.unknownDevice') }),
      confirmLabel: t('sessions.signOut'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setBusyId(session.id);
    try {
      await sessionService.revoke(session.id);
      setSessions((prev) => prev.filter((s) => s.id !== session.id));
      toast.success(t('sessions.signedOut'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'revoke', entity: 'session' }));
    } finally {
      setBusyId(null);
    }
  };

  const revokeOthers = async () => {
    const ok = await confirm({
      title: t('sessions.signOutEverywhere'),
      message: t('sessions.signOutOthersMessage'),
      confirmLabel: t('sessions.signOutOthers'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setRevokingOthers(true);
    try {
      await sessionService.revokeOthers();
      setSessions((prev) => prev.filter((s) => s.current));
      toast.success(t('sessions.signedOutOthers'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'revoke', entity: 'sessions' }));
    } finally {
      setRevokingOthers(false);
    }
  };

  if (loading) {
    return <LoadingState message={t('sessions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }
  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={load} />
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">{t('sessions.title')}</h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              {t('sessions.description')}
            </p>
          </div>
          {others.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={revokeOthers}
              disabled={revokingOthers}
              className="flex-shrink-0"
            >
              {revokingOthers ? t('sessions.signingOut') : t('sessions.signOutEverywhere')}
            </Button>
          )}
        </div>

        <ul className="mt-4 divide-y divide-slate-100">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 text-sm">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium text-slate-800">{s.name || t('sessions.unknownDevice')}</p>
                  {s.current && <Badge color="green">{t('sessions.thisDevice')}</Badge>}
                </div>
                <p className="text-slate-500">
                  {t('sessions.lastActive', { when: formatWhen(s.last_used_at) })} · {t('sessions.signedIn', { when: formatWhen(s.created_at) })}
                </p>
              </div>
              {s.current ? (
                <span className="flex-shrink-0 text-xs text-slate-400">{t('sessions.current')}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => revokeOne(s)}
                  disabled={busyId === s.id}
                  className="flex-shrink-0 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                >
                  {busyId === s.id ? t('sessions.signingOut') : t('sessions.signOut')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <ConfirmDialogEl />
    </div>
  );
}
