import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'automation',
  label: 'AI & Automation', labelKey: 'modules.automation',
  icon: 'Zap',
  roles: ROLE_GROUPS.ORG_ADMIN,
  type: 'group',
  order: 8, // after Products (7), before Apps (9)
  children: [
    { id: 'automations', label: 'Automations', labelKey: 'automation.automations', icon: 'Zap', path: ROUTES.AUTOMATION, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'automation-templates', label: 'Templates', labelKey: 'automation.templates', icon: 'Layout', path: ROUTES.AUTOMATION_TEMPLATES, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'automation-logs', label: 'Run History', labelKey: 'automation.runHistory', icon: 'History', path: ROUTES.AUTOMATION_LOGS, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'knowledge-base', label: 'AI Knowledge Base', labelKey: 'automation.knowledgeBase', icon: 'BookOpen', path: ROUTES.KNOWLEDGE_BASE, roles: ROLE_GROUPS.ORG_ADMIN },
  ],
};
