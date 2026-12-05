import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

/**
 * Client portal navigation — exported as an array of direct items.
 * These appear as individual links in the primary sidebar (no secondary panel).
 * Only visible to users with the 'client' role.
 */
export default [
  {
    id: 'client-dashboard',
    label: 'Dashboard', labelKey: 'client.dashboard',
    icon: 'LayoutDashboard',
    path: ROUTES.CLIENT_DASHBOARD,
    roles: ROLE_GROUPS.CLIENT,
    type: 'direct',
    order: 0,
  },
  {
    id: 'client-projects',
    label: 'Projects', labelKey: 'client.projects',
    icon: 'FolderKanban',
    path: ROUTES.CLIENT_PROJECTS,
    roles: ROLE_GROUPS.CLIENT,
    type: 'direct',
    order: 1,
  },
  {
    id: 'client-tickets',
    label: 'Support Tickets', labelKey: 'client.tickets',
    icon: 'Ticket',
    path: ROUTES.CLIENT_TICKETS,
    roles: ROLE_GROUPS.CLIENT,
    type: 'direct',
    order: 2,
  },
  {
    id: 'client-documents',
    label: 'Documents', labelKey: 'client.documents',
    icon: 'FileText',
    path: ROUTES.CLIENT_DOCUMENTS,
    roles: ROLE_GROUPS.CLIENT,
    type: 'direct',
    order: 3,
  },
];
