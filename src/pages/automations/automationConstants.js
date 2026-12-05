// Automation builder constants.
//
// These mirror the backend's single source of truth (App\Support\AutomationCatalog,
// served at GET /api/automation-catalog). Keeping them in sync is what guarantees a
// trigger the user picks here is one the engine actually fires. useAutomationCatalog()
// fetches the live catalog and overrides these at runtime; this file is the fallback.

import {
  LEAD_STAGE_OPTIONS, LEAD_SOURCE_OPTIONS, LEAD_STATUS_OPTIONS,
  DEAL_STAGE_OPTIONS, DEAL_PIPELINE_OPTIONS, DEAL_LIFECYCLE_OPTIONS, DEAL_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS, TASK_PRIORITY_OPTIONS,
  TICKET_STATUS_OPTIONS, TICKET_PRIORITY_OPTIONS, TICKET_VISIBILITY_SCOPE_OPTIONS,
  PROJECT_STATUS_OPTIONS, PROJECT_PRIORITY_OPTIONS,
  COMPANY_INDUSTRY_OPTIONS, COMPANY_TYPE_OPTIONS,
  LIFECYCLE_STAGE_OPTIONS,
  HR_EMPLOYEE_STATUS_OPTIONS,
  QUOTE_STATUS_OPTIONS,
} from '../../constants/crmOptions';
import { INVOICE_STATUS_LABELS } from '../../constants/financeColors';
import i18n from '../../i18n';

// Invoice statuses as select options (financeColors keeps only the label map).
// Values mirror the backend AutomationEngine::STATUS_ALLOW_LISTS['Invoice'] exactly.
export const INVOICE_STATUS_OPTIONS = Object.entries(INVOICE_STATUS_LABELS)
  .map(([value, label]) => ({ value, label }));

// Automation categories / types (cosmetic grouping label on a record)
export const CATEGORIES = [
  { value: 'crm', get label() { return i18n.t('automations:categories.crm'); } },
  { value: 'projects', get label() { return i18n.t('automations:categories.projects'); } },
  { value: 'tasks', get label() { return i18n.t('automations:categories.tasks'); } },
  { value: 'support', get label() { return i18n.t('automations:categories.support'); } },
  { value: 'hr', get label() { return i18n.t('automations:categories.hr'); } },
  { value: 'finance', get label() { return i18n.t('automations:categories.finance'); } },
  { value: 'marketing', get label() { return i18n.t('automations:categories.marketing'); } },
  { value: 'scheduled', get label() { return i18n.t('automations:categories.scheduled'); } },
];

export const CATEGORY_COLORS = {
  crm: 'blue',
  projects: 'navy',
  tasks: 'green',
  support: 'red',
  hr: 'yellow',
  finance: 'emerald',
  marketing: 'purple',
  scheduled: 'gray',
};

// Statuses
export const STATUSES = [
  { value: 'draft', get label() { return i18n.t('automations:statuses.draft'); } },
  { value: 'active', get label() { return i18n.t('automations:statuses.active'); } },
  { value: 'inactive', get label() { return i18n.t('automations:statuses.inactive'); } },
  { value: 'paused', get label() { return i18n.t('automations:statuses.paused'); } },
];

export const STATUS_COLORS = {
  draft: 'gray',
  active: 'green',
  inactive: 'gray',
  paused: 'yellow',
  failed: 'red',
};

// Scopes / modules (match the backend trigger-group modules)
export const SCOPES = [
  { value: 'leads', get label() { return i18n.t('automations:scopes.leads'); } },
  { value: 'deals', get label() { return i18n.t('automations:scopes.deals'); } },
  { value: 'tickets', get label() { return i18n.t('automations:scopes.tickets'); } },
  { value: 'contacts', get label() { return i18n.t('automations:scopes.contacts'); } },
  { value: 'companies', get label() { return i18n.t('automations:scopes.companies'); } },
  { value: 'tasks', get label() { return i18n.t('automations:scopes.tasks'); } },
  { value: 'projects', get label() { return i18n.t('automations:scopes.projects'); } },
  { value: 'hr', get label() { return i18n.t('automations:scopes.hr'); } },
  { value: 'quotes', get label() { return i18n.t('automations:scopes.quotes'); } },
  { value: 'finance', get label() { return i18n.t('automations:scopes.finance'); } },
  { value: 'marketing', get label() { return i18n.t('automations:scopes.marketing'); } },
  { value: 'calendar', get label() { return i18n.t('automations:scopes.calendar'); } },
  { value: 'scheduled', get label() { return i18n.t('automations:scopes.scheduled'); } },
];

// Trigger events grouped by scope. `scheduled: true` marks time-based triggers
// (fired by automations:run-scheduled, not the instant observers).
export const TRIGGER_EVENTS = {
  leads: [
    { value: 'lead_created', get label() { return i18n.t('automations:triggers.leads.lead_created'); } },
    { value: 'lead_updated', get label() { return i18n.t('automations:triggers.leads.lead_updated'); } },
    { value: 'lead_assigned', get label() { return i18n.t('automations:triggers.leads.lead_assigned'); } },
    { value: 'lead_stage_changed', get label() { return i18n.t('automations:triggers.leads.lead_stage_changed'); } },
    { value: 'lead_won', get label() { return i18n.t('automations:triggers.leads.lead_won'); } },
    { value: 'lead_lost', get label() { return i18n.t('automations:triggers.leads.lead_lost'); } },
    { value: 'lead_deleted', get label() { return i18n.t('automations:triggers.leads.lead_deleted'); } },
  ],
  deals: [
    { value: 'deal_created', get label() { return i18n.t('automations:triggers.deals.deal_created'); } },
    { value: 'deal_updated', get label() { return i18n.t('automations:triggers.deals.deal_updated'); } },
    { value: 'deal_assigned', get label() { return i18n.t('automations:triggers.deals.deal_assigned'); } },
    { value: 'deal_stage_changed', get label() { return i18n.t('automations:triggers.deals.deal_stage_changed'); } },
    { value: 'deal_lifecycle_changed', get label() { return i18n.t('automations:triggers.deals.deal_lifecycle_changed'); } },
    { value: 'deal_won', get label() { return i18n.t('automations:triggers.deals.deal_won'); } },
    { value: 'deal_lost', get label() { return i18n.t('automations:triggers.deals.deal_lost'); } },
    { value: 'deal_deleted', get label() { return i18n.t('automations:triggers.deals.deal_deleted'); } },
  ],
  quotes: [
    { value: 'quote_created', get label() { return i18n.t('automations:triggers.quotes.quote_created'); } },
    { value: 'quote_sent', get label() { return i18n.t('automations:triggers.quotes.quote_sent'); } },
    { value: 'quote_viewed', get label() { return i18n.t('automations:triggers.quotes.quote_viewed'); } },
    { value: 'quote_accepted', get label() { return i18n.t('automations:triggers.quotes.quote_accepted'); } },
    { value: 'quote_declined', get label() { return i18n.t('automations:triggers.quotes.quote_declined'); } },
  ],
  finance: [
    { value: 'invoice_created', get label() { return i18n.t('automations:triggers.finance.invoice_created'); } },
    { value: 'invoice_sent', get label() { return i18n.t('automations:triggers.finance.invoice_sent'); } },
    { value: 'invoice_paid', get label() { return i18n.t('automations:triggers.finance.invoice_paid'); } },
    { value: 'payment_received', get label() { return i18n.t('automations:triggers.finance.payment_received'); } },
  ],
  marketing: [
    { value: 'form_submitted', get label() { return i18n.t('automations:triggers.marketing.form_submitted'); } },
  ],
  calendar: [
    { value: 'meeting_created', get label() { return i18n.t('automations:triggers.calendar.meeting_created'); } },
  ],
  tickets: [
    { value: 'ticket_created', get label() { return i18n.t('automations:triggers.tickets.ticket_created'); } },
    { value: 'ticket_updated', get label() { return i18n.t('automations:triggers.tickets.ticket_updated'); } },
    { value: 'ticket_assigned', get label() { return i18n.t('automations:triggers.tickets.ticket_assigned'); } },
    { value: 'ticket_status_changed', get label() { return i18n.t('automations:triggers.tickets.ticket_status_changed'); } },
    { value: 'ticket_priority_urgent', get label() { return i18n.t('automations:triggers.tickets.ticket_priority_urgent'); } },
    { value: 'ticket_closed', get label() { return i18n.t('automations:triggers.tickets.ticket_closed'); } },
  ],
  contacts: [
    { value: 'contact_created', get label() { return i18n.t('automations:triggers.contacts.contact_created'); } },
    { value: 'contact_updated', get label() { return i18n.t('automations:triggers.contacts.contact_updated'); } },
  ],
  companies: [
    { value: 'company_created', get label() { return i18n.t('automations:triggers.companies.company_created'); } },
    { value: 'company_updated', get label() { return i18n.t('automations:triggers.companies.company_updated'); } },
  ],
  tasks: [
    { value: 'task_created', get label() { return i18n.t('automations:triggers.tasks.task_created'); } },
    { value: 'task_assigned', get label() { return i18n.t('automations:triggers.tasks.task_assigned'); } },
    { value: 'task_status_changed', get label() { return i18n.t('automations:triggers.tasks.task_status_changed'); } },
    { value: 'task_completed', get label() { return i18n.t('automations:triggers.tasks.task_completed'); } },
  ],
  projects: [
    { value: 'project_created', get label() { return i18n.t('automations:triggers.projects.project_created'); } },
    { value: 'project_updated', get label() { return i18n.t('automations:triggers.projects.project_updated'); } },
    { value: 'project_status_changed', get label() { return i18n.t('automations:triggers.projects.project_status_changed'); } },
    { value: 'project_member_added', get label() { return i18n.t('automations:triggers.projects.project_member_added'); } },
    { value: 'milestone_completed', get label() { return i18n.t('automations:triggers.projects.milestone_completed'); } },
  ],
  hr: [
    { value: 'employee_created', get label() { return i18n.t('automations:triggers.hr.employee_created'); } },
    { value: 'leave_request_submitted', get label() { return i18n.t('automations:triggers.hr.leave_request_submitted'); } },
    { value: 'leave_status_changed', get label() { return i18n.t('automations:triggers.hr.leave_status_changed'); } },
  ],
  scheduled: [
    { value: 'task_due_tomorrow', get label() { return i18n.t('automations:triggers.scheduled.task_due_tomorrow'); }, scheduled: true },
    { value: 'task_overdue', get label() { return i18n.t('automations:triggers.scheduled.task_overdue'); }, scheduled: true },
    { value: 'project_overdue', get label() { return i18n.t('automations:triggers.scheduled.project_overdue'); }, scheduled: true },
    { value: 'contact_followup_overdue', get label() { return i18n.t('automations:triggers.scheduled.contact_followup_overdue'); }, scheduled: true },
    { value: 'invoice_overdue', get label() { return i18n.t('automations:triggers.scheduled.invoice_overdue'); }, scheduled: true },
    { value: 'employee_birthday', get label() { return i18n.t('automations:triggers.scheduled.employee_birthday'); }, scheduled: true },
    { value: 'employee_anniversary', get label() { return i18n.t('automations:triggers.scheduled.employee_anniversary'); }, scheduled: true },
    { value: 'weekly_digest', get label() { return i18n.t('automations:triggers.scheduled.weekly_digest'); }, scheduled: true },
    { value: 'daily_task_digest', get label() { return i18n.t('automations:triggers.scheduled.daily_task_digest'); }, scheduled: true },
    { value: 'monthly_attendance_report', get label() { return i18n.t('automations:triggers.scheduled.monthly_attendance_report'); }, scheduled: true },
  ],
};

// Action types (every one is wired to a real implementation in the engine)
export const ACTION_TYPES = [
  { value: 'send_email', get label() { return i18n.t('automations:actions.send_email'); }, icon: 'mail' },
  { value: 'send_notification', get label() { return i18n.t('automations:actions.send_notification'); }, icon: 'bell' },
  { value: 'notify_manager', get label() { return i18n.t('automations:actions.notify_manager'); }, icon: 'briefcase' },
  { value: 'notify_team', get label() { return i18n.t('automations:actions.notify_team'); }, icon: 'users' },
  { value: 'notify_client', get label() { return i18n.t('automations:actions.notify_client'); }, icon: 'external-link' },
  { value: 'assign_user', get label() { return i18n.t('automations:actions.assign_user'); }, icon: 'user-plus' },
  { value: 'update_status', get label() { return i18n.t('automations:actions.update_status'); }, icon: 'refresh' },
  { value: 'update_field', get label() { return i18n.t('automations:actions.update_field'); }, icon: 'edit' },
  { value: 'create_task', get label() { return i18n.t('automations:actions.create_task'); }, icon: 'plus-square' },
  { value: 'create_reminder', get label() { return i18n.t('automations:actions.create_reminder'); }, icon: 'clock' },
  { value: 'create_deal', get label() { return i18n.t('automations:actions.create_deal'); }, icon: 'dollar' },
  { value: 'add_comment', get label() { return i18n.t('automations:actions.add_comment'); }, icon: 'message-square' },
  { value: 'log_activity', get label() { return i18n.t('automations:actions.log_activity'); }, icon: 'activity' },
  { value: 'webhook', get label() { return i18n.t('automations:actions.webhook'); }, icon: 'link' },
];

// One-line, plain-English explanation of what each action does — shown as helper
// text under the action picker (classic form + visual builder) so a user knows what
// they're configuring before filling the fields out.
// Descriptions resolve through i18n at call time (see actionDescription below).
export const ACTION_DESCRIPTIONS = {};

export const actionDescription = (type) => (type ? i18n.t(`automations:actionDescriptions.${type}`, { defaultValue: '' }) : '');

// --- Action config option sets (used by the enriched ActionConfigFields) ---

export const NOTIFICATION_SEVERITY_OPTIONS = [
  { value: 'info', get label() { return i18n.t('automations:severity.info'); } },
  { value: 'warning', get label() { return i18n.t('automations:severity.warning'); } },
  { value: 'critical', get label() { return i18n.t('automations:severity.critical'); } },
];

export const REMINDER_UNIT_OPTIONS = [
  { value: 'minutes', get label() { return i18n.t('automations:reminderUnits.minutes'); } },
  { value: 'hours', get label() { return i18n.t('automations:reminderUnits.hours'); } },
  { value: 'days', get label() { return i18n.t('automations:reminderUnits.days'); } },
];

export const REMINDER_CHANNEL_OPTIONS = [
  { value: 'task', get label() { return i18n.t('automations:reminderChannels.task'); } },
  { value: 'call', get label() { return i18n.t('automations:reminderChannels.call'); } },
  { value: 'email', get label() { return i18n.t('automations:reminderChannels.email'); } },
  { value: 'meeting', get label() { return i18n.t('automations:reminderChannels.meeting'); } },
];

export const ASSIGN_MODE_OPTIONS = [
  { value: 'role', get label() { return i18n.t('automations:assignModes.role'); } },
  { value: 'specific_user', get label() { return i18n.t('automations:assignModes.specific_user'); } },
];

export const ASSIGN_METHOD_OPTIONS = [
  { value: 'round_robin', get label() { return i18n.t('automations:assignMethods.round_robin'); } },
  { value: 'least_assigned', get label() { return i18n.t('automations:assignMethods.least_assigned'); } },
  { value: 'random', get label() { return i18n.t('automations:assignMethods.random'); } },
];

export const ASSIGN_ROLE_OPTIONS = [
  { value: 'sales', get label() { return i18n.t('automations:assignRoles.sales'); } },
  { value: 'support-agent', get label() { return i18n.t('automations:assignRoles.support-agent'); } },
  { value: 'employee', get label() { return i18n.t('automations:assignRoles.employee'); } },
];

export const WEBHOOK_METHOD_OPTIONS = ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ value: m, label: m }));

// update_status: status options per trigger module, mirroring the backend
// AutomationEngine::STATUS_ALLOW_LISTS. Leads/Deals are included because the engine
// maps update_status onto their `stage` column; quotes/finance map to Quote/Invoice
// statuses. Scopes not listed here (contacts, companies, marketing, calendar,
// scheduled) have no writable status, so the action is hidden for them.
export const STATUS_OPTIONS_BY_SCOPE = {
  leads: LEAD_STAGE_OPTIONS,
  deals: DEAL_STAGE_OPTIONS,
  tasks: TASK_STATUS_OPTIONS,
  tickets: TICKET_STATUS_OPTIONS,
  projects: PROJECT_STATUS_OPTIONS,
  hr: HR_EMPLOYEE_STATUS_OPTIONS,
  quotes: QUOTE_STATUS_OPTIONS,
  finance: INVOICE_STATUS_OPTIONS,
};

// update_status only works where the engine has a writable status/stage column (the scopes in
// STATUS_OPTIONS_BY_SCOPE); for the rest (contacts/companies/marketing/calendar) it always fails
// at runtime, so hide it and let the user reach for update_field instead. Filters the
// action-type picker by the trigger scope.
export const filterActionsForScope = (actions, scope) =>
  (actions || []).filter((a) => {
    const value = a.value ?? a;
    if (value === 'update_status') return !!STATUS_OPTIONS_BY_SCOPE[scope];
    return true;
  });

// update_field: when the chosen field is a known enum, offer a dropdown of valid values.
export const FIELD_OPTIONS_BY_SCOPE = {
  deals: { stage: DEAL_STAGE_OPTIONS, pipeline: DEAL_PIPELINE_OPTIONS, lifecycle_status: DEAL_LIFECYCLE_OPTIONS, priority: DEAL_PRIORITY_OPTIONS },
  leads: { stage: LEAD_STAGE_OPTIONS, source: LEAD_SOURCE_OPTIONS },
  tasks: { status: TASK_STATUS_OPTIONS, priority: TASK_PRIORITY_OPTIONS },
  tickets: { status: TICKET_STATUS_OPTIONS, priority: TICKET_PRIORITY_OPTIONS, visibility_scope: TICKET_VISIBILITY_SCOPE_OPTIONS },
  projects: { status: PROJECT_STATUS_OPTIONS, priority: PROJECT_PRIORITY_OPTIONS },
  contacts: { lifecycle_stage: LIFECYCLE_STAGE_OPTIONS, lead_status: LEAD_STATUS_OPTIONS },
  companies: { industry: COMPANY_INDUSTRY_OPTIONS, company_type: COMPANY_TYPE_OPTIONS },
  hr: { status: HR_EMPLOYEE_STATUS_OPTIONS },
  quotes: { status: QUOTE_STATUS_OPTIONS },
  finance: { status: INVOICE_STATUS_OPTIONS },
};

// Recipient options for email / notification actions
export const EMAIL_RECIPIENTS = [
  { value: 'assigned_user', get label() { return i18n.t('automations:recipients.assigned_user'); } },
  { value: 'record_owner', get label() { return i18n.t('automations:recipients.record_owner'); } },
  { value: 'manager', get label() { return i18n.t('automations:recipients.manager'); } },
  { value: 'client', get label() { return i18n.t('automations:recipients.client'); } },
  { value: 'project_team', get label() { return i18n.t('automations:recipients.project_team'); } },
  { value: 'hr', get label() { return i18n.t('automations:recipients.hr'); } },
  { value: 'all_internal', get label() { return i18n.t('automations:recipients.all_internal'); } },
  { value: 'record_email', label: "Record's email (its contact)" },
  { value: 'specific_email', get label() { return i18n.t('automations:recipients.specific_email'); } },
];

// In-app notifications target User rows, so "specific email" / "record's email" have no
// in-app recipient — notification actions use this trimmed list (email actions keep the
// full EMAIL_RECIPIENTS).
export const NOTIFICATION_RECIPIENTS = EMAIL_RECIPIENTS.filter((o) => !['specific_email', 'record_email'].includes(o.value));

// Condition fields per scope. Values match the snake_case Eloquent attributes the
// backend ConditionEvaluator reads. Uncurated scopes fall back to free-text entry.
export const CONDITION_FIELDS = {
  leads: [
    { value: 'stage', get label() { return i18n.t('automations:conditionFields.leads.stage'); } },
    { value: 'source', get label() { return i18n.t('automations:conditionFields.leads.source'); } },
    { value: 'assigned_to', get label() { return i18n.t('automations:conditionFields.leads.assigned_to'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.leads.company_id'); } },
    { value: 'contact_id', get label() { return i18n.t('automations:conditionFields.leads.contact_id'); } },
    { value: 'country', get label() { return i18n.t('automations:conditionFields.leads.country'); } },
  ],
  deals: [
    { value: 'stage', get label() { return i18n.t('automations:conditionFields.deals.stage'); } },
    { value: 'pipeline', get label() { return i18n.t('automations:conditionFields.deals.pipeline'); } },
    { value: 'lifecycle_status', get label() { return i18n.t('automations:conditionFields.deals.lifecycle_status'); } },
    { value: 'value', get label() { return i18n.t('automations:conditionFields.deals.value'); } },
    { value: 'priority', get label() { return i18n.t('automations:conditionFields.deals.priority'); } },
    { value: 'assigned_to', get label() { return i18n.t('automations:conditionFields.deals.assigned_to'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.deals.company_id'); } },
    { value: 'contact_id', get label() { return i18n.t('automations:conditionFields.deals.contact_id'); } },
  ],
  tickets: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.tickets.status'); } },
    { value: 'priority', get label() { return i18n.t('automations:conditionFields.tickets.priority'); } },
    { value: 'assigned_to', get label() { return i18n.t('automations:conditionFields.tickets.assigned_to'); } },
    { value: 'visibility_scope', get label() { return i18n.t('automations:conditionFields.tickets.visibility_scope'); } },
    { value: 'contact_id', get label() { return i18n.t('automations:conditionFields.tickets.contact_id'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.tickets.company_id'); } },
    { value: 'due_date', get label() { return i18n.t('automations:conditionFields.tickets.due_date'); } },
  ],
  contacts: [
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.contacts.company_id'); } },
    { value: 'email', get label() { return i18n.t('automations:conditionFields.contacts.email'); } },
    { value: 'phone', get label() { return i18n.t('automations:conditionFields.contacts.phone'); } },
    { value: 'position', get label() { return i18n.t('automations:conditionFields.contacts.position'); } },
    { value: 'lifecycle_stage', get label() { return i18n.t('automations:conditionFields.contacts.lifecycle_stage'); } },
    { value: 'lead_status', get label() { return i18n.t('automations:conditionFields.contacts.lead_status'); } },
  ],
  companies: [
    { value: 'industry', get label() { return i18n.t('automations:conditionFields.companies.industry'); } },
    { value: 'number_of_employees', get label() { return i18n.t('automations:conditionFields.companies.number_of_employees'); } },
    { value: 'company_type', get label() { return i18n.t('automations:conditionFields.companies.company_type'); } },
    { value: 'website', get label() { return i18n.t('automations:conditionFields.companies.website'); } },
    { value: 'country', get label() { return i18n.t('automations:conditionFields.companies.country'); } },
  ],
  tasks: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.tasks.status'); } },
    { value: 'priority', get label() { return i18n.t('automations:conditionFields.tasks.priority'); } },
    { value: 'assigned_to', get label() { return i18n.t('automations:conditionFields.tasks.assigned_to'); } },
    { value: 'project_id', get label() { return i18n.t('automations:conditionFields.tasks.project_id'); } },
    { value: 'due_date', get label() { return i18n.t('automations:conditionFields.tasks.due_date'); } },
  ],
  projects: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.projects.status'); } },
    { value: 'priority', get label() { return i18n.t('automations:conditionFields.projects.priority'); } },
    { value: 'manager_id', get label() { return i18n.t('automations:conditionFields.projects.manager_id'); } },
    { value: 'category', get label() { return i18n.t('automations:conditionFields.projects.category'); } },
    { value: 'due_date', get label() { return i18n.t('automations:conditionFields.projects.due_date'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.projects.company_id'); } },
  ],
  hr: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.hr.status'); } },
    { value: 'department_id', get label() { return i18n.t('automations:conditionFields.hr.department_id'); } },
    { value: 'designation_id', get label() { return i18n.t('automations:conditionFields.hr.designation_id'); } },
    { value: 'employment_type', get label() { return i18n.t('automations:conditionFields.hr.employment_type'); } },
    // Leave triggers (leave_request_submitted / leave_status_changed) read these:
    { value: 'leave_type', get label() { return i18n.t('automations:conditionFields.hr.leave_type'); } },
    { value: 'employee_id', get label() { return i18n.t('automations:conditionFields.hr.employee_id'); } },
    { value: 'duration_type', get label() { return i18n.t('automations:conditionFields.hr.duration_type'); } },
    { value: 'start_date', get label() { return i18n.t('automations:conditionFields.hr.start_date'); } },
    { value: 'end_date', get label() { return i18n.t('automations:conditionFields.hr.end_date'); } },
  ],
  quotes: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.quotes.status'); } },
    { value: 'total', get label() { return i18n.t('automations:conditionFields.quotes.total'); } },
    { value: 'currency', get label() { return i18n.t('automations:conditionFields.quotes.currency'); } },
    { value: 'contact_id', get label() { return i18n.t('automations:conditionFields.quotes.contact_id'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.quotes.company_id'); } },
    { value: 'deal_id', get label() { return i18n.t('automations:conditionFields.quotes.deal_id'); } },
    { value: 'assigned_to', get label() { return i18n.t('automations:conditionFields.quotes.assigned_to'); } },
  ],
  finance: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.finance.status'); } },
    { value: 'amount', get label() { return i18n.t('automations:conditionFields.finance.amount'); } },
    { value: 'deal_id', get label() { return i18n.t('automations:conditionFields.finance.deal_id'); } },
    { value: 'company_id', get label() { return i18n.t('automations:conditionFields.finance.company_id'); } },
    { value: 'contact_id', get label() { return i18n.t('automations:conditionFields.finance.contact_id'); } },
    { value: 'due_date', get label() { return i18n.t('automations:conditionFields.finance.due_date'); } },
  ],
  marketing: [
    { value: 'marketing_form_id', get label() { return i18n.t('automations:conditionFields.marketing.marketing_form_id'); } },
  ],
  calendar: [
    { value: 'status', get label() { return i18n.t('automations:conditionFields.calendar.status'); } },
    { value: 'meeting_date', get label() { return i18n.t('automations:conditionFields.calendar.meeting_date'); } },
    { value: 'entity_type', get label() { return i18n.t('automations:conditionFields.calendar.entity_type'); } },
  ],
  scheduled: [
    { value: 'day_of_week', get label() { return i18n.t('automations:conditionFields.scheduled.day_of_week'); } },
    { value: 'time', get label() { return i18n.t('automations:conditionFields.scheduled.time'); } },
    { value: 'day_of_month', get label() { return i18n.t('automations:conditionFields.scheduled.day_of_month'); } },
  ],
};

// Resolve the condition-field options for a scope (empty when uncurated).
export const getConditionFieldsForScope = (scope) => CONDITION_FIELDS[scope] || [];

// Run-history / log status presentation. Static class strings only.
export const LOG_STATUS_COLORS = {
  success: 'green',
  failed: 'red',
  skipped: 'yellow',
};

export const LOG_STATUS_ICON_CLASS = {
  success: 'text-green-500',
  failed: 'text-red-500',
  skipped: 'text-yellow-500',
};

export const LOG_STATUS_ICON_PATH = {
  success: 'M5 13l4 4L19 7',
  failed: 'M6 18L18 6M6 6l12 12',
  skipped: 'M13 5l7 7-7 7M5 5l7 7-7 7',
};

// Condition operators
export const CONDITION_OPERATORS = [
  { value: 'is', get label() { return i18n.t('automations:operators.is'); } },
  { value: 'is_not', get label() { return i18n.t('automations:operators.is_not'); } },
  { value: 'changed', get label() { return i18n.t('automations:operators.changed'); } },
  { value: 'changed_to', get label() { return i18n.t('automations:operators.changed_to'); } },
  { value: 'changed_from', get label() { return i18n.t('automations:operators.changed_from'); } },
  { value: 'contains', get label() { return i18n.t('automations:operators.contains'); } },
  { value: 'not_contains', get label() { return i18n.t('automations:operators.not_contains'); } },
  { value: 'greater_than', get label() { return i18n.t('automations:operators.greater_than'); } },
  { value: 'less_than', get label() { return i18n.t('automations:operators.less_than'); } },
  { value: 'greater_than_or_equal', get label() { return i18n.t('automations:operators.greater_than_or_equal'); } },
  { value: 'less_than_or_equal', get label() { return i18n.t('automations:operators.less_than_or_equal'); } },
  { value: 'in', get label() { return i18n.t('automations:operators.in'); } },
  { value: 'not_in', get label() { return i18n.t('automations:operators.not_in'); } },
  { value: 'is_empty', get label() { return i18n.t('automations:operators.is_empty'); } },
  { value: 'is_not_empty', get label() { return i18n.t('automations:operators.is_not_empty'); } },
];

// Available template variables (substituted in subjects/bodies/titles)
export const TEMPLATE_VARIABLES = [
  '{{title}}', '{{name}}', '{{first_name}}', '{{last_name}}', '{{email}}',
  '{{status}}', '{{stage}}', '{{priority}}', '{{value}}', '{{due_date}}',
];

// Helper to format a label from a snake_case value
export const formatLabel = (value) =>
  value ? value.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) : '—';

// Category labels preserve acronym casing (e.g. "CRM", not "Crm") — formatLabel would
// title-case it. Falls back to formatLabel for any value not in the catalog.
export const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label || formatLabel(value);

// Scope labels likewise preserve casing/wording (e.g. "HR" not "Hr", "Support Tickets")
// from the SCOPES catalog; falls back to formatLabel for any value not listed.
export const scopeLabel = (value) => SCOPES.find((sc) => sc.value === value)?.label || formatLabel(value);

// "1 hour" / "2 hours" — singularize the wait/delay unit when the amount is exactly 1.
export const durationLabel = (amount, unit) => {
  const n = Number(amount) || 1;
  const base = (unit || 'days').replace(/s$/, '');
  return i18n.t(`automations:duration.${base}`, { count: n });
};

// Flat array of every trigger event
export const getAllTriggerEvents = () => {
  const all = [];
  Object.values(TRIGGER_EVENTS).forEach((events) => {
    events.forEach((e) => all.push(e));
  });
  return all;
};

// Trigger events for a scope
export const getTriggerEventsForScope = (scope) => TRIGGER_EVENTS[scope] || [];

// Whether a trigger event is scheduled/time-based.
const SCHEDULED = new Set(TRIGGER_EVENTS.scheduled.map((t) => t.value));
export const isScheduledTrigger = (event) => SCHEDULED.has(event);

// Visual-builder step kinds — the "Add a step" picker. `icon` is an inline SVG path,
// `tone` maps to the node header colour so the picker reads the same as the canvas.
export const WORKFLOW_STEP_KINDS = [
  {
    kind: 'action', get label() { return i18n.t('automations:stepKinds.action.label'); }, tone: 'emerald',
    get description() { return i18n.t('automations:stepKinds.action.description'); },
    icon: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
  },
  {
    kind: 'branch', get label() { return i18n.t('automations:stepKinds.branch.label'); }, tone: 'amber',
    get description() { return i18n.t('automations:stepKinds.branch.description'); },
    icon: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-9L21 3m0 0l-4.5 4.5M21 3H7.5',
  },
  {
    kind: 'split', get label() { return i18n.t('automations:stepKinds.split.label'); }, tone: 'fuchsia',
    get description() { return i18n.t('automations:stepKinds.split.description'); },
    icon: 'M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15m11.25 5.25h-4.5m4.5 0v-4.5m0 4.5L15 15',
  },
  {
    kind: 'delay', get label() { return i18n.t('automations:stepKinds.delay.label'); }, tone: 'sky',
    get description() { return i18n.t('automations:stepKinds.delay.description'); },
    icon: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    kind: 'end', get label() { return i18n.t('automations:stepKinds.end.label'); }, tone: 'slate',
    get description() { return i18n.t('automations:stepKinds.end.description'); },
    icon: 'M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z',
  },
];

// Soft tile classes per step tone (static strings so Tailwind keeps them). These reuse
// the same accent hues the workflow node headers already use — not new brand colours.
export const STEP_TONE_CLASSES = {
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  fuchsia: 'bg-fuchsia-50 text-fuchsia-600',
  sky: 'bg-sky-50 text-sky-600',
  slate: 'bg-slate-100 text-slate-500',
};
