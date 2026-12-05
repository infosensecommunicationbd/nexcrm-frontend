/**
 * Single source of truth for every record type that supports custom fields.
 * Mirrors the backend CustomFieldEntities registry (20 entity types) and the
 * module grouping used by the global Quick Add menu.
 *
 * Drives the Settings → Custom Fields rail and any `?entity=<key>` deep-links.
 *
 * `gate` controls who sees a record type in the rail:
 *   - undefined        → any admin (the Custom Fields settings item is already admin-only)
 *   - 'superAdminOnly' → only the platform super-admin
 */
export const ENTITY_MODULES = [
  {
    group: 'CRM', groupKey: 'entities.groups.crm',
    entities: [
      { key: 'contact', label: 'Contacts', labelKey: 'entities.contact' },
      { key: 'company', label: 'Companies', labelKey: 'entities.company' },
      { key: 'lead', label: 'Leads', labelKey: 'entities.lead' },
      { key: 'deal', label: 'Deals', labelKey: 'entities.deal' },
      { key: 'client', label: 'Clients', labelKey: 'entities.client' },
    ],
  },
  {
    group: 'Work', groupKey: 'entities.groups.work',
    entities: [
      { key: 'project', label: 'Projects', labelKey: 'entities.project' },
      { key: 'task', label: 'Tasks', labelKey: 'entities.task' },
      { key: 'follow_up', label: 'Follow-ups', labelKey: 'entities.follow_up' },
      { key: 'ticket', label: 'Support Tickets', labelKey: 'entities.ticket' },
    ],
  },
  {
    group: 'Calendar', groupKey: 'entities.groups.calendar',
    entities: [
      { key: 'meeting', label: 'Meetings', labelKey: 'entities.meeting' },
      { key: 'event', label: 'Events', labelKey: 'entities.event' },
      { key: 'announcement', label: 'Announcements', labelKey: 'entities.announcement' },
    ],
  },
  {
    group: 'HR', groupKey: 'entities.groups.hr',
    entities: [
      { key: 'hr_employee', label: 'Employees', labelKey: 'entities.hr_employee' },
      { key: 'goal', label: 'Goals', labelKey: 'entities.goal' },
      { key: 'leave_request', label: 'Leave Requests', labelKey: 'entities.leave_request' },
      { key: 'holiday', label: 'Holidays', labelKey: 'entities.holiday' },
    ],
  },
  {
    group: 'Finance', groupKey: 'entities.groups.finance',
    entities: [
      { key: 'invoice', label: 'Invoices', labelKey: 'entities.invoice' },
      { key: 'vendor_cost', label: 'Vendor Costs', labelKey: 'entities.vendor_cost' },
      { key: 'client_payment', label: 'Client Payments', labelKey: 'entities.client_payment' },
    ],
  },
  {
    group: 'System', groupKey: 'entities.groups.system',
    entities: [
      { key: 'plan', label: 'Plans', labelKey: 'entities.plan', gate: 'superAdminOnly' },
    ],
  },
];

/** Flat { key: label } lookup for every entity type. */
export const ENTITY_LABELS = Object.fromEntries(
  ENTITY_MODULES.flatMap((m) => m.entities.map((e) => [e.key, e.label]))
);

/** Every entity-type key, in display order. */
export const ALL_ENTITY_KEYS = ENTITY_MODULES.flatMap((m) => m.entities.map((e) => e.key));

/**
 * The module groups filtered to what the current user may manage.
 * @param {{ isSuperAdmin?: boolean }} opts
 */
export function visibleModules({ isSuperAdmin = false } = {}) {
  return ENTITY_MODULES
    .map((m) => ({
      ...m,
      entities: m.entities.filter((e) => e.gate !== 'superAdminOnly' || isSuperAdmin),
    }))
    .filter((m) => m.entities.length > 0);
}

/**
 * RecordsView / TasksWorkspace `storageKey` → custom-field entity type.
 * Only list keys whose rows really are that record type; a super-admin or
 * marketing list that has no field schema must stay unmapped (→ null) so the
 * table never fetches definitions or grows phantom columns.
 */
export const STORAGE_KEY_ENTITY_MAP = {
  contacts: 'contact',
  companies: 'company',
  leads: 'lead',
  deals: 'deal',
  clients: 'client',
  projects: 'project',
  tasks: 'task',
  tickets: 'ticket',
  meetings: 'meeting',
  events: 'event',
  announcements: 'announcement',
  'follow-ups': 'follow_up',
  'hr-employees': 'hr_employee',
  'hr-goals': 'goal',
  'hr-leaves': 'leave_request',
  'hr-leave-requests': 'leave_request',
  'hr-holidays': 'holiday',
  'finance-invoices': 'invoice',
  'finance-vendor-costs': 'vendor_cost',
  'finance-client-payments': 'client_payment',
  plans: 'plan',
};

/**
 * Resolve the custom-field entity type for a table storage key.
 *
 * Tolerates the `_<viewId>` suffix DataTable appends per saved view
 * (`contacts_default`, `deals_12`), the per-project Tasks key
 * (`tasks-project-<id>`), and an already-resolved entity key (`contact`).
 * Returns null for anything it does not recognise.
 *
 * @param {string} storageKey
 * @returns {string|null}
 */
export function entityForStorageKey(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') return null;

  let key = storageKey;
  // Strip `_<viewId>` suffixes one segment at a time so a base key that itself
  // contains an underscore (e.g. `organization_admin`) is still tried whole first.
  for (;;) {
    if (STORAGE_KEY_ENTITY_MAP[key]) return STORAGE_KEY_ENTITY_MAP[key];
    if (key.startsWith('tasks-project-')) return 'task';
    if (ENTITY_LABELS[key]) return key;
    const idx = key.lastIndexOf('_');
    if (idx <= 0) return null;
    key = key.slice(0, idx);
  }
}
