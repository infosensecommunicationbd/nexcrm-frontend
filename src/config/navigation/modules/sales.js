import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'sales',
  label: 'Sales', labelKey: 'modules.sales',
  icon: 'DollarSign',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 5, // after HR (4), before Marketing (6)
  children: [
    { id: 'sales-dashboard', label: 'Sales Dashboard', labelKey: 'sales.dashboard', icon: 'LayoutDashboard', path: ROUTES.SALES_DASHBOARD, roles: ROLE_GROUPS.CRM },
    { id: 'sales-tasks', label: 'Sales Tasks', labelKey: 'sales.tasks', icon: 'CheckSquare', path: ROUTES.SALES_TASKS, roles: ROLE_GROUPS.CRM },
    { id: 'meetings', label: 'Meetings', labelKey: 'sales.meetings', icon: 'Video', path: ROUTES.MEETINGS, roles: ROLE_GROUPS.CRM },
    { id: 'scheduling-pages', label: 'Scheduling Pages', labelKey: 'sales.schedulingPages', icon: 'Clock', path: ROUTES.SCHEDULING_PAGES, roles: ROLE_GROUPS.CRM },
    { id: 'sequences', label: 'Sequences', labelKey: 'sales.sequences', icon: 'Mail', path: ROUTES.SALES_SEQUENCES, roles: ROLE_GROUPS.CRM },
    { id: 'email-templates', label: 'Email Templates', labelKey: 'sales.emailTemplates', icon: 'FileText', path: ROUTES.SALES_EMAIL_TEMPLATES, roles: ROLE_GROUPS.CRM },
    { id: 'sales-documents', label: 'Documents', labelKey: 'sales.documents', icon: 'FileText', path: ROUTES.SALES_DOCUMENTS, roles: ROLE_GROUPS.CRM },
    { id: 'sales-reporting', label: 'Reporting', labelKey: 'sales.reporting', icon: 'BarChart2', path: ROUTES.SALES_REPORTING, roles: ROLE_GROUPS.CRM },
  ],
};
