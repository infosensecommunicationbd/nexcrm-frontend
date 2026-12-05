/*
 * lib/dom-fill.js
 * Shared DOM login-form detection + filling logic used by the content script.
 * Global NexFill. No API access here; pure DOM.
 */
(function (root) {
  'use strict';

  var USERNAME_HINT = /user|email|login|account|e-mail|phone|mobile|tel|msisdn|cell/i;
  var SUBMIT_TEXT = /sign ?in|log ?in|continue|connect|submit/i;

  function isVisible(el) {
    if (!el) return false;
    if (el.disabled || el.readOnly) return false;
    // offsetParent is null for display:none (and position:fixed edge cases,
    // but login fields are virtually never fixed).
    if (el.offsetParent === null) {
      // Fallback: rect check for fixed-position inputs.
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
    }
    return true;
  }

  // Query that pierces OPEN shadow roots (closed roots are inaccessible — a
  // documented limitation). Depth- and host-capped as a safety valve against
  // pathological pages. Returns a de-duplicated array.
  function deepQueryAll(selector, root) {
    root = root || document;
    var out = [];
    var seen = new Set();
    var MAX_DEPTH = 10;
    var MAX_HOSTS = 500;
    var hosts = 0;
    function collect(node, depth) {
      var matches;
      try { matches = node.querySelectorAll(selector); } catch (e) { return; }
      for (var i = 0; i < matches.length; i++) {
        if (!seen.has(matches[i])) { seen.add(matches[i]); out.push(matches[i]); }
      }
      if (depth >= MAX_DEPTH) return;
      var all;
      try { all = node.querySelectorAll('*'); } catch (e) { return; }
      for (var j = 0; j < all.length; j++) {
        if (all[j].shadowRoot) {
          if (hosts++ > MAX_HOSTS) return;
          collect(all[j].shadowRoot, depth + 1);
        }
      }
    }
    collect(root, 0);
    return out;
  }

  function rootOf(el) {
    try { return el && el.getRootNode ? el.getRootNode() : document; } catch (e) { return document; }
  }

  function scoreUsernameCandidate(el) {
    var type = (el.getAttribute('type') || 'text').toLowerCase();
    var hay = [
      el.getAttribute('name') || '',
      el.id || '',
      el.getAttribute('placeholder') || '',
      el.getAttribute('aria-label') || ''
    ].join(' ');
    var hinted = USERNAME_HINT.test(hay);
    // A short tel/numeric box with no username hint is an OTP/PIN digit, not a
    // phone-number username — handled by detectOtpFields, never filled as a login.
    var ml = parseInt(el.getAttribute('maxlength'), 10);
    if (type === 'tel' && !hinted && ml >= 1 && ml <= 8) return 0;

    var score = 0;
    var ac = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (ac === 'username' || ac === 'email' || ac === 'tel') score += 100;
    if (hinted) score += 50;
    if (type === 'email') score += 30;
    if (type === 'tel') score += 30; // phone-number logins are valid usernames
    return score;
  }

  // Collect candidate username inputs that PRECEDE a given password input
  // within the same form (or document, when no form).
  function findUsernameFor(passwordEl, scope) {
    var inputs = deepQueryAll('input[type=text], input[type=email], input[type=tel], input:not([type])', scope);
    // Keep only candidates in the password's OWN tree. deepQueryAll pierces open
    // shadow roots, so without this an unrelated component (a site-search or chat
    // widget) could surface a username/email input — and compareDocumentPosition
    // across trees is DISCONNECTED (arbitrary order), which could autofill the
    // wrong field. Same-tree keeps the "preceding" order meaningful.
    var pwRoot = rootOf(passwordEl);
    var visible = inputs.filter(function (el) {
      return isVisible(el) && rootOf(el) === pwRoot;
    });

    // Only consider inputs that come before the password element in DOM order.
    var preceding = visible.filter(function (el) {
      var pos = passwordEl.compareDocumentPosition(el);
      // el precedes passwordEl
      return (pos & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
    });

    var pool = preceding.length ? preceding : visible;
    if (!pool.length) return null;

    // Choose highest-scored; tie-break to the nearest (last) preceding input.
    var best = null;
    var bestScore = -1;
    for (var i = 0; i < pool.length; i++) {
      var s = scoreUsernameCandidate(pool[i]);
      if (s >= bestScore) {
        bestScore = s;
        best = pool[i];
      }
    }
    return best;
  }

  // Returns [{form, usernameEl, passwordEl}]. Anchors on each visible password
  // input. Skips forms with more than one visible password (signup / change pw).
  function detectLoginForms() {
    var visiblePw = deepQueryAll('input[type=password]', document).filter(isVisible);
    var results = [];

    visiblePw.forEach(function (pw) {
      var form = pw.form || pw.closest('form');
      // Scope to the password's own tree so the shadow-DOM / form boundary is
      // respected and compareDocumentPosition (in findUsernameFor) stays valid.
      var pwRoot = rootOf(pw);
      var scope = form || (pwRoot instanceof ShadowRoot ? pwRoot : document);

      // Skip forms with >1 visible password input (signup/change-password).
      var pwInScope = deepQueryAll('input[type=password]', scope).filter(isVisible);
      if (pwInScope.length > 1) return;

      var userEl = findUsernameFor(pw, scope);
      results.push({ form: form || null, usernameEl: userEl || null, passwordEl: pw });
    });

    return results;
  }

  // Find a standalone username/email field when the page has NO password input
  // (email-first / multi-step logins, e.g. Microsoft, Okta, Coro). Requires a
  // real signal (email type or a user/email hint) so we never fill a search box.
  function findVisibleUsername() {
    var inputs = deepQueryAll('input[type=text], input[type=email], input[type=tel], input:not([type])', document)
      .filter(isVisible);
    var best = null, bestScore = 0;
    inputs.forEach(function (el) {
      var s = scoreUsernameCandidate(el);
      if (s > bestScore) { bestScore = s; best = el; }
    });
    return bestScore >= 30 ? best : null;
  }

  // Set a value and dispatch the events React / Vue / Angular listen for.
  function setNativeValue(el, value) {
    if (!el) return;
    var proto = Object.getPrototypeOf(el);
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) {
      desc.set.call(el, value);
    } else {
      el.value = value;
    }
  }

  function dispatch(el, type) {
    try {
      el.dispatchEvent(new Event(type, { bubbles: true }));
    } catch (e) {
      // Some pages lock down Event; ignore.
    }
  }

  function fill(usernameEl, passwordEl, username, password) {
    if (usernameEl && typeof username === 'string' && username) {
      usernameEl.focus();
      setNativeValue(usernameEl, username);
      dispatch(usernameEl, 'input');
      dispatch(usernameEl, 'change');
      dispatch(usernameEl, 'keyup');
      usernameEl.blur();
    }
    if (passwordEl && typeof password === 'string') {
      passwordEl.focus();
      setNativeValue(passwordEl, password);
      dispatch(passwordEl, 'input');
      dispatch(passwordEl, 'change');
      dispatch(passwordEl, 'keyup');
      passwordEl.blur();
    }
  }

  var OTP_HINT = /otp|one.?time|2fa|mfa|two.?factor|authenticat|verif|security.?code|\bcode\b|token|passcode|\bpin\b/i;

  function isOtpInput(el) {
    if (!isVisible(el)) return false;
    var type = (el.getAttribute('type') || 'text').toLowerCase();
    if (['password', 'email', 'search', 'url', 'file', 'checkbox', 'radio', 'submit', 'button', 'hidden'].indexOf(type) !== -1) return false;
    if ((el.getAttribute('autocomplete') || '').toLowerCase() === 'one-time-code') return true;
    var hay = [el.getAttribute('name') || '', el.id || '', el.getAttribute('placeholder') || '', el.getAttribute('aria-label') || ''].join(' ');
    if (OTP_HINT.test(hay)) return true;
    var ml = parseInt(el.getAttribute('maxlength'), 10);
    if ((el.getAttribute('inputmode') === 'numeric' || type === 'tel' || type === 'number') && ml >= 1 && ml <= 8) return true;
    return false;
  }

  // Detect a one-time-code field (or a segmented set). Returns
  // { type:'single'|'segmented', fields:[...] } or null. Skips pages that still
  // have a password field (that's a login, not a 2FA step).
  function detectOtpFields() {
    var pw = deepQueryAll('input[type=password]', document).filter(isVisible);
    if (pw.length) return null;
    var visible = deepQueryAll('input', document).filter(isVisible);
    // Segmented: 4-8 single-character inputs.
    var singles = visible.filter(function (el) {
      var t = (el.getAttribute('type') || 'text').toLowerCase();
      if (['text', 'tel', 'number'].indexOf(t) === -1) return false;
      return parseInt(el.getAttribute('maxlength'), 10) === 1;
    });
    if (singles.length >= 4 && singles.length <= 8) return { type: 'segmented', fields: singles };
    var single = visible.filter(isOtpInput);
    if (single.length >= 1) return { type: 'single', fields: [single[0]] };
    return null;
  }

  // Stricter than detectOtpFields(): true only for a GENUINE 2FA step — a
  // segmented code set, or a single input explicitly marked one-time-code. Used
  // to decide whether to HOLD the save prompt, so a stray "code"/"pin"/numeric
  // filter box on a dashboard can't be mistaken for a 2FA page and swallow it.
  function isTwoFactorStep() {
    var detected = detectOtpFields();
    if (!detected) return false;
    if (detected.type === 'segmented') return true;
    var el = detected.fields[0];
    return !!(el && (el.getAttribute('autocomplete') || '').toLowerCase() === 'one-time-code');
  }

  // Type one character into a single box: focus it, fire the keyboard + input
  // events a segmented-OTP component listens for, then move on. Focusing each box
  // first is what makes components that only accept input on the focused field
  // actually take every digit (not just the first).
  function typeChar(el, ch) {
    try { el.focus(); } catch (e) { /* noop */ }
    try { el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true })); } catch (e) { /* noop */ }
    setNativeValue(el, ch);
    try {
      el.dispatchEvent(new InputEvent('input', { data: ch, inputType: 'insertText', bubbles: true }));
    } catch (e) {
      dispatch(el, 'input');
    }
    try { el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true })); } catch (e) { /* noop */ }
    dispatch(el, 'change');
  }

  function typeSegmented(fields, code) {
    fields.forEach(function (f, i) { typeChar(f, code.charAt(i) || ''); });
    var lastIdx = Math.min(code.length, fields.length) - 1;
    if (lastIdx >= 0 && fields[lastIdx]) { try { fields[lastIdx].focus(); } catch (e) { /* noop */ } }
  }

  function fillOtp(detected, code) {
    if (!detected || !code) return false;
    code = String(code).replace(/\D/g, '');
    if (!code) return false;
    if (detected.type === 'segmented') {
      var fields = detected.fields;
      var first = fields[0];
      // 1) Paste the whole code into the first box — most modern OTP components
      //    (react-otp-input, MUI, etc.) have an onPaste that distributes digits.
      if (first) {
        try {
          first.focus();
          var dt = new DataTransfer();
          dt.setData('text/plain', code);
          first.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        } catch (e) { /* paste unsupported — the fallback below covers it */ }
      }
      // 2) Shortly after, if the paste didn't land in every box, type each digit.
      setTimeout(function () {
        var filled = fields.every(function (f, i) {
          return i >= code.length || String(f.value || '') === code.charAt(i);
        });
        if (!filled) typeSegmented(fields, code);
      }, 80);
      return true;
    }
    var el = detected.fields[0];
    el.focus();
    setNativeValue(el, code);
    try {
      el.dispatchEvent(new InputEvent('input', { data: code, inputType: 'insertText', bubbles: true }));
    } catch (e) {
      dispatch(el, 'input');
    }
    dispatch(el, 'change'); dispatch(el, 'keyup');
    return true;
  }

  root.NexFill = {
    isVisible: isVisible,
    deepQueryAll: deepQueryAll,
    rootOf: rootOf,
    detectLoginForms: detectLoginForms,
    findVisibleUsername: findVisibleUsername,
    fill: fill,
    detectOtpFields: detectOtpFields,
    isTwoFactorStep: isTwoFactorStep,
    fillOtp: fillOtp,
    SUBMIT_TEXT: SUBMIT_TEXT
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
