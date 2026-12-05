import i18n from '../../i18n';

// Shared helpers for the server-computed engagement score (contacts + companies).
//
// The API returns `engagement_score` (0-100) on list + show, and on `show` an
// `engagement_breakdown`:
//   { leads, deals, won_deals, emails_90d, meetings_90d, tasks, tickets, [contacts],
//     do_not_contact, points: { <signal>: pts } }
// where `points` holds each signal's real contribution (leads×5, deals×10, won×15,
// emails×3, meetings×6, tasks×2, tickets×2, contacts×2).

// English fallback labels; display code should prefer `labelKey` via i18n
// (see engagementBreakdownRows, which resolves labels at call time).
export const ENGAGEMENT_SIGNAL_LABELS = {
  leads: 'Leads',
  deals: 'Deals',
  won_deals: 'Won Deals',
  emails_90d: 'Emails (90d)',
  meetings_90d: 'Meetings (90d)',
  tasks: 'Tasks',
  tickets: 'Tickets',
  contacts: 'Contacts',
};

const ENGAGEMENT_SIGNAL_LABEL_KEYS = {
  leads: 'engagement.signals.leads',
  deals: 'engagement.signals.deals',
  won_deals: 'engagement.signals.wonDeals',
  emails_90d: 'engagement.signals.emails90d',
  meetings_90d: 'engagement.signals.meetings90d',
  tasks: 'engagement.signals.tasks',
  tickets: 'engagement.signals.tickets',
  contacts: 'engagement.signals.contacts',
};

const humanizeKey = (key) => String(key).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Normalize a server breakdown into display rows `[{ key, label, pts }]`.
 * Returns `null` (not `[]`) when the server sent no breakdown so callers can
 * fall back to a client-side reconstruction.
 */
export function engagementBreakdownRows(breakdown) {
  const points = breakdown?.points;
  if (!points || typeof points !== 'object') return null;
  return Object.entries(points)
    .map(([key, pts]) => ({ key, label: ENGAGEMENT_SIGNAL_LABEL_KEYS[key] ? i18n.t(`records:${ENGAGEMENT_SIGNAL_LABEL_KEYS[key]}`) : (ENGAGEMENT_SIGNAL_LABELS[key] || humanizeKey(key)), pts: Math.round(Number(pts) || 0) }))
    .filter((r) => r.pts > 0);
}

/** Coerce a server score to a finite 0-100 integer, or `null` when absent/invalid. */
export function normalizeEngagementScore(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
}

/** Colour tone for a score (61+ strong, 31+ moderate, else low) — shared by every gauge/pill. */
export function engagementTone(score) {
  const s = Number(score) || 0;
  if (s >= 61) return { label: i18n.t('records:engagement.strong'), labelKey: 'engagement.strong', text: 'text-emerald-600', stroke: '#059669', pill: 'bg-green-50 text-green-700 border-green-200' };
  if (s >= 31) return { label: i18n.t('records:engagement.moderate'), labelKey: 'engagement.moderate', text: 'text-orange-600', stroke: '#ea580c', pill: 'bg-orange-50 text-orange-700 border-orange-200' };
  return { label: i18n.t('records:engagement.low'), labelKey: 'engagement.low', text: 'text-rose-600', stroke: '#e11d48', pill: 'bg-slate-100 text-slate-600 border-slate-200' };
}
