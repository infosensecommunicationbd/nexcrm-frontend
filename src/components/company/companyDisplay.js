import i18n from '../../i18n';
import { formatPhoneDisplay } from '../../utils/phoneFormat';

export function getInitials(name) {
  if (!name) return '?';
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function normalizeWebsiteUrl(value) {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function getDomain(value) {
  if (!value) return '';
  try {
    const url = new URL(normalizeWebsiteUrl(value));
    return url.hostname.replace(/^www\./i, '');
  } catch {
    return String(value)
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split('/')[0];
  }
}

export function getFaviconUrl(website, size = 32) {
  const domain = getDomain(website);
  if (!domain) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`;
}

/**
 * International display form of a company/contact phone ("+65 6550 0000",
 * "+1 555-000-0000"). Pass the record's country so a number stored without a
 * "+" prefix resolves to the right calling code instead of defaulting to +1.
 */
export function formatPhoneNumber(value, country) {
  return formatPhoneDisplay(value, { country });
}

export function relativeTime(value) {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 45) return i18n.t('records:company.justNow');
  if (seconds < 3600) return i18n.t('records:company.minutesAgo', { count: Math.floor(seconds / 60) });
  if (seconds < 86400) return i18n.t('records:company.hoursAgo', { count: Math.floor(seconds / 3600) });
  if (seconds < 604800) return i18n.t('records:company.daysAgo', { count: Math.floor(seconds / 86400) });
  return date.toLocaleDateString(i18n.language === 'zh' ? 'zh-CN' : (i18n.language || 'en-US'), { month: 'short', day: 'numeric', year: 'numeric' });
}

export function lastActivityTone(value) {
  if (!value) return 'text-slate-500';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'text-slate-500';
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days < 7) return 'text-emerald-600';
  if (days <= 30) return 'text-orange-600';
  return 'text-red-600';
}
