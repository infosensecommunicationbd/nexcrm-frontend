/**
 * Phone-number helpers shared by every phone/mobile input.
 *
 * Mirrors the backend App\Rules\PhoneNumber rule exactly:
 *  - allowed characters: digits, spaces, + - . ( ) / plus an optional extension
 *    suffix (ext | ext. | x | #) followed by up to 6 digits
 *  - a leading '+' only at position 0
 *  - 7-15 digits in the main part
 *  - empty is valid (the fields are optional; "required" is a separate check)
 */

import i18n from '../i18n';

// i18n phase 2: live bindings refreshed on language change — importers read
// PHONE_ERROR at validation time, so they always see the active language.
// PHONE_PLACEHOLDER is a number-format example; its value is identical in
// every locale (see common:phone.placeholder) and is kept for symmetry.
export let PHONE_ERROR = i18n.t('common:phone.error');
export let PHONE_PLACEHOLDER = i18n.t('common:phone.placeholder');
i18n.on('languageChanged', () => {
  PHONE_ERROR = i18n.t('common:phone.error');
  PHONE_PLACEHOLDER = i18n.t('common:phone.placeholder');
});

/** Whole-value shape accepted by the backend (same regex, JS flavour). */
export const PHONE_ALLOWED_PATTERN = /^\+?[0-9 .\-()/]+(?:\s*(?:ext\.?|x|#)\s*[0-9]{1,6})?$/i;

const EXTENSION_PATTERN = /\s*(?:ext\.?|x|#)\s*[0-9]{1,6}$/i;

// Characters a user may type: the main-part set, '+', '#', and the letters that
// spell an extension marker (e, x, t - case-insensitive). Everything else is dropped.
const DISALLOWED_CHARS = /[^0-9 .\-()/+#extEXT]/g;

export const PHONE_MIN_DIGITS = 7;
export const PHONE_MAX_DIGITS = 15;

/**
 * Strip any character outside the allowed set, keep a single leading '+',
 * collapse runs of whitespace to one space, and drop leading whitespace.
 * Safe to call on every keystroke - it never rejects, only cleans.
 */
export function sanitizePhone(value) {
  if (value === null || value === undefined) return '';
  let str = String(value).replace(/^\s+/, '');
  const hasPlus = str.startsWith('+');
  str = str.replace(DISALLOWED_CHARS, '').replace(/\+/g, '').replace(/\s{2,}/g, ' ');
  return hasPlus ? '+' + str : str;
}

/** True for an empty value or a well-formed phone number (7-15 digits + optional extension). */
export function isValidPhone(value) {
  if (value === null || value === undefined) return true;
  const str = String(value).trim();
  if (str === '') return true;
  if (!PHONE_ALLOWED_PATTERN.test(str)) return false;
  const digits = str.replace(EXTENSION_PATTERN, '').replace(/\D/g, '').length;
  return digits >= PHONE_MIN_DIGITS && digits <= PHONE_MAX_DIGITS;
}

/** InlineField-style validator: returns the error message or ''. */
export const phoneValidator = (value) => (isValidPhone(value) ? '' : PHONE_ERROR);
