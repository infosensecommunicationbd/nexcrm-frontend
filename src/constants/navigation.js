/**
 * Navigation constants — thin re-export from the centralized config.
 *
 * The single source of truth lives in:
 *   src/config/navigation/
 *
 * This file exists for backwards compatibility.
 * New code should import directly from the config.
 */
export { NAVIGATION, getAllLeafItems, getVisibleNavigation, isPathInGroup } from '../config/navigation';
export { ROLE_GROUPS, hasAccess } from '../config/navigation/roleGroups';
