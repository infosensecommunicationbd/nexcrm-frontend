// Web Push helpers: service-worker registration + VAPID key conversion.

/** Convert a base64url VAPID public key into the Uint8Array applicationServerKey
 *  expects (required by Firefox; Chrome/Edge also accept it). */
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

/** Register the push service worker (no-op if unsupported). Safe to call on
 *  every load — the browser dedupes identical registrations. */
export async function registerPushServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch (err) {
    // Non-fatal: push just won't be available this session.
    console.warn('Service worker registration failed:', err);
    return null;
  }
}
