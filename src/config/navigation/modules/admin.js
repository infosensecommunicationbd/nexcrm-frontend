import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'admin',
  label: 'Admin', labelKey: 'modules.admin',
  icon: 'UserCog',
  roles: ROLE_GROUPS.ORG_ADMIN,
  type: 'group',
  order: 7,
  children: [
    { id: 'ai-help', label: 'AI Help', labelKey: 'admin.aiHelp', icon: 'Sparkles', path: ROUTES.AI_HELP, roles: ROLE_GROUPS.ORG_ADMIN },
  ],
};
