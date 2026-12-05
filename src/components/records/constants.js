import i18n from '../../i18n';
import { LABELS } from '../../constants/labels';
import { ROUTES } from '../../constants/routes';
import { ROLES } from '../../constants/roles';

export const RECORD_OBJECT_OPTIONS = [
  {
    key: 'contacts',
    label: LABELS.CONTACTS,
    labelKey: 'objects.contacts',
    path: ROUTES.CONTACTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'companies',
    label: LABELS.COMPANIES,
    labelKey: 'objects.companies',
    path: ROUTES.COMPANIES,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'leads',
    label: LABELS.LEADS,
    labelKey: 'objects.leads',
    path: ROUTES.LEADS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'deals',
    label: LABELS.DEALS,
    labelKey: 'objects.deals',
    path: ROUTES.DEALS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'clients',
    label: 'Clients',
    labelKey: 'objects.clients',
    path: ROUTES.CLIENTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'products',
    label: 'Products',
    labelKey: 'objects.products',
    path: ROUTES.PRODUCTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'inventory',
    label: 'Inventory',
    labelKey: 'objects.inventory',
    path: ROUTES.INVENTORY,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'quotations',
    label: 'Quotations',
    labelKey: 'objects.quotations',
    path: ROUTES.PRODUCT_QUOTATIONS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'subscriptions',
    label: 'Subscriptions',
    labelKey: 'objects.subscriptions',
    path: ROUTES.PRODUCT_SUBSCRIPTIONS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'projects',
    label: LABELS.PROJECTS,
    labelKey: 'objects.projects',
    path: ROUTES.PROJECTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.EMPLOYEE],
  },
  {
    key: 'tasks',
    label: LABELS.TASKS,
    labelKey: 'objects.tasks',
    path: ROUTES.TASKS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
  {
    key: 'tickets',
    label: LABELS.TICKETS,
    labelKey: 'objects.tickets',
    path: ROUTES.TICKETS,
    roles: [ROLES.ORGANIZATION, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
  {
    key: 'employees',
    label: 'Employees',
    labelKey: 'objects.employees',
    path: ROUTES.USERS,
    roles: [ROLES.ORGANIZATION],
  },
  {
    key: 'automations',
    label: LABELS.AUTOMATIONS,
    labelKey: 'objects.automations',
    path: ROUTES.AUTOMATION,
    roles: [ROLES.ORGANIZATION],
  },
  {
    key: 'meetings',
    label: 'Meetings',
    labelKey: 'objects.meetings',
    path: ROUTES.MEETINGS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
  {
    key: 'announcements',
    label: 'Announcements',
    labelKey: 'objects.announcements',
    path: ROUTES.ANNOUNCEMENTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
  {
    key: 'events',
    label: 'Events',
    labelKey: 'objects.events',
    path: ROUTES.EVENTS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
  {
    key: 'our-apps',
    label: 'App Vault',
    labelKey: 'objects.appVault',
    path: ROUTES.OUR_APPS,
    roles: [ROLES.ORGANIZATION, ROLES.SALES, ROLES.SUPPORT_AGENT, ROLES.EMPLOYEE],
  },
];

export const VIEW_TYPE_OPTIONS = [
  { id: 'table', label: LABELS.TABLE_VIEW, labelKey: 'common:table.tableView', icon: 'table' },
  { id: 'board', label: LABELS.BOARD_VIEW, labelKey: 'common:table.boardView', icon: 'board' },
  // Hierarchical Project → Task → Subtask list. Only offered where the page
  // passes a `treeConfig` to RecordsView (currently the Projects page).
  { id: 'tree', label: 'List', labelKey: 'viewTypes.list', icon: 'tree' },
  { id: 'list', label: LABELS.LIST_VIEW, labelKey: 'viewTypes.cardView', icon: 'list' },
  { id: 'report', label: LABELS.REPORT_VIEW, labelKey: 'common:table.reportView', icon: 'report' },
  { id: 'calendar', label: LABELS.CALENDAR_VIEW, labelKey: 'common:table.calendarView', icon: 'calendar' },
];

export function getDefaultViewName(moduleLabel) {
  const trimmed = String(moduleLabel || '').trim();
  if (!trimmed) return i18n.t('records:objects.allRecords');
  const lowered = trimmed.toLowerCase().replace(/\bhr\b/g, 'HR');
  return i18n.t('records:objects.allModule', { name: lowered });
}
