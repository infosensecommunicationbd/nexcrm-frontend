// Centralized API-error → user-facing message helpers.
//
// services/api.js wraps every Axios error so that: the response body is on
// `err.data`, the HTTP status on `err.status`, field errors on `err.fieldErrors`,
// and transport failures are flagged via `err.isNetwork` / `err.isTimeout`.
//
// Use `getErrorMessage(err, { action, entity })` for the line shown to the user
// (toast / inline / ErrorState), and `getFieldErrors(err)` to bind 422 field
// errors to form inputs.

import i18n from '../i18n';

// i18n phase 2: every UI-composed string below resolves through
// `common:errors.*` in the active language. Server/library messages pass
// through untouched (the UNHELPFUL set still matches the English originals
// the backend/libraries produce). The `action` verbs are translated via
// `common:errors.verbs.*`, so the composed template
// "Couldn't {{action}} {{entity}}. {{reason}}" is fully localized; `entity`
// is caller-supplied (usually an already-localized label or a record type).
const VERBS = ['load', 'save', 'create', 'update', 'delete'];

// Server/library messages too generic or technical to show a user — we replace
// these with friendlier, status-specific copy instead.
const UNHELPFUL = new Set([
  'Validation failed',
  'Request failed',
  'Internal server error',
  'Server Error',
  'Something went wrong',
  'Network Error',
]);

const isUnhelpful = (msg) => {
  if (!msg || typeof msg !== 'string') return true;
  if (UNHELPFUL.has(msg)) return true;
  // Axios' own defaults when there is no useful body.
  if (/^Request failed with status code \d+$/i.test(msg)) return true;
  if (/^timeout of \d+ms exceeded$/i.test(msg)) return true;
  return false;
};

/**
 * Map a wrapped Axios error's `errors` payload to `{ field: firstMessage }`.
 * Keys are kept exactly as the backend sends them (snake_case) so they bind to
 * input `name`s. Reads `fieldErrors` first (set by the interceptor) and falls
 * back to the raw body shapes so it works regardless of how the error arrived.
 */
export const getFieldErrors = (err) => {
  const fe = err?.fieldErrors || err?.data?.errors || err?.response?.data?.errors;
  if (!fe || typeof fe !== 'object') return {};
  const out = {};
  for (const [key, val] of Object.entries(fe)) {
    const first = Array.isArray(val) ? val[0] : val;
    if (first) out[key] = String(first);
  }
  return out;
};

const firstFieldMessage = (err) => {
  const fields = getFieldErrors(err);
  const keys = Object.keys(fields);
  return keys.length ? fields[keys[0]] : null;
};

// Status → reason clause. `serverMsg` is the vetted (non-generic) server message.
const reasonFor = (err, serverMsg) => {
  if (err?.isNetwork) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return offline
      ? i18n.t('common:errors.offline')
      : i18n.t('common:errors.serverUnreachable');
  }
  if (err?.isTimeout || err?.code === 'ECONNABORTED') {
    return i18n.t('common:errors.timeout');
  }

  const status = err?.status;
  if (!status) {
    // No HTTP status and not a flagged transport failure → a client-side or
    // unknown error; surface the server/raw message if it's useful.
    return serverMsg || null;
  }

  switch (status) {
    case 400:
      return serverMsg || i18n.t('common:errors.badRequest');
    case 401:
      return i18n.t('common:errors.sessionExpired');
    case 403:
      return serverMsg || i18n.t('common:errors.forbidden');
    case 404:
      return serverMsg || i18n.t('common:errors.notFound');
    case 409:
      return serverMsg || i18n.t('common:errors.conflict');
    case 413:
      return i18n.t('common:errors.fileTooLarge');
    case 422:
      return firstFieldMessage(err) || serverMsg || i18n.t('common:errors.correctFields');
    case 429:
      return i18n.t('common:errors.tooManyRequests');
    default:
      if (status >= 500 && status <= 599) {
        return i18n.t('common:errors.serverProblem');
      }
      return serverMsg || null;
  }
};

/**
 * Turn any error into one clear, house-style line.
 *
 * @param {*} err  A wrapped Axios error (or a string / plain Error).
 * @param {{ action?: 'load'|'save'|'create'|'update'|'delete', entity?: string, fallback?: string }} [opts]
 *   `action` + `entity` add a friendly prefix, e.g. "Couldn't load contacts. <reason>".
 */
export const getErrorMessage = (err, { action, entity, fallback } = {}) => {
  const raw = typeof err === 'string' ? err : err?.message;
  const serverMsg = isUnhelpful(raw) ? null : raw;

  const reason =
    reasonFor(err, serverMsg) ||
    serverMsg ||
    fallback ||
    i18n.t('common:errors.generic');

  // 401 is never prefixed — the interceptor already redirects to sign-in.
  if (err?.status === 401) return reason;

  if (action && entity && VERBS.includes(action)) {
    return i18n.t('common:errors.couldNot', {
      action: i18n.t(`common:errors.verbs.${action}`),
      entity,
      reason,
    });
  }
  return reason;
};

/**
 * Backward-compatible: flatten field errors into one line, else fall back to the
 * status-aware message. Existing callers keep working unchanged.
 */
export const validationMessage = (err, fallback) => {
  // Default fallback is the localized generic message (previously the
  // English literal 'Something went wrong').
  const flat = Object.values(getFieldErrors(err));
  if (flat.length) return flat.join(' ');
  return getErrorMessage(err, { fallback });
};
