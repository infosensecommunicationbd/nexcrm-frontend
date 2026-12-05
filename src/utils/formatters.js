// Bare "YYYY-MM-DD" strings (how the API returns date-only columns) must be
// parsed as LOCAL dates. `new Date('2026-03-01')` is UTC midnight, which
// toLocaleDateString renders as "Feb 28" for every user west of UTC.
import i18n from '../i18n';

// Active UI locale as a BCP-47 tag for Intl/toLocale* calls.
export function activeLocale() {
  const lng = String(i18n.language || 'en').toLowerCase().split('-')[0];
  return lng === 'zh' ? 'zh-CN' : lng;
}

function parseDate(dateString) {
  const m = typeof dateString === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(dateString);
}

export function formatDate(dateString) {
  if (!dateString) return '';
  const date = parseDate(dateString);
  return date.toLocaleDateString(activeLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString(activeLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(amount, currency = 'USD') {
  if (amount == null) return '';
  try {
    return new Intl.NumberFormat(activeLocale(), {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  } catch {
    // An invalid stored currency code makes Intl throw a RangeError — never let
    // that blank a whole page; fall back to a plain formatted number.
    return `${currency ? `${currency} ` : ''}${Number(amount).toLocaleString(activeLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Today's date as a LOCAL "YYYY-MM-DD" string for <input type="date"> defaults.
// Avoids `new Date().toISOString().slice(0,10)`, which returns the UTC date and
// shows "yesterday" for users in timezones behind UTC.
export function todayInput() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Turn a raw enum/slug ("in_progress", "not_started", "heigh") into a friendly
// Title Case label ("In Progress", "Not Started", "Heigh"). Use as a fallback
// when no curated label map covers the value, so raw snake_case never leaks.
export function humanize(value) {
  if (value == null || value === '') return '';
  return String(value)
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function formatDistanceToNow(dateString) {
  if (!dateString) return '';
  const then = new Date(dateString).getTime();
  if (Number.isNaN(then)) return '';
  const diffSec = Math.round((Date.now() - then) / 1000);
  const t = (key, count) => i18n.t(`common:time.${key}`, { count });

  if (diffSec < 5) return i18n.t('common:time.justNow');
  if (diffSec < 60) return t('secondsAgo', diffSec);

  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return t('minutesAgo', diffMin);

  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return t('hoursAgo', diffHr);

  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return t('daysAgo', diffDay);

  const diffWk = Math.round(diffDay / 7);
  if (diffWk < 5) return t('weeksAgo', diffWk);

  const diffMo = Math.round(diffDay / 30);
  if (diffMo < 12) return t('monthsAgo', diffMo);

  const diffYr = Math.round(diffDay / 365);
  return t('yearsAgo', diffYr);
}
