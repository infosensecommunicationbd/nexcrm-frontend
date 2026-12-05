/* Project health — computed server-side (GET /projects{,/{id}} → `health`).
   The API returns { score: int|null, label: 'healthy'|'at_risk'|'critical'|'not_started'|null,
   computed_at, factors } — the frontend only maps the label to a tone.
   i18n phase 2 (enums namespace): display labels resolve through i18next at
   ACCESS time via getters; factor labels/details are API data and stay as-is. */
import i18n from '../i18n';
import enEnums from '../locales/en/enums.json';

const tr = (key, options) => {
  const value = i18n.t(`enums:${key}`, options);
  if (value && value !== `enums:${key}`) return value;
  const fallback = key.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), enEnums);
  return options && typeof fallback === 'string'
    ? fallback.replace(/\{\{(\w+)\}\}/g, (_, name) => options[name] ?? '')
    : fallback;
};

export const PROJECT_HEALTH = {
  healthy: { get label() { return tr('projectHealth.healthy'); }, color: 'green', tone: 'emerald', text: 'text-emerald-700' },
  at_risk: { get label() { return tr('projectHealth.at_risk'); }, color: 'yellow', tone: 'amber', text: 'text-amber-700' },
  critical: { get label() { return tr('projectHealth.critical'); }, color: 'red', tone: 'rose', text: 'text-rose-700' },
  not_started: { get label() { return tr('projectHealth.not_started'); }, color: 'gray', tone: 'slate', text: 'text-slate-600' },
};

export const PROJECT_HEALTH_OPTIONS = Object.entries(PROJECT_HEALTH).map(([value, h]) => ({
  value,
  get label() { return h.label; },
}));

/** Tooltip text for a health object: factors as "Label: detail (−N)" lines. */
export function projectHealthTitle(health) {
  if (!health?.label) return undefined;
  const score = health.score != null ? tr('projectHealthStrings.score', { score: health.score }) : null;
  const factors = Array.isArray(health.factors) ? health.factors : null;
  if (factors == null) return score ?? undefined;
  const lines = factors.map((f) => `${f.label}: ${f.detail}${f.impact != null ? ` (−${Math.abs(Number(f.impact))})` : ''}`);
  const body = lines.length ? lines.join('\n') : tr('projectHealthStrings.noRiskFactors');
  return score ? `${score}\n${body}` : body;
}
