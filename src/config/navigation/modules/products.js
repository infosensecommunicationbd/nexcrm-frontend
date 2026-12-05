import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'products',
  label: 'Products', labelKey: 'modules.products',
  icon: 'ShoppingCart',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 7, // after Marketing (6), before Automation (8)
  children: [
    { id: 'products-catalog', label: 'Products', labelKey: 'products.catalog', icon: 'Package', path: ROUTES.PRODUCTS, roles: ROLE_GROUPS.CRM },
    { id: 'products-inventory', label: 'Inventory', labelKey: 'products.inventory', icon: 'List', path: ROUTES.INVENTORY, roles: ROLE_GROUPS.CRM },
    { id: 'products-quotations', label: 'Quotations', labelKey: 'products.quotations', icon: 'FileText', path: ROUTES.PRODUCT_QUOTATIONS, roles: ROLE_GROUPS.CRM },
    { id: 'products-coupons', label: 'Coupons', labelKey: 'products.coupons', icon: 'Ticket', path: ROUTES.PRODUCT_COUPONS, roles: ROLE_GROUPS.CRM },
    { id: 'products-subscriptions', label: 'Subscriptions', labelKey: 'products.subscriptions', icon: 'CreditCard', path: ROUTES.PRODUCT_SUBSCRIPTIONS, roles: ROLE_GROUPS.CRM },
  ],
};
