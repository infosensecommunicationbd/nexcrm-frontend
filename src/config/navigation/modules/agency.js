import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

/**
 * "Agency" — multi-account rollup + client workspace links. A top-level
 * direct link like the Partner Program; the page itself serves both sides
 * (agency parents with the Enterprise module, and clients who received an
 * invitation or are managed by an agency).
 */
export default {
  id: 'agency',
  label: 'Agency', labelKey: 'modules.agency',
  icon: 'Briefcase',
  path: ROUTES.AGENCY,
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'direct',
  order: 10.6, // right after Partner Program (10.5)
};
