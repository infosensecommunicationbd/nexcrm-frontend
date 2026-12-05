import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Toggle from '../../components/ui/Toggle';
import LoadingState from '../../components/ui/LoadingState';
import myCalendarService from '../../services/myCalendarService';
import { ROUTES } from '../../constants/routes';
import { registerPushServiceWorker, urlBase64ToUint8Array } from '../../utils/push';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';



function Section({ title, description, children }) {
  return (
    <div className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
      <div className="mt-4 space-y-3">{children}</div>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <label className="text-sm text-slate-700">{label}</label>
      <div className="flex w-full items-center gap-2 sm:w-auto">{children}</div>
    </div>
  );
}

// Column captions for the per-event channel matrix (App | Email | Push).
function ChannelHeader() {
  const { t } = useTranslation('calendar');
  return (
    <div className="flex items-center justify-end gap-2 pb-1">
      {[t('settings.channelApp'), t('settings.channelEmail'), t('settings.channelPush')].map((c) => (
        <span key={c} className="w-10 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {c}
        </span>
      ))}
    </div>
  );
}

// One event type with three channel toggles aligned under the column captions.
function ChannelRow({ label, app, email, push, onApp, onEmail, onPush }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label className="min-w-0 flex-1 truncate text-sm text-slate-700">{label}</label>
      <div className="flex items-center gap-2">
        <span className="flex w-10 justify-center"><Toggle checked={app} onChange={onApp} /></span>
        <span className="flex w-10 justify-center"><Toggle checked={email} onChange={onEmail} /></span>
        <span className="flex w-10 justify-center"><Toggle checked={push} onChange={onPush} /></span>
      </div>
    </div>
  );
}

export default function CalendarSettingsModal({ isOpen, onClose, onSaved }) {
  const { t } = useTranslation('calendar');
  const TIMING_OPTIONS = [
    { value: 15, label: t('settings.when15') },
    { value: 30, label: t('settings.when30') },
    { value: 60, label: t('settings.when60') },
    { value: 1440, label: t('settings.when1440') },
  ];
  const TIMING_KEYS = [
    ['task_due', t('settings.timingTaskDue')],
    ['meeting_starting_soon', t('settings.timingMeeting')],
    ['follow_up_reminder', t('settings.timingFollowUp')],
    ['shift_starting_soon', t('settings.timingShift')],
  ];
  const VIEW_OPTIONS = [
    { value: 'month', label: t('settings.viewMonth') },
    { value: 'week', label: t('settings.viewWeek') },
    { value: 'day', label: t('settings.viewDay') },
    { value: 'list', label: t('settings.viewList') },
  ];
  const WEEK_START_OPTIONS = [
    { value: 'monday', label: t('settings.weekStartMonday') },
    { value: 'sunday', label: t('settings.weekStartSunday') },
  ];
  const TIME_FORMAT_OPTIONS = [
    { value: '12h', label: t('settings.timeFormat12') },
    { value: '24h', label: t('settings.timeFormat24') },
  ];
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calendarPrefs, setCalendarPrefs] = useState({ visibility: {}, display: {} });
  const [notifPrefs, setNotifPrefs] = useState({ events: {}, email_events: {}, push_events: {}, channels: {}, timing: {} });
  const [catalog, setCatalog] = useState([]);
  const [google, setGoogle] = useState({ connected: false, configured: false });
  const [push, setPush] = useState({ active_subscriptions: 0, configured: false });
  const [error, setError] = useState(null);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await myCalendarService.getSettings();
      const d = res.data || {};
      setCalendarPrefs(d.calendar_preferences || { visibility: {}, display: {} });
      setNotifPrefs(d.notification_preferences || { events: {}, email_events: {}, push_events: {}, channels: {}, timing: {} });
      setCatalog(d.notification_catalog || []);
      setGoogle(d.google_calendar || { connected: false, configured: false });
      setPush(d.push || { active_subscriptions: 0, configured: false });
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'calendar settings' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) fetchSettings();
  }, [isOpen, fetchSettings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await myCalendarService.updateSettings({
        calendar_preferences: calendarPrefs,
        notification_preferences: notifPrefs,
      });
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'calendar settings' }));
    } finally {
      setSaving(false);
    }
  };

  const setDisplay = (key, value) => {
    setCalendarPrefs((p) => ({ ...p, display: { ...p.display, [key]: value } }));
  };

  // bucket: 'events' (App / in-app), 'email_events' (Email), 'push_events' (Push)
  const setNotifBucket = (bucket, key, value) => {
    setNotifPrefs((p) => ({ ...p, [bucket]: { ...p[bucket], [key]: value } }));
  };

  const setNotifTiming = (key, value) => {
    setNotifPrefs((p) => ({ ...p, timing: { ...p.timing, [key]: value } }));
  };

  const handleGoogleConnect = async () => {
    try {
      const res = await myCalendarService.googleAuthorize();
      const url = res?.data?.authorize_url;
      if (url) window.location.href = url;
    } catch (err) {
      setError(getErrorMessage(err, { action: 'create', entity: 'the Google authorization' }));
    }
  };

  const handleGoogleDisconnect = async () => {
    try {
      await myCalendarService.googleDisconnect();
      await fetchSettings();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'delete', entity: 'the Google connection' }));
    }
  };

  const enablePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setError(t('settings.pushUnsupported'));
      return;
    }
    try {
      // Ensure the SW is registered (main.jsx registers it on load, but be safe),
      // then wait for it to become active.
      await registerPushServiceWorker();
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      if (!reg) {
        setError(t('settings.pushActivateError'));
        return;
      }
      if (!push.vapid_public_key) {
        setError(t('settings.enablePushError'));
        return;
      }
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(push.vapid_public_key),
      });
      const json = subscription.toJSON();
      await myCalendarService.subscribePush({
        endpoint: json.endpoint,
        p256dh_key: json.keys?.p256dh,
        auth_token: json.keys?.auth,
        user_agent: navigator.userAgent,
      });
      await fetchSettings();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'push notifications' }));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('settings.title')}
      placement="right"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSave} disabled={saving || loading}>
            {saving ? t('settings.saving') : t('settings.saveChanges')}
          </Button>
        </div>
      }
    >
      {loading ? (
        <LoadingState message={t('settings.loadingSettings')} />
      ) : (
        <div className="space-y-6">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}

          <p className="text-xs text-slate-500">
            {t('settings.bookingLinksHint')}{' '}
            <Link to={ROUTES.SCHEDULING_PAGES} className="font-medium text-primary-600 hover:text-primary-700 hover:underline">
              {t('settings.schedulingPages')}
            </Link>
            .
          </p>

          <Section
            title={t('settings.notificationsTitle')}
            description={t('settings.notificationsDescription')}
          >
            <ChannelHeader />
            {catalog.map((group) => (
              <div key={group.key} className="space-y-2">
                <p className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {group.label}
                </p>
                {(group.types || []).map((type) => (
                  <ChannelRow
                    key={type.key}
                    label={type.label}
                    app={notifPrefs.events?.[type.key] !== false}
                    email={!!notifPrefs.email_events?.[type.key]}
                    push={!!notifPrefs.push_events?.[type.key]}
                    onApp={(v) => setNotifBucket('events', type.key, v)}
                    onEmail={(v) => setNotifBucket('email_events', type.key, v)}
                    onPush={(v) => setNotifBucket('push_events', type.key, v)}
                  />
                ))}
              </div>
            ))}
          </Section>

          <Section title={t('settings.pushTitle')} description={t('settings.pushDescription')}>
            {!push.configured ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {t('settings.pushNotConfigured')}
              </div>
            ) : (
              <Row label={t('settings.activeDevices', { count: push.active_subscriptions })}>
                <Button variant="secondary" onClick={enablePush}>{t('settings.registerDevice')}</Button>
              </Row>
            )}
          </Section>

          <Section title={t('settings.timingTitle')} description={t('settings.timingDescription')}>
            {TIMING_KEYS.map(([key, label]) => (
              <Row key={key} label={label}>
                <Select
                  className="w-full sm:w-44"
                  value={notifPrefs.timing?.[key] ?? 15}
                  options={TIMING_OPTIONS}
                  onChange={(e) => setNotifTiming(key, Number(e.target.value))}
                />
              </Row>
            ))}
          </Section>

          <Section title={t('settings.displayTitle')} description={t('settings.displayDescription')}>
            <Row label={t('settings.defaultView')}>
              <Select
                className="w-full sm:w-44"
                value={calendarPrefs.display?.default_view || 'month'}
                options={VIEW_OPTIONS}
                onChange={(e) => setDisplay('default_view', e.target.value)}
              />
            </Row>
            <Row label={t('settings.weekStartsOn')}>
              <Select
                className="w-full sm:w-44"
                value={calendarPrefs.display?.week_starts_on || 'monday'}
                options={WEEK_START_OPTIONS}
                onChange={(e) => setDisplay('week_starts_on', e.target.value)}
              />
            </Row>
            <Row label={t('settings.timeFormat')}>
              <Select
                className="w-full sm:w-44"
                value={calendarPrefs.display?.time_format || '12h'}
                options={TIME_FORMAT_OPTIONS}
                onChange={(e) => setDisplay('time_format', e.target.value)}
              />
            </Row>
            <Row label={t('settings.showWeekends')}>
              <Toggle
                checked={calendarPrefs.display?.show_weekends !== false}
                onChange={(v) => setDisplay('show_weekends', v)}
              />
            </Row>
          </Section>

          <Section title={t('settings.googleSyncTitle')} description={t('settings.googleSyncDescription')}>
            {!google.configured ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {t('settings.googleNotConfigured')}
              </div>
            ) : google.connected ? (
              <>
                <p className="text-sm text-slate-700">
                  {t('settings.connectedAs', { email: google.account_email })}
                </p>
                <Row label={t('settings.syncEnabled')}>
                  <Toggle
                    checked={google.sync_enabled}
                    onChange={async (v) => {
                      await myCalendarService.googleUpdateSync({ sync_enabled: v });
                      fetchSettings();
                    }}
                  />
                </Row>
                <Button variant="secondary" onClick={handleGoogleDisconnect}>
                  {t('settings.disconnectGoogle')}
                </Button>
              </>
            ) : (
              <Button onClick={handleGoogleConnect}>{t('settings.googleConnect')}</Button>
            )}
          </Section>
        </div>
      )}
    </Modal>
  );
}
