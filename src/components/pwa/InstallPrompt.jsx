import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// "Add to home screen" hint card, mounted once at the app root.
//
// - Chromium/Android: captures beforeinstallprompt (suppressing the browser
//   mini-infobar) and offers the real prompt() flow from the card's button.
// - iOS Safari: no install event exists, so the card shows the
//   Share → "Add to Home Screen" instruction instead (no button).
// - Never shows when the app is already installed / running standalone.
// - Dismissing snoozes it for 30 days; installing silences it for good.
// - Self-excludes admin, auth, billing/checkout and compose routes, and
//   closes itself if the user navigates somewhere excluded.

const DONE_KEY = 'nexcrm_install_done';
const SNOOZE_KEY = 'nexcrm_install_snooze_until';
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

const EXCLUDED_PREFIXES = [
  '/super-admin',
  '/admin',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/accept-invitation',
  '/client-login',
  '/two-factor',
  '/setup-2fa',
  '/change-password',
  '/onboarding',
  '/create-organization',
  '/account/billing',
  '/billing',
];

function isExcludedPath(pathname) {
  if (EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  if (pathname.includes('checkout')) return true;
  if (pathname.includes('/compose')) return true;
  return false;
}

function storageGet(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode etc. */ }
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = window.navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua)
    || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  // Other iOS browsers use WebKit too but their share sheets differ; the
  // instruction targets Safari only.
  return /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
}

export default function InstallPrompt() {
  const { t } = useTranslation('pwa');
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState(null); // 'native' | 'ios'
  const deferredPrompt = useRef(null);
  const timers = useRef([]);

  const eligible = useCallback(() => {
    if (isStandalone()) return false;
    if (storageGet(DONE_KEY)) return false;
    const snoozeUntil = Number(storageGet(SNOOZE_KEY) || 0);
    if (snoozeUntil && Date.now() < snoozeUntil) return false;
    return !isExcludedPath(window.location.pathname);
  }, []);

  const dismiss = useCallback(() => {
    storageSet(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    setVisible(false);
  }, []);

  useEffect(() => {
    if (isStandalone() || storageGet(DONE_KEY)) return undefined;

    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      deferredPrompt.current = event;
      if (!eligible()) return;
      const timer = setTimeout(() => {
        if (eligible()) {
          setMode('native');
          setVisible(true);
        }
      }, 1500);
      timers.current.push(timer);
    };
    const onAppInstalled = () => {
      storageSet(DONE_KEY, '1');
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    let iosTimer;
    if (isIosSafari() && eligible()) {
      iosTimer = setTimeout(() => {
        if (eligible()) {
          setMode('ios');
          setVisible(true);
        }
      }, 4000);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      timers.current.forEach(clearTimeout);
      if (iosTimer) clearTimeout(iosTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close quietly when navigating somewhere excluded.
  useEffect(() => {
    if (visible && isExcludedPath(location.pathname)) setVisible(false);
  }, [location.pathname, visible]);

  const install = async () => {
    const promptEvent = deferredPrompt.current;
    if (!promptEvent) return;
    deferredPrompt.current = null;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    if (choice?.outcome === 'accepted') {
      storageSet(DONE_KEY, '1');
      setVisible(false);
    } else {
      dismiss();
    }
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t('installTitle')}
      className="fixed bottom-4 end-4 z-[90] w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-start gap-3 p-4">
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-primary-600">{t('installTitle')}</p>
          {mode === 'ios' ? (
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{t('iosInstruction')}</p>
          ) : (
            <>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{t('installBody')}</p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={install}
                  className="rounded-lg bg-primary-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-primary-500"
                >
                  {t('installButton')}
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
                >
                  {t('dismiss')}
                </button>
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('close')}
          className="shrink-0 rounded-md p-1 text-slate-400 hover:text-slate-600"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
