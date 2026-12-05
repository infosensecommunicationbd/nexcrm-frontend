/**
 * Centralized role group definitions — single source of truth.
 *
 * Import from here in navigation configs, AppRoutes, and anywhere
 * else that needs role-based access arrays.  Never duplicate these
 * arrays in other files.
 */
import { ROLES } from '../../constants/roles';

export const ROLE_GROUPS = {
  /** CRM modules: contacts, companies, leads, deals, projects */
  CRM: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],

  /** Support modules: tickets */
  SUPPORT: [ROLES.ORGANIZATION, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],

  /** Org-admin modules: automation, users, HR (super-admin can open too) */
  ORG_ADMIN: [ROLES.ORGANIZATION, ROLES.SUPER_ADMIN],

  /** Every internal role (excludes client and super-admin who has its own panel) */
  ALL_INTERNAL: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],

  /** Client-only */
  CLIENT: [ROLES.CLIENT],
};

/**
 * Check whether a role string is included in a roles array.
 * Handles the legacy 'all' magic string.
 */
export function hasAccess(roleGroups, userRole) {
  if (roleGroups === 'all' || (Array.isArray(roleGroups) && roleGroups.includes('all'))) return true;
  return Array.isArray(roleGroups) && roleGroups.includes(userRole);
}
