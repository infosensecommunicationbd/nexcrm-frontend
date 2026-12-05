/*
 * background.js — MV3 service worker.
 * The SINGLE API broker: it owns the token + base URL and performs ALL fetch()
 * to the NexCRM API. The popup and content script message this worker; they
 * never fetch the API directly. host_permissions let this worker's fetch
 * bypass page CORS.
 *
 * SECRETS: revealed passwords travel worker->popup / worker->content as
 * one-shot in-memory messages and are NEVER written to storage.
 */
'use strict';

importScripts('lib/messages.js', 'lib/storage.js', 'lib/api.js');

var CLIPBOARD_ALARM = 'clipboard-clear';
// In-memory only (lost on worker suspend, which is fine — we just skip the clear).
var pendingClipboardSnippet = null;

// Captured login creds awaiting a save prompt, keyed by tab id. Kept in the
// worker's MEMORY only (never chrome.storage) so the prompt can survive the
// page navigation a login triggers and re-appear on the next page load.
var pendingSaves = {};
var PENDING_SAVE_TTL = 180 * 1000; // ms — long enough to outlast a 2FA step

// 2FA seed (otpauth URI) per tab, so the code can be filled on the page that
// shows the 2FA field AFTER the password is submitted. Memory only, short TTL.
var pendingTotps = {};
var PENDING_TOTP_TTL = 5 * 60 * 1000; // ms

// Recently-committed creds per tab, so a re-prompt right after saving (or after
// the post-login navigation) is short-circuited without another network match +
// audited reveal. Memory only: stores a SHA-256 of the secret, never cleartext.
// Dropped on tab close + TTL.
var lastCommits = {};
var LAST_COMMIT_TTL = 180 * 1000; // ms

// Never let a cleartext pending secret/seed linger: drop it when the tab closes.
try {
  chrome.tabs.onRemoved.addListener(function (tabId) {
    delete pendingSaves[tabId];
    delete pendingTotps[tabId];
    delete lastCommits[tabId];
  });
} catch (e) { /* tabs API unavailable — ignore */ }

// Registrable-domain helpers (mirror the content script): collapse www + a
// single subdomain level so accounts.x.com and login.x.com compare equal.
function registrableHost(value) {
  var h = '';
  try {
    var s = String(value || '').trim();
    if (s) {
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
      h = new URL(s).host.toLowerCase();
    }
  } catch (e) { h = ''; }
  h = h.replace(/^www\./, '');
  if (!h) return '';
  var parts = h.split('.');
  return parts.length > 2 ? parts.slice(-2).join('.') : h;
}
function normUser(u) { return String(u || '').trim().toLowerCase(); }
function hashSecret(s) {
  try {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s || '')))
      .then(function (buf) {
        var out = '';
        var bytes = new Uint8Array(buf);
        for (var i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
        return out;
      })
      .catch(function () { return null; });
  } catch (e) { return Promise.resolve(null); }
}

// MATCH_FOR_SAVE body: find a same-host + same-username item; if the caller
// passed a secret, reveal the stored one and compare so an unchanged credential
// is skipped (no pointless "Update").
function doMatchForSave(msg, sendResponse) {
  guard(NexApi.matchItems(msg.url)).then(function (res) {
    var items = (res && res.ok && res.data && Array.isArray(res.data.items)) ? res.data.items : [];
    var uname = normUser(msg.username);
    var match = null;

    // Match strictly by username (the user ID is the identity of a login). A
    // DIFFERENT username is always a new login — "Save" — even if its password
    // happens to equal another item's. Same username -> compare the password to
    // decide unchanged (hide) vs changed (Update).
    if (uname) {
      for (var i = 0; i < items.length; i++) {
        if (normUser(items[i].username) === uname) { match = items[i]; break; }
      }
    }

    if (!match) { sendResponse({ ok: true, existingId: null, unchanged: false }); return; }

    var capturedSecret = (typeof msg.secret === 'string') ? msg.secret : null;
    if (capturedSecret === null) { sendResponse({ ok: true, existingId: match.id, unchanged: false }); return; }

    guard(NexApi.reveal(match.id)).then(function (rev) {
      // Same username but the stored secret can't be read (decrypt error / rotated
      // key): don't nag — the login already exists, so treat it as unchanged.
      if (!rev || !rev.ok || !rev.data) { sendResponse({ ok: true, existingId: match.id, unchanged: true }); return; }
      var same = String(rev.data.secret || '') === capturedSecret;
      sendResponse({ ok: true, existingId: match.id, unchanged: same });
    });
  });
}

// --- Notifications helper ---
function notify(title, message) {
  try {
    chrome.notifications.create('', {
      type: 'basic',
      iconUrl: 'icons/icon-48.png',
      title: title || 'NexCRM Vault',
      message: message || ''
    });
  } catch (e) {
    // Notifications best-effort.
  }
}

// Tell every tab's content script the vault changed so it drops cached matches
// (e.g. a deleted item must stop being suggested immediately).
function broadcastVaultChanged() {
  try {
    chrome.tabs.query({}, function (tabs) {
      void chrome.runtime.lastError;
      (tabs || []).forEach(function (t) {
        if (t && t.id != null) {
          chrome.tabs.sendMessage(t.id, { type: MSG.VAULT_CHANGED }, function () { void chrome.runtime.lastError; });
        }
      });
    });
  } catch (e) { /* ignore */ }
}

// Broadcast AUTH_EXPIRED to any open popup.
function broadcastExpired() {
  try {
    chrome.runtime.sendMessage({ type: MSG.AUTH_EXPIRED });
  } catch (e) {
    // No listener (popup closed) — ignore.
  }
}

// Wrap an API result: if authExpired, broadcast then pass through.
function guard(promise) {
  return promise.then(function (res) {
    if (res && res.authExpired) broadcastExpired();
    return res;
  });
}

// --- Message router ---
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  // Reject messages from arbitrary external pages/extensions. Internal callers
  // (popup, offscreen) have sender.id === chrome.runtime.id and no sender.tab;
  // content scripts carry a sender.tab. Anything else is untrusted.
  if (sender.id !== chrome.runtime.id && !sender.tab) {
    return false;
  }
  if (!msg || !msg.type) return false;

  switch (msg.type) {
    case MSG.AUTH_STATE: {
      Promise.all([NexStore.getToken(), NexStore.getUser()]).then(function (vals) {
        sendResponse({ loggedIn: !!vals[0], user: vals[1] || null });
      });
      return true;
    }

    case MSG.AUTH_LOGIN: {
      NexApi.login(msg.email, msg.password).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.AUTH_TWO_FACTOR_CHALLENGE: {
      NexApi.twoFactorChallenge(msg.twoFactorToken, msg.code, msg.rememberDevice, msg.email).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.AUTH_TWO_FACTOR_EMAIL_CODE: {
      NexApi.sendTwoFactorEmailCode(msg.twoFactorToken).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.AUTH_LOGOUT: {
      NexApi.logout().then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_LIST: {
      guard(NexApi.listItems({ search: msg.search, page: msg.page, folderId: msg.folderId })).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_MATCH: {
      // No token -> not signed in: return nothing (no API call, no autofill menu).
      NexStore.getToken().then(function (tok) {
        if (!tok) { sendResponse({ ok: true, data: { items: [] } }); return; }
        guard(NexApi.matchItems(msg.url)).then(function (res) { sendResponse(res); });
      });
      return true;
    }

    case MSG.VAULT_FOLDERS: {
      guard(NexApi.listFolders()).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_REVEAL: {
      guard(NexApi.reveal(msg.id)).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_CREATE: {
      guard(NexApi.createItem(msg.item)).then(function (res) {
        if (res && res.ok) broadcastVaultChanged();
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_UPDATE: {
      guard(NexApi.updateItem(msg.id, msg.patch)).then(function (res) {
        if (res && res.ok) broadcastVaultChanged();
        sendResponse(res);
      });
      return true;
    }

    case MSG.VAULT_DELETE: {
      guard(NexApi.deleteItem(msg.id)).then(function (res) {
        if (res && res.ok) broadcastVaultChanged();
        sendResponse(res);
      });
      return true;
    }

    case MSG.COPY_SECRET: {
      // Reveal a secret and hand it to the popup to copy (one-shot, in-memory).
      guard(NexApi.reveal(msg.id)).then(function (res) {
        sendResponse(res);
      });
      return true;
    }

    case MSG.GET_ACTIVE_TAB: {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        var tab = tabs && tabs[0];
        sendResponse({ url: tab ? tab.url : null, tabId: tab ? tab.id : null });
      });
      return true;
    }

    case MSG.CAPTURE_TAB: {
      // Screenshot the visible tab so the popup can scan it for a 2FA QR code.
      try {
        chrome.tabs.captureVisibleTab(null, { format: 'png' }, function (dataUrl) {
          if (chrome.runtime.lastError || !dataUrl) {
            sendResponse({ ok: false, dataUrl: null });
            return;
          }
          sendResponse({ ok: true, dataUrl: dataUrl });
        });
      } catch (e) {
        sendResponse({ ok: false, dataUrl: null });
      }
      return true;
    }

    case MSG.AUTOFILL_REQUEST: {
      // Reveal then push the credential into the target tab.
      guard(NexApi.reveal(msg.itemId)).then(function (res) {
        if (!res || !res.ok || !res.data) {
          sendResponse(res || { ok: false, message: 'Reveal failed.' });
          return;
        }
        var secret = res.data.secret;
        // We need the username; the popup passes it through to avoid a 2nd call.
        var username = msg.username || '';
        chrome.tabs.sendMessage(
          msg.tabId,
          { type: MSG.FILL, username: username, password: secret },
          function (resp) {
            // Ignore lastError (no content script on some pages). Relay whether a
            // field was actually filled so the popup can warn when there wasn't.
            void chrome.runtime.lastError;
            sendResponse({ ok: true, filled: !!(resp && resp.filled) });
          }
        );
      });
      return true;
    }

    case MSG.MATCH_FOR_SAVE: {
      // No token -> not signed in: tell the content script to never show the
      // save/update prompt (this is what kept it from popping up when signed out).
      NexStore.getToken().then(function (tok) {
        if (!tok) { sendResponse({ ok: true, notLoggedIn: true }); return; }
        // Fast path: we just committed this exact credential on this tab — answer
        // "nothing changed" without re-running the network match or an audited
        // reveal. Kills the duplicate prompt after a save / post-login navigation.
        var lcTab = sender && sender.tab ? sender.tab.id : null;
        var lc = lcTab != null ? lastCommits[lcTab] : null;
        if (lc && (Date.now() - lc.ts) < LAST_COMMIT_TTL &&
            lc.rkey && lc.rkey === registrableHost(msg.url) && lc.username === normUser(msg.username)) {
          if (typeof msg.secret !== 'string') {
            sendResponse({ ok: true, existingId: lc.itemId, unchanged: true });
            return;
          }
          hashSecret(msg.secret).then(function (h) {
            if (h && lc.secretHash && h === lc.secretHash) {
              sendResponse({ ok: true, existingId: lc.itemId, unchanged: true });
            } else {
              doMatchForSave(msg, sendResponse); // password actually changed — fall through
            }
          });
          return;
        }
        doMatchForSave(msg, sendResponse);
      });
      return true;
    }

    case MSG.SAVE_COMMIT: {
      var p;
      if (msg.existingId) {
        p = NexApi.updateItem(msg.existingId, {
          secret: msg.secret,
          username: msg.username,
          name: msg.name,
          url: msg.url
        });
      } else {
        p = NexApi.createItem({
          type: 'login',
          name: msg.name,
          username: msg.username,
          url: msg.url,
          secret: msg.secret
        });
      }
      guard(p).then(function (res) {
        if (res && res.ok) {
          notify('NexCRM Vault', msg.existingId ? 'Login updated.' : 'Saved to NexCRM.');
          // Remember this commit so an immediate re-prompt (post-login nav /
          // re-login) is short-circuited (see MATCH_FOR_SAVE). Hash the secret —
          // never keep a second cleartext copy.
          var committedId = msg.existingId || (res.data && res.data.id) || null;
          var scTab = sender && sender.tab ? sender.tab.id : null;
          if (scTab != null && committedId) {
            hashSecret(msg.secret).then(function (h) {
              lastCommits[scTab] = {
                rkey: registrableHost(msg.url),
                username: normUser(msg.username),
                secretHash: h,
                itemId: committedId,
                ts: Date.now()
              };
              (function (id) { setTimeout(function () { delete lastCommits[id]; }, LAST_COMMIT_TTL); })(scTab);
            });
          }
        }
        sendResponse(res);
      });
      return true;
    }

    case MSG.PENDING_SAVE: {
      // Stash the just-submitted creds for this tab so the prompt survives a
      // navigation. Memory only, short-lived.
      var tabId = sender && sender.tab ? sender.tab.id : null;
      if (tabId != null) {
        pendingSaves[tabId] = {
          host: msg.host || '',
          url: msg.url || '',
          username: msg.username || '',
          secret: msg.secret || '',
          ts: Date.now()
        };
        // Auto-evict at TTL so the secret can't sit in memory if the next page
        // never asks for it (timers don't survive SW suspension — that's fine,
        // suspension wipes the map too).
        (function (id) {
          setTimeout(function () { delete pendingSaves[id]; }, PENDING_SAVE_TTL);
        })(tabId);
        // Ask the tab's TOP frame to surface the dialog — covers iframe logins,
        // where the capturing subframe can't render the dialog itself. Only when
        // there's a real secret to save (a username-only stash must not prompt).
        if (msg.secret) {
          try {
            chrome.tabs.sendMessage(tabId, { type: MSG.SURFACE_SAVE }, function () { void chrome.runtime.lastError; });
          } catch (e) { /* ignore */ }
        }
      }
      sendResponse({ ok: true });
      return true;
    }

    case MSG.PENDING_SAVE_GET: {
      // Non-destructive PEEK: keep the stash until the prompt is actually acted on
      // (PENDING_SAVE_CLEAR) or it ages out. A destructive read could lose the
      // creds if the page redirects again mid-2FA before the dialog is shown.
      var gid = sender && sender.tab ? sender.tab.id : null;
      var entry = gid != null ? pendingSaves[gid] : null;
      if (entry && (Date.now() - entry.ts) < PENDING_SAVE_TTL) {
        sendResponse({ ok: true, pending: entry });
      } else {
        if (gid != null && entry) delete pendingSaves[gid]; // stale — evict
        sendResponse({ ok: true, pending: null });
      }
      return true;
    }

    case MSG.PENDING_SAVE_CLEAR: {
      // Drop this tab's stash once the user has committed or dismissed the prompt,
      // so it can't re-surface on a later page load.
      var clrId = sender && sender.tab ? sender.tab.id : null;
      if (clrId != null) delete pendingSaves[clrId];
      sendResponse({ ok: true });
      return true;
    }

    case MSG.PENDING_TOTP: {
      var ttabId = sender && sender.tab ? sender.tab.id : null;
      if (ttabId != null && msg.otpauth) {
        pendingTotps[ttabId] = { otpauth: msg.otpauth, ts: Date.now() };
        (function (id) { setTimeout(function () { delete pendingTotps[id]; }, PENDING_TOTP_TTL); })(ttabId);
      }
      sendResponse({ ok: true });
      return true;
    }

    case MSG.PENDING_TOTP_GET: {
      var tgid = sender && sender.tab ? sender.tab.id : null;
      var tentry = tgid != null ? pendingTotps[tgid] : null;
      if (tentry && (Date.now() - tentry.ts) < PENDING_TOTP_TTL) {
        // Keep it — TOTP rotates, the page may need a fresh code on retry.
        sendResponse({ ok: true, otpauth: tentry.otpauth });
      } else {
        if (tgid != null) delete pendingTotps[tgid];
        sendResponse({ ok: true, otpauth: null });
      }
      return true;
    }

    case MSG.SETTINGS_GET: {
      NexStore.getSettings().then(function (s) {
        sendResponse({ ok: true, settings: s });
      });
      return true;
    }

    case MSG.SETTINGS_SET: {
      NexStore.setSettings(msg.patch || {}).then(function (s) {
        sendResponse({ ok: true, settings: s });
      });
      return true;
    }

    case MSG.ARM_CLIPBOARD_CLEAR: {
      if (sender.id !== chrome.runtime.id) return false;
      pendingClipboardSnippet = typeof msg.snippet === 'string' ? msg.snippet : null;
      try {
        chrome.alarms.create(CLIPBOARD_ALARM, { delayInMinutes: 20 / 60 });
      } catch (e) {
        // alarms unavailable — ignore.
      }
      sendResponse({ ok: true });
      return true;
    }

    default:
      return false;
  }
});

// --- Clipboard auto-clear via offscreen document ---
chrome.alarms.onAlarm.addListener(function (alarm) {
  if (!alarm || alarm.name !== CLIPBOARD_ALARM) return;
  clearClipboardIfUnchanged();
});

function clearClipboardIfUnchanged() {
  var snippet = pendingClipboardSnippet;
  if (!snippet) return;

  ensureOffscreen()
    .then(function () {
      return new Promise(function (resolve) {
        chrome.runtime.sendMessage(
          { target: 'offscreen', action: 'clear-clipboard', snippet: snippet },
          function (resp) {
            void chrome.runtime.lastError;
            resolve(resp);
          }
        );
      });
    })
    .then(function (resp) {
      pendingClipboardSnippet = null;
      closeOffscreen();
      if (resp && resp.cleared) {
        notify('NexCRM Vault', 'Clipboard cleared.');
      }
    })
    .catch(function () {
      pendingClipboardSnippet = null;
      closeOffscreen();
    });
}

function ensureOffscreen() {
  // chrome.offscreen.hasDocument may not exist on all channels; guard it.
  var check = (chrome.offscreen && chrome.offscreen.hasDocument)
    ? chrome.offscreen.hasDocument()
    : Promise.resolve(false);

  return Promise.resolve(check).then(function (has) {
    if (has) return;
    return chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['CLIPBOARD'],
      justification: 'Clear a copied credential from the clipboard after a timeout.'
    }).catch(function (e) {
      // If it already exists, swallow the "Only a single offscreen" error.
      if (e && /single offscreen|already/i.test(String(e.message || e))) return;
      throw e;
    });
  });
}

function closeOffscreen() {
  try {
    if (chrome.offscreen && chrome.offscreen.closeDocument) {
      chrome.offscreen.closeDocument().catch(function () {});
    }
  } catch (e) {
    // ignore
  }
}
