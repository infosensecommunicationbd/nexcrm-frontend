const STORAGE_PREFIX = 'nexcrm_records_';

export function getRecordsStorageKey(storageKey, suffix = '') {
  if (!storageKey) {
    return '';
  }

  return `${STORAGE_PREFIX}${storageKey}${suffix ? `_${suffix}` : ''}`;
}

export function readRecordsJson(storageKey, fallbackValue) {
  if (typeof window === 'undefined' || !storageKey) {
    return fallbackValue;
  }

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return fallbackValue;
    }
    return JSON.parse(raw);
  } catch {
    return fallbackValue;
  }
}

export function writeRecordsJson(storageKey, value) {
  if (typeof window === 'undefined' || !storageKey) {
    return;
  }

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Ignore storage errors and keep the browser usable.
  }
}
