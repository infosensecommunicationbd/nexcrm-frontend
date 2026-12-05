import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'dashboard',
  label: 'Dashboard', labelKey: 'modules.dashboard',
  icon: 'LayoutDashboard',
  path: ROUTES.DASHBOARD,
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'direct',
  order: 0,
};
