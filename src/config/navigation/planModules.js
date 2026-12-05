/**
 * Plan entitlements ↔ navigation.
 *
 * Mirrors App\Support\PlanAccess::MODULES on the backend: every sidebar group
 * (or single item) belongs to ONE plan module. A module the organization's
 * plan doesn't include is shown locked in the sidebar and its pages render the
 * upgrade panel (PlanGate) instead — the API refuses those routes with a 402
 * `plan_restricted` anyway. Dashboard, calendar, settings, Manage Users and the
 * client portal are never gated.
 */
import { NAVIGATION, getAllLeafItems } from './index';

export const PLAN_MODULE_LABELS = {
  crm: 'CRM',
  sales: 'Sales Hub',
  projects: 'Projects & Tasks',
  tickets: 'Support Tickets',
  finance: 'Finance',
  billing: 'Billing',
  products: 'Products & Billing',
  marketing: 'Marketing',
  hr: 'HR Portal',
  automation: 'Automation',
  ai: 'AI Assistant',
  vault: 'App Vault',
  documents: 'Documents',
  integrations: 'Integrations & API',
  api: 'API Tokens & Webhooks',
};

/** Sidebar group id → plan module. */
const GROUP_MODULES = {
  crm: 'crm',
  projects: 'projects',
  sales: 'sales',
  marketing: 'marketing',
  products: 'products',
  'our-apps': 'vault',
  automation: 'automation',
  tickets: 'tickets',
  finance: 'finance',
  billing: 'billing',
  hr: 'hr',
};

/** Items that belong to a different module than their group (null = never gated). */
const ITEM_MODULES = {
  'sales-documents': 'documents',
  'knowledge-base': 'ai',
  meetings: null, // calendar — always included
  events: null,
  announcements: null,
  'hr-my-time': null, // the personal attendance clock stays available
};

/** Paths outside the navigation tree that still belong to a module. */
const EXTRA_PATH_MODULES = [['/ai-help', 'ai']];

/** The plan module a nav item (within its group) belongs to, or null when never gated. */
export function planModuleForNav(item, group = null) {
  if (item && Object.prototype.hasOwnProperty.call(ITEM_MODULES, item.id)) return ITEM_MODULES[item.id];
  const groupId = group?.id ?? item?.id;
  return GROUP_MODULES[groupId] ?? null;
}

/**
 * Resolve a pathname to the plan module that owns it by longest nav-leaf prefix
 * (so /contacts/123 → crm, /projects/7 → projects). Null = not gated.
 */
export function planModuleForPath(pathname) {
  let best = null;
  for (const leaf of getAllLeafItems()) {
    if (!leaf.path) continue;
    if (pathname === leaf.path || pathname.startsWith(leaf.path + '/')) {
      if (!best || leaf.path.length > best.path.length) best = leaf;
    }
  }
  if (!best) {
    const extra = EXTRA_PATH_MODULES.find(([prefix]) => pathname === prefix || pathname.startsWith(prefix + '/'));
    return extra ? extra[1] : null;
  }
  const group = best.parentId ? NAVIGATION.find((g) => g.id === best.parentId) : null;
  return planModuleForNav(best, group);
}
