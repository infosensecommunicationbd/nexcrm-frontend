import axios from 'axios';
import { getToken, removeToken, setToken, ADMIN_TOKEN_KEY, IMPERSONATION_KEY } from '../utils/token';
import { ROUTES } from '../constants/routes';

const API_BASE_URL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  // Guards against requests hanging forever on a dead connection. Override with
  // `{ timeout: 0 }` at a specific call site if it legitimately runs long.
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Double-submit safety net: while a POST/PUT/PATCH/DELETE with a given
// URL + body is in flight, an identical call reuses that request instead of
// sending another. A slow save used to let "Add" clicked four times create four
// records. Forms still disable their own buttons; this catches whatever slips
// past (Enter + click, a missed `saving` guard). Uploads (FormData) and calls
// marked `{ dedupe: false }` are never collapsed.
const baseAdapter = axios.getAdapter(axios.defaults.adapter);
const inflight = new Map();
api.defaults.adapter = (config) => {
  const method = String(config.method || 'get').toLowerCase();
  const body = config.data;
  const collapsible = ['post', 'put', 'patch', 'delete'].includes(method)
    && config.dedupe !== false
    && !(typeof FormData !== 'undefined' && body instanceof FormData)
    && (body === undefined || typeof body === 'string');
  if (!collapsible) return baseAdapter(config);
  const key = `${method} ${config.baseURL || ''}${config.url || ''} ${body || ''}`;
  if (inflight.has(key)) return inflight.get(key);
  const request = baseAdapter(config).finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
};

api.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 for a request that was sent with a token that is NO LONGER the
    // stored one is stale, not a sign-out signal: the session was just replaced
    // (organization switch / create / join, invitation accept) while this
    // request was in flight. Signing out here would throw away the new session.
    const sentAuth = error.config?.headers?.Authorization || error.config?.headers?.authorization || '';
    const sentToken = typeof sentAuth === 'string' ? sentAuth.replace(/^Bearer\s+/i, '') : '';
    const staleSession = error.response?.status === 401 && !!sentToken && sentToken !== getToken();

    if (error.response?.status === 401 && !staleSession) {
      // If a 401 lands during an impersonated session (impersonation token
      // expired or the impersonated user was disabled), end impersonation and
      // restore the admin's own session instead of logging the admin out and
      // orphaning the backup token + stale impersonation banner state.
      const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);
      if (adminToken) {
        setToken(adminToken);
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        localStorage.removeItem(IMPERSONATION_KEY);
        window.location.href = ROUTES.SUPER_ADMIN_DASHBOARD;
      } else {
        removeToken();
        window.location.href = ROUTES.SIGN_IN;
      }
    }
    const status = error.response?.status;
    const data = error.response?.data;

    // The account is holding a temporary password and must choose its own
    // before anything else works. ProtectedRoute normally sends the user to the
    // gate from the profile flag; this covers a tab whose cached profile
    // predates the reset.
    if (
      status === 403
      && data?.errors?.code === 'password_change_required'
      && window.location.pathname !== ROUTES.CHANGE_PASSWORD
    ) {
      window.location.href = ROUTES.CHANGE_PASSWORD;
    }

    const isTimeout = error.code === 'ECONNABORTED';
    const isNetwork = !error.response && !isTimeout;

    let message =
      data?.message ||
      data?.error ||
      error.message ||
      'Something went wrong';
    if (isNetwork) {
      // No HTTP response at all: the browser is offline, or the API didn't
      // answer (e.g. a deploy restart behind Cloudflare returns an error page
      // without CORS headers, which the browser reports as a network error).
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      message = offline
        ? "You're offline. Check your connection and try again."
        : "Couldn't reach the NexCRM server — it may be restarting. Wait a moment and try again.";
      // Let the app shell show a "Reconnecting…" banner and probe /health.
      try { window.dispatchEvent(new CustomEvent('nexcrm:transport-error', { detail: { offline } })); } catch { /* no-op */ }
    } else if (isTimeout) {
      message = 'The request timed out. Please try again.';
    }

    const wrapped = new Error(message);
    wrapped.status = status;                     // existing callers rely on this
    wrapped.data = data;                         // response body (errors live at .data.errors)
    wrapped.fieldErrors = data?.errors || null;  // for getFieldErrors()
    wrapped.isNetwork = isNetwork;
    wrapped.isTimeout = isTimeout;
    wrapped.code = error.code;                   // preserves ECONNABORTED etc.
    return Promise.reject(wrapped);
  }
);

export default api;
