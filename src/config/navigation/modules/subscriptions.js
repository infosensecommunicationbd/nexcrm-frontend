import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

/**
 * "Our Apps" — company subscriptions + their shared credentials (Team Vault).
 * Visible to every internal role; the list is ACL-filtered server-side
 * (employees see only shared items). Create/edit/share controls are gated to
 * org-admins inside the page. Rendered as a top-level direct link
 * (Sidebar only renders entries of type 'direct' or 'group').
 */
export default {
  id: 'our-apps',
  label: 'App Vault', labelKey: 'modules.appVault',
  icon: 'Package',
  path: ROUTES.OUR_APPS,
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'direct',
  order: 9, // Apps — after Automation (8), before Support Tickets (10)
};
