import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, ErrorState, LoadingState } from '../../components';
import Toggle from '../../components/ui/Toggle';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import api from '../../services/api';
import notificationService from '../../services/notificationService';
import { registerPushServiceWorker, urlBase64ToUint8Array } from '../../utils/push';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { useRegisterSettingsSave } from './settingsSaveContext';

const pushSupported =
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window;

const CHANNELS = [{ key: 'app' }, { key: 'email' }, { key: 'push' }];

/** Small pill used for bulk “all on / all off” actions. */
function BulkPill({ active, children, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? 'border-primary-600 bg-primary-50 text-primary-800'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}

export default function NotificationsTab() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [groups, setGroups] = useState([]);
  // Per-channel master switches (backend channels.in_app/email/push). A missing
  // key means ON — explicit false is the only opt-out (mirrors event toggles).
  const [channels, setChannels] = useState({});
  const [events, setEvents] = useState({});
  const [emailEvents, setEmailEvents] = useState({});
  const [pushEvents, setPushEvents] = useState({});

  const [push, setPushStatus] = useState(null);
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [query, setQuery] = useState('');

  const loadPreferences = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await api.get('/settings/notification-preferences');
      const payload = res.data?.data || {};
      const prefs = payload.preferences || {};
      setGroups(payload.groups || []);
      setChannels(prefs.channels || {});
      setEvents(prefs.events || {});
      setEmailEvents(prefs.email_events || {});
      setPushEvents(prefs.push_events || {});
      setPushStatus(payload.push || null);
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'notification preferences' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  const refreshDeviceSub = useCallback(async () => {
    if (!pushSupported) return;
    try {
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      setDeviceSubscribed(!!sub);
    } catch {
      /* leave as-is */
    }
  }, []);

  useEffect(() => {
    refreshDeviceSub();
  }, [refreshDeviceSub]);

  const reloadPushStatus = useCallback(async () => {
    try {
      const res = await api.get('/settings/notification-preferences');
      setPushStatus(res.data?.data?.push || null);
    } catch {
      /* non-fatal */
    }
  }, []);

  const enablePush = async () => {
    if (!pushSupported) {
      toast.error(t('notifications.pushUnsupported'));
      return;
    }
    if (!push?.vapid_public_key) {
      toast.error(t('notifications.pushNotConfigured'));
      return;
    }
    setPushBusy(true);
    try {
      await registerPushServiceWorker();
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      if (!reg) {
        toast.error(t('notifications.pushWorkerFailed'));
        return;
      }
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(push.vapid_public_key),
      });
      const json = subscription.toJSON();
      try {
        await notificationService.subscribePush({
          endpoint: json.endpoint,
          p256dh_key: json.keys?.p256dh,
          auth_token: json.keys?.auth,
          user_agent: navigator.userAgent,
        });
      } catch (err) {
        await subscription.unsubscribe().catch(() => {});
        toast.error(getErrorMessage(err, { action: 'save', entity: 'push notifications' }));
        return;
      }
      setDeviceSubscribed(true);
      await reloadPushStatus();
      toast.success(t('notifications.pushEnabled'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'push notifications' }));
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    const ok = await confirm({
      title: t('notifications.disablePushTitle'),
      message: t('notifications.disablePushMessage'),
      confirmLabel: t('notifications.disable'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setPushBusy(true);
    try {
      const reg = pushSupported ? await navigator.serviceWorker.ready.catch(() => null) : null;
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const { endpoint } = sub;
        await sub.unsubscribe().catch(() => {});
        await notificationService.unsubscribePush(endpoint);
      }
      setDeviceSubscribed(false);
      await reloadPushStatus();
      toast.success(t('notifications.pushDisabled'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'push notifications' }));
    } finally {
      setPushBusy(false);
    }
  };

  const allTypes = useMemo(() => groups.flatMap((g) => (g.types || []).map((t) => t.key)), [groups]);
  const groupsLoaded = groups.length > 0;

  // All channels default ON (missing key => true). Explicit false is the only opt-out.
  const isInApp = (type) => events[type] !== false;
  const isEmail = (type) => emailEvents[type] !== false;
  const isPush = (type) => pushEvents[type] !== false;

  const setInApp = (type, value) => setEvents((prev) => ({ ...prev, [type]: value }));
  const setEmail = (type, value) => setEmailEvents((prev) => ({ ...prev, [type]: value }));
  const setPush = (type, value) => setPushEvents((prev) => ({ ...prev, [type]: value }));

  const setAllOf = (setter, value) => {
    const next = {};
    allTypes.forEach((t) => {
      next[t] = value;
    });
    setter(next);
  };
  const setAllInApp = (value) => setAllOf(setEvents, value);
  const setAllEmail = (value) => setAllOf(setEmailEvents, value);
  const setAllPush = (value) => setAllOf(setPushEvents, value);

  const setGroupChannel = (group, channel, value) => {
    const keys = (group.types || []).map((t) => t.key);
    const apply = (setter) => {
      setter((prev) => {
        const next = { ...prev };
        keys.forEach((k) => {
          next[k] = value;
        });
        return next;
      });
    };
    if (channel === 'app') apply(setEvents);
    if (channel === 'email') apply(setEmailEvents);
    if (channel === 'push') apply(setPushEvents);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.patch('/settings/notification-preferences', {
        channels,
        events,
        email_events: emailEvents,
        push_events: pushEvents,
      });
      const prefs = res.data?.data || {};
      setChannels(prefs.channels || channels);
      setEvents(prefs.events || events);
      setEmailEvents(prefs.email_events || emailEvents);
      setPushEvents(prefs.push_events || pushEvents);
      toast.success(t('notifications.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'notification preferences' }));
    } finally {
      setSaving(false);
    }
  };

  useRegisterSettingsSave(handleSave, { saving });

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        types: (g.types || []).filter(
          (t) => t.label?.toLowerCase().includes(q) || t.key?.toLowerCase().includes(q) || g.label?.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => (g.types || []).length > 0);
  }, [groups, query]);

  const channelCounts = useMemo(() => {
    const total = allTypes.length || 1;
    const countOn = (fn) => allTypes.filter((t) => fn(t)).length;
    return {
      app: countOn(isInApp),
      email: countOn(isEmail),
      push: countOn(isPush),
      total: allTypes.length,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTypes, events, emailEvents, pushEvents]);

  if (loading) {
    return (
      <Card>
        <LoadingState message={t('notifications.loading')} />
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={loadPreferences} />
      </Card>
    );
  }

  const pushReady = pushSupported && push?.configured !== false;
  const pushHint = !pushSupported
    ? t('notifications.pushUnsupportedShort')
    : push?.configured === false
      ? t('notifications.pushNotConfiguredShort')
      : deviceSubscribed
        ? t('notifications.deviceEnabled', { count: push?.active_subscriptions || 1 })
        : t('notifications.pushOff');

  return (
    <div className="w-full space-y-4">
      <ConfirmDialogEl />
      {/* ── Overview + bulk controls ─────────────────────────────── */}
      <Card className="!p-0 overflow-hidden">
        <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{t('notifications.deliveryChannels')}</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {t('notifications.deliveryDescription')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
                {[
                  { key: 'in_app', labelKey: 'notifications.channelInApp' },
                  { key: 'email', labelKey: 'notifications.channelEmail' },
                  { key: 'push', labelKey: 'notifications.channelPush' },
                ].map((ch) => (
                  <label key={ch.key} className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Toggle
                      checked={channels[ch.key] !== false}
                      onChange={(val) => setChannels((c) => ({ ...c, [ch.key]: val }))}
                      label={t('notifications.masterSwitch', { channel: t(ch.labelKey) })}
                    />
                    {t(ch.labelKey)}
                  </label>
                ))}
                <span className="text-[11px] text-slate-400">{t('notifications.masterSwitchHint')}</span>
              </div>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <svg className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('notifications.filterPlaceholder')}
                className="h-8 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {CHANNELS.map((ch) => {
            const on = channelCounts[ch.key] ?? 0;
            const total = channelCounts.total || 0;
            const allOn = total > 0 && on === total;
            const allOff = total > 0 && on === 0;
            const setAll = ch.key === 'app' ? setAllInApp : ch.key === 'email' ? setAllEmail : setAllPush;
            return (
              <div key={ch.key} className="flex flex-col gap-2.5 px-4 py-3.5 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold ${
                      ch.key === 'app' ? 'bg-primary-50 text-primary-700'
                        : ch.key === 'email' ? 'bg-teal-50 text-teal-700'
                          : 'bg-violet-50 text-violet-700'
                    }`}
                    >
                      {t(`notifications.channelInitial.${ch.key}`)}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t(`notifications.channel.${ch.key}`)}</p>
                      <p className="text-[11px] tabular-nums text-slate-500">
                        {t('notifications.channelOn', { on, total })}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <BulkPill active={allOn} disabled={saving || !groupsLoaded} onClick={() => setAll(true)}>
                    {t('notifications.allOn')}
                  </BulkPill>
                  <BulkPill active={allOff} disabled={saving || !groupsLoaded} onClick={() => setAll(false)}>
                    {t('notifications.allOff')}
                  </BulkPill>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* ── Device push ─────────────────────────────────────────── */}
      <Card className="!p-3.5 sm:!p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className={`mt-0.5 inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${
              deviceSubscribed ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
            }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{t('notifications.browserPush')}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{pushHint}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:ps-4">
            {deviceSubscribed ? (
              <Button type="button" size="sm" variant="secondary" onClick={disablePush} disabled={pushBusy || !pushSupported}>
                {pushBusy ? t('notifications.working') : t('notifications.disableDevice')}
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={enablePush} disabled={pushBusy || !pushReady}>
                {pushBusy ? t('notifications.working') : t('notifications.enableDevice')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* ── Event groups ────────────────────────────────────────── */}
      {filteredGroups.length === 0 ? (
        <Card className="!p-8 text-center">
          <p className="text-sm text-slate-500">{t('notifications.noMatch', { query })}</p>
          <button type="button" onClick={() => setQuery('')} className="mt-2 text-xs font-medium text-primary-600 hover:underline">
            {t('notifications.clearFilter')}
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredGroups.map((group) => {
            const types = group.types || [];
            const appOn = types.filter((t) => isInApp(t.key)).length;
            const emailOn = types.filter((t) => isEmail(t.key)).length;
            const pushOn = types.filter((t) => isPush(t.key)).length;

            return (
              <Card key={group.key} className="!p-0 overflow-hidden">
                {/* Group header */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5 sm:px-4">
                  <div className="min-w-0">
                    <h4 className="truncate text-xs font-semibold uppercase tracking-wide text-slate-700">
                      {group.label}
                    </h4>
                    <p className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                      {t('notifications.eventCount', { count: types.length })}
                    </p>
                  </div>
                  {/* Channel column headers + per-group quick set */}
                  <div className="grid shrink-0 grid-cols-3 gap-1">
                    {[
                      { ch: 'app', on: appOn, labelKey: 'notifications.channel.app' },
                      { ch: 'email', on: emailOn, labelKey: 'notifications.channel.email' },
                      { ch: 'push', on: pushOn, labelKey: 'notifications.channel.push' },
                    ].map(({ ch, on, labelKey }) => (
                      <div key={ch} className="flex w-[3.25rem] flex-col items-center gap-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t(labelKey)}</span>
                        <button
                          type="button"
                          title={t('notifications.toggleAllFor', { channel: t(labelKey), group: group.label })}
                          disabled={saving}
                          onClick={() => setGroupChannel(group, ch, on < types.length)}
                          className="text-[10px] font-medium tabular-nums text-primary-600 hover:text-primary-800 disabled:opacity-50"
                        >
                          {on}/{types.length}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Event rows */}
                <ul className="divide-y divide-slate-100">
                  {types.map((eventType) => (
                    <li
                      key={eventType.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-slate-50/60 sm:px-4"
                    >
                      <span className="min-w-0 flex-1 text-[13px] leading-snug text-slate-700">{eventType.label}</span>
                      <div className="grid shrink-0 grid-cols-3 gap-1">
                        <div className="flex w-[3.25rem] justify-center">
                          <Toggle
                            checked={isInApp(eventType.key)}
                            onChange={(v) => setInApp(eventType.key, v)}
                            disabled={saving}
                            label={t('notifications.toggleInApp', { label: eventType.label })}
                          />
                        </div>
                        <div className="flex w-[3.25rem] justify-center">
                          <Toggle
                            checked={isEmail(eventType.key)}
                            onChange={(v) => setEmail(eventType.key, v)}
                            disabled={saving}
                            label={t('notifications.toggleEmail', { label: eventType.label })}
                          />
                        </div>
                        <div className="flex w-[3.25rem] justify-center">
                          <Toggle
                            checked={isPush(eventType.key)}
                            onChange={(v) => setPush(eventType.key, v)}
                            disabled={saving}
                            label={t('notifications.togglePush', { label: eventType.label })}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}

      <p className="pb-1 text-center text-[11px] text-slate-400">
        {t('notifications.saveHint')}
      </p>
    </div>
  );
}
