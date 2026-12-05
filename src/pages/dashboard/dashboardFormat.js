/**
 * Locale-aware formatters for the Dashboard page.
 *
 * The shared helpers in src/utils/formatters.js hard-code 'en-US'; these
 * mirror their exact output shape (same Intl options, same local-date parsing
 * for bare "YYYY-MM-DD" strings) but format with the active i18next language,
 * so dashboard dates, currencies and counts follow the UI language.
 */
import i18n from '../../i18n';

// Bare "YYYY-MM-DD" strings must be parsed as LOCAL dates — `new Date(...)`
// treats them as UTC midnight and renders a day early west of UTC.
function parseDate(dateString) {
  const m = typeof dateString === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(dateString);
}

export function formatDateIntl(dateString) {
  if (!dateString) return '';
  const date = parseDate(dateString);
  return new Intl.DateTimeFormat(i18n.language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatCurrencyIntl(amount, currency = 'USD') {
  if (amount == null) return '';
  try {
    return new Intl.NumberFormat(i18n.language, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  } catch {
    // An invalid stored currency code makes Intl throw a RangeError — fall
    // back to a plain formatted number rather than blanking the page.
    return `${currency ? `${currency} ` : ''}${new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount))}`;
  }
}

export function formatNumberIntl(value) {
  return new Intl.NumberFormat(i18n.language).format(Number(value) || 0);
}
