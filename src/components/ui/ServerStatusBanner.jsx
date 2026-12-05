import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';

/* ServerStatusBanner — an honest, app-wide "Reconnecting…" strip.
   api.js fires `nexcrm:transport-error` whenever a request gets no HTTP
   response (browser offline, or the API restarting behind Cloudflare during a
   deploy). We then probe GET /api/health every few seconds and show a slim
   banner until it answers, then flash "Back online". Individual forms keep their
   own inline error + Try Again; this just explains the situation once. */

const PROBE_MS = 3000;
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;
const ONLINE_FLASH_MS = 2500;

export default function ServerStatusBanner() {
  const { t } = useTranslation('common');
  const [state, setState] = useState('idle'); // idle | reconnecting | online
  const timerRef = useRef(null);
  const startedRef = useRef(0);
  const stateRef = useRef('idle');
  stateRef.current = state;

  useEffect(() => {
    const clear = () => { if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } };

    const probe = async () => {
      try {
        await api.get('/health', { timeout: 5000 });
        setState('online');
        clear();
        timerRef.current = setTimeout(() => setState('idle'), ONLINE_FLASH_MS);
        // Tell pages that are showing a failed-request error to refetch on
        // their own (RecordsView / ErrorState listen), so the error clears
        // without anyone having to click Retry.
        try { window.dispatchEvent(new CustomEvent('nexcrm:server-online')); } catch { /* no-op */ }
      } catch {
        if (Date.now() - startedRef.current > GIVE_UP_AFTER_MS) { setState('idle'); return; }
        timerRef.current = setTimeout(probe, PROBE_MS);
      }
    };

    const onTransportError = () => {
      if (stateRef.current === 'reconnecting') return; // already probing
      startedRef.current = Date.now();
      setState('reconnecting');
      clear();
      timerRef.current = setTimeout(probe, PROBE_MS);
    };
    const onOnline = () => { if (stateRef.current === 'reconnecting') { clear(); probe(); } };

    window.addEventListener('nexcrm:transport-error', onTransportError);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('nexcrm:transport-error', onTransportError);
      window.removeEventListener('online', onOnline);
      clear();
    };
  }, []);

  if (state === 'idle') return null;

  const reconnecting = state === 'reconnecting';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 top-0 z-[120] flex items-center justify-center gap-2 px-3 py-1.5 text-center text-xs font-medium shadow-sm ${
        reconnecting ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'
      }`}
    >
      {reconnecting ? (
        <>
          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
          {t('server.reconnecting')}
        </>
      ) : (
        <>{t('server.backOnline')}</>
      )}
    </div>
  );
}
