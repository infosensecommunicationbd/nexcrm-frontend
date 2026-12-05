/**
 * Display-side phone formatting: render any stored number in international
 * form ("+65 6550 0000", "+1 555-000-0000") no matter how it was typed.
 *
 * Stored values are free-form (the PhoneNumber rule only guarantees 7–15
 * digits + an optional extension), so the country is resolved in this order:
 *   1. an explicit "+CC" (or "00CC") prefix on the number itself;
 *   2. the record's own country (companies, contacts, employees… store the
 *      country NAME, which `COUNTRIES` maps to a dialing code);
 *   3. a fallback country supplied by the caller (e.g. the viewer's);
 *   4. a North-American-shaped number (10 digits, or 11 starting with 1) → +1,
 *      which is what the app assumed everywhere before — anything else is
 *      shown exactly as typed rather than guessed.
 *
 * Nothing here changes what is stored: the raw value still drives tel: links,
 * copy buttons and the edit inputs. Every phone displayed in the app goes
 * through `formatPhoneDisplay` so all screens read the same.
 */
import { COUNTRIES, dialCodeForCountry } from '../constants/countries';

const MIN_DIGITS = 7;
const MAX_DIGITS = 15;

const EXTENSION_PATTERN = /\s*(?:ext\.?|x|#)\s*([0-9]{1,6})$/i;

/** Every known country calling code, digits only ("1", "44", "353"…). */
const DIAL_CODES = new Set(
  COUNTRIES.map((c) => String(c.dial || '').replace(/\D/g, '')).filter(Boolean),
);

/** Longest known calling code at the start of an international digit string. */
function matchDialCode(digits) {
  for (const len of [3, 2, 1]) {
    const code = digits.slice(0, len);
    if (code.length === len && DIAL_CODES.has(code)) return code;
  }
  return '';
}

/** "+1 555-000-0000" for a 10-digit NANP number, "+CC national" elsewhere. */
function join(code, national) {
  if (code === '1' && national.length === 10) {
    return `+1 ${national.slice(0, 3)}-${national.slice(3, 6)}-${national.slice(6)}`;
  }
  return `+${code} ${national}`;
}

/**
 * Format a phone number for display.
 *
 * @param {string|number|null|undefined} value   the stored number
 * @param {{ country?: string, defaultCountry?: string }} [options]
 *   `country` = the record's country name, `defaultCountry` = a fallback
 *   (both optional; unknown names are ignored).
 * @returns {string} the formatted number, or '' for an empty value
 */
export function formatPhoneDisplay(value, { country, defaultCountry } = {}) {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';

  const extMatch = raw.match(EXTENSION_PATTERN);
  const extension = extMatch ? ` ext. ${extMatch[1]}` : '';
  const main = extMatch ? raw.slice(0, extMatch.index) : raw;

  let digits = main.replace(/\D/g, '');
  let international = main.startsWith('+');
  if (!international && digits.startsWith('00') && digits.length > MIN_DIGITS + 2) {
    international = true;
    digits = digits.slice(2);
  }
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) return raw;

  if (international) {
    const code = matchDialCode(digits);
    if (!code || digits.length - code.length < 4) return raw;
    return join(code, digits.slice(code.length)) + extension;
  }

  const hint = (dialCodeForCountry(country) || dialCodeForCountry(defaultCountry)).replace(/\D/g, '');
  if (hint) {
    // Typed with the country code but without "+", e.g. "65 6550 0000" in Singapore.
    if (digits.startsWith(hint) && digits.length - hint.length >= MIN_DIGITS) {
      return join(hint, digits.slice(hint.length)) + extension;
    }
    // A national number: drop one trunk "0" ("020 7946 0000" → "+44 2079460000").
    const national = hint !== '1' && digits.startsWith('0') && digits.length > MIN_DIGITS
      ? digits.slice(1)
      : digits;
    return join(hint, national) + extension;
  }

  if (digits.length === 10) return join('1', digits) + extension;
  if (digits.length === 11 && digits.startsWith('1')) return join('1', digits.slice(1)) + extension;
  return raw;
}
