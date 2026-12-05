import api from './api';

let cachedPreferences = null;
let pendingFetch = null;

/**
 * Returns the user's full ui_preferences object, cached for the
 * lifetime of the page session. Returns an empty object on error.
 */
export async function getUiPreferences() {
  if (cachedPreferences) return cachedPreferences;
  if (pendingFetch) return pendingFetch;

  pendingFetch = api.get('/settings/ui-preferences')
    .then((res) => {
      const data = res.data?.data;
      cachedPreferences = (data && typeof data === 'object') ? data : {};
      return cachedPreferences;
    })
    .catch(() => {
      cachedPreferences = {};
      return cachedPreferences;
    })
    .finally(() => {
      pendingFetch = null;
    });

  return pendingFetch;
}

/**
 * Patches a single preference key. The server merges into existing prefs.
 * Updates the local cache so subsequent reads see the new value.
 */
export async function updateUiPreference(key, value) {
  try {
    const res = await api.patch('/settings/ui-preferences', {
      preferences: { [key]: value },
    });
    const data = res.data?.data;
    if (data && typeof data === 'object') cachedPreferences = data;
    return cachedPreferences;
  } catch (_) {
    return cachedPreferences || {};
  }
}

/** Force reload on next call (e.g. after sign-out). */
export function clearUiPreferencesCache() {
  cachedPreferences = null;
  pendingFetch = null;
}
