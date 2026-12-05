import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'billing',
  label: 'Billing', labelKey: 'modules.billing',
  icon: 'Receipt',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 3.5, // after Finance (3), before HR (4)
  children: [
    { id: 'billing-overview', label: 'Overview', labelKey: 'billing.overview', icon: 'BarChart2', path: ROUTES.BILLING, roles: ROLE_GROUPS.CRM },
    { id: 'billing-invoices', label: 'Invoices', labelKey: 'billing.invoices', icon: 'File', path: ROUTES.BILLING_INVOICES, roles: ROLE_GROUPS.CRM },
    { id: 'billing-quotes', label: 'Quotations', labelKey: 'billing.quotes', icon: 'FileText', path: ROUTES.PRODUCT_QUOTATIONS, roles: ROLE_GROUPS.CRM },
  ],
};
