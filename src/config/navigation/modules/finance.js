import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'finance',
  label: 'Finance', labelKey: 'modules.finance',
  icon: 'CreditCard',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 3, // after Project (2), before HR (4)
  children: [
    { id: 'finance-overview', label: 'Overview', labelKey: 'finance.overview', icon: 'BarChart2', path: ROUTES.FINANCE_OVERVIEW, roles: ROLE_GROUPS.CRM },
    { id: 'finance-client-pos', label: 'Client POs', labelKey: 'finance.clientPos', icon: 'FileText', path: ROUTES.FINANCE_CLIENT_POS, roles: ROLE_GROUPS.CRM },
    { id: 'finance-vendor-costs', label: 'Vendor Costs', labelKey: 'finance.vendorCosts', icon: 'ShoppingCart', path: ROUTES.FINANCE_VENDOR_COSTS, roles: ROLE_GROUPS.CRM },
    { id: 'finance-vendor-payments', label: 'Vendor Payments', labelKey: 'finance.vendorPayments', icon: 'ArrowUpRight', path: ROUTES.FINANCE_VENDOR_PAYMENTS, roles: ROLE_GROUPS.CRM },
    { id: 'finance-invoices', label: 'Invoices', labelKey: 'finance.invoices', icon: 'File', path: ROUTES.FINANCE_INVOICES, roles: ROLE_GROUPS.CRM },
    { id: 'finance-client-payments', label: 'Client Payments', labelKey: 'finance.clientPayments', icon: 'ArrowDownLeft', path: ROUTES.FINANCE_CLIENT_PAYMENTS, roles: ROLE_GROUPS.CRM },
    { id: 'finance-summary', label: 'Financial Report', labelKey: 'finance.financialReport', icon: 'PieChart', path: ROUTES.FINANCE_SUMMARY, roles: ROLE_GROUPS.CRM },
  ],
};
