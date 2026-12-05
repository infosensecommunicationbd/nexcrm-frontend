/**
 * Navigation Configuration — Single Source of Truth
 *
 * This file composes module-level navigation configs into
 * the complete sidebar structure.  The Sidebar component
 * renders entirely from these exports.
 *
 * To add a new module or page see NAVIGATION_GUIDE.md.
 */
import { hasAccess } from './roleGroups';

import dashboard from './modules/dashboard';
import myCalendar from './modules/my-calendar';
import crm from './modules/crm';
import projects from './modules/projects';
import sales from './modules/sales';
import marketing from './modules/marketing';
import products from './modules/products';
import tickets from './modules/tickets';
import subscriptions from './modules/subscriptions';
import partners from './modules/partners';
import agency from './modules/agency';
import automation from './modules/automation';
import finance from './modules/finance';
import billing from './modules/billing';
import hr from './modules/hr';
import clientItems from './modules/client';
import settings from './modules/settings';

/* ------------------------------------------------------------------ */
/*  Full navigation tree (ordered)                                     */
/* ------------------------------------------------------------------ */

export const NAVIGATION = [
  dashboard,
  myCalendar,
  crm,
  projects,
  sales,
  marketing,
  products,
  subscriptions,
  partners,
  agency,
  automation,
  tickets,
  finance,
  billing,
  hr,
  ...clientItems,   // client portal: spread as individual direct items
  settings,
].sort((a, b) => a.order - b.order);

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * Return a flat array of every leaf nav item (items with a path).
 * Useful for route validation, search, bookmarks, etc.
 */
export function getAllLeafItems() {
  const items = [];
  for (const entry of NAVIGATION) {
    if (entry.children) {
      for (const child of entry.children) {
        items.push({ ...child, parentId: entry.id, parentLabel: entry.label, parentLabelKey: entry.labelKey });
      }
    } else if (entry.path) {
      items.push(entry);
    }
  }
  return items;
}

/**
 * Filter the navigation tree for a given user role.
 * Returns only groups/items the role has access to,
 * with empty groups removed.
 */
export function getVisibleNavigation(userRole) {
  return NAVIGATION
    .filter((entry) => hasAccess(entry.roles, userRole))
    .map((entry) => {
      if (!entry.children) return entry;
      const visibleChildren = entry.children.filter((child) =>
        hasAccess(child.roles, userRole)
      );
      if (visibleChildren.length === 0) return null;
      return { ...entry, children: visibleChildren };
    })
    .filter(Boolean);
}

/**
 * Check whether a pathname belongs to a navigation group.
 * Returns true if the path matches any child path (exact or prefix).
 */
export function isPathInGroup(group, pathname) {
  if (!group.children) return pathname === group.path || pathname.startsWith(group.path + '/');
  return group.children.some(
    (child) => pathname === child.path || pathname.startsWith(child.path + '/')
  );
}

/* ------------------------------------------------------------------ */
/*  Permission mapping (nav id ↔ Role & Permission catalog key)        */
/* ------------------------------------------------------------------ */

// A couple of nav ids differ from their permission-catalog key.
const NAV_ID_TO_PERMISSION = {
  'our-apps': 'apps',
  tickets: 'support-tickets',
  // My Time moved under HR but keeps its original permission-catalog key.
  'hr-my-time': 'my-time',
  // My Goals is personal (like my-time); leave unmapped to the admin hr-goals key
  // so employees without Goals admin permission still see the nav item.
};

/** The permission-catalog page key for a nav item id. */
export function permissionKeyForNavId(id) {
  return NAV_ID_TO_PERMISSION[id] || id;
}

/**
 * Resolve a pathname to its permission-catalog page key by longest-prefix match
 * against the nav leaves (so detail routes like /contacts/123 map to "contacts").
 * Returns null when no nav leaf owns the path (e.g. Settings, profile) — callers
 * treat null as "no permission constraint".
 */
export function permissionKeyForPath(pathname) {
  let best = null;
  for (const leaf of getAllLeafItems()) {
    if (!leaf.path) continue;
    if (pathname === leaf.path || pathname.startsWith(leaf.path + '/')) {
      if (!best || leaf.path.length > best.path.length) best = leaf;
    }
  }
  return best ? permissionKeyForNavId(best.id) : null;
}
