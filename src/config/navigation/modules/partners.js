import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

/**
 * "Partner Program" — the reseller dashboard. Visible to every internal
 * role: non-partners see the application form there, approved partners see
 * their referral link, referred organizations and estimated commission.
 * Rendered as a top-level direct link, like App Vault.
 */
export default {
  id: 'partner-program',
  label: 'Partner Program', labelKey: 'modules.partnerProgram',
  icon: 'UserPlus',
  path: ROUTES.PARTNER_DASHBOARD,
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'direct',
  order: 10.5, // after Support Tickets (10), before Help Center (98)
};
