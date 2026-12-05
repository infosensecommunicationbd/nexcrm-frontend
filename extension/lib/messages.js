/*
 * lib/messages.js
 * Plain (non-module) script defining the global MSG constant: every message
 * type exchanged between the popup, the content script and the service worker.
 * Attached to globalThis so it works under importScripts (worker) AND as a
 * classic <script> tag (popup) AND inside a content script.
 */
(function (root) {
  'use strict';

  var MSG = {
    // Auth
    AUTH_STATE: 'AUTH_STATE',
    AUTH_LOGIN: 'AUTH_LOGIN',
    AUTH_TWO_FACTOR_CHALLENGE: 'AUTH_TWO_FACTOR_CHALLENGE',
    AUTH_TWO_FACTOR_EMAIL_CODE: 'AUTH_TWO_FACTOR_EMAIL_CODE',
    AUTH_LOGOUT: 'AUTH_LOGOUT',
    AUTH_EXPIRED: 'AUTH_EXPIRED',

    // Vault
    VAULT_LIST: 'VAULT_LIST',
    VAULT_FOLDERS: 'VAULT_FOLDERS',
    VAULT_MATCH: 'VAULT_MATCH',
    VAULT_REVEAL: 'VAULT_REVEAL',
    VAULT_CREATE: 'VAULT_CREATE',
    VAULT_UPDATE: 'VAULT_UPDATE',
    VAULT_DELETE: 'VAULT_DELETE',
    VAULT_CHANGED: 'VAULT_CHANGED', // SW -> all content scripts: drop cached matches

    // Secrets / clipboard
    COPY_SECRET: 'COPY_SECRET',
    ARM_CLIPBOARD_CLEAR: 'ARM_CLIPBOARD_CLEAR',

    // Autofill / tabs
    AUTOFILL_REQUEST: 'AUTOFILL_REQUEST',
    GET_ACTIVE_TAB: 'GET_ACTIVE_TAB',
    CAPTURE_TAB: 'CAPTURE_TAB',
    FILL: 'FILL',

    // Settings
    SETTINGS_GET: 'SETTINGS_GET',
    SETTINGS_SET: 'SETTINGS_SET',

    // Save-on-sign-in
    SAVE_COMMIT: 'SAVE_COMMIT',
    MATCH_FOR_SAVE: 'MATCH_FOR_SAVE',
    PENDING_SAVE: 'PENDING_SAVE',         // content -> SW: stash captured creds (survives navigation)
    PENDING_SAVE_GET: 'PENDING_SAVE_GET', // content -> SW: PEEK this tab's pending save (non-destructive)
    PENDING_SAVE_CLEAR: 'PENDING_SAVE_CLEAR', // content -> SW: drop this tab's pending save (on commit/dismiss)

    // 2FA autofill across the post-password page
    PENDING_TOTP: 'PENDING_TOTP',         // content -> SW: stash the otpauth seed for this tab
    PENDING_TOTP_GET: 'PENDING_TOTP_GET', // content -> SW: fetch this tab's 2FA seed (kept until TTL)

    // Iframe hand-off: a subframe captured creds; ask whichever frame is the top
    // frame to surface the save dialog (the dialog must never render in an iframe).
    SURFACE_SAVE: 'SURFACE_SAVE'          // SW -> all frames of a tab
  };

  // Expose globally for every execution context.
  root.MSG = MSG;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
