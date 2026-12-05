import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

/**
 * Tickets — pinned to the bottom of the sidebar, directly under "Our Apps".
 * Standalone top-level link (previously nested under a "Support" group, which
 * has been retired: Tickets moved here and Knowledge Base moved into Automation).
 */
export default {
  id: 'tickets',
  label: 'Support Tickets', labelKey: 'modules.support',
  icon: 'Ticket',
  path: ROUTES.TICKETS,
  roles: ROLE_GROUPS.SUPPORT,
  type: 'direct',
  order: 10, // Support Tickets — last internal item, before Help Center (98)
};
