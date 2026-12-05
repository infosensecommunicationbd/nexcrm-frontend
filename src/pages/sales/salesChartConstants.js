// Shared sales-chart helpers + icons. Extracted so SalesDashboard (operational)
// and Reporting (analytical) can't drift on the lead-funnel ordering or the icon
// set. The two pages render DIFFERENT charts — what they share is this scaffolding.
import { capitalize } from '../../utils/formatters';
import i18n from '../../i18n';

// Canonical lead funnel order (mirrors the backend lead stages, minus `lost`).
export const LEAD_FUNNEL_ORDER = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won'];

/**
 * Build funnel rows from a `{ stage: count }` map (`leads_by_stage`). Keeps the
 * canonical order, appends any unknown stages (except `lost`), and carries the
 * raw `stage` key on each row so a FunnelChart `onItemClick` can drill through.
 */
export function funnelStages(leadsByStageMap = {}) {
  const map = leadsByStageMap || {};
  const known = LEAD_FUNNEL_ORDER.filter((s) => map[s] != null);
  const extra = Object.keys(map).filter((s) => !LEAD_FUNNEL_ORDER.includes(s) && s !== 'lost');
  return [...known, ...extra].map((s) => ({ label: i18n.t(`sales:funnel.stages.${s}`, { defaultValue: capitalize(s) }), value: map[s], stage: s }));
}

// SVG path icons shared by the sales StatTiles.
export const ICONS = {
  pipeline: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  won: 'M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  percent: 'M9 14l6-6M9.5 9.5h.01M14.5 14.5h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  dollar: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  plus: 'M12 4.5v15m7.5-7.5h-15',
  calendar: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5',
  users: 'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
};
