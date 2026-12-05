/*
 * popup.js — NexCRM Vault popup controller.
 * Talks to the service worker (background.js) via chrome.runtime messages; it
 * never calls the API directly. MSG, NexStore and NexGen are loaded first by the
 * classic <script> tags in popup.html.
 *
 * SECURITY: revealed secrets live only in DOM/memory for the moment they're used
 * (copy / autofill / reveal toggle) and are never written to chrome.storage.
 */
(function () {
  'use strict';

  // ---------- tiny helpers ----------
  function $(id) { return document.getElementById(id); }

  function send(message) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(message, function (resp) {
        void chrome.runtime.lastError; // swallow "no receiver" on race
        resolve(resp);
      });
    });
  }

  function hostOf(u) {
    try { return new URL(u).host.toLowerCase(); } catch (e) { return ''; }
  }

  function toast(text) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 1700);
  }

  function copyValue(value) {
    if (!value) { toast('Nothing to copy'); return Promise.resolve(); }
    return navigator.clipboard.writeText(value).then(function () {
      send({ type: MSG.ARM_CLIPBOARD_CLEAR, snippet: value });
      toast('Copied — clears in 20s');
    }).catch(function () { toast('Copy failed'); });
  }

  function showMsg(el, text, kind) {
    el.textContent = text;
    var cls = kind === 'amber' ? 'msg-amber' : (kind === 'ok' ? 'msg-ok' : 'msg-error');
    el.className = 'msg ' + cls;
    el.classList.remove('hidden');
  }
  function hideMsg(el) { el.classList.add('hidden'); }

  // Eye / eye-off SVG for password reveal toggles. open=true => open eye
  // (password is hidden, click to show); open=false => eye-off (password shown).
  function eyeIcon(open) {
    var attrs = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true"';
    return open
      ? '<svg ' + attrs + '><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg ' + attrs + '><path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 004.2 4.2"/><path d="M9.9 5.2A10.4 10.4 0 0112 5c6.5 0 10 7 10 7a17.9 17.9 0 01-3.2 4M6.1 6.1A17.7 17.7 0 002 12s3.5 7 10 7a10.4 10.4 0 003.4-.6"/></svg>';
  }

  // ---------- state ----------
  var activeTab = { url: null, id: null };
  // item===null => new. pendingOtpauth holds an unsaved 2FA URI; totpUri holds
  // the live (revealed or pending) otpauth used for the ticking code / QR;
  // totpTimer is the setInterval id driving the rotating code.
  var currentDetail = { item: null, revealedSecret: null, pendingOtpauth: null, totpUri: null, totpTimer: null };
  var deleteArmed = false; // two-tap confirm for the detail Delete button

  // ---------- screen toggles ----------
  function showLogin() {
    $('login-screen').classList.remove('hidden');
    $('twofa-screen').classList.add('hidden');
    $('app').classList.add('hidden');
    // Restore a half-typed email (the popup is destroyed whenever it loses focus
    // — e.g. when the user switches windows to copy their password), then focus
    // the password if the email is already filled, otherwise the email.
    NexStore.getLoginEmail().then(function (email) {
      var emailEl = $('login-email');
      if (email && emailEl && !emailEl.value) emailEl.value = email;
      requestAnimationFrame(function () {
        try { (emailEl && emailEl.value ? $('login-password') : emailEl).focus(); } catch (e) { /* noop */ }
      });
    }).catch(function () {
      requestAnimationFrame(function () { try { $('login-email').focus(); } catch (e) { /* noop */ } });
    });
  }
  function showApp() {
    $('login-screen').classList.add('hidden');
    $('twofa-screen').classList.add('hidden');
    $('app').classList.remove('hidden');
    switchTab('vault');
    // Folders drive the filter + the "file it here" picker. Fire-and-forget:
    // the item list never waits on it, and an org without folders shows no UI.
    loadFolders();
    requestAnimationFrame(function () { try { $('search').focus(); } catch (e) { /* noop */ } });
  }

  // ---------- boot ----------
  function boot() {
    send({ type: MSG.AUTH_STATE }).then(function (state) {
      if (state && state.loggedIn) {
        showApp();
        loadVault();
        loadSettings();
      } else {
        showLogin();
      }
    });
  }

  // ---------- login ----------
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('login-email').value.trim();
    var password = $('login-password').value;
    var btn = $('login-submit');
    hideMsg($('login-msg'));
    if (!email || !password) { showMsg($('login-msg'), 'Enter your email and password.'); return; }

    btn.disabled = true;
    btn.textContent = 'Connecting…';
    send({ type: MSG.AUTH_LOGIN, email: email, password: password }).then(function (res) {
      btn.disabled = false;
      btn.textContent = 'Connect Account';
      if (res && res.ok) {
        $('login-password').value = '';
        showApp();
        loadVault();
        loadSettings();
        return;
      }
      if (res && res.requires2fa) {
        $('login-password').value = '';
        enterTwoFactor(res.twoFactorToken, res.email || email);
        return;
      }
      if (res && res.requiresVerification) {
        var m = $('login-msg');
        m.innerHTML = '';
        m.className = 'msg msg-amber';
        m.appendChild(document.createTextNode("Your email isn't verified yet. Verify at "));
        var a = document.createElement('a');
        a.href = 'https://nexcrm.net'; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'nexcrm.net';
        m.appendChild(a);
        m.appendChild(document.createTextNode(', then try again.'));
        m.classList.remove('hidden');
        return;
      }
      showMsg($('login-msg'), (res && res.message) || 'Sign in failed. Check your credentials.');
    });
  });

  $('login-reveal').addEventListener('click', function () {
    var pw = $('login-password');
    var willShow = pw.type === 'password';
    pw.type = willShow ? 'text' : 'password';
    var btn = $('login-reveal');
    btn.innerHTML = eyeIcon(!willShow);
    btn.setAttribute('aria-label', willShow ? 'Hide password' : 'Show password');
  });

  // Remember the email as it's typed/pasted so it survives the popup closing.
  $('login-email').addEventListener('input', function () {
    NexStore.setLoginEmail($('login-email').value.trim());
  });

  // ---------- two-factor challenge ----------
  // Mirrors the web app's TwoFactorChallenge screen: a segmented 6-box OTP for
  // authenticator/email codes, a backup-code field, "trust this device", and a
  // "Try another way" chooser. State for the in-flight challenge:
  var twofa = { token: null, email: null, mode: 'totp', cooldown: 0, cooldownTimer: null };

  function showTwoFactor() {
    $('login-screen').classList.add('hidden');
    $('app').classList.add('hidden');
    $('twofa-screen').classList.remove('hidden');
  }

  // Build the 6 OTP inputs (two groups of 3 with a dash). Listeners live here so
  // they're re-bound cleanly each time we enter the challenge.
  function buildOtp() {
    var wrap = $('twofa-otp');
    wrap.innerHTML = '';
    for (var i = 0; i < 6; i++) {
      if (i === 3) {
        var dash = document.createElement('span');
        dash.className = 'otp-dash';
        dash.textContent = '–';
        dash.setAttribute('aria-hidden', 'true');
        wrap.appendChild(dash);
      }
      var inp = document.createElement('input');
      inp.className = 'otp-box';
      inp.type = 'text';
      inp.setAttribute('inputmode', 'numeric');
      inp.setAttribute('maxlength', '1');
      inp.setAttribute('autocomplete', i === 0 ? 'one-time-code' : 'off');
      inp.setAttribute('aria-label', 'Digit ' + (i + 1));
      inp.setAttribute('data-idx', String(i));
      inp.addEventListener('input', onOtpInput);
      inp.addEventListener('keydown', onOtpKeydown);
      inp.addEventListener('paste', onOtpPaste);
      inp.addEventListener('focus', function (e) { e.target.select(); });
      wrap.appendChild(inp);
    }
  }
  function otpInputs() {
    return Array.prototype.slice.call($('twofa-otp').querySelectorAll('.otp-box'));
  }
  function otpValue() {
    return otpInputs().map(function (b) { return b.value || ''; }).join('');
  }
  function setOtp(str) {
    var boxes = otpInputs();
    for (var i = 0; i < boxes.length; i++) {
      boxes[i].value = str[i] || '';
      boxes[i].classList.toggle('filled', !!boxes[i].value);
    }
  }
  function clearOtp() { setOtp(''); }
  function onOtpInput(e) {
    var box = e.target;
    var d = (box.value || '').replace(/\D/g, '');
    box.value = d ? d[d.length - 1] : '';
    box.classList.toggle('filled', !!box.value);
    if (box.value) {
      var idx = Number(box.getAttribute('data-idx'));
      var boxes = otpInputs();
      if (idx < boxes.length - 1) boxes[idx + 1].focus();
    }
    maybeAutoSubmitOtp();
  }
  function onOtpKeydown(e) {
    var idx = Number(e.target.getAttribute('data-idx'));
    var boxes = otpInputs();
    if (e.key === 'Backspace' && !e.target.value && idx > 0) {
      boxes[idx - 1].focus();
      boxes[idx - 1].value = '';
      boxes[idx - 1].classList.remove('filled');
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      boxes[idx - 1].focus(); e.preventDefault();
    } else if (e.key === 'ArrowRight' && idx < boxes.length - 1) {
      boxes[idx + 1].focus(); e.preventDefault();
    }
  }
  function onOtpPaste(e) {
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData).getData('text') || '';
    var digits = text.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    setOtp(digits);
    var boxes = otpInputs();
    boxes[Math.min(digits.length, boxes.length - 1)].focus();
    maybeAutoSubmitOtp();
  }
  function maybeAutoSubmitOtp() {
    if ((twofa.mode === 'totp' || twofa.mode === 'email') && otpValue().length === 6) {
      submitTwoFactor();
    }
  }

  function setTwoFactorMode(mode) {
    twofa.mode = mode;
    var sub = $('twofa-sub');
    if (mode === 'backup') sub.textContent = 'Enter one of your saved backup codes.';
    else if (mode === 'email') sub.textContent = 'Enter the 6-digit code we emailed you.';
    else sub.textContent = 'Open your authenticator app and enter the 6-digit code.';

    var isBackup = mode === 'backup';
    $('twofa-otp').classList.toggle('hidden', isBackup);
    $('twofa-backup-field').classList.toggle('hidden', !isBackup);
    $('twofa-resend-row').classList.toggle('hidden', mode !== 'email');

    if (isBackup) {
      $('twofa-backup').value = '';
      requestAnimationFrame(function () { try { $('twofa-backup').focus(); } catch (e) { /* noop */ } });
    } else {
      clearOtp();
      requestAnimationFrame(function () { try { otpInputs()[0].focus(); } catch (e) { /* noop */ } });
    }
  }

  function enterTwoFactor(token, email) {
    twofa.token = token;
    twofa.email = email;
    if (twofa.cooldownTimer) { clearInterval(twofa.cooldownTimer); twofa.cooldownTimer = null; }
    hideMsg($('twofa-msg'));
    $('twofa-remember').checked = false;
    $('twofa-chooser').classList.add('hidden');
    $('twofa-form').classList.remove('hidden');
    $('twofa-links').classList.remove('hidden');
    buildOtp();
    setTwoFactorMode('totp');
    showTwoFactor();
  }

  function openChooser() {
    hideMsg($('twofa-msg'));
    $('twofa-form').classList.add('hidden');
    $('twofa-links').classList.add('hidden');
    $('twofa-chooser').classList.remove('hidden');
  }
  function closeChooser() {
    $('twofa-chooser').classList.add('hidden');
    $('twofa-form').classList.remove('hidden');
    $('twofa-links').classList.remove('hidden');
  }

  function submitTwoFactor() {
    var code = twofa.mode === 'backup' ? $('twofa-backup').value.trim() : otpValue();
    if (twofa.mode === 'backup') {
      if (code.length < 6) { showMsg($('twofa-msg'), 'Enter a backup code.'); return; }
    } else if (code.length !== 6) {
      showMsg($('twofa-msg'), 'Enter the 6-digit code.'); return;
    }

    var btn = $('twofa-submit');
    if (btn.disabled) return; // guard against the auto-submit firing twice
    btn.disabled = true;
    btn.textContent = 'Verifying…';
    hideMsg($('twofa-msg'));

    send({
      type: MSG.AUTH_TWO_FACTOR_CHALLENGE,
      twoFactorToken: twofa.token,
      code: code,
      rememberDevice: $('twofa-remember').checked,
      email: twofa.email
    }).then(function (res) {
      btn.disabled = false;
      btn.textContent = 'Verify and continue';
      if (res && res.ok) {
        twofa.token = null;
        if (twofa.cooldownTimer) { clearInterval(twofa.cooldownTimer); twofa.cooldownTimer = null; }
        clearOtp();
        $('twofa-backup').value = '';
        showApp();
        loadVault();
        loadSettings();
        return;
      }
      // Expired/invalid challenge token -> the session is dead; send them back.
      if (res && res.errors && res.errors.two_factor_token) {
        showMsg($('twofa-msg'), res.errors.two_factor_token[0] || 'Your verification session expired. Sign in again.');
        return;
      }
      var m = (res && res.errors && res.errors.code && res.errors.code[0]) ||
              (res && res.message) ||
              'That code is incorrect. Please try again.';
      showMsg($('twofa-msg'), m);
      if (twofa.mode !== 'backup') {
        clearOtp();
        try { otpInputs()[0].focus(); } catch (e) { /* noop */ }
      }
    });
  }

  function startResendCooldown(secs) {
    twofa.cooldown = secs;
    var btn = $('twofa-resend');
    if (twofa.cooldownTimer) clearInterval(twofa.cooldownTimer);
    function tick() {
      if (twofa.cooldown <= 0) {
        clearInterval(twofa.cooldownTimer);
        twofa.cooldownTimer = null;
        btn.disabled = false;
        btn.textContent = 'Resend code';
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Resend in ' + twofa.cooldown + 's';
      twofa.cooldown--;
    }
    tick();
    twofa.cooldownTimer = setInterval(tick, 1000);
  }

  function requestEmailCode() {
    var btn = $('twofa-resend');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    send({ type: MSG.AUTH_TWO_FACTOR_EMAIL_CODE, twoFactorToken: twofa.token }).then(function (res) {
      if (res && res.ok) {
        showMsg($('twofa-msg'), "We've emailed a 6-digit sign-in code. It expires in 10 minutes.", 'ok');
        startResendCooldown(60);
      } else {
        btn.disabled = false;
        btn.textContent = 'Resend code';
        showMsg($('twofa-msg'), (res && res.message) || "Couldn't send the code. Please try again.");
      }
    });
  }

  function backToSignIn() {
    if (twofa.cooldownTimer) { clearInterval(twofa.cooldownTimer); twofa.cooldownTimer = null; }
    twofa.token = null;
    twofa.email = null;
    twofa.mode = 'totp';
    clearOtp();
    var b = $('twofa-backup'); if (b) b.value = '';
    hideMsg($('twofa-msg'));
    showLogin();
  }

  $('twofa-form').addEventListener('submit', function (e) { e.preventDefault(); submitTwoFactor(); });
  $('twofa-resend').addEventListener('click', requestEmailCode);
  $('twofa-another').addEventListener('click', openChooser);
  $('twofa-back').addEventListener('click', backToSignIn);
  $('twofa-chooser-back').addEventListener('click', closeChooser);
  Array.prototype.forEach.call(document.querySelectorAll('#twofa-chooser .chooser-row'), function (row) {
    row.addEventListener('click', function () {
      var m = row.getAttribute('data-method');
      closeChooser();
      setTwoFactorMode(m);
      if (m === 'email') requestEmailCode();
    });
  });

  // ---------- vault ----------
  function letterAvatar(name) {
    var span = document.createElement('div');
    span.className = 'item-favicon';
    span.textContent = (name || '?').trim().charAt(0).toUpperCase() || '?';
    return span;
  }

  function faviconFor(item) {
    var host = hostOf(item.url || item.access_link || '');
    var wrap = letterAvatar(item.name || host);
    if (item.icon_url) {
      var img = document.createElement('img');
      img.src = item.icon_url;
      img.alt = '';
      img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); };
      wrap.textContent = '';
      wrap.appendChild(img);
    } else if (host) {
      var fav = document.createElement('img');
      fav.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64';
      fav.alt = '';
      fav.onerror = function () { wrap.removeChild(fav); wrap.textContent = (item.name || host || '?').charAt(0).toUpperCase(); };
      wrap.textContent = '';
      wrap.appendChild(fav);
    }
    return wrap;
  }

  function actionBtn(title, svgPath, onClick) {
    var b = document.createElement('button');
    b.className = 'row-action';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">' + svgPath + '</svg>';
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
    return b;
  }

  var ICON_COPY = '<path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>';
  var ICON_KEY = '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/>';
  var ICON_OPEN = '<path stroke-linecap="round" stroke-linejoin="round" d="M14 5h5v5M19 5l-9 9M9 5H5v14h14v-4"/>';
  var ICON_FILL = '<path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>';

  // ---------- folders ----------
  // Cache of the folders this user can open, used for the filter, the row chip
  // and the "file it here" picker. An org with no folders keeps the old UI.
  var folders = [];
  var folderFilter = '';

  // Current value of the detail form's folder picker as an id or null.
  function folderValue() {
    var sel = $('detail-folder');
    if (!sel || $('detail-folder-field').classList.contains('hidden')) return null;
    var v = sel.value;
    return v ? Number(v) : null;
  }

  function folderById(id) {
    if (!id) return null;
    for (var i = 0; i < folders.length; i++) {
      if (String(folders[i].id) === String(id)) return folders[i];
    }
    return null;
  }

  function loadFolders() {
    return send({ type: MSG.VAULT_FOLDERS }).then(function (res) {
      folders = (res && res.ok && res.data && res.data.folders) || [];
      renderFolderFilter();
      return folders;
    }).catch(function () {
      folders = [];
      return folders;
    });
  }

  function renderFolderFilter() {
    var wrap = $('folder-wrap');
    var sel = $('folder-filter');
    if (!wrap || !sel) return;
    if (!folders.length) {
      wrap.classList.add('hidden');
      folderFilter = '';
      return;
    }
    wrap.classList.remove('hidden');
    sel.innerHTML = '';
    var opts = [{ value: '', label: 'All folders' }, { value: 'none', label: 'Unfiled' }];
    folders.forEach(function (f) {
      var count = typeof f.items_count === 'number' ? ' (' + f.items_count + ')' : '';
      opts.push({ value: String(f.id), label: f.name + count });
    });
    opts.forEach(function (o) {
      var el = document.createElement('option');
      el.value = o.value;
      el.textContent = o.label;
      sel.appendChild(el);
    });
    sel.value = folderFilter;
  }

  // Fill the detail form's folder picker. Only folders the user can MANAGE accept
  // new credentials (server enforces it), so view-only folders aren't offered —
  // except the item's current folder, which stays visible so it isn't silently lost.
  function renderFolderPicker(item) {
    var field = $('detail-folder-field');
    var sel = $('detail-folder');
    if (!field || !sel) return;
    var current = item && item.vault_folder_id ? String(item.vault_folder_id) : '';
    var manageable = folders.filter(function (f) { return f.can_manage; });
    if (!manageable.length && !current) {
      field.classList.add('hidden');
      return;
    }
    field.classList.remove('hidden');
    sel.innerHTML = '';
    var seen = {};
    var add = function (value, label) {
      var el = document.createElement('option');
      el.value = value;
      el.textContent = label;
      sel.appendChild(el);
    };
    add('', 'No folder (Unfiled)');
    manageable.forEach(function (f) { seen[String(f.id)] = true; add(String(f.id), f.name); });
    if (current && !seen[current]) {
      var cf = folderById(current);
      add(current, (cf && cf.name ? cf.name : 'Current folder') + ' (view only)');
    }
    sel.value = current;
  }

  function buildRow(item) {
    var li = document.createElement('li');
    li.className = 'item-row';

    li.appendChild(faviconFor(item));

    // Subscription-type items keep their link in access_link, not url.
    var link = item.url || item.access_link || '';

    var main = document.createElement('div');
    main.className = 'item-main';
    var name = document.createElement('div');
    name.className = 'item-name';
    name.textContent = item.name || hostOf(link) || 'Untitled';
    var sub = document.createElement('div');
    sub.className = 'item-sub';
    sub.textContent = item.username || hostOf(link) || '';
    main.appendChild(name);
    main.appendChild(sub);
    // Folder chip — tells two same-named logins apart, and hints who else can see it.
    if (item.folder && item.folder.name) {
      var chip = document.createElement('div');
      chip.className = 'item-folder';
      var dot = document.createElement('span');
      dot.className = 'item-folder-dot';
      if (item.folder.color) dot.style.background = item.folder.color;
      var fname = document.createElement('span');
      fname.className = 'item-folder-name';
      fname.textContent = item.folder.name;
      chip.appendChild(dot);
      chip.appendChild(fname);
      chip.title = 'In folder: ' + item.folder.name;
      main.appendChild(chip);
    }
    li.appendChild(main);

    var actions = document.createElement('div');
    actions.className = 'item-actions';

    actions.appendChild(actionBtn('Copy Username', ICON_COPY, function () {
      copyValue(item.username || '');
    }));
    if (item.has_secret) {
      actions.appendChild(actionBtn('Copy Password', ICON_KEY, function () {
        send({ type: MSG.COPY_SECRET, id: item.id }).then(function (res) {
          if (res && res.ok && res.data) { copyValue(res.data.secret || ''); }
          else { toast((res && res.message) || 'Could not reveal'); }
        });
      }));
    }
    if (link) {
      actions.appendChild(actionBtn('Open Website', ICON_OPEN, function () {
        var openUrl = link;
        if (!/^https?:\/\//i.test(openUrl)) openUrl = 'https://' + openUrl.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
        chrome.tabs.create({ url: openUrl });
      }));
    }
    actions.appendChild(actionBtn('Autofill on This Tab', ICON_FILL, function () {
      autofill(item);
    }));

    li.appendChild(actions);
    li.addEventListener('click', function () { openDetail(item); });
    return li;
  }

  function autofill(item) {
    if (!activeTab.id) { toast('No active tab'); return; }
    send({ type: MSG.AUTOFILL_REQUEST, tabId: activeTab.id, itemId: item.id, username: item.username || '' })
      .then(function (res) {
        if (res && res.ok && res.filled) { window.close(); return; }
        if (res && res.ok) { toast('No login field found on this page'); return; }
        toast((res && res.message) || 'Autofill failed');
      });
  }

  function renderList(ul, items, emptyEl) {
    ul.innerHTML = '';
    if (!items || !items.length) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    if (emptyEl) emptyEl.classList.add('hidden');
    items.forEach(function (it) { ul.appendChild(buildRow(it)); });
  }

  function loadSuggestions() {
    send({ type: MSG.GET_ACTIVE_TAB }).then(function (tab) {
      activeTab.url = tab ? tab.url : null;
      activeTab.id = tab ? tab.tabId : null;
      var block = $('suggestions-block');
      if (!activeTab.url || /^chrome|^about|^edge|^extension/i.test(activeTab.url)) {
        block.classList.add('hidden');
        return;
      }
      send({ type: MSG.VAULT_MATCH, url: activeTab.url }).then(function (res) {
        var items = (res && res.ok && res.data && res.data.items) || [];
        if (items.length) {
          $('suggestions-count').textContent = items.length;
          renderList($('suggestions-list'), items, null);
          block.classList.remove('hidden');
        } else {
          block.classList.add('hidden');
        }
      });
    });
  }

  var searchTimer = null;
  function loadVault(search) {
    $('vault-loading').classList.remove('hidden');
    $('vault-empty').classList.add('hidden');
    $('vault-error').classList.add('hidden');
    send({ type: MSG.VAULT_LIST, search: search || '', folderId: folderFilter || '' }).then(function (res) {
      $('vault-loading').classList.add('hidden');
      if (res && res.authExpired) { showLogin(); return; }
      if (!res || !res.ok) {
        $('items-list').innerHTML = '';
        $('items-count').textContent = '';
        $('vault-error').classList.remove('hidden');
        return;
      }
      var items = (res.data && res.data.items) || [];
      $('items-count').textContent = items.length ? String(items.length) : '';
      renderList($('items-list'), items, null);
      if (!items.length) {
        // Distinct empty states: nothing saved vs. no search matches.
        var emptyEl = $('vault-empty');
        var folderName = folderFilter === 'none'
          ? 'Unfiled'
          : (folderById(folderFilter) || {}).name;
        emptyEl.textContent = search
          ? ('No matches for "' + search + '".')
          : (folderFilter
            ? ('Nothing in ' + (folderName || 'this folder') + '.')
            : "No logins saved yet. Sign in on a website and we'll offer to save it here.");
        emptyEl.classList.remove('hidden');
      } else {
        $('vault-empty').classList.add('hidden');
      }
    });
    if (!search) loadSuggestions();
  }

  $('vault-retry').addEventListener('click', function () { loadVault($('search').value); });

  $('folder-filter').addEventListener('change', function (e) {
    folderFilter = e.target.value;
    loadVault($('search').value);
  });

  $('search').addEventListener('input', function (e) {
    var v = e.target.value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { loadVault(v); }, 250);
  });

  $('btn-new').addEventListener('click', function () { openDetail(null); });

  // ---------- detail / edit ----------
  function openDetail(item) {
    if (currentDetail.totpTimer) { clearInterval(currentDetail.totpTimer); }
    currentDetail = { item: item, revealedSecret: null, pendingOtpauth: null, totpUri: null, totpTimer: null };
    hideMsg($('detail-msg'));
    var isSub = !!(item && item.type === 'subscription');
    $('detail-title').textContent = item
      ? (isSub ? 'Edit App' : 'Edit Login')
      : 'New Login';
    $('detail-name').value = item ? (item.name || '') : '';
    $('detail-username').value = item ? (item.username || '') : '';
    // Subscription-type items keep their link in access_link, not url.
    $('detail-url').value = item ? (item.url || item.access_link || '') : '';
    var pw = $('detail-password');
    pw.value = '';
    pw.type = 'password';
    pw.placeholder = item && item.has_secret ? '•••••••• (unchanged)' : '';
    // Notes are write-only (never pre-filled). Blank on edit preserves the stored
    // value; revealing the password also fills them (reveal returns notes).
    var notes = $('detail-notes');
    notes.value = '';
    notes.placeholder = item ? 'Leave blank to keep current' : 'Recovery codes, seats, etc.';
    $('detail-reveal').textContent = 'Show';
    $('detail-autofill').classList.toggle('hidden', !item);
    // Delete only when editing an existing item; reset its two-tap confirm.
    $('detail-delete').classList.toggle('hidden', !item);
    deleteArmed = false;
    $('detail-delete').textContent = 'Delete';
    $('detail-delete').classList.remove('armed');

    renderFolderPicker(item);

    // --- 2FA block reset ---
    $('detail-totp-code').textContent = '— — —';
    $('detail-totp-remaining').textContent = '';
    $('detail-totp-uri').value = '';
    $('detail-totp-input').classList.add('hidden');
    var hasTotp = !!(item && item.has_totp);
    // Show the live-code controls only when there's an existing 2FA seed to reveal.
    $('detail-totp-show').classList.toggle('hidden', !hasTotp);
    $('detail-totp-copy').classList.toggle('hidden', !hasTotp);
    $('detail-totp-qr').classList.toggle('hidden', !hasTotp);
    // "Add / Replace" is always available.
    $('detail-totp-add').classList.remove('hidden');

    setView('detail');
  }

  // Reveal the stored otpauth for the current item, then run cb(otpauth).
  function ensureRevealedTotp(cb) {
    if (currentDetail.totpUri) { cb(currentDetail.totpUri); return; }
    if (!currentDetail.item || !currentDetail.item.has_totp) { toast('No 2FA set'); return; }
    send({ type: MSG.VAULT_REVEAL, id: currentDetail.item.id }).then(function (res) {
      if (res && res.ok && res.data && res.data.totp) {
        startTotpTimer(res.data.totp);
        cb(res.data.totp);
      } else {
        toast((res && res.message) || 'Could not reveal 2FA');
      }
    });
  }

  // Drive the rotating 6-digit code + countdown from an otpauth URI.
  function startTotpTimer(otpauth) {
    if (currentDetail.totpTimer) { clearInterval(currentDetail.totpTimer); currentDetail.totpTimer = null; }
    currentDetail.totpUri = otpauth;
    var codeEl = $('detail-totp-code');
    var remEl = $('detail-totp-remaining');
    function tick() {
      NexTotp.generate(otpauth).then(function (r) {
        var c = String(r.code);
        // Group as "XXX XXX" for 6-digit codes; otherwise show as-is.
        codeEl.textContent = c.length === 6 ? (c.slice(0, 3) + ' ' + c.slice(3)) : c;
        remEl.textContent = r.remaining + 's';
      }).catch(function () {
        codeEl.textContent = '— — —';
        remEl.textContent = '';
      });
    }
    tick();
    currentDetail.totpTimer = setInterval(tick, 1000);
  }

  // Build a QR canvas for the given otpauth URI and show the overlay.
  function renderQr(uri) {
    var qr = qrcode(0, 'M');
    qr.addData(uri);
    qr.make();
    var count = qr.getModuleCount();
    var scale = 6;
    var margin = 16;
    var size = count * scale + margin * 2;
    var canvas = $('totp-qr-canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1C2E4D';
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(margin + c * scale, margin + r * scale, scale, scale);
        }
      }
    }
    $('totp-qr-overlay').classList.remove('hidden');
  }

  // Decode a QR code from a data URL. Resolves to the decoded string or null.
  function decodeQrFromDataUrl(dataUrl) {
    return new Promise(function (resolve) {
      if (!dataUrl) { resolve(null); return; }
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h) { resolve(null); return; }
        // Cap the largest dimension for performance on big screenshots.
        var MAX = 1600;
        var ratio = Math.min(1, MAX / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * ratio));
        var ch = Math.max(1, Math.round(h * ratio));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, cw, ch);
        try {
          var imgData = ctx.getImageData(0, 0, cw, ch);
          var r = jsQR(imgData.data, cw, ch);
          resolve(r ? r.data : null);
        } catch (e) {
          resolve(null);
        }
      };
      img.onerror = function () { resolve(null); };
      img.src = dataUrl;
    });
  }

  // Apply a typed/scanned 2FA value: parse, normalize to an otpauth URI, start
  // the live timer, and stage it for save. Returns true on success.
  function applyTotpValue(value) {
    var raw = String(value || '').trim();
    if (!raw) { toast('Enter a 2FA secret or otpauth URI'); return false; }
    var parsed = NexTotp.parseOtpauth(raw);
    if (!parsed) { toast('Not a valid 2FA secret'); return false; }
    var uri;
    if (/^otpauth:\/\/totp\//i.test(raw)) {
      uri = raw;
    } else {
      uri = NexTotp.buildUri({
        secret: parsed.secret,
        issuer: $('detail-name').value.trim(),
        account: $('detail-username').value.trim()
      });
    }
    currentDetail.pendingOtpauth = uri;
    startTotpTimer(uri);
    // The code controls become relevant once a seed is staged.
    $('detail-totp-show').classList.remove('hidden');
    $('detail-totp-copy').classList.remove('hidden');
    $('detail-totp-qr').classList.remove('hidden');
    $('detail-totp-input').classList.add('hidden');
    toast('2FA added — Save to keep');
    return true;
  }

  $('detail-back').addEventListener('click', function () { setView('vault'); });

  $('detail-reveal').addEventListener('click', function () {
    var pw = $('detail-password');
    if (pw.type === 'text') { pw.type = 'password'; $('detail-reveal').textContent = 'Show'; return; }
    if (!currentDetail.item || !currentDetail.item.has_secret) {
      pw.type = 'text'; $('detail-reveal').textContent = 'Hide'; return;
    }
    send({ type: MSG.VAULT_REVEAL, id: currentDetail.item.id }).then(function (res) {
      if (res && res.ok && res.data) {
        currentDetail.revealedSecret = res.data.secret || '';
        pw.value = currentDetail.revealedSecret;
        pw.type = 'text';
        $('detail-reveal').textContent = 'Hide';
        // Surface stored notes too (don't clobber anything the user has typed).
        if (!$('detail-notes').value && res.data.notes) $('detail-notes').value = res.data.notes;
      } else {
        toast((res && res.message) || 'Could not reveal');
      }
    });
  });

  $('detail-copy-user').addEventListener('click', function () {
    copyValue($('detail-username').value);
  });

  $('detail-copy-pass').addEventListener('click', function () {
    var pw = $('detail-password');
    if (pw.value) { copyValue(pw.value); return; }
    if (currentDetail.item && currentDetail.item.has_secret) {
      send({ type: MSG.COPY_SECRET, id: currentDetail.item.id }).then(function (res) {
        if (res && res.ok && res.data) copyValue(res.data.secret || '');
        else toast((res && res.message) || 'Could not reveal');
      });
    } else { toast('Nothing to copy'); }
  });

  $('detail-autofill').addEventListener('click', function () {
    if (currentDetail.item) autofill(currentDetail.item);
  });

  $('detail-open').addEventListener('click', function () {
    var url = $('detail-url').value.trim();
    if (!url) { toast('No website set'); return; }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    chrome.tabs.create({ url: url });
  });

  // Two-tap delete (no native confirm() — that can dismiss the popup).
  $('detail-delete').addEventListener('click', function () {
    if (!currentDetail.item) return;
    var btn = $('detail-delete');
    if (!deleteArmed) {
      deleteArmed = true;
      btn.textContent = 'Click Again to Delete';
      btn.classList.add('armed');
      setTimeout(function () {
        deleteArmed = false; btn.textContent = 'Delete'; btn.classList.remove('armed');
      }, 3000);
      return;
    }
    deleteArmed = false;
    btn.disabled = true; btn.textContent = 'Deleting…';
    send({ type: MSG.VAULT_DELETE, id: currentDetail.item.id }).then(function (res) {
      btn.disabled = false; btn.textContent = 'Delete'; btn.classList.remove('armed');
      if (res && res.ok) { toast('Deleted'); setView('vault'); loadVault(); }
      else { showMsg($('detail-msg'), (res && res.message) || 'Delete failed.'); }
    });
  });

  // ---------- 2FA (TOTP) handlers ----------
  $('detail-totp-show').addEventListener('click', function () {
    ensureRevealedTotp(function () { /* timer started by ensureRevealedTotp */ });
  });

  $('detail-totp-copy').addEventListener('click', function () {
    ensureRevealedTotp(function (uri) {
      NexTotp.generate(uri).then(function (r) { copyValue(r.code); })
        .catch(function () { toast('Could not generate 2FA code'); });
    });
  });

  $('detail-totp-qr').addEventListener('click', function () {
    ensureRevealedTotp(function (uri) { renderQr(uri); });
  });

  $('detail-totp-add').addEventListener('click', function () {
    $('detail-totp-input').classList.toggle('hidden');
  });

  $('detail-totp-set').addEventListener('click', function () {
    applyTotpValue($('detail-totp-uri').value);
  });

  $('detail-totp-scan').addEventListener('click', function () {
    send({ type: MSG.CAPTURE_TAB }).then(function (res) {
      if (!res || !res.dataUrl) { toast('Could not capture this page'); return; }
      decodeQrFromDataUrl(res.dataUrl).then(function (data) {
        if (data) {
          $('detail-totp-uri').value = data;
          applyTotpValue(data);
        } else {
          toast('No 2FA QR found on this page');
        }
      });
    });
  });

  $('detail-totp-upload').addEventListener('click', function () {
    $('detail-totp-file').click();
  });

  $('detail-totp-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      decodeQrFromDataUrl(reader.result).then(function (data) {
        if (data) {
          $('detail-totp-uri').value = data;
          applyTotpValue(data);
        } else {
          toast('No 2FA QR found in that image');
        }
      });
    };
    reader.onerror = function () { toast('Could not read that image'); };
    reader.readAsDataURL(file);
  });

  // ---------- QR overlay controls ----------
  $('totp-qr-download').addEventListener('click', function () {
    var canvas = $('totp-qr-canvas');
    var a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'nexcrm-2fa-qr.png';
    a.click();
  });

  $('totp-qr-close').addEventListener('click', function () {
    $('totp-qr-overlay').classList.add('hidden');
  });

  $('detail-save').addEventListener('click', function () {
    var name = $('detail-name').value.trim();
    var username = $('detail-username').value.trim();
    var url = $('detail-url').value.trim();
    var pw = $('detail-password').value;
    var notes = $('detail-notes').value;
    hideMsg($('detail-msg'));
    if (!name) { showMsg($('detail-msg'), 'Give this login a name.'); return; }

    var btn = $('detail-save');
    btn.disabled = true; btn.textContent = 'Saving…';

    var done = function (res) {
      btn.disabled = false; btn.textContent = 'Save';
      if (res && res.ok) {
        toast(currentDetail.item ? 'Updated' : 'Saved to NexCRM');
        setView('vault');
        loadFolders(); // filing an item changes the per-folder counts
        loadVault();
      } else {
        showMsg($('detail-msg'), (res && res.message) || 'Save failed.');
      }
    };

    if (!currentDetail.item) {
      var item = { type: 'login', name: name, username: username, url: url || null };
      item.vault_folder_id = folderValue();
      if (pw) item.secret = pw;
      if (notes) item.notes = notes;
      if (currentDetail.pendingOtpauth) item.totp = currentDetail.pendingOtpauth;
      send({ type: MSG.VAULT_CREATE, item: item }).then(done);
    } else {
      // Preserve type: subscription apps store the website in access_link, not url.
      // Writing url onto a subscription left the old access_link stale / dual-source.
      var isSub = currentDetail.item.type === 'subscription';
      var patch = { name: name, username: username || null };
      if (isSub) patch.access_link = url || null;
      else patch.url = url || null;
      // Only re-file when the choice actually changed (filing needs Manage on
      // the target folder, so a no-op PUT must not risk a 403).
      var chosenFolder = folderValue();
      var currentFolder = currentDetail.item.vault_folder_id || null;
      if (String(chosenFolder || '') !== String(currentFolder || '')) patch.vault_folder_id = chosenFolder;
      // Only send a new secret/notes if the field changed (avoid clobbering on no-op).
      if (pw && pw !== (currentDetail.revealedSecret || '')) patch.secret = pw;
      if (notes) patch.notes = notes;
      if (currentDetail.pendingOtpauth) patch.totp = currentDetail.pendingOtpauth;
      send({ type: MSG.VAULT_UPDATE, id: currentDetail.item.id, patch: patch }).then(done);
    }
  });

  // ---------- generator ----------
  function genOpts() {
    return {
      length: parseInt($('gen-length').value, 10),
      upper: $('gen-upper').checked,
      lower: $('gen-lower').checked,
      digits: $('gen-digits').checked,
      symbols: $('gen-symbols').checked
    };
  }
  function strengthOf(pw) {
    if (!pw || pw === '—') return { pct: 0, label: '', color: 'var(--border)' };
    var sets = 0;
    if (/[a-z]/.test(pw)) sets++;
    if (/[A-Z]/.test(pw)) sets++;
    if (/[0-9]/.test(pw)) sets++;
    if (/[^A-Za-z0-9]/.test(pw)) sets++;
    var score = Math.min(1, pw.length / 20) * 0.6 + (sets / 4) * 0.4;
    if (pw.length < 8 || score < 0.4) return { pct: 34, label: 'Weak', color: '#e11d48' };
    if (score < 0.7) return { pct: 67, label: 'Fair', color: '#b45309' };
    return { pct: 100, label: 'Strong', color: '#15803d' };
  }

  function regen() {
    var v = NexGen.generate(genOpts());
    $('gen-value').textContent = v;
    var s = strengthOf(v);
    $('gen-strength').style.width = s.pct + '%';
    $('gen-strength').style.background = s.color;
    $('gen-strength-label').textContent = s.label;
  }

  $('gen-length').addEventListener('input', function () {
    $('gen-length-val').textContent = $('gen-length').value;
    regen();
  });
  ['gen-upper', 'gen-lower', 'gen-digits', 'gen-symbols'].forEach(function (id) {
    $(id).addEventListener('change', function (e) {
      var any = ['gen-upper', 'gen-lower', 'gen-digits', 'gen-symbols'].some(function (x) { return $(x).checked; });
      if (!any) { e.target.checked = true; toast('Pick at least one character type'); return; }
      regen();
    });
  });
  $('gen-regen').addEventListener('click', regen);
  $('gen-copy').addEventListener('click', function () { copyValue($('gen-value').textContent); });
  $('gen-copy-btn').addEventListener('click', function () { copyValue($('gen-value').textContent); });

  // ---------- settings ----------
  function loadSettings() {
    send({ type: MSG.AUTH_STATE }).then(function (state) {
      var user = state && state.user;
      $('set-email').textContent = (user && user.email) || '—';
      var org = user && user.organization;
      $('set-org').textContent = (org && (org.name || org)) || '—';
    });
    send({ type: MSG.SETTINGS_GET }).then(function (res) {
      var offer = !(res && res.settings && res.settings.offerSave === false);
      $('set-offer-save').checked = offer;
    });
    try { $('set-version').textContent = chrome.runtime.getManifest().version; } catch (e) {}
  }

  $('set-offer-save').addEventListener('change', function (e) {
    send({ type: MSG.SETTINGS_SET, patch: { offerSave: !!e.target.checked } }).then(function () {
      toast(e.target.checked ? 'Will ask to save passwords' : 'Save prompt turned off');
    });
  });

  // Log Out is confirmed first (mirrors the web app) so a stray click can't sign
  // you out — the actual logout runs from the confirmation overlay.
  $('set-logout').addEventListener('click', function () {
    $('logout-overlay').classList.remove('hidden');
  });
  $('logout-cancel').addEventListener('click', function () {
    $('logout-overlay').classList.add('hidden');
  });
  $('logout-confirm').addEventListener('click', function () {
    var btn = $('logout-confirm');
    btn.disabled = true;
    btn.textContent = 'Logging out…';
    send({ type: MSG.AUTH_LOGOUT }).then(function () {
      $('logout-overlay').classList.add('hidden');
      btn.disabled = false;
      btn.textContent = 'Log Out';
      $('login-password').value = '';
      hideMsg($('login-msg'));
      // Logout is a clean slate — forget the remembered email before re-showing
      // the login screen (so it isn't restored).
      NexStore.clearLoginEmail().then(function () {
        $('login-email').value = '';
        showLogin();
      });
    });
  });

  // ---------- tab switching ----------
  function setView(name) {
    if (name !== 'detail') {
      // Stop the 2FA ticker and drop any revealed secret/seed from memory + DOM.
      if (currentDetail.totpTimer) { clearInterval(currentDetail.totpTimer); currentDetail.totpTimer = null; }
      currentDetail.revealedSecret = null;
      currentDetail.totpUri = null;
      currentDetail.pendingOtpauth = null;
      var dpw = $('detail-password');
      if (dpw) { dpw.value = ''; dpw.type = 'password'; }
    }
    ['vault', 'detail', 'generator', 'settings'].forEach(function (v) {
      var el = $('view-' + v);
      if (el) el.classList.toggle('hidden', v !== name);
    });
  }

  function switchTab(name) {
    setView(name);
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === name);
    });
    if (name === 'generator' && $('gen-value').textContent === '—') regen();
    if (name === 'settings') loadSettings();
  }

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
    tab.addEventListener('click', function () { switchTab(tab.getAttribute('data-tab')); });
  });

  // ---------- auth-expired broadcast ----------
  chrome.runtime.onMessage.addListener(function (msg) {
    if (msg && msg.type === MSG.AUTH_EXPIRED) { showLogin(); }
  });

  // ---------- go ----------
  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
