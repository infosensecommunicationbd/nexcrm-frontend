/*
 * lib/storage.js
 * Promise wrappers over chrome.storage.local. Works in the service worker and
 * the popup (and content script). Exposes a global NexStore.
 *
 * SECURITY: this module NEVER stores a secret/password. It stores only the
 * Sanctum token, the user profile, settings, and the per-site "never" list.
 */
(function (root) {
  'use strict';

  var KEYS = {
    TOKEN: 'nexcrm_token',
    USER: 'nexcrm_user',
    SETTINGS: 'nexcrm_settings',
    NEVER: 'nexcrm_neverList',
    // Draft of the email being typed on the login screen, so a half-finished
    // sign-in survives the popup closing (Chrome destroys the popup on blur).
    // NOT a secret — only the email; the password is never persisted.
    LOGIN_EMAIL: 'nexcrm_login_email',
    // Per-email "trust this device 30 days" tokens (2FA). Mirrors the web app's
    // `nexcrm_2fa_devices` map. NOT a secret — an opaque device id the server
    // hashes; replayed on the next login to skip the 2FA challenge.
    DEVICES: 'nexcrm_2fa_devices'
  };

  var DEFAULT_SETTINGS = { apiBase: 'https://api.nexcrm.net/api' };

  function get(keys) {
    return new Promise(function (resolve) {
      chrome.storage.local.get(keys, function (res) {
        resolve(res || {});
      });
    });
  }

  function set(obj) {
    return new Promise(function (resolve) {
      chrome.storage.local.set(obj, function () {
        resolve();
      });
    });
  }

  function remove(keys) {
    return new Promise(function (resolve) {
      chrome.storage.local.remove(keys, function () {
        resolve();
      });
    });
  }

  function getToken() {
    return get(KEYS.TOKEN).then(function (r) {
      return r[KEYS.TOKEN] || null;
    });
  }

  function getUser() {
    return get(KEYS.USER).then(function (r) {
      return r[KEYS.USER] || null;
    });
  }

  function setAuth(token, user) {
    var obj = {};
    obj[KEYS.TOKEN] = token;
    obj[KEYS.USER] = user || null;
    return set(obj);
  }

  function clearAuth() {
    return remove([KEYS.TOKEN, KEYS.USER]);
  }

  function getSettings() {
    return get(KEYS.SETTINGS).then(function (r) {
      var s = r[KEYS.SETTINGS] || {};
      var out = {
        apiBase: typeof s.apiBase === 'string' && s.apiBase ? s.apiBase : DEFAULT_SETTINGS.apiBase,
        // Offer to save passwords on sign-in. Default ON unless explicitly false.
        offerSave: s.offerSave !== false
      };
      // Only ever talk to a known API origin (matches manifest host_permissions).
      var VALID_BASES = ['https://api.nexcrm.net/api', 'http://127.0.0.1:8000/api'];
      if (VALID_BASES.indexOf(out.apiBase) === -1) out.apiBase = DEFAULT_SETTINGS.apiBase;
      return out;
    });
  }

  function setSettings(patch) {
    return getSettings().then(function (current) {
      var merged = Object.assign({}, current, patch || {});
      var obj = {};
      obj[KEYS.SETTINGS] = merged;
      return set(obj).then(function () {
        return merged;
      });
    });
  }

  function setLoginEmail(email) {
    var obj = {};
    obj[KEYS.LOGIN_EMAIL] = String(email || '');
    return set(obj);
  }

  function getLoginEmail() {
    return get(KEYS.LOGIN_EMAIL).then(function (r) {
      return r[KEYS.LOGIN_EMAIL] || '';
    });
  }

  function clearLoginEmail() {
    return remove([KEYS.LOGIN_EMAIL]);
  }

  // Trusted-device token for a given email (or null). Stored as a per-email map
  // so multiple accounts on one browser each keep their own.
  function getDeviceToken(email) {
    if (!email) return Promise.resolve(null);
    return get(KEYS.DEVICES).then(function (r) {
      var map = r[KEYS.DEVICES];
      if (!map || typeof map !== 'object') return null;
      var t = map[String(email).toLowerCase()];
      return typeof t === 'string' && t ? t : null;
    });
  }

  function setDeviceToken(email, token) {
    if (!email || !token) return Promise.resolve();
    return get(KEYS.DEVICES).then(function (r) {
      var map = (r[KEYS.DEVICES] && typeof r[KEYS.DEVICES] === 'object') ? r[KEYS.DEVICES] : {};
      map[String(email).toLowerCase()] = String(token);
      var obj = {};
      obj[KEYS.DEVICES] = map;
      return set(obj);
    });
  }

  function getNeverList() {
    return get(KEYS.NEVER).then(function (r) {
      var list = r[KEYS.NEVER];
      return Array.isArray(list) ? list : [];
    });
  }

  function addNever(host) {
    if (!host) return Promise.resolve([]);
    return getNeverList().then(function (list) {
      var h = String(host).toLowerCase();
      if (list.indexOf(h) === -1) list.push(h);
      var obj = {};
      obj[KEYS.NEVER] = list;
      return set(obj).then(function () {
        return list;
      });
    });
  }

  root.NexStore = {
    KEYS: KEYS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getToken: getToken,
    getUser: getUser,
    setAuth: setAuth,
    clearAuth: clearAuth,
    setLoginEmail: setLoginEmail,
    getLoginEmail: getLoginEmail,
    clearLoginEmail: clearLoginEmail,
    getSettings: getSettings,
    setSettings: setSettings,
    getNeverList: getNeverList,
    addNever: addNever,
    getDeviceToken: getDeviceToken,
    setDeviceToken: setDeviceToken
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
