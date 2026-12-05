/*
 * lib/totp.js
 * RFC 6238 TOTP (time-based one-time passwords) using Web Crypto — no external
 * dependency. Global NexTotp. Used by the popup to turn a stored otpauth:// URI
 * (the 2FA seed) into the live rotating code and to re-render its QR.
 *
 * SECURITY: the seed never leaves the device. Codes are computed locally with
 * crypto.subtle (HMAC-SHA1/256/512).
 */
(function (root) {
  'use strict';

  var subtle = (root.crypto || (typeof crypto !== 'undefined' ? crypto : null) || {}).subtle;

  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  // RFC 4648 Base32 decode -> Uint8Array. Tolerates lowercase, spaces, padding.
  function base32Decode(input) {
    var s = String(input || '').toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
    var bits = 0, value = 0, out = [];
    for (var i = 0; i < s.length; i++) {
      var idx = B32.indexOf(s.charAt(i));
      if (idx === -1) continue; // skip non-base32 chars
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        out.push((value >>> bits) & 0xff);
      }
    }
    return new Uint8Array(out);
  }

  function hashAlgo(name) {
    var a = String(name || 'SHA1').toUpperCase().replace('-', '');
    if (a === 'SHA256') return 'SHA-256';
    if (a === 'SHA512') return 'SHA-512';
    return 'SHA-1';
  }

  // 8-byte big-endian counter for the given time-step.
  function counterBytes(counter) {
    var buf = new Uint8Array(8);
    // JS bitwise is 32-bit; split into high/low 32-bit words.
    var high = Math.floor(counter / 0x100000000);
    var low = counter >>> 0;
    buf[0] = (high >>> 24) & 0xff;
    buf[1] = (high >>> 16) & 0xff;
    buf[2] = (high >>> 8) & 0xff;
    buf[3] = high & 0xff;
    buf[4] = (low >>> 24) & 0xff;
    buf[5] = (low >>> 16) & 0xff;
    buf[6] = (low >>> 8) & 0xff;
    buf[7] = low & 0xff;
    return buf;
  }

  function pad(num, digits) {
    var s = String(num);
    while (s.length < digits) s = '0' + s;
    return s.slice(-digits);
  }

  // Parse an otpauth://totp/Label?secret=...&issuer=...&algorithm=...&digits=...&period=...
  function parseOtpauth(uri) {
    var s = String(uri || '').trim();
    if (!/^otpauth:\/\/totp\//i.test(s)) {
      // Not a URI — treat the whole thing as a bare base32 secret.
      var bare = s.replace(/\s+/g, '');
      if (bare && /^[A-Za-z2-7=]+$/.test(bare)) {
        return { secret: bare, issuer: '', account: '', algorithm: 'SHA1', digits: 6, period: 30 };
      }
      return null;
    }
    var afterScheme = s.slice('otpauth://totp/'.length);
    var qIndex = afterScheme.indexOf('?');
    var label = qIndex === -1 ? afterScheme : afterScheme.slice(0, qIndex);
    var query = qIndex === -1 ? '' : afterScheme.slice(qIndex + 1);

    try { label = decodeURIComponent(label); } catch (e) { /* keep raw */ }
    var issuerFromLabel = '', account = label;
    var colon = label.indexOf(':');
    if (colon !== -1) { issuerFromLabel = label.slice(0, colon); account = label.slice(colon + 1); }

    var params = {};
    query.split('&').forEach(function (pair) {
      if (!pair) return;
      var eq = pair.indexOf('=');
      var k = eq === -1 ? pair : pair.slice(0, eq);
      var v = eq === -1 ? '' : pair.slice(eq + 1);
      try { v = decodeURIComponent(v); } catch (e) { /* keep raw */ }
      params[k.toLowerCase()] = v;
    });

    if (!params.secret) return null;
    return {
      secret: params.secret,
      issuer: params.issuer || issuerFromLabel || '',
      account: account.trim(),
      algorithm: params.algorithm || 'SHA1',
      digits: parseInt(params.digits, 10) >= 6 ? parseInt(params.digits, 10) : 6,
      period: parseInt(params.period, 10) > 0 ? parseInt(params.period, 10) : 30
    };
  }

  // Build a canonical otpauth URI from a bare secret (+ optional issuer/account).
  function buildUri(opts) {
    opts = opts || {};
    var secret = String(opts.secret || '').toUpperCase().replace(/\s+/g, '');
    var issuer = opts.issuer || '';
    var account = opts.account || issuer || 'NexCRM';
    var label = issuer ? (encodeURIComponent(issuer) + ':' + encodeURIComponent(account)) : encodeURIComponent(account);
    var q = 'secret=' + encodeURIComponent(secret);
    if (issuer) q += '&issuer=' + encodeURIComponent(issuer);
    q += '&algorithm=' + (opts.algorithm || 'SHA1');
    q += '&digits=' + (opts.digits || 6);
    q += '&period=' + (opts.period || 30);
    return 'otpauth://totp/' + label + '?' + q;
  }

  // Compute the code for a given config + time. Returns a Promise.
  function code(config, epochMs) {
    if (!subtle) return Promise.reject(new Error('Web Crypto unavailable'));
    var period = config.period || 30;
    var digits = config.digits || 6;
    var nowSec = Math.floor((epochMs == null ? Date.now() : epochMs) / 1000);
    var counter = Math.floor(nowSec / period);
    var keyBytes = base32Decode(config.secret);
    if (!keyBytes.length) return Promise.reject(new Error('Invalid secret'));

    return subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: { name: hashAlgo(config.algorithm) } }, false, ['sign'])
      .then(function (key) { return subtle.sign('HMAC', key, counterBytes(counter)); })
      .then(function (sig) {
        var h = new Uint8Array(sig);
        var offset = h[h.length - 1] & 0x0f;
        var bin = ((h[offset] & 0x7f) << 24) |
          ((h[offset + 1] & 0xff) << 16) |
          ((h[offset + 2] & 0xff) << 8) |
          (h[offset + 3] & 0xff);
        var mod = Math.pow(10, digits);
        return pad(bin % mod, digits);
      });
  }

  // High-level: accept a base32 secret OR an otpauth URI; resolve to
  // { code, period, remaining, digits }.
  function generate(secretOrUri, epochMs) {
    var cfg = parseOtpauth(secretOrUri);
    if (!cfg) return Promise.reject(new Error('Unrecognized 2FA secret'));
    var now = epochMs == null ? Date.now() : epochMs;
    return code(cfg, now).then(function (c) {
      var remaining = cfg.period - (Math.floor(now / 1000) % cfg.period);
      return { code: c, period: cfg.period, remaining: remaining, digits: cfg.digits };
    });
  }

  function remainingSeconds(period, epochMs) {
    var p = period || 30;
    var now = epochMs == null ? Date.now() : epochMs;
    return p - (Math.floor(now / 1000) % p);
  }

  root.NexTotp = {
    parseOtpauth: parseOtpauth,
    buildUri: buildUri,
    generate: generate,
    remainingSeconds: remainingSeconds,
    base32Decode: base32Decode
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
