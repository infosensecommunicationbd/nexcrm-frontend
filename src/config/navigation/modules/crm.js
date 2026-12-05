import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'crm',
  label: 'CRM', labelKey: 'modules.crm',
  icon: 'CRM',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 1,
  children: [
    { id: 'crm-overview', label: 'Overview', labelKey: 'crm.overview', icon: 'LayoutDashboard', path: ROUTES.CRM_OVERVIEW, roles: ROLE_GROUPS.CRM },
    { id: 'contacts', label: 'Contacts', labelKey: 'crm.contacts', icon: 'Users', path: ROUTES.CONTACTS, roles: ROLE_GROUPS.CRM },
    { id: 'companies', label: 'Companies', labelKey: 'crm.companies', icon: 'Building', path: ROUTES.COMPANIES, roles: ROLE_GROUPS.CRM },
    { id: 'leads', label: 'Leads', labelKey: 'crm.leads', icon: 'Target', path: ROUTES.LEADS, roles: ROLE_GROUPS.CRM },
    { id: 'deals', label: 'Deals', labelKey: 'crm.deals', icon: 'DollarSign', path: ROUTES.DEALS, roles: ROLE_GROUPS.CRM },
    { id: 'clients', label: 'Clients', labelKey: 'crm.clients', icon: 'UserCheck', path: ROUTES.CLIENTS, roles: ROLE_GROUPS.CRM },
  ],
};
