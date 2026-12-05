/*
 * content.js
 * Runs on every page (https/http). Stays INERT until it confirms a real login
 * form exists. Responsibilities:
 *   1. Listen for {type: MSG.FILL} to autofill credentials pushed by the worker.
 *   2. Watch for login-form submissions (submit + click/Enter on submit
 *      controls, because SPA logins preventDefault + XHR) and offer to save the
 *      typed username+password to NexCRM via a persistent Shadow-DOM dialog.
 *
 * SECURITY: never logs or stores the password. Captured creds live only long
 * enough to send SAVE_COMMIT to the worker.
 */
(function () {
  'use strict';

  // Runs in EVERY frame (all_frames:true) so logins inside iframes are detected
  // and filled. Only the TOP frame renders the save dialog — a dialog inside a
  // tiny iframe would be clipped. Subframes stash captured creds to the worker,
  // which broadcasts SURFACE_SAVE so the top frame surfaces the prompt.
  var isTop = (window.top === window);

  var boundForms = new WeakSet();
  var boundControls = new WeakSet();
  var boundFields = new WeakSet(); // username/password fields with focus listeners
  var captured = null; // { name, username, secret, url, host, existingId }
  var saveHost = null; // the injected dialog host element
  var dialogRefs = null; // { username, password, website } input elements

  // Inline autofill-suggestion menu state.
  var autofillHost = null;   // the injected Shadow-DOM menu host
  var autofillAnchor = null; // the field the menu is anchored to
  var matchCache = null;     // cached vault matches for this page (array)
  var matchCacheAt = 0;
  var matchPending = false;
  var filling = false;       // true while we programmatically fill (suppresses re-open)

  // Save-on-sign-in state (cached from chrome.storage so the submit path is sync).
  var loggedIn = false;        // signed in to the NexCRM extension? (token present)
  var settingOfferSave = true; // "Ask to save passwords" toggle (default on)
  var neverHosts = [];         // per-site "never save" hosts
  var recentlyHandled = false; // collapse multiple submit signals for one login
  var lastPromptedSig = '';    // dedup the field-based prompt for the same creds
  var lastTerminalSig = '';    // dedup the blur/change compare-secret check
  var blurTimer = null;        // debounce for the blur/change save trigger
  var dialogTouched = false;   // user has edited the save dialog directly
  var promptDismissed = false; // user clicked No thanks / closed — stop nagging this page
  var totpAttempted = false;   // only auto-fill the 2FA code once per page
  var matchForSavePending = false; // a MATCH_FOR_SAVE round-trip is in flight

  var NAVY = '#1C2E4D';
  var NAVY_HOVER = '#2B3E62';

  // ---------- Extension-context safety ----------
  // After the extension is reloaded/updated, content scripts already running in
  // open tabs are orphaned: their chrome.* calls throw "Extension context
  // invalidated". Guard every chrome call and tear the orphan down cleanly.
  var teardownDone = false;
  function extAlive() {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
  }
  function teardown() {
    if (teardownDone) return;
    teardownDone = true;
    try { if (observer) observer.disconnect(); } catch (e) { /* noop */ }
    try { removeAutofillMenu(); } catch (e) { /* noop */ }
    try { removeSaveDialog(); } catch (e) { /* noop */ }
  }
  function sendMsg(message, cb) {
    if (!extAlive()) { if (cb) { try { cb(undefined); } catch (e) { /* noop */ } } return; }
    try {
      chrome.runtime.sendMessage(message, function (resp) {
        void chrome.runtime.lastError;
        if (cb) cb(resp);
      });
    } catch (e) { teardown(); if (cb) { try { cb(undefined); } catch (e2) { /* noop */ } } }
  }
  function storageGet(keys, cb) {
    if (!extAlive()) { cb({}); return; }
    try { chrome.storage.local.get(keys, function (r) { void chrome.runtime.lastError; cb(r || {}); }); }
    catch (e) { teardown(); cb({}); }
  }
  function storageSet(obj, cb) {
    if (!extAlive()) { if (cb) cb(); return; }
    try { chrome.storage.local.set(obj, function () { void chrome.runtime.lastError; if (cb) cb(); }); }
    catch (e) { teardown(); if (cb) cb(); }
  }

  // ---------- Autofill listener ----------
  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (!msg) return;
      if (msg.type === MSG.VAULT_CHANGED) {
        // The vault changed (e.g. an item was deleted) — drop cached suggestions
        // so a removed credential stops appearing in the inline menu.
        matchCache = null; matchCacheAt = 0;
        removeAutofillMenu();
        return;
      }
      if (msg.type === MSG.SURFACE_SAVE) {
        // A subframe captured creds; only the top frame surfaces the dialog.
        if (isTop) checkPendingSave();
        return;
      }
      if (msg.type !== MSG.FILL) return;
      var filled = fillActiveLogin(msg.username || '', msg.password || '');
      // Report back so the popup can tell the user when there was no field to fill
      // (e.g. they clicked Autofill on a page without a login form).
      if (sendResponse) { try { sendResponse({ filled: filled }); } catch (e) { /* noop */ } }
    });
  } catch (e) { /* extension context gone */ }

  // Fill the current page's login. Handles the normal username+password form AND
  // email-first steps (no password field yet — fill just the username box).
  // Returns true when at least one field was filled.
  function fillActiveLogin(username, password) {
    var forms = NexFill.detectLoginForms();
    if (forms.length) {
      var f = forms[0];
      // Only report success if there's actually something to place into a field —
      // otherwise the popup would close on a no-op instead of warning the user.
      var didFill = !!(f.usernameEl && username) || !!(f.passwordEl && (password || '').length);
      NexFill.fill(f.usernameEl, f.passwordEl, username || '', password || '');
      return didFill;
    }
    var userEl = NexFill.findVisibleUsername ? NexFill.findVisibleUsername() : null;
    if (userEl && username) {
      NexFill.fill(userEl, null, username, '');
      return true;
    }
    return false;
  }

  // ---------- Detection + binding ----------
  function currentHost() {
    try { return location.host.toLowerCase(); } catch (e) { return ''; }
  }

  function hostName(u) {
    try {
      var withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : ('https://' + u);
      return new URL(withScheme).host.toLowerCase().replace(/^www\./, '');
    } catch (e) { return ''; }
  }

  function readCreds(detected) {
    if (!detected) return null;
    var username = detected.usernameEl ? String(detected.usernameEl.value || '').trim() : '';
    var password = detected.passwordEl ? String(detected.passwordEl.value || '') : '';
    if (!password) return null; // nothing to save
    return { username: username, secret: password };
  }

  function detectedForElement(el) {
    var forms = NexFill.detectLoginForms();
    if (!forms.length) return null;
    if (el) {
      for (var i = 0; i < forms.length; i++) {
        if (forms[i].form && forms[i].form.contains(el)) return forms[i];
        if (forms[i].passwordEl && el.contains && el.contains(forms[i].passwordEl)) return forms[i];
      }
    }
    return forms[0];
  }

  function handleSubmitAttempt(detected) {
    if (!extAlive()) { teardown(); return; }
    if (!loggedIn) return; // never capture/stash when signed out of the extension
    if (recentlyHandled) return; // collapse submit + click + Enter into one
    var creds = readCreds(detected);
    if (!creds) return;
    var host = currentHost();
    if (!settingOfferSave || neverHosts.indexOf(host) !== -1) return;

    recentlyHandled = true;
    setTimeout(function () { recentlyHandled = false; }, 1500);

    var rec = { host: host, url: location.href, username: creds.username, secret: creds.secret };
    // Stash in the service worker FIRST — this survives the page navigation a
    // login triggers, so the prompt can re-appear on the next page (the async
    // MATCH_FOR_SAVE below often loses the race against unload).
    sendMsg({ type: MSG.PENDING_SAVE, host: rec.host, url: rec.url, username: rec.username, secret: rec.secret });
    // Top frame: show the prompt now (covers in-place / SPA logins that don't
    // navigate). Subframes can't render — the PENDING_SAVE stash above makes the
    // worker broadcast SURFACE_SAVE so the top frame surfaces it. Full-page logins
    // that unload before the async match completes are caught on the next page.
    if (isTop) presentSavePrompt(rec, { compareSecret: true });
  }

  function looksLikeUsername(v) {
    v = String(v || '').trim();
    if (!v) return false;
    return /\S+@\S+\.\S+/.test(v) || v.length >= 3; // an email, or a reasonable username
  }

  // Field-based trigger: once a valid username/email AND a password are present,
  // offer to save — without waiting for the submit click, which some SPA login
  // forms swallow. `terminal` is true on blur/change (the value is settled) and
  // false on each input keystroke. Deduped per credential so it doesn't nag.
  function maybePromptFromFields(entry, terminal) {
    if (!extAlive() || filling || promptDismissed) return;
    if (!loggedIn || !settingOfferSave) return;
    var u = entry.usernameEl ? String(entry.usernameEl.value || '').trim() : '';
    var p = entry.passwordEl ? String(entry.passwordEl.value || '') : '';
    if (!p || p.length < 4) return;                       // need a real password
    if (entry.usernameEl && !looksLikeUsername(u)) return; // need a valid-ish username when a field exists
    var host = currentHost();
    if (neverHosts.indexOf(host) !== -1) return;

    // Subframe: can't render the dialog here. On a TERMINAL event (blur/change),
    // stash so the worker broadcasts SURFACE_SAVE and the top frame surfaces it.
    // (Per-keystroke stashing would spam the worker, so input events are ignored.)
    if (!isTop) {
      if (!terminal) return;
      var sigSub = registrable(host) + '|' + u + '|' + p;
      if (sigSub === lastPromptedSig) return;
      lastPromptedSig = sigSub;
      sendMsg({ type: MSG.PENDING_SAVE, host: host, url: location.href, username: u, secret: p });
      return;
    }

    // Top frame: if a dialog is open, mirror the typed values into it and RE-DECIDE
    // — auto-hide when the credential now exactly matches the saved one, or flip
    // Save<->Update as the username/password change. (Skip while the user is
    // editing the dialog directly.)
    if (saveHost) {
      if (dialogRefs && !dialogTouched) {
        dialogRefs.username.value = u;
        dialogRefs.password.value = p;
        if (captured) { captured.username = u; captured.secret = p; }
        refreshOpenDialog({ host: host, url: location.href, username: u, secret: p });
      }
      return;
    }

    // No dialog open: only offer on a SETTLED value (blur/change) — never mid-
    // keystroke, which would pop "Save" for a half-typed username and then leave it
    // stuck. In-place / SPA logins are still covered by the submit handler.
    if (!terminal) return;
    var rec = { host: host, url: location.href, username: u, secret: p };
    var tsig = registrable(host) + '|' + u + '|' + p;
    if (tsig === lastTerminalSig) return;
    lastTerminalSig = tsig;
    presentSavePrompt(rec, { compareSecret: true });
  }

  // Naive registrable-domain compare (good enough to keep a login's pending save
  // across www<->apex and login.<->app. redirects; not a full public-suffix list).
  function registrable(h) {
    h = String(h || '').toLowerCase().replace(/^www\./, '');
    var parts = h.split('.');
    return parts.length > 2 ? parts.slice(-2).join('.') : h;
  }
  function sameSite(a, b) {
    if (!a || !b) return false;
    return a === b || registrable(a) === registrable(b);
  }

  // Show the Save/Update dialog for a captured login. Won't stack over an open one.
  // opts.compareSecret: send the password so the worker can reveal+compare the
  //   stored one and skip the prompt when nothing changed. Only the authoritative
  //   submit/pending path sets this — NOT the per-keystroke typing path, which
  //   would otherwise fire an audited reveal for every partial password.
  // opts.deferIfExisting: while typing, don't prematurely show "Update" for a
  //   login that already exists — let the submit path decide update-vs-unchanged.
  function presentSavePrompt(rec, opts) {
    opts = opts || {};
    if (!loggedIn) return;          // only offer to save when signed in
    if (!canRenderDialog()) return; // subframes never render — the top frame does
    if (saveHost || matchForSavePending) return;
    if (!rec || !rec.secret) return;
    if (!extAlive()) return;
    if (!settingOfferSave || neverHosts.indexOf(rec.host) !== -1) return;

    var origin = rec.url;
    try { origin = new URL(rec.url).origin; } catch (e) { /* keep raw */ }

    captured = {
      name: hostName(rec.host) || rec.host,
      username: rec.username,
      secret: rec.secret,
      url: origin || rec.url,
      host: rec.host,
      existingId: null
    };

    var m = { type: MSG.MATCH_FOR_SAVE, url: rec.url, username: rec.username };
    if (opts.compareSecret) m.secret = rec.secret;
    matchForSavePending = true;
    sendMsg(m, function (resp) {
      matchForSavePending = false;
      // Signed out (token cleared mid-flight) — never show the prompt.
      if (!resp || resp.notLoggedIn) { captured = null; return; }
      // Same site + same username + same password = nothing to save. Don't nag,
      // and drop the stash so it doesn't get re-checked on the next page.
      if (resp.unchanged) { clearPendingSave(); captured = null; return; }
      if (resp && resp.existingId) {
        if (opts.deferIfExisting) { captured = null; return; }
        captured.existingId = resp.existingId;
      }
      showSaveDialog();
    });
  }

  // Flip an already-open save dialog between "Save" and "Update" in place (no
  // re-render / refocus), so the label tracks whether the username already exists.
  function updateSaveDialogMode(isUpdate) {
    if (!dialogRefs) return;
    if (dialogRefs.title) {
      dialogRefs.title.textContent = isUpdate ? 'Update password in NexCRM?' : 'Save password to NexCRM?';
    }
    if (dialogRefs.saveBtn && dialogRefs.saveBtn.textContent !== 'Saving…') {
      dialogRefs.saveBtn.textContent = isUpdate ? 'Update' : 'Save';
    }
  }

  // Re-evaluate an OPEN dialog against the vault as the page fields change: hide it
  // the moment the credential exactly matches a saved login (same user ID + same
  // password), else keep it open and set Save vs Update by whether the user ID
  // already exists. This is what makes the prompt "go away" once it matches.
  function refreshOpenDialog(rec) {
    if (!saveHost || matchForSavePending) return;
    if (!rec || !rec.secret || rec.secret.length < 4) return;
    matchForSavePending = true;
    sendMsg({ type: MSG.MATCH_FOR_SAVE, url: rec.url, username: rec.username, secret: rec.secret }, function (resp) {
      matchForSavePending = false;
      if (!saveHost || !resp || resp.notLoggedIn) return;
      if (resp.unchanged) { clearPendingSave(); captured = null; removeSaveDialog(); return; }
      if (captured) captured.existingId = resp.existingId || null;
      updateSaveDialogMode(!!(resp && resp.existingId));
    });
  }

  // After a login navigates, the freshly-loaded page asks the worker for the
  // stashed creds and surfaces the prompt here.
  function checkPendingSave() {
    if (!isTop || !loggedIn) return; // top frame only, and only when signed in
    if (saveHost || promptDismissed || matchForSavePending) return;
    // On a genuine 2FA step, defer (don't consume the stash) — the login isn't
    // done. Re-checked on every scan (see debouncedScan), so once the 2FA page is
    // replaced the prompt (or the "nothing changed" skip) still appears. We use
    // the STRICT 2FA check so a stray "code"/"pin" box on a dashboard can't
    // permanently swallow the save.
    if (NexFill.isTwoFactorStep && NexFill.isTwoFactorStep()) return;
    sendMsg({ type: MSG.PENDING_SAVE_GET }, function (res) {
      var p = res && res.pending;
      if (!p || !p.secret) return;
      if (p.host && !sameSite(p.host, currentHost())) return; // truly different site
      presentSavePrompt(p, { compareSecret: true });
    });
  }

  // Drop the worker-side stash once the prompt has been committed or dismissed,
  // so it can't re-surface on a later page load. (PENDING_SAVE_GET is now a
  // non-destructive peek, so clearing is explicit.)
  function clearPendingSave() { sendMsg({ type: MSG.PENDING_SAVE_CLEAR }); }

  // If a login navigated in-place (SPA) and carried the save dialog onto the 2FA
  // step, take it down and re-stash the creds so the prompt (or no-op skip) can
  // reappear on the page shown after 2FA succeeds.
  function suppressSaveOnTwoFactor() {
    if (!saveHost) return;
    if (!(NexFill.isTwoFactorStep && NexFill.isTwoFactorStep())) return;
    if (captured && captured.secret) {
      sendMsg({
        type: MSG.PENDING_SAVE,
        host: captured.host, url: captured.url,
        username: captured.username, secret: captured.secret
      });
    }
    captured = null;
    removeSaveDialog();
  }

  function bindForm(entry) {
    var form = entry.form;
    if (form && !boundForms.has(form)) {
      boundForms.add(form);
      form.addEventListener('submit', function () {
        handleSubmitAttempt(detectedForElement(form));
      }, true);
    }

    var scope = form || document;
    var controls = findSubmitControls(scope);
    controls.forEach(function (ctrl) {
      if (boundControls.has(ctrl)) return;
      boundControls.add(ctrl);
      ctrl.addEventListener('click', function () {
        setTimeout(function () { handleSubmitAttempt(detectedForElement(ctrl)); }, 0);
      }, true);
    });

    if (entry.passwordEl && !boundControls.has(entry.passwordEl)) {
      boundControls.add(entry.passwordEl);
      entry.passwordEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          setTimeout(function () { handleSubmitAttempt(detectedForElement(entry.passwordEl)); }, 0);
        }
      }, true);
    }

    // Inline autofill suggestions when focusing the username/password fields.
    bindFieldFocus(entry.usernameEl, entry);
    bindFieldFocus(entry.passwordEl, entry);
  }

  function findSubmitControls(scope) {
    var out = [];
    // deepQueryAll pierces open shadow roots so submit buttons inside web
    // components are still found.
    var explicit = NexFill.deepQueryAll('button[type=submit], input[type=submit], input[type=image]', scope);
    explicit.forEach(function (el) {
      if (NexFill.isVisible(el)) out.push(el);
    });
    var buttons = NexFill.deepQueryAll('button, [role=button], a', scope);
    buttons.forEach(function (el) {
      if (!NexFill.isVisible(el)) return;
      var t = (el.textContent || el.value || '').trim();
      if (t && NexFill.SUBMIT_TEXT.test(t) && out.indexOf(el) === -1) out.push(el);
    });
    return out;
  }

  function scan() {
    var forms = NexFill.detectLoginForms();
    if (!forms.length) { scanStandaloneUsername(); return; }
    forms.forEach(bindForm);
  }

  // Email-first / username-only steps (no password field on this page): bind the
  // inline autofill menu to the lone username/email/phone field so the user can
  // fill a saved login on step 1. No save trigger fires here — maybePromptFromFields
  // requires a password — so a half-credential is never offered for saving.
  function scanStandaloneUsername() {
    if (!NexFill.findVisibleUsername) return;
    var el = NexFill.findVisibleUsername();
    if (!el || boundFields.has(el)) return;
    bindFieldFocus(el, { form: null, usernameEl: el, passwordEl: null });
  }

  // ---------- Inline autofill suggestions (Shadow-DOM menu on the field) ----------
  // Fetch the vault items whose host matches this page. Non-empty results are
  // cached for the page's lifetime; empty results are retried (after login) but
  // throttled so focusing fields doesn't spam the API.
  function fetchMatches(cb) {
    if (!loggedIn) { cb([]); return; } // no suggestions / API calls when signed out
    var now = Date.now();
    // Non-empty results cached 60s, empty 4s; a VAULT_CHANGED broadcast clears it
    // immediately so a deleted item can't keep being suggested.
    var maxAge = (matchCache && matchCache.length > 0) ? 60000 : 4000;
    if (matchCache && (now - matchCacheAt) < maxAge) { cb(matchCache); return; }
    if (matchPending) return;
    matchPending = true;
    sendMsg({ type: MSG.VAULT_MATCH, url: location.href }, function (res) {
      matchPending = false;
      matchCacheAt = Date.now();
      matchCache = (res && res.ok && res.data && Array.isArray(res.data.items)) ? res.data.items : [];
      cb(matchCache);
    });
  }

  function bindFieldFocus(el, entry) {
    if (!el || boundFields.has(el)) return;
    boundFields.add(el);
    var open = function () {
      if (filling) return; // don't reopen while we're programmatically filling
      fetchMatches(function (items) {
        if (items && items.length) showAutofillMenu(el, entry, items);
      });
    };
    el.addEventListener('focus', open);
    el.addEventListener('click', open);

    // Offer to save as the user types a valid username + password — not only on
    // submit (many SPA login buttons swallow it) and not only on blur. `terminal`
    // marks blur/change (settled value) vs per-keystroke input.
    var promptSoon = function (terminal) {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(function () { maybePromptFromFields(entry, terminal); }, 600);
    };
    el.addEventListener('input', function () { removeAutofillMenu(); promptSoon(false); });
    el.addEventListener('blur', function () { promptSoon(true); });
    el.addEventListener('change', function () { promptSoon(true); });
  }

  function removeAutofillMenu() {
    if (autofillHost && autofillHost.parentNode) autofillHost.parentNode.removeChild(autofillHost);
    autofillHost = null;
    autofillAnchor = null;
  }

  // Reveal the chosen item's password and fill both fields. The username comes
  // from the already-matched metadata; only the secret needs an audited reveal.
  function fillFromItem(item, entry) {
    filling = true;
    sendMsg({ type: MSG.VAULT_REVEAL, id: item.id }, function (res) {
      // On a reveal failure, do NOT fill — filling with '' would wipe whatever the
      // user already typed in the password field.
      if (!(res && res.ok && res.data)) {
        removeAutofillMenu();
        setTimeout(function () { filling = false; }, 300);
        return;
      }
      NexFill.fill(entry.usernameEl, entry.passwordEl, item.username || '', res.data.secret || '');
      // Don't offer to "save" the credential we just autofilled.
      lastPromptedSig = currentHost() + '|' + (item.username || '') + '|' + (res.data.secret || '');
      // The user chose a saved credential — there's nothing to save, so dismiss
      // any Save/Update prompt that's still open.
      if (saveHost) { clearPendingSave(); captured = null; removeSaveDialog(); }
      // 2FA: fill the code now if an OTP field is present, and stash the seed so
      // it can fill on the page shown AFTER the password is submitted.
      if (res.data.totp) {
        fillTotpOnPage(res.data.totp);
        sendMsg({ type: MSG.PENDING_TOTP, otpauth: res.data.totp });
      }
      removeAutofillMenu();
      setTimeout(function () { filling = false; }, 300);
    });
  }

  // ---------- 2FA (TOTP) autofill ----------
  function fillOtpWithSeed(otp, otpauth) {
    if (!otpauth || typeof NexTotp === 'undefined') return;
    NexTotp.generate(otpauth).then(function (r) {
      if (r && r.code) NexFill.fillOtp(otp, r.code);
    }).catch(function () { /* ignore */ });
  }

  function fillTotpOnPage(otpauth) {
    if (!otpauth || !NexFill.detectOtpFields) return;
    var otp = NexFill.detectOtpFields();
    if (!otp) return;
    totpAttempted = true;
    fillOtpWithSeed(otp, otpauth);
  }

  // On a page that shows a 2FA field, fill the code. First try the seed stashed
  // during the preceding login autofill; if the login was typed manually (no
  // stash), fall back to the single vault item for this host that has 2FA.
  function checkPendingTotp() {
    if (!loggedIn || totpAttempted || !NexFill.detectOtpFields) return;
    var otp = NexFill.detectOtpFields();
    if (!otp) return;
    totpAttempted = true; // one shot per page; the MutationObserver retries until the boxes exist
    sendMsg({ type: MSG.PENDING_TOTP_GET }, function (res) {
      if (res && res.otpauth) { fillOtpWithSeed(otp, res.otpauth); return; }
      sendMsg({ type: MSG.VAULT_MATCH, url: location.href }, function (mres) {
        var items = (mres && mres.ok && mres.data && Array.isArray(mres.data.items)) ? mres.data.items : [];
        var withTotp = items.filter(function (it) { return it.has_totp; });
        if (withTotp.length !== 1) return; // none, or ambiguous — don't guess
        sendMsg({ type: MSG.VAULT_REVEAL, id: withTotp[0].id }, function (rres) {
          if (rres && rres.ok && rres.data && rres.data.totp) fillOtpWithSeed(otp, rres.data.totp);
        });
      });
    });
  }

  // Keep the open menu glued to its field on scroll/resize instead of destroying
  // it (focusing a field often auto-scrolls, which used to kill the menu instantly).
  function repositionAutofillMenu() {
    if (!autofillHost || !autofillAnchor) return;
    if (!document.contains(autofillAnchor)) { removeAutofillMenu(); return; }
    var rect = autofillAnchor.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) { removeAutofillMenu(); return; }
    autofillHost.style.left = Math.round(rect.left) + 'px';
    autofillHost.style.top = Math.round(rect.bottom + 4) + 'px';
    autofillHost.style.width = Math.round(Math.min(Math.max(rect.width, 240), 380)) + 'px';
  }

  function showAutofillMenu(anchorEl, entry, items) {
    removeAutofillMenu();
    if (!items || !items.length) return;

    var rect = anchorEl.getBoundingClientRect();
    var width = Math.min(Math.max(rect.width, 240), 380);

    var host = document.createElement('div');
    host.id = 'nexcrm-autofill-host';
    host.style.cssText = 'all:initial; position:fixed; z-index:2147483647; left:' +
      Math.round(rect.left) + 'px; top:' + Math.round(rect.bottom + 4) + 'px; width:' +
      Math.round(width) + 'px; margin:0; padding:0;';
    // Closed shadow root so a hostile page can't read host.shadowRoot.
    var shadow = host.attachShadow ? host.attachShadow({ mode: 'closed' }) : null;
    if (!shadow) return;

    var style = document.createElement('style');
    style.textContent = [
      '.menu { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;',
      '  background:#fff; border:1px solid #e2e8f0; border-radius:10px; box-shadow:0 16px 40px rgba(15,23,42,0.22); overflow:hidden; }',
      '.hd { display:flex; align-items:center; gap:7px; padding:8px 12px; background:' + NAVY + '; color:#fff; font-size:11px; font-weight:700; letter-spacing:.02em; }',
      '.hd .logo { width:16px; height:16px; border-radius:4px; background:#fff; color:' + NAVY + '; font-weight:800; font-size:10px; display:flex; align-items:center; justify-content:center; }',
      '.row { display:flex; align-items:center; gap:10px; width:100%; box-sizing:border-box; border:0; background:#fff; cursor:pointer; padding:9px 12px; text-align:left; border-top:1px solid #f1f5f9; }',
      '.row:hover { background:#f1f5f9; }',
      '.av { width:26px; height:26px; flex:0 0 auto; border-radius:6px; background:#B8CCE8; color:' + NAVY + '; font-weight:700; font-size:12px; display:flex; align-items:center; justify-content:center; }',
      '.meta { min-width:0; flex:1; }',
      '.nm { font-size:13px; font-weight:600; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }',
      '.un { font-size:12px; color:#64748b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }',
      '.key { color:#94a3b8; flex:0 0 auto; display:flex; }'
    ].join('\n');

    var menu = document.createElement('div');
    menu.className = 'menu';

    var hd = document.createElement('div');
    hd.className = 'hd';
    var logo = document.createElement('span'); logo.className = 'logo'; logo.textContent = 'N';
    var label = document.createElement('span'); label.textContent = 'NexCRM Vault';
    hd.appendChild(logo); hd.appendChild(label);
    menu.appendChild(hd);

    items.slice(0, 6).forEach(function (item) {
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'row';
      var av = document.createElement('span'); av.className = 'av';
      av.textContent = (item.name || item.username || '?').trim().charAt(0).toUpperCase() || '?';
      var meta = document.createElement('div'); meta.className = 'meta';
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = item.name || 'Login';
      var un = document.createElement('div'); un.className = 'un'; un.textContent = item.username || '';
      meta.appendChild(nm); meta.appendChild(un);
      var key = document.createElement('span'); key.className = 'key';
      key.innerHTML = '<svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/></svg>';
      row.appendChild(av); row.appendChild(meta); row.appendChild(key);
      row.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep field focus
      row.addEventListener('click', function () { fillFromItem(item, entry); });
      menu.appendChild(row);
    });

    shadow.appendChild(style);
    shadow.appendChild(menu);
    (document.body || document.documentElement).appendChild(host);
    autofillHost = host;
    autofillAnchor = anchorEl;
  }

  // ---------- Save dialog (persistent, Shadow DOM) ----------
  // The dialog renders only in the TOP frame, and never in a viewport too small
  // to hold it (a login embedded in a tiny iframe).
  function canRenderDialog() {
    try {
      return isTop && !!document.documentElement && window.innerWidth >= 320 && window.innerHeight >= 240;
    } catch (e) { return false; }
  }

  function removeSaveDialog() {
    if (saveHost && saveHost.parentNode) saveHost.parentNode.removeChild(saveHost);
    saveHost = null;
    dialogRefs = null;
  }

  function showSaveDialog() {
    if (!captured) return;
    if (!canRenderDialog()) return;
    removeSaveDialog();

    var host = document.createElement('div');
    host.id = 'nexcrm-save-host';
    // Closed shadow root — the dialog holds the cleartext password, so don't let
    // a hostile page reach host.shadowRoot.
    var shadow = host.attachShadow ? host.attachShadow({ mode: 'closed' }) : null;
    if (!shadow) return; // very old engine — bail rather than leak styles.

    var isUpdate = !!captured.existingId;
    var title = isUpdate ? 'Update password in NexCRM?' : 'Save password to NexCRM?';
    var saveLabel = isUpdate ? 'Update' : 'Save';

    var style = document.createElement('style');
    style.textContent = [
      '.card { pointer-events: auto; width: 384px; max-width: calc(100vw - 32px); box-sizing: border-box;',
      '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;',
      '  background: #fff; color: #334155; border: 1px solid #e2e8f0; border-radius: 14px;',
      '  padding: 18px 20px 16px; box-shadow: 0 24px 64px rgba(15,23,42,0.35); }',
      '.hd { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }',
      '.logo { width: 26px; height: 26px; border-radius: 6px; background: ' + NAVY + '; color: #fff;',
      '  font-weight: 700; font-size: 13px; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; }',
      '.title { font-size: 15px; font-weight: 700; color: ' + NAVY + '; flex: 1; line-height: 1.25; }',
      '.x { border: 0; background: transparent; color: #94a3b8; cursor: pointer; font-size: 20px; line-height: 1; padding: 2px 6px; border-radius: 6px; }',
      '.x:hover { background: #f1f5f9; color: #334155; }',
      '.field { display: block; margin-bottom: 11px; }',
      '.flabel { display: block; font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: .03em; margin-bottom: 4px; }',
      '.finput { width: 100%; box-sizing: border-box; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; font-size: 13px; color: #334155; background: #fff; outline: none; }',
      '.finput:focus { border-color: ' + NAVY + '; box-shadow: 0 0 0 3px rgba(28,46,77,.12); }',
      '.pwwrap { position: relative; }',
      '.pwwrap .finput { padding-right: 40px; }',
      '.eye { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: transparent; cursor: pointer; color: #64748b; padding: 4px; border-radius: 6px; display: flex; }',
      '.eye:hover { background: #f1f5f9; color: ' + NAVY + '; }',
      '.actions { display: flex; align-items: center; gap: 8px; margin-top: 16px; }',
      '.spacer { flex: 1; }',
      '.btn { border: 0; cursor: pointer; font-size: 13px; font-weight: 600; padding: 9px 16px; border-radius: 8px; }',
      '.btn-primary { background: ' + NAVY + '; color: #fff; }',
      '.btn-primary:hover { background: ' + NAVY_HOVER + '; }',
      '.btn-secondary { background: #fff; color: #334155; border: 1px solid #e2e8f0; }',
      '.btn-secondary:hover { background: #f8fafc; }',
      '.btn-never { background: transparent; color: #64748b; padding: 9px 4px; }',
      '.btn-never:hover { color: #e11d48; }',
      '.foot { margin-top: 12px; font-size: 11px; color: #94a3b8; line-height: 1.4; }'
    ].join('\n');

    var card = document.createElement('div');
    card.className = 'card';

    // header
    var hd = document.createElement('div');
    hd.className = 'hd';
    var logo = document.createElement('div');
    logo.className = 'logo';
    logo.textContent = 'N';
    var titleEl = document.createElement('div');
    titleEl.className = 'title';
    titleEl.textContent = title;
    var xBtn = document.createElement('button');
    xBtn.className = 'x';
    xBtn.setAttribute('aria-label', 'Close');
    xBtn.textContent = '×';
    xBtn.addEventListener('click', function () { captured = null; promptDismissed = true; clearPendingSave(); removeSaveDialog(); });
    hd.appendChild(logo);
    hd.appendChild(titleEl);
    hd.appendChild(xBtn);

    // username
    var uField = document.createElement('label');
    uField.className = 'field';
    uField.innerHTML = '<span class="flabel">Username</span>';
    var uInput = document.createElement('input');
    uInput.className = 'finput';
    uInput.type = 'text';
    uInput.value = captured.username || '';
    uField.appendChild(uInput);

    // password + eye
    var pField = document.createElement('label');
    pField.className = 'field';
    pField.innerHTML = '<span class="flabel">Password</span>';
    var pWrap = document.createElement('div');
    pWrap.className = 'pwwrap';
    var pInput = document.createElement('input');
    pInput.className = 'finput';
    pInput.type = 'password';
    pInput.value = captured.secret || '';
    var eyeBtn = document.createElement('button');
    eyeBtn.className = 'eye';
    eyeBtn.type = 'button';
    eyeBtn.setAttribute('aria-label', 'Show password');
    eyeBtn.innerHTML = '<svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
    eyeBtn.addEventListener('click', function () {
      pInput.type = pInput.type === 'password' ? 'text' : 'password';
    });
    pWrap.appendChild(pInput);
    pWrap.appendChild(eyeBtn);
    pField.appendChild(pWrap);

    // website (auto-captured link)
    var wField = document.createElement('label');
    wField.className = 'field';
    wField.innerHTML = '<span class="flabel">Website</span>';
    var wInput = document.createElement('input');
    wInput.className = 'finput';
    wInput.type = 'text';
    wInput.value = captured.url || '';
    wField.appendChild(wInput);

    dialogRefs = { username: uInput, password: pInput, website: wInput, title: titleEl, saveBtn: null };
    // Once the user edits the dialog directly, stop syncing it from the page.
    dialogTouched = false;
    [uInput, pInput, wInput].forEach(function (inp) {
      inp.addEventListener('focus', function () { dialogTouched = true; });
      inp.addEventListener('input', function () { dialogTouched = true; });
    });

    // actions: Never | spacer | Save | No thanks
    var actions = document.createElement('div');
    actions.className = 'actions';

    var neverBtn = document.createElement('button');
    neverBtn.className = 'btn btn-never';
    neverBtn.textContent = 'Never';
    neverBtn.addEventListener('click', function () {
      var h = (captured ? captured.host : currentHost()).toLowerCase();
      storageGet('nexcrm_neverList', function (res) {
        var list = (res && res.nexcrm_neverList) || [];
        if (!Array.isArray(list)) list = [];
        if (list.indexOf(h) === -1) list.push(h);
        storageSet({ nexcrm_neverList: list }, function () {
          captured = null; clearPendingSave(); removeSaveDialog();
        });
      });
    });

    var spacer = document.createElement('div');
    spacer.className = 'spacer';

    var saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = saveLabel;
    if (dialogRefs) dialogRefs.saveBtn = saveBtn;
    saveBtn.addEventListener('click', function () {
      if (!captured || !dialogRefs) { removeSaveDialog(); return; }
      captured.username = dialogRefs.username.value.trim();
      captured.secret = dialogRefs.password.value;
      var site = dialogRefs.website.value.trim();
      if (site) captured.url = site;
      if (!captured.existingId) captured.name = hostName(captured.url) || captured.host;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      commitSave();
    });

    var noBtn = document.createElement('button');
    noBtn.className = 'btn btn-secondary';
    noBtn.textContent = 'No thanks';
    noBtn.addEventListener('click', function () { captured = null; promptDismissed = true; clearPendingSave(); removeSaveDialog(); });

    actions.appendChild(neverBtn);
    actions.appendChild(spacer);
    actions.appendChild(saveBtn);
    actions.appendChild(noBtn);

    var foot = document.createElement('div');
    foot.className = 'foot';
    foot.textContent = 'Saved to your NexCRM vault. Visible to you and anyone it is shared with.';

    card.appendChild(hd);
    card.appendChild(uField);
    card.appendChild(pField);
    card.appendChild(wField);
    card.appendChild(actions);
    card.appendChild(foot);

    shadow.appendChild(style);
    shadow.appendChild(card);
    (document.body || document.documentElement).appendChild(host);
    saveHost = host;
    // No auto-dismiss: the dialog stays until the user acts (Save / No thanks /
    // Never / close).
  }

  function commitSave() {
    if (!captured) { removeSaveDialog(); return; }
    var payload = {
      type: MSG.SAVE_COMMIT,
      // Omit name on update so we don't clobber an existing item's label.
      name: captured.existingId ? undefined : captured.name,
      username: captured.username,
      url: captured.url,
      secret: captured.secret,
      existingId: captured.existingId || null
    };
    sendMsg(payload);
    captured = null;
    clearPendingSave();
    removeSaveDialog();
  }

  // ---------- Boot + observe ----------
  var scanTimer = null;
  function debouncedScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(function () {
      scan();
      checkPendingTotp();
      if (isTop) {
        suppressSaveOnTwoFactor(); // take a save dialog down if the SPA carried it onto a 2FA step
        checkPendingSave();        // surface the pending save once off the 2FA step (SPA-resilient)
      }
    }, 300);
  }

  scan(); // initial scan at document_idle
  checkPendingTotp(); // fill a 2FA code if this is the post-password page

  // Cache auth + the save settings + never-list (so the submit path stays
  // synchronous), then — only when signed in — surface any pending save and fill
  // a 2FA code. Nothing prompts until the user is signed in to the extension.
  storageGet(['nexcrm_token', 'nexcrm_settings', 'nexcrm_neverList'], function (r) {
    loggedIn = !!(r && r.nexcrm_token);
    settingOfferSave = !(r && r.nexcrm_settings && r.nexcrm_settings.offerSave === false);
    neverHosts = (r && Array.isArray(r.nexcrm_neverList)) ? r.nexcrm_neverList : [];
    checkPendingTotp();
    checkPendingSave();
  });
  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes.nexcrm_token) {
        // Sign-in / sign-out anywhere updates every open tab live.
        loggedIn = !!changes.nexcrm_token.newValue;
        if (loggedIn) { checkPendingTotp(); checkPendingSave(); }
        else { removeAutofillMenu(); }
      }
      if (changes.nexcrm_settings) {
        settingOfferSave = (changes.nexcrm_settings.newValue || {}).offerSave !== false;
      }
      if (changes.nexcrm_neverList) {
        neverHosts = Array.isArray(changes.nexcrm_neverList.newValue) ? changes.nexcrm_neverList.newValue : [];
      }
    });
  } catch (e) { /* extension context gone */ }

  // Dismiss the inline autofill menu on outside-click / Escape / scroll / resize.
  document.addEventListener('mousedown', function (e) {
    if (!autofillHost) return;
    if (e.target === autofillHost || autofillHost.contains(e.target) || e.target === autofillAnchor) return;
    removeAutofillMenu();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') removeAutofillMenu(); }, true);
  window.addEventListener('scroll', function () { repositionAutofillMenu(); }, true);
  window.addEventListener('resize', function () { repositionAutofillMenu(); });

  var observer = new MutationObserver(function () { debouncedScan(); });
  try {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {
    // documentElement missing — ignore.
  }
})();
