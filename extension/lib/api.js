/*
 * lib/api.js
 * Loaded into the service worker via importScripts. Exposes a global NexApi.
 * This is the SINGLE place that performs fetch() against the NexCRM API.
 *
 * Response envelope (always): { success, message, data, errors }.
 * SECURITY: never logs a secret/password. Reveal results are returned to the
 * caller in-memory and never persisted.
 */
(function (root) {
  'use strict';

  // Registrable-host equality (local equivalent of background.js's helper) so
  // the host-filter fallback matches by registrable domain, not substring.
  function registrableHost(h) {
    if (!h) return '';
    const parts = String(h).toLowerCase().replace(/^www\./, '').split('.');
    return parts.length <= 2 ? parts.join('.') : parts.slice(-2).join('.');
  }

  function baseUrl() {
    // NexStore is loaded before api.js in background.js importScripts order.
    return NexStore.getSettings().then(function (s) {
      return s.apiBase;
    });
  }

  // Core request. Returns a normalized shape:
  //   { ok:true, data, message }
  //   { ok:false, message, errors }
  //   { ok:false, authExpired:true }
  //   { ok:false, requiresVerification:true, message, email }
  function request(path, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    var auth = opts.auth !== false; // default true
    var body = opts.body;

    return baseUrl().then(function (base) {
      var url = base.replace(/\/+$/, '') + '/' + String(path).replace(/^\/+/, '');

      var headers = {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      };

      var tokenPromise = auth ? NexStore.getToken() : Promise.resolve(null);

      return tokenPromise.then(function (token) {
        if (auth && token) {
          headers.Authorization = 'Bearer ' + token;
        }

        var init = { method: method, headers: headers };
        if (body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD') {
          init.body = JSON.stringify(body);
        }

        return fetch(url, init).then(function (resp) {
          var status = resp.status;
          return resp.text().then(function (text) {
            var json = null;
            if (text) {
              try {
                json = JSON.parse(text);
              } catch (e) {
                json = null;
              }
            }
            json = json || {};

            // 401 on an AUTHENTICATED call -> session expired. Clear auth. (A
            // 401 from the unauthenticated login call is just bad credentials —
            // let it fall through to the generic error with the API's message.)
            if (status === 401 && auth) {
              return NexStore.clearAuth().then(function () {
                return { ok: false, authExpired: true, message: 'Session expired. Log in again.' };
              });
            }

            // 403 with requires_verification -> unverified email gate.
            if (
              status === 403 &&
              json &&
              json.data &&
              json.data.requires_verification === true
            ) {
              return {
                ok: false,
                requiresVerification: true,
                message: json.message || 'Your email is not verified yet.',
                email: json.data.email || null
              };
            }

            // 403 with requires_2fa -> two-factor challenge needed. Surface the
            // stateless challenge token + email so the popup can show the code screen.
            if (
              status === 403 &&
              json &&
              json.data &&
              json.data.requires_2fa === true
            ) {
              return {
                ok: false,
                requires2fa: true,
                twoFactorToken: json.data.two_factor_token || null,
                email: json.data.email || null,
                message: json.message || 'Enter the code from your authenticator app to continue.'
              };
            }

            if (status >= 200 && status < 300 && json.success !== false) {
              return { ok: true, data: json.data, message: json.message || '' };
            }

            return {
              ok: false,
              status: status,
              message: json.message || ('Request failed (' + status + ')'),
              errors: json.errors || null
            };
          });
        }).catch(function (err) {
          return {
            ok: false,
            message: 'Network error: ' + (err && err.message ? err.message : 'unreachable'),
            networkError: true
          };
        });
      });
    });
  }

  // ---- Auth helpers ----

  function login(email, password) {
    // Replay the per-email trusted-device token (if any) so a remembered device
    // skips the 2FA challenge — exactly like the web app.
    return NexStore.getDeviceToken(email).then(function (deviceToken) {
      var body = { email: email, password: password };
      if (deviceToken) body.trusted_device_token = deviceToken;
      return request('auth/login', { method: 'POST', auth: false, body: body });
    }).then(function (res) {
      if (res.ok && res.data && res.data.token) {
        return NexStore.setAuth(res.data.token, res.data.user || null).then(function () {
          return { ok: true, user: res.data.user || null };
        });
      }
      return res;
    });
  }

  // Complete a 2FA challenge. `code` may be a TOTP, a backup code, or an emailed
  // code — the backend tries all three. On success stores auth and, when the user
  // asked to trust the device, persists the returned device token for that email.
  function twoFactorChallenge(twoFactorToken, code, rememberDevice, email) {
    return request('auth/two-factor-challenge', {
      method: 'POST',
      auth: false,
      body: {
        two_factor_token: twoFactorToken,
        code: code,
        remember_device: !!rememberDevice
      }
    }).then(function (res) {
      if (res.ok && res.data && res.data.token) {
        var saves = [NexStore.setAuth(res.data.token, res.data.user || null)];
        if (rememberDevice && email && res.data.trusted_device_token) {
          saves.push(NexStore.setDeviceToken(email, res.data.trusted_device_token));
        }
        return Promise.all(saves).then(function () {
          return { ok: true, user: res.data.user || null };
        });
      }
      return res;
    });
  }

  // Ask the backend to email a one-time sign-in code for the current challenge.
  function sendTwoFactorEmailCode(twoFactorToken) {
    return request('auth/two-factor-email-code', {
      method: 'POST',
      auth: false,
      body: { two_factor_token: twoFactorToken }
    });
  }

  function logout() {
    // Best-effort revoke, then always clear local auth.
    return request('auth/logout', { method: 'POST' })
      .catch(function () { return { ok: false }; })
      .then(function () {
        return NexStore.clearAuth().then(function () {
          return { ok: true };
        });
      });
  }

  function me() {
    return request('auth/me', { method: 'GET' });
  }

  // ---- Vault helpers ----

  // List every vault item the caller may see (own + shared, both 'login' and
  // 'subscription'). Pages through the whole result set (backend caps per_page
  // at 100) so the popup and match fallback never silently drop overflow.
  function listItems(params) {
    params = params || {};
    function page(n, acc) {
      var qs = [];
      if (params.type) qs.push('type=' + encodeURIComponent(params.type));
      if (params.search) qs.push('search=' + encodeURIComponent(params.search));
      // '' = every folder, 'none' = unfiled only, <id> = that folder.
      if (params.folderId) qs.push('folder_id=' + encodeURIComponent(params.folderId));
      qs.push('per_page=100');
      qs.push('page=' + n);
      return request('vault/items?' + qs.join('&'), { method: 'GET' }).then(function (res) {
        if (!res.ok) return res;
        var items = (res.data && res.data.items) || [];
        // Resource collection may nest under data when serialised oddly — tolerate both.
        if (!Array.isArray(items) && items && Array.isArray(items.data)) items = items.data;
        acc = acc.concat(items);
        var last = (res.data && res.data.pagination && res.data.pagination.last_page) || 1;
        if (n >= last || items.length === 0 || n >= 20) {
          return { ok: true, data: { items: acc } };
        }
        return page(n + 1, acc);
      });
    }
    // Single-page opt-in for callers that already manage pagination.
    if (params.page) {
      var qs = [];
      if (params.type) qs.push('type=' + encodeURIComponent(params.type));
      if (params.search) qs.push('search=' + encodeURIComponent(params.search));
      if (params.folderId) qs.push('folder_id=' + encodeURIComponent(params.folderId));
      qs.push('per_page=100');
      qs.push('page=' + encodeURIComponent(params.page));
      return request('vault/items?' + qs.join('&'), { method: 'GET' });
    }
    return page(1, []);
  }

  // Host of a URL or scheme-less host/path (mirrors backend hostFromUrl).
  function hostFromUrl(u) {
    if (!u) return '';
    try {
      var s = String(u).trim();
      if (!s) return '';
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
      return new URL(s).host.toLowerCase().replace(/^\.+/, '');
    } catch (e) {
      return '';
    }
  }

  // matchItems(url): try the dedicated /match endpoint; on 404/network fall back
  // to list + client-side host filtering so an older API never breaks autofill.
  function matchItems(url) {
    if (!url) return Promise.resolve({ ok: true, data: { items: [] } });
    var host = hostFromUrl(url);
    if (!host) return Promise.resolve({ ok: true, data: { items: [] } });

    return request('vault/items/match?url=' + encodeURIComponent(url), { method: 'GET' })
      .then(function (res) {
        if (res.ok) {
          // Normalise items array (empty [] is fine).
          var items = (res.data && res.data.items) || [];
          if (!Array.isArray(items) && items && Array.isArray(items.data)) items = items.data;
          return { ok: true, data: { items: items } };
        }
        // 404 (route missing on an older deploy) or soft failure → client filter.
        if (res.status === 404 || res.status === 422) {
          return listItems({ search: host.split('.')[0] || host }).then(function (lr) {
            if (!lr.ok) return lr;
            var all = (lr.data && lr.data.items) || [];
            var filtered = all.filter(function (it) {
              var h1 = hostFromUrl(it.url || '');
              var h2 = hostFromUrl(it.access_link || '');
              return (
                (h1 && registrableHost(h1) === registrableHost(host)) ||
                (h2 && registrableHost(h2) === registrableHost(host))
              );
            });
            return { ok: true, data: { items: filtered } };
          });
        }
        return res;
      });
  }

  // Folders the caller can open. A folder share cascades to its credentials, so
  // this is only used for labelling + filtering + choosing where a new login is
  // filed — the server still decides what's visible. An older API (no folders
  // route) 404s: callers treat that as "no folders" and the popup hides the UI.
  function listFolders() {
    return request('vault/folders', { method: 'GET' }).then(function (res) {
      if (res.ok) {
        var folders = (res.data && res.data.folders) || [];
        if (!Array.isArray(folders)) folders = [];
        return { ok: true, data: { folders: folders } };
      }
      if (res.status === 404) return { ok: true, data: { folders: [] } };
      return res;
    });
  }

  function createItem(item) {
    return request('vault/items', { method: 'POST', body: item });
  }

  function updateItem(id, patch) {
    return request('vault/items/' + encodeURIComponent(id), { method: 'PUT', body: patch });
  }

  // reveal: the ONLY way to obtain a password. Audited server-side.
  function reveal(id) {
    return request('vault/items/' + encodeURIComponent(id) + '/reveal', { method: 'POST' });
  }

  function deleteItem(id) {
    return request('vault/items/' + encodeURIComponent(id), { method: 'DELETE' });
  }

  root.NexApi = {
    baseUrl: baseUrl,
    request: request,
    login: login,
    twoFactorChallenge: twoFactorChallenge,
    sendTwoFactorEmailCode: sendTwoFactorEmailCode,
    logout: logout,
    me: me,
    listItems: listItems,
    listFolders: listFolders,
    matchItems: matchItems,
    createItem: createItem,
    updateItem: updateItem,
    deleteItem: deleteItem,
    reveal: reveal,
    hostFromUrl: hostFromUrl
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
