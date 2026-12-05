/*
 * src/utils/totp.js
 * RFC 6238 TOTP using Web Crypto — the web twin of extension/lib/totp.js. No
 * dependency. Turns a stored otpauth:// URI (the 2FA seed) into the live
 * rotating code; the QR is rendered with qrcode.react.
 *
 * SECURITY: the seed is only handled client-side after an audited reveal; codes
 * are computed locally with crypto.subtle.
 */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 Base32 decode -> Uint8Array. Tolerates lowercase, spaces, padding. */
export function base32Decode(input) {
  const s = String(input || '').toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < s.length; i += 1) {
    const idx = B32.indexOf(s.charAt(i));
    if (idx === -1) continue;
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
  const a = String(name || 'SHA1').toUpperCase().replace('-', '');
  if (a === 'SHA256') return 'SHA-256';
  if (a === 'SHA512') return 'SHA-512';
  return 'SHA-1';
}

function counterBytes(counter) {
  const buf = new Uint8Array(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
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
  let s = String(num);
  while (s.length < digits) s = `0${s}`;
  return s.slice(-digits);
}

/** Parse an otpauth://totp/… URI, or treat a bare string as a Base32 secret. */
export function parseOtpauth(uri) {
  const s = String(uri || '').trim();
  if (!/^otpauth:\/\/totp\//i.test(s)) {
    const bare = s.replace(/\s+/g, '');
    if (bare && /^[A-Za-z2-7=]+$/.test(bare)) {
      return { secret: bare, issuer: '', account: '', algorithm: 'SHA1', digits: 6, period: 30 };
    }
    return null;
  }
  const afterScheme = s.slice('otpauth://totp/'.length);
  const qIndex = afterScheme.indexOf('?');
  let label = qIndex === -1 ? afterScheme : afterScheme.slice(0, qIndex);
  const query = qIndex === -1 ? '' : afterScheme.slice(qIndex + 1);

  try { label = decodeURIComponent(label); } catch (e) { /* keep raw */ }
  let issuerFromLabel = '';
  let account = label;
  const colon = label.indexOf(':');
  if (colon !== -1) { issuerFromLabel = label.slice(0, colon); account = label.slice(colon + 1); }

  const params = {};
  query.split('&').forEach((pair) => {
    if (!pair) return;
    const eq = pair.indexOf('=');
    const k = eq === -1 ? pair : pair.slice(0, eq);
    let v = eq === -1 ? '' : pair.slice(eq + 1);
    try { v = decodeURIComponent(v); } catch (e) { /* keep raw */ }
    params[k.toLowerCase()] = v;
  });

  if (!params.secret) return null;
  const digits = parseInt(params.digits, 10);
  const period = parseInt(params.period, 10);
  return {
    secret: params.secret,
    issuer: params.issuer || issuerFromLabel || '',
    account: account.trim(),
    algorithm: params.algorithm || 'SHA1',
    digits: digits >= 6 ? digits : 6,
    period: period > 0 ? period : 30,
  };
}

/** Build a canonical otpauth URI from a bare secret (+ optional issuer/account). */
export function buildOtpauthUri(opts = {}) {
  const secret = String(opts.secret || '').toUpperCase().replace(/\s+/g, '');
  const issuer = opts.issuer || '';
  const account = opts.account || issuer || 'NexCRM';
  const label = issuer
    ? `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`
    : encodeURIComponent(account);
  let q = `secret=${encodeURIComponent(secret)}`;
  if (issuer) q += `&issuer=${encodeURIComponent(issuer)}`;
  q += `&algorithm=${opts.algorithm || 'SHA1'}`;
  q += `&digits=${opts.digits || 6}`;
  q += `&period=${opts.period || 30}`;
  return `otpauth://totp/${label}?${q}`;
}

const subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;

async function computeCode(config, epochMs) {
  if (!subtle) throw new Error('Web Crypto unavailable');
  const period = config.period || 30;
  const digits = config.digits || 6;
  const nowSec = Math.floor((epochMs == null ? Date.now() : epochMs) / 1000);
  const counter = Math.floor(nowSec / period);
  const keyBytes = base32Decode(config.secret);
  if (!keyBytes.length) throw new Error('Invalid secret');

  const key = await subtle.importKey(
    'raw', keyBytes, { name: 'HMAC', hash: { name: hashAlgo(config.algorithm) } }, false, ['sign'],
  );
  const sig = await subtle.sign('HMAC', key, counterBytes(counter));
  const h = new Uint8Array(sig);
  const offset = h[h.length - 1] & 0x0f;
  const bin = ((h[offset] & 0x7f) << 24)
    | ((h[offset + 1] & 0xff) << 16)
    | ((h[offset + 2] & 0xff) << 8)
    | (h[offset + 3] & 0xff);
  return pad(bin % 10 ** digits, digits);
}

/** Accept a base32 secret OR an otpauth URI -> { code, period, remaining, digits }. */
export async function generateTotp(secretOrUri, epochMs) {
  const cfg = parseOtpauth(secretOrUri);
  if (!cfg) throw new Error('Unrecognized 2FA secret');
  const now = epochMs == null ? Date.now() : epochMs;
  const code = await computeCode(cfg, now);
  const remaining = cfg.period - (Math.floor(now / 1000) % cfg.period);
  return { code, period: cfg.period, remaining, digits: cfg.digits };
}

export function remainingSeconds(period, epochMs) {
  const p = period || 30;
  const now = epochMs == null ? Date.now() : epochMs;
  return p - (Math.floor(now / 1000) % p);
}
