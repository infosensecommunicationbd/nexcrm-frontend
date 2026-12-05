import { useTranslation } from 'react-i18next';
import { LABELS } from '../../constants/labels';
import { ROUTES } from '../../constants/routes';

/**
 * Shared Quick Add config + menu. Single source of truth for the create
 * shortcuts shown in the top header and on the calendar (click a day).
 */

export const CRM_ROLES = ['organization', 'sales', 'employee'];
export const INTERNAL_ROLES = ['organization', 'sales', 'support-agent', 'employee'];
export const SUPPORT_ROLES = ['organization', 'support-agent', 'employee'];
export const ADMIN_ROLES = ['organization'];

// Groups appear in this order; sections without visible items are dropped.
// Items with `direct: true` skip the `?action=create` query (routes that
// already point at a dedicated create page).
export const QUICK_ADD_GROUPS = [
  {
    section: 'CRM', sectionKey: 'header.quickAddMenu.sections.crm',
    items: [
      { label: LABELS.CONTACT, labelKey: 'header.quickAddMenu.contact', path: ROUTES.CONTACTS, roles: CRM_ROLES },
      { label: LABELS.COMPANY, labelKey: 'header.quickAddMenu.company', path: ROUTES.COMPANIES, roles: CRM_ROLES },
      { label: LABELS.LEAD, labelKey: 'header.quickAddMenu.lead', path: ROUTES.LEADS, roles: CRM_ROLES },
      { label: LABELS.DEAL, labelKey: 'header.quickAddMenu.deal', path: ROUTES.DEALS, roles: CRM_ROLES },
      { label: 'Client', labelKey: 'header.quickAddMenu.client', path: ROUTES.CLIENTS, roles: CRM_ROLES },
    ],
  },
  {
    section: 'Work', sectionKey: 'header.quickAddMenu.sections.work',
    items: [
      { label: 'Project', labelKey: 'header.quickAddMenu.project', path: ROUTES.PROJECTS, roles: CRM_ROLES },
      { label: LABELS.TASK, labelKey: 'header.quickAddMenu.task', path: ROUTES.TASKS, roles: INTERNAL_ROLES },
      // `action`-only item (no path): consumers open the FollowUpFormModal instead of navigating.
      { label: 'Follow-up', labelKey: 'header.quickAddMenu.followUp', action: 'follow-up', roles: INTERNAL_ROLES },
      { label: LABELS.TICKET, labelKey: 'header.quickAddMenu.ticket', path: ROUTES.TICKETS, roles: SUPPORT_ROLES },
    ],
  },
  {
    section: 'Calendar', sectionKey: 'header.quickAddMenu.sections.calendar',
    items: [
      { label: 'Meeting', labelKey: 'header.quickAddMenu.meeting', path: ROUTES.MEETINGS, roles: INTERNAL_ROLES },
      { label: 'Event', labelKey: 'header.quickAddMenu.event', path: ROUTES.EVENTS, roles: INTERNAL_ROLES },
      { label: 'Announcement', labelKey: 'header.quickAddMenu.announcement', path: ROUTES.ANNOUNCEMENTS, roles: INTERNAL_ROLES },
    ],
  },
  {
    section: 'Setup', sectionKey: 'header.quickAddMenu.sections.setup',
    items: [
      // direct:true with the trigger baked in (these settings tabs already carry a
      // ?tab= query, so a plain item would yield a malformed ?tab=…?action=create).
      // The tab reads ?action=create to open its add drawer, then strips the flag.
      { label: 'Department', labelKey: 'header.quickAddMenu.department', path: `${ROUTES.SETTINGS}?tab=departments&action=create`, roles: ADMIN_ROLES, direct: true },
      { label: 'Designation', labelKey: 'header.quickAddMenu.designation', path: `${ROUTES.SETTINGS}?tab=designations&action=create`, roles: ADMIN_ROLES, direct: true },
      { label: 'Automation', labelKey: 'header.quickAddMenu.automation', path: ROUTES.AUTOMATION_NEW, roles: ADMIN_ROLES, direct: true },
      // App Vault — direct:true with the trigger baked in (the page reads
      // ?action=create to open the form on the subscription tab).
      { label: 'App Vault', labelKey: 'header.quickAddMenu.appVault', path: `${ROUTES.OUR_APPS}?action=create&type=subscription`, roles: ADMIN_ROLES, direct: true },
    ],
  },
  {
    section: 'HR', sectionKey: 'header.quickAddMenu.sections.hr',
    items: [
      { label: 'Employee', labelKey: 'header.quickAddMenu.employee', path: ROUTES.HR_EMPLOYEE_ADD, roles: ADMIN_ROLES, direct: true },
      { label: 'Leave Request', labelKey: 'header.quickAddMenu.leaveRequest', path: ROUTES.HR_LEAVES, roles: ADMIN_ROLES },
      // Every staff member's own leave (My Leave reads ?action=create to open the form).
      { label: 'Apply Leave', labelKey: 'header.quickAddMenu.applyLeave', path: ROUTES.HR_MY_LEAVES, roles: INTERNAL_ROLES },
      { label: 'Holiday', labelKey: 'header.quickAddMenu.holiday', path: ROUTES.HR_HOLIDAYS, roles: ADMIN_ROLES },
      { label: 'Goal', labelKey: 'header.quickAddMenu.goal', path: ROUTES.HR_GOALS, roles: ADMIN_ROLES },
    ],
  },
  {
    section: 'Finance', sectionKey: 'header.quickAddMenu.sections.finance',
    items: [
      // Quotation — direct:true because it has a dedicated create page (the
      // quotes list itself doesn't read ?action=create).
      { label: 'Quotation', labelKey: 'header.quickAddMenu.quotation', path: ROUTES.QUOTE_NEW, roles: CRM_ROLES, direct: true },
      { label: 'Invoice', labelKey: 'header.quickAddMenu.invoice', path: ROUTES.FINANCE_INVOICES, roles: CRM_ROLES },
      { label: 'Vendor Cost', labelKey: 'header.quickAddMenu.vendorCost', path: ROUTES.FINANCE_VENDOR_COSTS, roles: CRM_ROLES },
      { label: 'Client Payment', labelKey: 'header.quickAddMenu.clientPayment', path: ROUTES.FINANCE_CLIENT_PAYMENTS, roles: CRM_ROLES },
    ],
  },
];

export function matchesRole(roles, userRole) {
  return roles.includes('all') || roles.includes(userRole);
}

export function getVisibleQuickAddGroups(userRole) {
  return QUICK_ADD_GROUPS
    .map((group) => ({ ...group, items: group.items.filter((item) => matchesRole(item.roles, userRole)) }))
    .filter((group) => group.items.length > 0);
}

function MiniPlusIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v14m-7-7h14" />
    </svg>
  );
}

/**
 * Presentational grid of create shortcuts. `onSelect(item)` receives the chosen
 * item ({ label, path, roles, direct? }); callers handle navigation.
 */
export default function QuickAddMenu({ userRole, onSelect }) {
  const { t } = useTranslation('nav');
  const groups = getVisibleQuickAddGroups(userRole);
  return (
    <div className="columns-1 sm:columns-2 lg:columns-3 gap-2 [column-fill:balance]">
      {groups.map((group) => (
        <div
          key={group.section}
          className="mb-2 break-inside-avoid rounded-xl border border-slate-100 bg-slate-50/40 px-2 py-2"
        >
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {group.sectionKey ? t(group.sectionKey, { defaultValue: group.section }) : group.section}
          </p>
          {group.items.map((item) => (
            <button
              key={`${group.section}-${item.label}-${item.path}`}
              type="button"
              onClick={() => onSelect?.(item)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white text-slate-400 ring-1 ring-slate-200">
                <MiniPlusIcon />
              </span>
              <span className="truncate">{item.labelKey ? t(item.labelKey, { defaultValue: item.label }) : item.label}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
