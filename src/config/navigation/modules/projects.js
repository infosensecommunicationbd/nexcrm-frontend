import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'projects',
  label: 'Project', labelKey: 'modules.projects',
  icon: 'FolderKanban',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 2, // CRM (1) → Project → Finance → HR → Sales → Marketing → Products
  children: [
    { id: 'projects', label: 'All Projects', labelKey: 'projects.all', icon: 'FolderKanban', path: ROUTES.PROJECTS, roles: ROLE_GROUPS.CRM },
    { id: 'tasks', label: 'Tasks', labelKey: 'projects.tasks', icon: 'CheckSquare', path: ROUTES.TASKS, roles: ROLE_GROUPS.ALL_INTERNAL },
    { id: 'project-milestones', label: 'Milestones', labelKey: 'projects.milestones', icon: 'Flag', path: ROUTES.PROJECT_MILESTONES, roles: ROLE_GROUPS.CRM },
    { id: 'project-activities', label: 'Activities', labelKey: 'projects.activities', icon: 'Activity', path: ROUTES.PROJECT_ACTIVITIES, roles: ROLE_GROUPS.CRM },
    { id: 'project-notes', label: 'Notes', labelKey: 'projects.notes', icon: 'FileText', path: ROUTES.PROJECT_NOTES, roles: ROLE_GROUPS.CRM },
    { id: 'project-updates', label: 'Updates', labelKey: 'projects.updates', icon: 'MessageCircle', path: ROUTES.PROJECT_UPDATES, roles: ROLE_GROUPS.CRM },
    { id: 'project-timelogs', label: 'Time Logs', labelKey: 'projects.timeLogs', icon: 'Clock', path: ROUTES.PROJECT_TIMELOGS, roles: ROLE_GROUPS.CRM },
  ],
};
