#!/usr/bin/env node
/**
 * i18n parity check — proves every locale carries exactly the same key set
 * as English (the source of truth) in every namespace, and that no value is
 * an empty string. Exits non-zero on any mismatch.
 *
 * Usage: node scripts/check-i18n-parity.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGUAGES = ['en', 'es', 'fr', 'zh', 'hi', 'ar'];
// Namespaces are auto-discovered from the English locale folder so new
// per-module namespaces (phase 2+) are checked without editing this script.
const NAMESPACES = readdirSync(join(root, 'src', 'locales', 'en'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''))
  .sort();

function load(lng, ns) {
  const path = join(root, 'src', 'locales', lng, `${ns}.json`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** Flatten nested objects/arrays into dot-path keys. Arrays use [i] indices. */
function flatten(value, prefix, out) {
  if (Array.isArray(value)) {
    value.forEach((item, i) => flatten(item, `${prefix}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, out);
    }
  } else {
    out.set(prefix, value);
  }
  return out;
}

let failures = 0;

for (const ns of NAMESPACES) {
  const enFlat = flatten(load('en', ns), '', new Map());
  for (const lng of LANGUAGES) {
    if (lng === 'en') continue;
    const flat = flatten(load(lng, ns), '', new Map());
    const missing = [...enFlat.keys()].filter((k) => !flat.has(k));
    const extra = [...flat.keys()].filter((k) => !enFlat.has(k));
    if (missing.length || extra.length) {
      failures += 1;
      console.error(`✗ ${lng}/${ns}: ${missing.length} missing, ${extra.length} extra`);
      for (const k of missing.slice(0, 10)) console.error(`    missing: ${k}`);
      for (const k of extra.slice(0, 10)) console.error(`    extra:   ${k}`);
    }
  }
  // Empty-string check across all languages (incl. English).
  for (const lng of LANGUAGES) {
    const flat = flatten(load(lng, ns), '', new Map());
    const empty = [...flat.entries()].filter(([, v]) => typeof v === 'string' && v.trim() === '');
    if (empty.length) {
      failures += 1;
      console.error(`✗ ${lng}/${ns}: ${empty.length} empty values, e.g. ${empty[0][0]}`);
    }
  }
  // Interpolation-token parity: every locale must use the same {{tokens}}
  // as English for each key, or runtime interpolation silently breaks.
  const tokens = (v) => (typeof v === 'string' ? [...v.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)].map((m) => m[1]).sort().join(',') : '');
  for (const lng of LANGUAGES) {
    if (lng === 'en') continue;
    const flat = flatten(load(lng, ns), '', new Map());
    const bad = [];
    for (const [k, enVal] of enFlat.entries()) {
      if (flat.has(k) && tokens(enVal) !== tokens(flat.get(k))) bad.push(k);
    }
    if (bad.length) {
      failures += 1;
      console.error(`✗ ${lng}/${ns}: ${bad.length} interpolation-token mismatches, e.g. ${bad[0]}`);
      for (const k of bad.slice(0, 10)) console.error(`    token mismatch: ${k}`);
    }
  }
  console.log(`✓ ${ns}: ${enFlat.size} keys (en)`);
}

if (failures) {
  console.error(`\nParity check FAILED (${failures} problem group(s)).`);
  process.exit(1);
}
console.log('\nParity check PASSED: all six locales share identical key sets in every namespace.');
