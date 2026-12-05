// Super-admin impersonation ("Login as") helper.
//
// We never throw away the acting admin's own session. Starting impersonation
// backs up the admin token under a separate localStorage key and swaps the
// active token (`nexcrm_token`, the one axios reads) for the impersonation one.
// Returning restores the admin token from that backup — so Return always works
// even if a network call (token revoke) fails.

import api from '../services/api';
import { TOKEN_KEY, ADMIN_TOKEN_KEY, IMPERSONATION_KEY, setToken } from './token';

/**
 * Read the current impersonation descriptor, or null when not impersonating.
 * Shape: { id, name, email, role: { name, slug }, organization: { id, name } }
 */
export function getImpersonation() {
  try {
    const raw = localStorage.getItem(IMPERSONATION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function isImpersonating() {
  return !!localStorage.getItem(ADMIN_TOKEN_KEY) && !!localStorage.getItem(IMPERSONATION_KEY);
}

/**
 * Begin impersonating a target user. `token`/`user` come straight from
 * superAdminService.impersonateUser(id) → res.data.
 *
 * Backs up the admin token, activates the impersonation token, records the
 * impersonated user, then hard-navigates to the normal app dashboard so the
 * whole app re-bootstraps as the impersonated user.
 */
export function startImpersonation({ token, user }) {
  if (!token) return;
  const adminToken = localStorage.getItem(TOKEN_KEY);
  // Only back up the admin token the first time (guard against double-start
  // overwriting the real admin token with an impersonation token).
  if (adminToken && !localStorage.getItem(ADMIN_TOKEN_KEY)) {
    localStorage.setItem(ADMIN_TOKEN_KEY, adminToken);
  }
  try {
    localStorage.setItem(IMPERSONATION_KEY, JSON.stringify(user || {}));
  } catch {
    // Banner descriptor is best-effort; impersonation still works without it.
  }
  setToken(token);
  // Full reload so AuthContext re-fetches the impersonated profile + permissions.
  window.location.assign('/dashboard');
}

/**
 * Stop impersonating: best-effort revoke the impersonation token, restore the
 * admin token, then hard-navigate back to the super-admin area.
 */
export async function stopImpersonation() {
  const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);

  // Best-effort: revoke the impersonation token server-side. Swallow any error
  // so a failed network call can never strand the admin in the impersonated UI.
  try {
    await api.post('/auth/logout');
  } catch {
    // ignore — we restore locally regardless
  }

  localStorage.removeItem(IMPERSONATION_KEY);
  if (adminToken) {
    setToken(adminToken);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  } else {
    // No backup (shouldn't happen) — clear the active token so the app routes
    // back to sign-in rather than leaving a dangling impersonation token.
    localStorage.removeItem(TOKEN_KEY);
  }
  window.location.assign('/super-admin/dashboard');
}
