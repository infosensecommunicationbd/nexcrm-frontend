export const TOKEN_KEY = 'nexcrm_token';
// Super-admin impersonation: the admin's own token is backed up here while
// impersonating, and a descriptor of the impersonated user lives under
// IMPERSONATION_KEY. Shared by utils/impersonation.js and the axios 401 handler.
export const ADMIN_TOKEN_KEY = 'nexcrm_admin_token';
export const IMPERSONATION_KEY = 'nexcrm_impersonation';
// Map of { [email]: trustedDeviceToken } — lets a 2FA-enabled user skip the
// code on this browser for 30 days. Keyed by email so several users can share
// one browser; the server only honours a token for its matching account.
const DEVICE_TOKEN_KEY = 'nexcrm_2fa_devices';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function readDeviceMap() {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_TOKEN_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function getDeviceToken(email) {
  if (!email) return null;
  return readDeviceMap()[email.toLowerCase()] || null;
}

export function setDeviceToken(email, token) {
  if (!email || !token) return;
  const map = readDeviceMap();
  map[email.toLowerCase()] = token;
  localStorage.setItem(DEVICE_TOKEN_KEY, JSON.stringify(map));
}

export function removeDeviceToken(email) {
  if (!email) return;
  const map = readDeviceMap();
  delete map[email.toLowerCase()];
  localStorage.setItem(DEVICE_TOKEN_KEY, JSON.stringify(map));
}
