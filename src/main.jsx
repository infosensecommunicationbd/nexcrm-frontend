import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './i18n';
import './index.css';
import { registerPushServiceWorker } from './utils/push';

// Stale-deploy recovery: an already-open tab points at the previous build's hashed
// chunks; when Vite fails to preload/import one it fires `vite:preloadError`. Reload
// once (throttled to avoid loops) to fetch the fresh index.html + chunks instead of
// letting the failed import crash into an error boundary. Pairs with lazyWithRetry,
// which handles the React.lazy() import-rejection path.
window.addEventListener('vite:preloadError', () => {
  const KEY = 'vitePreloadReloadAt';
  let last = 0;
  try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* ignore */ }
  if (Date.now() - last > 10000) {
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ }
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the Web Push service worker so navigator.serviceWorker.ready resolves
// when the user enables push in Calendar Settings. Non-blocking + best-effort.
registerPushServiceWorker();
