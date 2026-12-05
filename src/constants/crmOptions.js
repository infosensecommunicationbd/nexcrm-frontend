/**
 * CRM enum / option / label / badge-color constants — SINGLE SOURCE OF TRUTH.
 *
 * The four CRM modules (Contacts, Companies, Leads, Deals) previously each
 * inlined their own copies of these arrays/maps (e.g. `industryOptions` vs
 * `industryFormOptions`, `stageFormOptions`, `stageBadgeColor`, `stageLabels`,
 * `lifecycleLabels`, ...). They all live here now so the List and Details page
 * for each module share one definition.
 *
 * Conventions
 * - Enum *values* mirror the backend exactly (StoreLeadRequest / StoreDealRequest
 *   `in:` rules). Do NOT rename values — only labels are presentational.
 * - Labels are Title Case (NexCRM canonical UI casing).
 * - For every enum we export, where it makes sense:
 *     <ENUM>_OPTIONS       -> [{ value, label }] (canonical, no blank/all row)
 *     <ENUM>_LABELS        -> { value: 'Label' }
 *     <ENUM>_BADGE_COLOR   -> { value: 'badgeColor' }  (only where badges render)
 * - Filter dropdowns want a leading "All …" row and form dropdowns sometimes
 *   want a leading blank/placeholder row. Rather than duplicate the arrays,
 *   derive them with `withAllOption(...)` / `withBlankOption(...)`.
 */

import i18n from '../i18n';
import enEnums from '../locales/en/enums.json';

/**
 * i18n phase 2 (enums namespace): every option/map label below resolves
 * through i18next at ACCESS time via object-literal getters, so existing
 * consumers reading `option.label` / `*_LABELS[value]` always see the ACTIVE
 * language. Enum *values* are unchanged (persisted/API data). If the `enums`
 * namespace is ever unavailable, the getter falls back to the bundled
 * English strings so nothing renders a raw key.
 *
 * Risky-usage audit (grep over src/, 2026-12-02): no consumer compares
 * `.label ===` against these options, Object.freezes them, or stores option
 * objects into payloads (Selects read `.value` for state; `.label` is
 * render-only). Consumers that spread `{...o}` or enumerate a *_LABELS map
 * (e.g. automationConstants' INVOICE_STATUS_OPTIONS) snapshot the language
 * active at that moment — pre-existing pattern. NOT converted, deliberately:
 * REVIEW_SOFT_SKILLS_CATALOG / REVIEW_KEY_STRENGTHS_CATALOG /
 * REVIEW_IMPROVEMENT_CATALOG (the strings ARE persisted tag values, not just
 * labels) and BILLING_CYCLE_SUFFIX (locale-neutral codes like '/mo').
 */
const tr = (key, options) => {
  const value = i18n.t(`enums:${key}`, options);
  if (value && value !== `enums:${key}`) return value;
  return key.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), enEnums);
};

/* ──────────────────────────────────────────────────────────────────────────
   Option-list helpers
   ────────────────────────────────────────────────────────────────────────── */

/** Build a value->label map from an options array. */
export const optionsToLabelMap = (options) => {
  const map = {};
  for (const option of options) {
    const key = option.value ?? option.key;
    Object.defineProperty(map, key, {
      enumerable: true,
      configurable: true,
      get: () => option.label,
    });
  }
  return map;
};

/** Prepend an "All …" row (value '') for filter dropdowns. */
export const withAllOption = (options, label) => [{ value: '', label: label ?? tr('common.all') }, ...options];

/** Prepend a blank/placeholder row (value '') for form dropdowns. */
export const withBlankOption = (options, label = '—') => [{ value: '', label }, ...options];

/* ──────────────────────────────────────────────────────────────────────────
   Lead — stage
   Backend: StoreLeadRequest in:new,contacted,qualified,proposal,negotiation,won,lost
   ────────────────────────────────────────────────────────────────────────── */

export const LEAD_STAGE_OPTIONS = [
  { value: 'new', get label() { return tr('leadStage.new'); } },
  { value: 'contacted', get label() { return tr('leadStage.contacted'); } },
  { value: 'qualified', get label() { return tr('leadStage.qualified'); } },
  { value: 'proposal', get label() { return tr('leadStage.proposal'); } },
  { value: 'negotiation', get label() { return tr('leadStage.negotiation'); } },
  { value: 'won', get label() { return tr('leadStage.won'); } },
  { value: 'lost', get label() { return tr('leadStage.lost'); } },
];

export const LEAD_STAGE_LABELS = optionsToLabelMap(LEAD_STAGE_OPTIONS);

export const LEAD_STAGE_BADGE_COLOR = {
  new: 'blue',
  contacted: 'yellow',
  qualified: 'green',
  proposal: 'blue',
  negotiation: 'yellow',
  won: 'green',
  lost: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Lead — source
   Backend: StoreLeadRequest in:website,referral,social_media,cold_call,email_campaign,other
   ────────────────────────────────────────────────────────────────────────── */

export const LEAD_SOURCE_OPTIONS = [
  { value: 'website', get label() { return tr('leadSource.website'); } },
  { value: 'referral', get label() { return tr('leadSource.referral'); } },
  { value: 'social_media', get label() { return tr('leadSource.social_media'); } },
  { value: 'cold_call', get label() { return tr('leadSource.cold_call'); } },
  { value: 'email_campaign', get label() { return tr('leadSource.email_campaign'); } },
  { value: 'other', get label() { return tr('leadSource.other'); } },
];

export const LEAD_SOURCE_LABELS = optionsToLabelMap(LEAD_SOURCE_OPTIONS);

// Lead note types (shared with the Lead detail Notes tab).
export const LEAD_NOTE_TYPE_OPTIONS = [
  { value: 'general', get label() { return tr('leadNoteType.general'); } },
  { value: 'follow_up', get label() { return tr('leadNoteType.follow_up'); } },
  { value: 'meeting', get label() { return tr('leadNoteType.meeting'); } },
  { value: 'call', get label() { return tr('leadNoteType.call'); } },
  { value: 'email', get label() { return tr('leadNoteType.email'); } },
  { value: 'other', get label() { return tr('leadNoteType.other'); } },
];
export const LEAD_NOTE_TYPE_LABELS = optionsToLabelMap(LEAD_NOTE_TYPE_OPTIONS);

export const LEAD_SOURCE_BADGE_COLOR = {
  website: 'blue',
  referral: 'green',
  social_media: 'blue',
  cold_call: 'gray',
  email_campaign: 'yellow',
  other: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Deal — stage
   Backend: StoreDealRequest in:discovery,proposal,negotiation,won,lost
   ────────────────────────────────────────────────────────────────────────── */

export const DEAL_STAGE_OPTIONS = [
  { value: 'discovery', get label() { return tr('dealStage.discovery'); } },
  { value: 'proposal', get label() { return tr('dealStage.proposal'); } },
  { value: 'negotiation', get label() { return tr('dealStage.negotiation'); } },
  { value: 'won', get label() { return tr('dealStage.won'); } },
  { value: 'lost', get label() { return tr('dealStage.lost'); } },
];

export const DEAL_STAGE_LABELS = optionsToLabelMap(DEAL_STAGE_OPTIONS);

export const DEAL_STAGE_BADGE_COLOR = {
  discovery: 'blue',
  proposal: 'yellow',
  negotiation: 'yellow',
  won: 'green',
  lost: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Deal — pipeline
   Backend: StoreDealRequest in:default,enterprise
   ────────────────────────────────────────────────────────────────────────── */

export const DEAL_PIPELINE_OPTIONS = [
  { value: 'default', get label() { return tr('dealPipeline.default'); } },
  { value: 'enterprise', get label() { return tr('dealPipeline.enterprise'); } },
];

export const DEAL_PIPELINE_LABELS = optionsToLabelMap(DEAL_PIPELINE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Deal — lifecycle status
   Backend: DealController in:open,won,in_progress,completed,paid,closed
   ────────────────────────────────────────────────────────────────────────── */

export const DEAL_LIFECYCLE_OPTIONS = [
  { value: 'open', get label() { return tr('dealLifecycle.open'); } },
  { value: 'won', get label() { return tr('dealLifecycle.won'); } },
  { value: 'in_progress', get label() { return tr('dealLifecycle.in_progress'); } },
  { value: 'completed', get label() { return tr('dealLifecycle.completed'); } },
  { value: 'paid', get label() { return tr('dealLifecycle.paid'); } },
  { value: 'closed', get label() { return tr('dealLifecycle.closed'); } },
];

export const DEAL_LIFECYCLE_LABELS = optionsToLabelMap(DEAL_LIFECYCLE_OPTIONS);

export const DEAL_LIFECYCLE_BADGE_COLOR = {
  open: 'blue',
  won: 'green',
  in_progress: 'yellow',
  completed: 'blue',
  paid: 'green',
  closed: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Deal — priority
   Backend: StoreDealRequest in:low,medium,high,urgent,critical
   ────────────────────────────────────────────────────────────────────────── */

export const DEAL_PRIORITY_OPTIONS = [
  { value: 'low', get label() { return tr('dealPriority.low'); } },
  { value: 'medium', get label() { return tr('dealPriority.medium'); } },
  { value: 'high', get label() { return tr('dealPriority.high'); } },
  { value: 'urgent', get label() { return tr('dealPriority.urgent'); } },
  { value: 'critical', get label() { return tr('dealPriority.critical'); } },
];

export const DEAL_PRIORITY_LABELS = optionsToLabelMap(DEAL_PRIORITY_OPTIONS);

export const DEAL_PRIORITY_BADGE_COLOR = {
  low: 'green',
  medium: 'yellow',
  high: 'orange',
  urgent: 'red',
  critical: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Company — industry
   Free-string field (no backend `in:` rule); values are the canonical UI set.
   ────────────────────────────────────────────────────────────────────────── */

export const COMPANY_INDUSTRY_OPTIONS = [
  { value: 'Technology', get label() { return tr('companyIndustry.Technology'); } },
  { value: 'Finance', get label() { return tr('companyIndustry.Finance'); } },
  { value: 'Healthcare', get label() { return tr('companyIndustry.Healthcare'); } },
  { value: 'Education', get label() { return tr('companyIndustry.Education'); } },
  { value: 'Retail', get label() { return tr('companyIndustry.Retail'); } },
  { value: 'Manufacturing', get label() { return tr('companyIndustry.Manufacturing'); } },
  { value: 'Other', get label() { return tr('companyIndustry.Other'); } },
];

export const COMPANY_INDUSTRY_LABELS = optionsToLabelMap(COMPANY_INDUSTRY_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Company — type
   Free-string field; values are the canonical UI set.
   ────────────────────────────────────────────────────────────────────────── */

export const COMPANY_TYPE_OPTIONS = [
  { value: 'Sole Proprietorship', get label() { return tr('companyType.Sole Proprietorship'); } },
  { value: 'Partnership', get label() { return tr('companyType.Partnership'); } },
  { value: 'LLC', get label() { return tr('companyType.LLC'); } },
  { value: 'Corporation', get label() { return tr('companyType.Corporation'); } },
  { value: 'Public', get label() { return tr('companyType.Public'); } },
  { value: 'Private', get label() { return tr('companyType.Private'); } },
  { value: 'Non-Profit', get label() { return tr('companyType.Non-Profit'); } },
  { value: 'Government', get label() { return tr('companyType.Government'); } },
  { value: 'Self-Employed', get label() { return tr('companyType.Self-Employed'); } },
  { value: 'Other', get label() { return tr('companyType.Other'); } },
];

export const COMPANY_TYPE_LABELS = optionsToLabelMap(COMPANY_TYPE_OPTIONS);

/* Marital status — the stored value stays `widowed`, but the label reads
   "Widower" for male employees and "Widowed" otherwise. */
export const maritalStatusOptions = (gender) => [
  { value: '', label: '--' },
  { value: 'single', get label() { return tr('maritalStatus.single'); } },
  { value: 'married', get label() { return tr('maritalStatus.married'); } },
  { value: 'divorced', get label() { return tr('maritalStatus.divorced'); } },
  { value: 'widowed', get label() { return tr(gender === 'male' ? 'maritalStatus.widower' : 'maritalStatus.widowed'); } },
];

/* ──────────────────────────────────────────────────────────────────────────
   Company — employee count / size buckets
   Free-string field; values are the canonical UI set.
   ────────────────────────────────────────────────────────────────────────── */

export const COMPANY_EMPLOYEE_COUNT_OPTIONS = [
  { value: '1-10', get label() { return tr('companyEmployeeCount.1-10'); } },
  { value: '11-50', get label() { return tr('companyEmployeeCount.11-50'); } },
  { value: '51-200', get label() { return tr('companyEmployeeCount.51-200'); } },
  { value: '201-500', get label() { return tr('companyEmployeeCount.201-500'); } },
  { value: '501-1000', get label() { return tr('companyEmployeeCount.501-1000'); } },
  { value: '1001-5000', get label() { return tr('companyEmployeeCount.1001-5000'); } },
  { value: '5000+', get label() { return tr('companyEmployeeCount.5000+'); } },
];

export const COMPANY_EMPLOYEE_COUNT_LABELS = optionsToLabelMap(COMPANY_EMPLOYEE_COUNT_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Contact / Company — lead status
   Free-string field; values are the canonical UI set (shared by Contact sidebar
   and Company `lead_status`).
   ────────────────────────────────────────────────────────────────────────── */

export const LEAD_STATUS_OPTIONS = [
  { value: 'new', get label() { return tr('leadStatus.new'); } },
  { value: 'open', get label() { return tr('leadStatus.open'); } },
  { value: 'in_progress', get label() { return tr('leadStatus.in_progress'); } },
  { value: 'open_deal', get label() { return tr('leadStatus.open_deal'); } },
  { value: 'unqualified', get label() { return tr('leadStatus.unqualified'); } },
  { value: 'attempted', get label() { return tr('leadStatus.attempted'); } },
  { value: 'connected', get label() { return tr('leadStatus.connected'); } },
  { value: 'bad_timing', get label() { return tr('leadStatus.bad_timing'); } },
];

export const LEAD_STATUS_LABELS = optionsToLabelMap(LEAD_STATUS_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Contact — lifecycle stage
   Free-string field; values are the canonical UI set.
   ────────────────────────────────────────────────────────────────────────── */

export const LIFECYCLE_STAGE_OPTIONS = [
  { value: 'subscriber', get label() { return tr('lifecycleStage.subscriber'); } },
  { value: 'lead', get label() { return tr('lifecycleStage.lead'); } },
  { value: 'mql', get label() { return tr('lifecycleStage.mql'); } },
  { value: 'sql', get label() { return tr('lifecycleStage.sql'); } },
  { value: 'opportunity', get label() { return tr('lifecycleStage.opportunity'); } },
  { value: 'customer', get label() { return tr('lifecycleStage.customer'); } },
  { value: 'evangelist', get label() { return tr('lifecycleStage.evangelist'); } },
  { value: 'other', get label() { return tr('lifecycleStage.other'); } },
];

export const LIFECYCLE_STAGE_LABELS = optionsToLabelMap(LIFECYCLE_STAGE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Contact — activity-filter pills
   `key` (not `value`) matches the existing ContactDetails pill API.
   ────────────────────────────────────────────────────────────────────────── */

export const ACTIVITY_FILTER_OPTIONS = [
  { key: '', get label() { return tr('activityFilter.empty'); } },
  { key: 'note', get label() { return tr('activityFilter.note'); } },
  { key: 'email', get label() { return tr('activityFilter.email'); } },
  { key: 'call', get label() { return tr('activityFilter.call'); } },
  { key: 'meeting', get label() { return tr('activityFilter.meeting'); } },
  { key: 'task', get label() { return tr('activityFilter.task'); } },
];

/* ──────────────────────────────────────────────────────────────────────────
   Contact — call-outcome options (call-logging modal)
   ────────────────────────────────────────────────────────────────────────── */

export const CALL_OUTCOME_OPTIONS = [
  { value: 'connected', get label() { return tr('callOutcome.connected'); } },
  { value: 'left_voicemail', get label() { return tr('callOutcome.left_voicemail'); } },
  { value: 'no_answer', get label() { return tr('callOutcome.no_answer'); } },
  { value: 'busy', get label() { return tr('callOutcome.busy'); } },
  { value: 'wrong_number', get label() { return tr('callOutcome.wrong_number'); } },
];

export const CALL_OUTCOME_LABELS = optionsToLabelMap(CALL_OUTCOME_OPTIONS);

/* ════════════════════════════════════════════════════════════════════════════
   PROJECTS & TASKS — consolidated from the per-area page/tab inlined maps.

   Until now ProjectDetails / ProjectList / OverviewTab / MilestonesTab /
   TasksTab / TaskModal / TaskList / NotesTab / UpdatesTab each inlined their own
   `statusBadgeColor` / `priorityBadgeColor` / `*Options` with CONFLICTING colors.
   These are the single source of truth. Enum *values* are taken verbatim from the
   backend Form Requests / controllers — do NOT rename them:
     - Project status:   StoreProjectRequest in:draft,not_started,planning,in_progress,on_hold,review,completed,cancelled
     - Project priority:  StoreProjectRequest in:low,medium,high,urgent
     - Project visibility (record-level): StoreProjectRequest in:internal,shared_with_client,restricted
     - Client permission:  StoreProjectRequest in:view_only,view_comment,view_comment_chat,view_comment_chat_tasks,full_collaboration
     - Milestone status:  ProjectMilestoneController in:pending,in_progress,completed,overdue
     - Task status:       StoreTaskRequest in:todo,in_progress,in_review,blocked,done,cancelled (+ legacy aliases open,completed,closed)
     - Task priority:     StoreTaskRequest in:low,medium,high,urgent
     - Note visibility:   ProjectNoteController in:internal,shared_with_client
     - Update visibility: StoreProjectUpdateRequest in:internal,client_visible  (NOTE: different value set than notes)

   Canonical color decisions where the old inlined maps DISAGREED:
     - PROJECT status on_hold:   'orange'  (ProjectDetails/OverviewTab) — ProjectList had 'yellow'
     - PROJECT status completed: 'green'   (ProjectList) — ProjectDetails/OverviewTab had 'navy'
                                  (green matches the milestone/task "completed = green" convention)
     - PROJECT priority:         'low:gray, medium:blue, high:yellow, urgent:red'
                                  (ProjectList / Task convention) — ProjectDetails had
                                  'low:green, medium:yellow, high:orange, urgent:red'.
                                  'critical:red' kept as a defensive alias.
   ════════════════════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────────────────
   Project — status
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_STATUS_OPTIONS = [
  { value: 'draft', get label() { return tr('projectStatus.draft'); } },
  { value: 'not_started', get label() { return tr('projectStatus.not_started'); } },
  { value: 'planning', get label() { return tr('projectStatus.planning'); } },
  { value: 'in_progress', get label() { return tr('projectStatus.in_progress'); } },
  { value: 'on_hold', get label() { return tr('projectStatus.on_hold'); } },
  { value: 'review', get label() { return tr('projectStatus.review'); } },
  { value: 'completed', get label() { return tr('projectStatus.completed'); } },
  { value: 'cancelled', get label() { return tr('projectStatus.cancelled'); } },
];

export const PROJECT_STATUS_LABELS = optionsToLabelMap(PROJECT_STATUS_OPTIONS);

export const PROJECT_STATUS_BADGE_COLOR = {
  draft: 'gray',
  not_started: 'gray',
  planning: 'blue',
  in_progress: 'blue',
  on_hold: 'orange',
  review: 'yellow',
  completed: 'green',
  cancelled: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Project — priority
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_PRIORITY_OPTIONS = [
  { value: 'low', get label() { return tr('projectPriority.low'); } },
  { value: 'medium', get label() { return tr('projectPriority.medium'); } },
  { value: 'high', get label() { return tr('projectPriority.high'); } },
  { value: 'urgent', get label() { return tr('projectPriority.urgent'); } },
];

export const PROJECT_PRIORITY_LABELS = optionsToLabelMap(PROJECT_PRIORITY_OPTIONS);

export const PROJECT_PRIORITY_BADGE_COLOR = {
  low: 'gray',
  medium: 'blue',
  high: 'yellow',
  urgent: 'red',
  critical: 'red', // defensive alias; not a backend-validated value
};

/* ──────────────────────────────────────────────────────────────────────────
   Project — visibility (record-level)
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_VISIBILITY_OPTIONS = [
  { value: 'internal', get label() { return tr('projectVisibility.internal'); } },
  { value: 'shared_with_client', get label() { return tr('projectVisibility.shared_with_client'); } },
  { value: 'restricted', get label() { return tr('projectVisibility.restricted'); } },
];

export const PROJECT_VISIBILITY_LABELS = optionsToLabelMap(PROJECT_VISIBILITY_OPTIONS);

export const PROJECT_VISIBILITY_BADGE_COLOR = {
  internal: 'gray',
  shared_with_client: 'green',
  restricted: 'orange',
};

/* ──────────────────────────────────────────────────────────────────────────
   Project — client permission level
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_CLIENT_PERMISSION_OPTIONS = [
  { value: 'view_only', get label() { return tr('projectClientPermission.view_only'); } },
  { value: 'view_comment', get label() { return tr('projectClientPermission.view_comment'); } },
  { value: 'view_comment_chat', get label() { return tr('projectClientPermission.view_comment_chat'); } },
  { value: 'view_comment_chat_tasks', get label() { return tr('projectClientPermission.view_comment_chat_tasks'); } },
  { value: 'full_collaboration', get label() { return tr('projectClientPermission.full_collaboration'); } },
];

export const PROJECT_CLIENT_PERMISSION_LABELS = optionsToLabelMap(PROJECT_CLIENT_PERMISSION_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Project — per-feature client sharing (mirrors backend
   App\Support\ProjectClientFeatures). Each feature is shared at a level:
   'none' (hidden) | 'view' (read-only) | 'interact' (act). View-only features
   top out at 'view'. Stored as project_clients.feature_permissions JSON.
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_CLIENT_FEATURES = [
  { key: 'updates', get label() { return tr('projectClientFeature.updates'); }, interactive: false },
  { key: 'files', get label() { return tr('projectClientFeature.files'); }, interactive: true, get interactLabel() { return tr('projectClientFeatureInteract.files'); } },
  { key: 'chat', get label() { return tr('projectClientFeature.chat'); }, interactive: true, get interactLabel() { return tr('projectClientFeatureInteract.chat'); } },
  { key: 'tasks', get label() { return tr('projectClientFeature.tasks'); }, interactive: true, get interactLabel() { return tr('projectClientFeatureInteract.tasks'); } },
  { key: 'milestones', get label() { return tr('projectClientFeature.milestones'); }, interactive: false },
  { key: 'notes', get label() { return tr('projectClientFeature.notes'); }, interactive: false },
  { key: 'comments', get label() { return tr('projectClientFeature.comments'); }, interactive: true, get interactLabel() { return tr('projectClientFeatureInteract.comments'); } },
];

export const CLIENT_FEATURE_LEVEL_LABELS = {
  get none() { return tr('clientFeatureLevel.none'); },
  get view() { return tr('clientFeatureLevel.view'); },
  get interact() { return tr('clientFeatureLevel.interact'); },
};

// Level <select> options for one feature (interactive ones include 'interact').
export const clientFeatureLevelOptions = (feature) => {
  const base = [
    { value: 'none', get label() { return tr('clientFeatureLevel.none'); } },
    { value: 'view', get label() { return tr('clientFeatureLevel.view'); } },
  ];
  if (feature.interactive) {
    base.push({
      value: 'interact',
      get label() {
        return feature.interactLabel
          ? tr('clientFeatureLevel.interactWith', { action: feature.interactLabel })
          : tr('clientFeatureLevel.interact');
      },
    });
  }
  return base;
};

// A fresh all-hidden feature map.
export const defaultClientFeatureMap = () =>
  Object.fromEntries(PROJECT_CLIENT_FEATURES.map((f) => [f.key, 'none']));

// Coerce an arbitrary/partial map to exactly the known features + valid levels.
export const normalizeClientFeatureMap = (map = {}) =>
  Object.fromEntries(
    PROJECT_CLIENT_FEATURES.map((f) => {
      let level = map?.[f.key] ?? 'none';
      if (!['none', 'view', 'interact'].includes(level)) level = 'none';
      if (level === 'interact' && !f.interactive) level = 'view';
      return [f.key, level];
    })
  );

/* ──────────────────────────────────────────────────────────────────────────
   Project — note / message content visibility  (in:internal,shared_with_client)
   Used by NotesTab and other project content that shares the note value set.
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_CONTENT_VISIBILITY_OPTIONS = [
  { value: 'internal', get label() { return tr('projectContentVisibility.internal'); } },
  { value: 'shared_with_client', get label() { return tr('projectContentVisibility.shared_with_client'); } },
];

export const PROJECT_CONTENT_VISIBILITY_LABELS = optionsToLabelMap(PROJECT_CONTENT_VISIBILITY_OPTIONS);

export const PROJECT_CONTENT_VISIBILITY_BADGE_COLOR = {
  internal: 'gray',
  shared_with_client: 'green',
};

/* ──────────────────────────────────────────────────────────────────────────
   Project — UPDATE visibility  (in:internal,client_visible)
   DISTINCT value set from notes: the "client-visible" value here is
   `client_visible`, not `shared_with_client`. Keep them separate.
   ────────────────────────────────────────────────────────────────────────── */

export const PROJECT_UPDATE_VISIBILITY_OPTIONS = [
  { value: 'internal', get label() { return tr('projectUpdateVisibility.internal'); } },
  { value: 'client_visible', get label() { return tr('projectUpdateVisibility.client_visible'); } },
];

export const PROJECT_UPDATE_VISIBILITY_LABELS = optionsToLabelMap(PROJECT_UPDATE_VISIBILITY_OPTIONS);

export const PROJECT_UPDATE_VISIBILITY_BADGE_COLOR = {
  internal: 'gray',
  client_visible: 'green',
};

/* ──────────────────────────────────────────────────────────────────────────
   Milestone — status
   ────────────────────────────────────────────────────────────────────────── */

export const MILESTONE_STATUS_OPTIONS = [
  { value: 'pending', get label() { return tr('milestoneStatus.pending'); } },
  { value: 'in_progress', get label() { return tr('milestoneStatus.in_progress'); } },
  { value: 'completed', get label() { return tr('milestoneStatus.completed'); } },
  { value: 'overdue', get label() { return tr('milestoneStatus.overdue'); } },
];

// 'overdue' is a derived/computed display state (from due_date), NOT a user-selectable
// status — use this list for any milestone status editor. Keep MILESTONE_STATUS_OPTIONS
// for the LABELS/BADGE_COLOR maps so the derived 'Overdue' badge still renders.
export const MILESTONE_STATUS_SELECT_OPTIONS = MILESTONE_STATUS_OPTIONS.filter((o) => o.value !== 'overdue');

export const MILESTONE_STATUS_LABELS = optionsToLabelMap(MILESTONE_STATUS_OPTIONS);

export const MILESTONE_STATUS_BADGE_COLOR = {
  pending: 'gray',
  in_progress: 'blue',
  completed: 'green',
  overdue: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Task — status  (aligned with the 2do.tech editor: To Do / Pending / Due / Completed)
   The BADGE_COLOR + LABELS maps additionally cover the legacy backend values
   (open/in_progress/in_review/blocked/done/closed/cancelled) so any record
   created before the migration still renders.
   ────────────────────────────────────────────────────────────────────────── */

export const TASK_STATUS_OPTIONS = [
  { value: 'todo', get label() { return tr('taskStatus.todo'); } },
  { value: 'pending', get label() { return tr('taskStatus.pending'); } },
  { value: 'due', get label() { return tr('taskStatus.due'); } },
  { value: 'completed', get label() { return tr('taskStatus.completed'); } },
  { value: 'failed', get label() { return tr('taskStatus.failed'); } },
  { value: 'cancelled', get label() { return tr('taskStatus.cancelled'); } },
];

export const TASK_STATUS_LABELS = (() => {
  const map = optionsToLabelMap(TASK_STATUS_OPTIONS);
  const legacy = { open: 'todo', in_progress: 'pending', in_review: 'pending', blocked: 'pending', done: 'completed', closed: 'completed' };
  for (const [alias, canonical] of Object.entries(legacy)) {
    Object.defineProperty(map, alias, {
      enumerable: true,
      configurable: true,
      get: () => tr(`taskStatus.${canonical}`),
    });
  }
  return map;
})();

/* Status colour scheme (one source of truth for every task surface):
   To Do = gray (not started) · Pending = blue (in motion) · Due = amber (needs
   attention) · Completed = green · Failed = red · Cancelled = gray. Overdue is
   NOT a status — it is derived from the due date (see isTaskOverdue). */
export const TASK_STATUS_BADGE_COLOR = {
  todo: 'gray',
  pending: 'blue',
  due: 'yellow',
  completed: 'green',
  failed: 'red',
  cancelled: 'gray',
  // legacy
  open: 'gray',
  in_progress: 'blue',
  in_review: 'blue',
  blocked: 'yellow',
  done: 'green',
  closed: 'green',
};

/* Statuses that mean "successfully done" (completed + legacy aliases). */
export const TASK_COMPLETED_STATUSES = ['completed', 'done', 'closed'];
/* Terminal statuses: the task is archived and leaves the active list. Failed
   and cancelled close a task without counting as completed. */
export const TASK_CLOSED_STATUSES = ['completed', 'done', 'closed', 'failed', 'cancelled'];
export const isTaskCompleted = (status) => TASK_COMPLETED_STATUSES.includes(status);
export const isTaskClosed = (status) => TASK_CLOSED_STATUSES.includes(status);
/* Overdue = past its due date and still open. `due_date` is Y-m-d or Y-m-d H:i:s. */
export const isTaskOverdue = (task, today = new Date()) => {
  if (!task?.due_date || isTaskClosed(task.status)) return false;
  const due = String(task.due_date).slice(0, 10);
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return due < `${y}-${m}-${d}`;
};

/* ──────────────────────────────────────────────────────────────────────────
   Task — priority  (2do.tech: High / Medium / Low / None)
   ────────────────────────────────────────────────────────────────────────── */

export const TASK_PRIORITY_OPTIONS = [
  { value: 'high', get label() { return tr('taskPriority.high'); } },
  { value: 'medium', get label() { return tr('taskPriority.medium'); } },
  { value: 'low', get label() { return tr('taskPriority.low'); } },
  { value: 'none', get label() { return tr('taskPriority.none'); } },
];

export const TASK_PRIORITY_LABELS = (() => {
  const map = optionsToLabelMap(TASK_PRIORITY_OPTIONS);
  Object.defineProperty(map, 'urgent', {
    enumerable: true,
    configurable: true,
    get: () => tr('taskPriority.high'), // legacy alias: urgent displayed as High
  });
  return map;
})();

export const TASK_PRIORITY_BADGE_COLOR = {
  // Same palette as PriorityIndicator (red ▲ high · amber ● medium · green ▼ low).
  high: 'red',
  medium: 'yellow',
  low: 'green',
  none: 'gray',
  urgent: 'red', // legacy
};

/* ──────────────────────────────────────────────────────────────────────────
   Task — content visibility (in:internal,shared_with_client)
   Same value set as project notes; kept as its own export for clarity at call sites.
   ────────────────────────────────────────────────────────────────────────── */

export const TASK_VISIBILITY_OPTIONS = [
  { value: 'internal', get label() { return tr('taskVisibility.internal'); } },
  { value: 'shared_with_client', get label() { return tr('taskVisibility.shared_with_client'); } },
];

export const TASK_VISIBILITY_LABELS = optionsToLabelMap(TASK_VISIBILITY_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Task — recurrence frequency  (in:daily,weekly,monthly,quarterly,semiannual,yearly)
   None = no value (use withBlankOption(..., 'None')).
   ────────────────────────────────────────────────────────────────────────── */

export const TASK_RECURRENCE_OPTIONS = [
  { value: 'daily', get label() { return tr('taskRecurrence.daily'); } },
  { value: 'weekly', get label() { return tr('taskRecurrence.weekly'); } },
  { value: 'monthly', get label() { return tr('taskRecurrence.monthly'); } },
  { value: 'quarterly', get label() { return tr('taskRecurrence.quarterly'); } },
  { value: 'semiannual', get label() { return tr('taskRecurrence.semiannual'); } },
  { value: 'yearly', get label() { return tr('taskRecurrence.yearly'); } },
];

export const TASK_RECURRENCE_LABELS = optionsToLabelMap(TASK_RECURRENCE_OPTIONS);

/* ════════════════════════════════════════════════════════════════════════════
   SUPPORT TICKETS — consolidated from the ticket + client-portal page inlined maps.

   Enum *values* are taken verbatim from the backend Form Request — do NOT rename:
     - Ticket status:           StoreTicketRequest in:open,in_progress,waiting_on_client,resolved,closed
     - Ticket priority:         StoreTicketRequest in:low,medium,high,urgent
     - Ticket visibility_scope: StoreTicketRequest in:internal_only,assigned_client_only,company_all_clients
   ════════════════════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────────────────
   Ticket — status
   ────────────────────────────────────────────────────────────────────────── */

export const TICKET_STATUS_OPTIONS = [
  { value: 'open', get label() { return tr('ticketStatus.open'); } },
  { value: 'in_progress', get label() { return tr('ticketStatus.in_progress'); } },
  { value: 'waiting_on_client', get label() { return tr('ticketStatus.waiting_on_client'); } },
  { value: 'resolved', get label() { return tr('ticketStatus.resolved'); } },
  { value: 'closed', get label() { return tr('ticketStatus.closed'); } },
];

export const TICKET_STATUS_LABELS = optionsToLabelMap(TICKET_STATUS_OPTIONS);

export const TICKET_STATUS_BADGE_COLOR = {
  open: 'blue',
  in_progress: 'yellow',
  waiting_on_client: 'yellow',
  resolved: 'green',
  closed: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Ticket — priority
   ────────────────────────────────────────────────────────────────────────── */

export const TICKET_PRIORITY_OPTIONS = [
  { value: 'low', get label() { return tr('ticketPriority.low'); } },
  { value: 'medium', get label() { return tr('ticketPriority.medium'); } },
  { value: 'high', get label() { return tr('ticketPriority.high'); } },
  { value: 'urgent', get label() { return tr('ticketPriority.urgent'); } },
];

export const TICKET_PRIORITY_LABELS = optionsToLabelMap(TICKET_PRIORITY_OPTIONS);

export const TICKET_PRIORITY_BADGE_COLOR = {
  low: 'gray',
  medium: 'blue',
  high: 'yellow',
  urgent: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Ticket — visibility scope
   ────────────────────────────────────────────────────────────────────────── */

export const TICKET_VISIBILITY_SCOPE_OPTIONS = [
  { value: 'internal_only', get label() { return tr('ticketVisibilityScope.internal_only'); } },
  { value: 'assigned_client_only', get label() { return tr('ticketVisibilityScope.assigned_client_only'); } },
  { value: 'company_all_clients', get label() { return tr('ticketVisibilityScope.company_all_clients'); } },
];

export const TICKET_VISIBILITY_SCOPE_LABELS = optionsToLabelMap(TICKET_VISIBILITY_SCOPE_OPTIONS);

export const TICKET_VISIBILITY_SCOPE_BADGE_COLOR = {
  internal_only: 'gray',
  assigned_client_only: 'blue',
  company_all_clients: 'green',
};

/* ════════════════════════════════════════════════════════════════════════════
   HR PORTAL — consolidated from the per-page inlined status/type/color maps.

   Until now HrEmployeeList, LeaveList, AttendanceList/Tab, ShiftRoster, GoalsList,
   ReviewsList/Details, IncentivesList/Details each inlined their own
   `statusColors` / `statusLabels` / `*_COLORS` / `*_OPTIONS` with CONFLICTING
   colors. These are the single source of truth. Enum *values* are taken verbatim
   from the backend Form Requests / models — do NOT rename them:
     - Employee status:   StoreHrEmployeeRequest in:active,inactive,on_leave,probation
     - Leave status:      StoreLeaveRequestRequest in:pending,approved,rejected,cancelled
     - Leave duration:    StoreLeaveRequestRequest duration_type in:full_day,multiple,first_half,second_half
     - Leave type:        free string (StoreLeaveRequestRequest leave_type) — org-defined; common presets below
     - Attendance status: StoreAttendanceRecordRequest in:present,absent,half_day,late,on_leave,day_off,holiday
     - Attendance source: StoreAttendanceRecordRequest working_from in:office,home,remote
     - Shift type:        free string (StoreShiftRosterRequest shift_type) — common presets below
     - Goal status:       StoreGoalRequest in:Not Started,In Progress,On Track,At Risk,On Hold,Completed,Not met,Cancelled,Failed
     - Goal type:         StoreGoalRequest in:Monthly,Quarterly,Annual
     - Goal priority:     StoreGoalRequest in:Low,Medium,High,Critical
     - Goal category:     StoreGoalRequest in:Performance,Professional Development,Learning & Growth,Team Collaboration,Company Alignment
     - Goal approval:     goals.approval_status string default 'Pending' (Pending/Accepted/Rejected; 'Approved' is the pre-rename spelling)
     - Key-result status: subset of goal status (Not Started/In Progress/Completed)
     - Incentive type:    StoreHrIncentiveRequest in:Bonus,Commission,Performance Award,Spot Bonus,Referral Bonus,Sales Incentive,Other
     - Incentive status:  StoreHrIncentiveRequest in:Pending,Approved,Rejected,Paid
     - Review type:       StoreHrReviewRequest in:Annual Review,Mid-Year Review,Probation Review,360° Review,Performance Improvement Plan
     - Review status:     StoreHrReviewRequest in:Pending,In Progress,Completed,Overdue,Cancelled

   NOTE on values: HR uses Title-Case *values* for goals/incentives/reviews (the
   backend `in:` rules store Title Case literally) but snake_case values for
   employee/leave/attendance. Both are reproduced verbatim — do NOT normalize.

   Canonical color decisions where the old inlined maps DISAGREED:
     - GOAL status Completed:    'green'  (canonical "completed = green") —
                                  GoalsList had 'blue', Incentive/Review details had 'navy'.
     - INCENTIVE status Paid:    'green'  (paid = success, matches DEAL_LIFECYCLE paid:green) —
                                  EmployeeIncentiveDetails had 'navy'.
     - REVIEW status Pending:    'yellow' (matches leave/incentive Pending:yellow) —
                                  EmployeeReviewDetails had 'gray'.
   The per-employee "assignment" status seen on the Incentives/Reviews list rows
   (Active/Archived/etc.) is a DIFFERENT concept than the record status and is
   represented by HR_ASSIGNMENT_STATUS_BADGE_COLOR below.
   ════════════════════════════════════════════════════════════════════════════ */

/* ──────────────────────────────────────────────────────────────────────────
   HR Employee — status
   ────────────────────────────────────────────────────────────────────────── */

export const HR_EMPLOYEE_STATUS_OPTIONS = [
  { value: 'active', get label() { return tr('hrEmployeeStatus.active'); } },
  { value: 'inactive', get label() { return tr('hrEmployeeStatus.inactive'); } },
  { value: 'on_leave', get label() { return tr('hrEmployeeStatus.on_leave'); } },
  { value: 'probation', get label() { return tr('hrEmployeeStatus.probation'); } },
];

export const HR_EMPLOYEE_STATUS_LABELS = optionsToLabelMap(HR_EMPLOYEE_STATUS_OPTIONS);

export const HR_EMPLOYEE_STATUS_BADGE_COLOR = {
  active: 'green',
  inactive: 'gray',
  on_leave: 'yellow',
  probation: 'blue',
};

// Status badge for an employee. The stored employment status is unchanged, but
// an "active" hire who hasn't accepted their invite yet reads "Invited" (or
// "Invite expired") so they don't look like a working account.
export function hrEmployeeStatusBadge(employee) {
  const status = employee?.status;
  if (status === 'active' && employee?.account_status === 'invited') {
    return { label: tr('hrEmployeeStatus.invited'), color: 'yellow', replaced: true };
  }
  if (status === 'active' && employee?.account_status === 'invite_expired') {
    return { label: tr('hrEmployeeStatus.inviteExpired'), color: 'red', replaced: true };
  }
  return {
    label: HR_EMPLOYEE_STATUS_LABELS[status] || status,
    color: HR_EMPLOYEE_STATUS_BADGE_COLOR[status] || 'gray',
    replaced: false,
  };
}

/* ──────────────────────────────────────────────────────────────────────────
   Leave — status
   ────────────────────────────────────────────────────────────────────────── */

export const LEAVE_STATUS_OPTIONS = [
  { value: 'pending', get label() { return tr('leaveStatus.pending'); } },
  { value: 'approved', get label() { return tr('leaveStatus.approved'); } },
  { value: 'rejected', get label() { return tr('leaveStatus.rejected'); } },
  { value: 'cancelled', get label() { return tr('leaveStatus.cancelled'); } },
];

export const LEAVE_STATUS_LABELS = optionsToLabelMap(LEAVE_STATUS_OPTIONS);

export const LEAVE_STATUS_BADGE_COLOR = {
  pending: 'yellow',
  approved: 'green',
  rejected: 'red',
  cancelled: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Leave — duration type
   ────────────────────────────────────────────────────────────────────────── */

export const LEAVE_DURATION_OPTIONS = [
  { value: 'full_day', get label() { return tr('leaveDuration.full_day'); } },
  { value: 'multiple', get label() { return tr('leaveDuration.multiple'); } },
  { value: 'first_half', get label() { return tr('leaveDuration.first_half'); } },
  { value: 'second_half', get label() { return tr('leaveDuration.second_half'); } },
];

export const LEAVE_DURATION_LABELS = optionsToLabelMap(LEAVE_DURATION_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Leave — type
   Free string on the backend (leave_type, org-defined). These are the common
   presets surfaced as a starting set; the actual list is loaded from /leave-types.
   ────────────────────────────────────────────────────────────────────────── */

export const LEAVE_TYPE_OPTIONS = [
  { value: 'Sick Leave', get label() { return tr('leaveType.Sick Leave'); } },
  { value: 'Casual Leave', get label() { return tr('leaveType.Casual Leave'); } },
  { value: 'Annual Leave', get label() { return tr('leaveType.Annual Leave'); } },
  { value: 'Maternity Leave', get label() { return tr('leaveType.Maternity Leave'); } },
  { value: 'Paternity Leave', get label() { return tr('leaveType.Paternity Leave'); } },
  { value: 'Unpaid Leave', get label() { return tr('leaveType.Unpaid Leave'); } },
];

export const LEAVE_TYPE_LABELS = optionsToLabelMap(LEAVE_TYPE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Attendance — status
   ────────────────────────────────────────────────────────────────────────── */

export const ATTENDANCE_STATUS_OPTIONS = [
  { value: 'present', get label() { return tr('attendanceStatus.present'); } },
  { value: 'absent', get label() { return tr('attendanceStatus.absent'); } },
  { value: 'half_day', get label() { return tr('attendanceStatus.half_day'); } },
  { value: 'late', get label() { return tr('attendanceStatus.late'); } },
  { value: 'on_leave', get label() { return tr('attendanceStatus.on_leave'); } },
  { value: 'day_off', get label() { return tr('attendanceStatus.day_off'); } },
  { value: 'holiday', get label() { return tr('attendanceStatus.holiday'); } },
];

export const ATTENDANCE_STATUS_LABELS = optionsToLabelMap(ATTENDANCE_STATUS_OPTIONS);

export const ATTENDANCE_STATUS_BADGE_COLOR = {
  present: 'green',
  absent: 'red',
  half_day: 'blue',
  late: 'yellow',
  on_leave: 'gray',
  day_off: 'orange',
  holiday: 'yellow',
};

/* ──────────────────────────────────────────────────────────────────────────
   Attendance — working-from source
   ────────────────────────────────────────────────────────────────────────── */

export const ATTENDANCE_SOURCE_OPTIONS = [
  { value: 'office', get label() { return tr('attendanceSource.office'); } },
  { value: 'home', get label() { return tr('attendanceSource.home'); } },
  { value: 'remote', get label() { return tr('attendanceSource.remote'); } },
];

export const ATTENDANCE_SOURCE_LABELS = optionsToLabelMap(ATTENDANCE_SOURCE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Shift roster — shift type
   Free string on the backend (shift_type). These are the common presets used by
   ShiftRoster/BulkShiftAssign. SHORT_LABELS are the calendar-cell abbreviations.
   ────────────────────────────────────────────────────────────────────────── */

export const SHIFT_TYPE_OPTIONS = [
  { value: 'day_off', get label() { return tr('shiftType.day_off'); } },
  { value: 'general', get label() { return tr('shiftType.general'); } },
  { value: 'morning', get label() { return tr('shiftType.morning'); } },
  { value: 'evening', get label() { return tr('shiftType.evening'); } },
  { value: 'night', get label() { return tr('shiftType.night'); } },
];

export const SHIFT_TYPE_LABELS = optionsToLabelMap(SHIFT_TYPE_OPTIONS);

export const SHIFT_TYPE_SHORT_LABELS = {
  get general() { return tr('shiftTypeShort.general'); },
  get morning() { return tr('shiftTypeShort.morning'); },
  get evening() { return tr('shiftTypeShort.evening'); },
  get night() { return tr('shiftTypeShort.night'); },
  get day_off() { return tr('shiftTypeShort.day_off'); },
};

export const SHIFT_TYPE_BADGE_COLOR = {
  general: 'green',
  morning: 'blue',
  evening: 'purple',
  night: 'gray',
  day_off: 'orange',
};

/* ──────────────────────────────────────────────────────────────────────────
   Goal — status  (Title-Case values)
   Completed canonicalized to 'green' (was 'blue'/'navy' across pages).
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_STATUS_OPTIONS = [
  { value: 'Not Started', get label() { return tr('goalStatus.Not Started'); } },
  { value: 'In Progress', get label() { return tr('goalStatus.In Progress'); } },
  { value: 'On Track', get label() { return tr('goalStatus.On Track'); } },
  { value: 'At Risk', get label() { return tr('goalStatus.At Risk'); } },
  { value: 'On Hold', get label() { return tr('goalStatus.On Hold'); } },
  { value: 'Completed', get label() { return tr('goalStatus.Completed'); } },
  { value: 'Not met', get label() { return tr('goalStatus.Not met'); } },
  { value: 'Cancelled', get label() { return tr('goalStatus.Cancelled'); } },
  { value: 'Failed', get label() { return tr('goalStatus.Failed'); } },
];

export const GOAL_STATUS_LABELS = optionsToLabelMap(GOAL_STATUS_OPTIONS);

export const GOAL_STATUS_BADGE_COLOR = {
  'Not Started': 'gray',
  'In Progress': 'blue',
  'On Track': 'green',
  'At Risk': 'yellow',
  'On Hold': 'orange',
  Completed: 'green',
  'Not met': 'orange',
  Cancelled: 'red',
  Failed: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Goal — how progress is measured (metric_type)
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_METRIC_TYPE_OPTIONS = [
  { value: 'percentage', get label() { return tr('goalMetricType.percentage'); } },
  { value: 'checklist', get label() { return tr('goalMetricType.checklist'); } },
  { value: 'yes_no', get label() { return tr('goalMetricType.yes_no'); } },
  { value: 'key_results', get label() { return tr('goalMetricType.key_results'); } },
  { value: 'linked', get label() { return tr('goalMetricType.linked'); } },
];

export const GOAL_METRIC_TYPE_LABELS = optionsToLabelMap(GOAL_METRIC_TYPE_OPTIONS);

export const GOAL_VISIBILITY_OPTIONS = [
  { value: 'Private', get label() { return tr('goalVisibility.Private'); } },
  { value: 'Team visible', get label() { return tr('goalVisibility.Team visible'); } },
];

export const GOAL_REMINDER_OPTIONS = [
  { value: '', get label() { return tr('goalReminder.empty'); } },
  { value: 'Weekly', get label() { return tr('goalReminder.Weekly'); } },
  { value: 'Bi-weekly', get label() { return tr('goalReminder.Bi-weekly'); } },
  { value: 'Monthly', get label() { return tr('goalReminder.Monthly'); } },
  { value: 'Custom', get label() { return tr('goalReminder.Custom'); } },
];

/* ──────────────────────────────────────────────────────────────────────────
   Goal — key-result status (subset of goal status)
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_KEY_RESULT_STATUS_OPTIONS = [
  { value: 'Not Started', get label() { return tr('goalKeyResultStatus.Not Started'); } },
  { value: 'In Progress', get label() { return tr('goalKeyResultStatus.In Progress'); } },
  { value: 'Completed', get label() { return tr('goalKeyResultStatus.Completed'); } },
];

export const GOAL_KEY_RESULT_STATUS_LABELS = optionsToLabelMap(GOAL_KEY_RESULT_STATUS_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Goal — type
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_TYPE_OPTIONS = [
  { value: 'Monthly', get label() { return tr('goalType.Monthly'); } },
  { value: 'Quarterly', get label() { return tr('goalType.Quarterly'); } },
  { value: 'Annual', get label() { return tr('goalType.Annual'); } },
];

export const GOAL_TYPE_LABELS = optionsToLabelMap(GOAL_TYPE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Goal — priority  (Title-Case values; distinct from snake-case TASK/DEAL priority)
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_PRIORITY_OPTIONS = [
  { value: 'Low', get label() { return tr('goalPriority.Low'); } },
  { value: 'Medium', get label() { return tr('goalPriority.Medium'); } },
  { value: 'High', get label() { return tr('goalPriority.High'); } },
  { value: 'Critical', get label() { return tr('goalPriority.Critical'); } },
];

export const GOAL_PRIORITY_LABELS = optionsToLabelMap(GOAL_PRIORITY_OPTIONS);

export const GOAL_PRIORITY_BADGE_COLOR = {
  Low: 'gray',
  Medium: 'blue',
  High: 'yellow',
  Critical: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Goal — category
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_CATEGORY_OPTIONS = [
  { value: 'Performance', get label() { return tr('goalCategory.Performance'); } },
  { value: 'Professional Development', get label() { return tr('goalCategory.Professional Development'); } },
  { value: 'Learning & Growth', get label() { return tr('goalCategory.Learning & Growth'); } },
  { value: 'Team Collaboration', get label() { return tr('goalCategory.Team Collaboration'); } },
  { value: 'Company Alignment', get label() { return tr('goalCategory.Company Alignment'); } },
];

export const GOAL_CATEGORY_LABELS = optionsToLabelMap(GOAL_CATEGORY_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Goal — approval status  (goals.approval_status, default 'Pending')
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_APPROVAL_OPTIONS = [
  { value: 'Pending', get label() { return tr('goalApproval.Pending'); } },
  { value: 'Accepted', get label() { return tr('goalApproval.Accepted'); } },
  { value: 'Rejected', get label() { return tr('goalApproval.Rejected'); } },
];

export const GOAL_APPROVAL_LABELS = optionsToLabelMap(GOAL_APPROVAL_OPTIONS);

// 'Approved' is the pre-rename spelling of 'Accepted'. Rows migrated by the
// 2026-12-03 backend migration carry 'Accepted', but keep a label for the old
// value so a stale payload still renders instead of a blank badge.
Object.defineProperty(GOAL_APPROVAL_LABELS, 'Approved', {
  enumerable: true,
  configurable: true,
  get: () => tr('goalApproval.Approved'),
});

export const GOAL_APPROVAL_BADGE_COLOR = {
  Pending: 'yellow',
  Accepted: 'green',
  Approved: 'green',
  Rejected: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Incentive — type
   ────────────────────────────────────────────────────────────────────────── */

export const INCENTIVE_TYPE_OPTIONS = [
  { value: 'Bonus', get label() { return tr('incentiveType.Bonus'); } },
  { value: 'Commission', get label() { return tr('incentiveType.Commission'); } },
  { value: 'Performance Award', get label() { return tr('incentiveType.Performance Award'); } },
  { value: 'Spot Bonus', get label() { return tr('incentiveType.Spot Bonus'); } },
  { value: 'Referral Bonus', get label() { return tr('incentiveType.Referral Bonus'); } },
  { value: 'Sales Incentive', get label() { return tr('incentiveType.Sales Incentive'); } },
  { value: 'Other', get label() { return tr('incentiveType.Other'); } },
];

export const INCENTIVE_TYPE_LABELS = optionsToLabelMap(INCENTIVE_TYPE_OPTIONS);

export const INCENTIVE_TYPE_BADGE_COLOR = {
  Bonus: 'blue',
  Commission: 'green',
  'Performance Award': 'yellow',
  'Spot Bonus': 'orange',
  'Referral Bonus': 'blue',
  'Sales Incentive': 'navy',
  Other: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Incentive — status
   Paid canonicalized to 'green' (was 'navy').
   ────────────────────────────────────────────────────────────────────────── */

export const INCENTIVE_STATUS_OPTIONS = [
  { value: 'Pending', get label() { return tr('incentiveStatus.Pending'); } },
  { value: 'Approved', get label() { return tr('incentiveStatus.Approved'); } },
  { value: 'Rejected', get label() { return tr('incentiveStatus.Rejected'); } },
  { value: 'Paid', get label() { return tr('incentiveStatus.Paid'); } },
];

export const INCENTIVE_STATUS_LABELS = optionsToLabelMap(INCENTIVE_STATUS_OPTIONS);

export const INCENTIVE_STATUS_BADGE_COLOR = {
  Pending: 'yellow',
  Approved: 'green',
  Rejected: 'red',
  Paid: 'green',
};

/* ──────────────────────────────────────────────────────────────────────────
   Review — type
   ────────────────────────────────────────────────────────────────────────── */

export const REVIEW_TYPE_OPTIONS = [
  { value: 'Annual Review', get label() { return tr('reviewType.Annual Review'); } },
  { value: 'Mid-Year Review', get label() { return tr('reviewType.Mid-Year Review'); } },
  { value: 'Probation Review', get label() { return tr('reviewType.Probation Review'); } },
  { value: '360° Review', get label() { return tr('reviewType.360° Review'); } },
  { value: 'Performance Improvement Plan', get label() { return tr('reviewType.Performance Improvement Plan'); } },
];

export const REVIEW_TYPE_LABELS = optionsToLabelMap(REVIEW_TYPE_OPTIONS);

/* ──────────────────────────────────────────────────────────────────────────
   Review — status
   Pending canonicalized to 'yellow' (was 'gray').
   ────────────────────────────────────────────────────────────────────────── */

export const REVIEW_STATUS_OPTIONS = [
  { value: 'Pending', get label() { return tr('reviewStatus.Pending'); } },
  { value: 'In Progress', get label() { return tr('reviewStatus.In Progress'); } },
  { value: 'Completed', get label() { return tr('reviewStatus.Completed'); } },
  { value: 'Overdue', get label() { return tr('reviewStatus.Overdue'); } },
  { value: 'Cancelled', get label() { return tr('reviewStatus.Cancelled'); } },
];

export const REVIEW_STATUS_LABELS = optionsToLabelMap(REVIEW_STATUS_OPTIONS);

export const REVIEW_STATUS_BADGE_COLOR = {
  Pending: 'yellow',
  'In Progress': 'blue',
  Completed: 'green',
  Overdue: 'red',
  Cancelled: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Review — rich performance catalogs (overall review)
   ────────────────────────────────────────────────────────────────────────── */

// 5-tone behaviour rating. Each carries the exact background/text hex the
// review card renders as a pill (matches the source product's palette).
export const REVIEW_BEHAVIOR_OPTIONS = [
  { value: 'Outstanding', get label() { return tr('reviewBehavior.Outstanding'); }, bg: '#ECFDF3', text: '#059669' },
  { value: 'Strong', get label() { return tr('reviewBehavior.Strong'); }, bg: '#EBF4E8', text: '#2E6320' },
  { value: 'Solid', get label() { return tr('reviewBehavior.Solid'); }, bg: '#EFF6FF', text: '#2563EB' },
  { value: 'Developing', get label() { return tr('reviewBehavior.Developing'); }, bg: '#FFFBEB', text: '#B45309' },
  { value: 'Needs work', get label() { return tr('reviewBehavior.Needs work'); }, bg: '#FEF2F2', text: '#DC2626' },
];

export const REVIEW_BEHAVIOR_STYLE = REVIEW_BEHAVIOR_OPTIONS.reduce((acc, o) => {
  acc[o.value] = { bg: o.bg, text: o.text };
  return acc;
}, {});

// Chip multi-select catalogs (allow-custom: HR can type a tag not in the list).
export const REVIEW_SOFT_SKILLS_CATALOG = [
  'Communication', 'Collaboration', 'Leadership', 'Problem solving', 'Adaptability',
  'Time management', 'Critical thinking', 'Empathy', 'Creativity', 'Initiative',
  'Accountability', 'Active listening',
];

export const REVIEW_KEY_STRENGTHS_CATALOG = [
  'Technical expertise', 'Reliability', 'Ownership', 'Mentoring', 'Customer focus',
  'Strategic thinking', 'Execution speed', 'Quality of work', 'Positive attitude', 'Cross-team impact',
];

export const REVIEW_IMPROVEMENT_CATALOG = [
  'Delegation', 'Documentation', 'Consistency', 'Stakeholder communication', 'Prioritization',
  'Attention to detail', 'Proactiveness', 'Technical depth', 'Meeting deadlines', 'Conflict resolution',
];

export const REVIEW_PROMOTION_OPTIONS = [
  { value: '', get label() { return tr('reviewPromotion.empty'); } },
  { value: 'Yes', get label() { return tr('reviewPromotion.Yes'); } },
  { value: 'No', get label() { return tr('reviewPromotion.No'); } },
];

// Canonical 1–5 star → rating-string mapping (matches HrReview::starsToRating).
export const REVIEW_RATING_LABELS = {
  get 5() { return tr('reviewRating.5'); },
  get 4() { return tr('reviewRating.4'); },
  get 3() { return tr('reviewRating.3'); },
  get 2() { return tr('reviewRating.2'); },
  get 1() { return tr('reviewRating.1'); },
  get 0() { return tr('reviewRating.0'); },
};

/* ──────────────────────────────────────────────────────────────────────────
   Per-goal review — achieved status
   ────────────────────────────────────────────────────────────────────────── */

export const GOAL_REVIEW_ACHIEVED_OPTIONS = [
  { value: 'Achieved', get label() { return tr('goalReviewAchieved.Achieved'); } },
  { value: 'Partially achieved', get label() { return tr('goalReviewAchieved.Partially achieved'); } },
  { value: 'Not achieved', get label() { return tr('goalReviewAchieved.Not achieved'); } },
];

export const GOAL_REVIEW_ACHIEVED_BADGE_COLOR = {
  Achieved: 'green',
  'Partially achieved': 'yellow',
  'Not achieved': 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   HR per-employee ASSIGNMENT status (Incentives/Reviews list rows)
   This is the rollup status of an employee's assignment within an incentive or
   review (distinct from the record-level status above). Not a single backend
   `in:` rule — it is the union of the values both list pages render.
   ────────────────────────────────────────────────────────────────────────── */

export const HR_ASSIGNMENT_STATUS_BADGE_COLOR = {
  Active: 'navy',
  Pending: 'yellow',
  Paid: 'green',
  Completed: 'green',
  Overdue: 'red',
  Archived: 'gray',
};

/* ──────────────────────────────────────────────────────────────────────────
   Quotations — status, discounts, currency (values mirror the Quote backend)
   ────────────────────────────────────────────────────────────────────────── */

export const QUOTE_STATUS_OPTIONS = [
  { value: 'draft', get label() { return tr('quoteStatus.draft'); } },
  { value: 'sent', get label() { return tr('quoteStatus.sent'); } },
  { value: 'viewed', get label() { return tr('quoteStatus.viewed'); } },
  { value: 'accepted', get label() { return tr('quoteStatus.accepted'); } },
  { value: 'declined', get label() { return tr('quoteStatus.declined'); } },
  { value: 'expired', get label() { return tr('quoteStatus.expired'); } },
  { value: 'converted', get label() { return tr('quoteStatus.converted'); } },
];

export const QUOTE_STATUS_LABELS = optionsToLabelMap(QUOTE_STATUS_OPTIONS);

export const QUOTE_STATUS_BADGE_COLOR = {
  draft: 'gray',
  sent: 'blue',
  viewed: 'navy',
  accepted: 'green',
  declined: 'red',
  expired: 'yellow',
  converted: 'green',
};

export const DISCOUNT_TYPE_OPTIONS = [
  { value: 'percent', get label() { return tr('discountType.percent'); } },
  { value: 'fixed', get label() { return tr('discountType.fixed'); } },
];

/* ──────────────────────────────────────────────────────────────────────────
   Customer Subscriptions — status + billing cycle (values mirror the backend)
   ────────────────────────────────────────────────────────────────────────── */

export const SUBSCRIPTION_STATUS_OPTIONS = [
  { value: 'active', get label() { return tr('subscriptionStatus.active'); } },
  { value: 'paused', get label() { return tr('subscriptionStatus.paused'); } },
  { value: 'cancelled', get label() { return tr('subscriptionStatus.cancelled'); } },
  { value: 'expired', get label() { return tr('subscriptionStatus.expired'); } },
];

export const SUBSCRIPTION_STATUS_LABELS = optionsToLabelMap(SUBSCRIPTION_STATUS_OPTIONS);

export const SUBSCRIPTION_STATUS_BADGE_COLOR = {
  active: 'green',
  paused: 'yellow',
  cancelled: 'gray',
  expired: 'red',
};

export const BILLING_CYCLE_OPTIONS = [
  { value: 'weekly', get label() { return tr('billingCycle.weekly'); } },
  { value: 'monthly', get label() { return tr('billingCycle.monthly'); } },
  { value: 'quarterly', get label() { return tr('billingCycle.quarterly'); } },
  { value: 'yearly', get label() { return tr('billingCycle.yearly'); } },
];

export const BILLING_CYCLE_LABELS = optionsToLabelMap(BILLING_CYCLE_OPTIONS);

// Per-cycle suffix for amount displays (e.g. "$199/mo").
export const BILLING_CYCLE_SUFFIX = {
  weekly: '/wk',
  monthly: '/mo',
  quarterly: '/qtr',
  yearly: '/yr',
};

/* ──────────────────────────────────────────────────────────────────────────
   Marketing — campaign type + status
   Backend: MarketingCampaignController
     type   in:email,social,ads,event,content,webinar,other
     status in:draft,scheduled,active,paused,completed,cancelled
   ────────────────────────────────────────────────────────────────────────── */

export const CAMPAIGN_TYPE_OPTIONS = [
  { value: 'email', get label() { return tr('campaignType.email'); } },
  { value: 'social', get label() { return tr('campaignType.social'); } },
  { value: 'ads', get label() { return tr('campaignType.ads'); } },
  { value: 'event', get label() { return tr('campaignType.event'); } },
  { value: 'content', get label() { return tr('campaignType.content'); } },
  { value: 'webinar', get label() { return tr('campaignType.webinar'); } },
  { value: 'other', get label() { return tr('campaignType.other'); } },
];

export const CAMPAIGN_TYPE_LABELS = optionsToLabelMap(CAMPAIGN_TYPE_OPTIONS);

export const CAMPAIGN_STATUS_OPTIONS = [
  { value: 'draft', get label() { return tr('campaignStatus.draft'); } },
  { value: 'scheduled', get label() { return tr('campaignStatus.scheduled'); } },
  { value: 'active', get label() { return tr('campaignStatus.active'); } },
  { value: 'paused', get label() { return tr('campaignStatus.paused'); } },
  { value: 'completed', get label() { return tr('campaignStatus.completed'); } },
  { value: 'cancelled', get label() { return tr('campaignStatus.cancelled'); } },
];

export const CAMPAIGN_STATUS_LABELS = optionsToLabelMap(CAMPAIGN_STATUS_OPTIONS);

export const CAMPAIGN_STATUS_BADGE_COLOR = {
  draft: 'gray',
  scheduled: 'blue',
  active: 'green',
  paused: 'yellow',
  completed: 'navy',
  cancelled: 'red',
};

/* ──────────────────────────────────────────────────────────────────────────
   Marketing — ad platform + status
   Backend: AdCampaignController
     platform in:google,meta,linkedin,tiktok,x,other
     status   in:draft,active,paused,completed
   ────────────────────────────────────────────────────────────────────────── */

export const AD_PLATFORM_OPTIONS = [
  { value: 'google', get label() { return tr('adPlatform.google'); } },
  { value: 'meta', get label() { return tr('adPlatform.meta'); } },
  { value: 'linkedin', get label() { return tr('adPlatform.linkedin'); } },
  { value: 'tiktok', get label() { return tr('adPlatform.tiktok'); } },
  { value: 'x', get label() { return tr('adPlatform.x'); } },
  { value: 'other', get label() { return tr('adPlatform.other'); } },
];

export const AD_PLATFORM_LABELS = optionsToLabelMap(AD_PLATFORM_OPTIONS);

export const AD_STATUS_OPTIONS = [
  { value: 'draft', get label() { return tr('adStatus.draft'); } },
  { value: 'active', get label() { return tr('adStatus.active'); } },
  { value: 'paused', get label() { return tr('adStatus.paused'); } },
  { value: 'completed', get label() { return tr('adStatus.completed'); } },
];

export const AD_STATUS_LABELS = optionsToLabelMap(AD_STATUS_OPTIONS);

export const AD_STATUS_BADGE_COLOR = {
  draft: 'gray',
  active: 'green',
  paused: 'yellow',
  completed: 'navy',
};

/* ──────────────────────────────────────────────────────────────────────────
   Marketing — social channel + post status
   Backend: SocialAccountController (channel), SocialPostController (status)
   ────────────────────────────────────────────────────────────────────────── */

export const SOCIAL_CHANNEL_OPTIONS = [
  { value: 'facebook', get label() { return tr('socialChannel.facebook'); } },
  { value: 'instagram', get label() { return tr('socialChannel.instagram'); } },
  { value: 'linkedin', get label() { return tr('socialChannel.linkedin'); } },
  { value: 'twitter', get label() { return tr('socialChannel.twitter'); } },
  { value: 'youtube', get label() { return tr('socialChannel.youtube'); } },
  { value: 'email', get label() { return tr('socialChannel.email'); } },
  { value: 'other', get label() { return tr('socialChannel.other'); } },
];

export const SOCIAL_CHANNEL_LABELS = optionsToLabelMap(SOCIAL_CHANNEL_OPTIONS);

export const SOCIAL_POST_STATUS_OPTIONS = [
  { value: 'draft', get label() { return tr('socialPostStatus.draft'); } },
  { value: 'scheduled', get label() { return tr('socialPostStatus.scheduled'); } },
  { value: 'published', get label() { return tr('socialPostStatus.published'); } },
];

export const SOCIAL_POST_STATUS_LABELS = optionsToLabelMap(SOCIAL_POST_STATUS_OPTIONS);

export const SOCIAL_POST_STATUS_BADGE_COLOR = { draft: 'gray', scheduled: 'yellow', published: 'green' };

/* ──────────────────────────────────────────────────────────────────────────
   Marketing — form status
   Backend: MarketingFormController status in:active,inactive
   ────────────────────────────────────────────────────────────────────────── */

export const FORM_STATUS_OPTIONS = [
  { value: 'active', get label() { return tr('formStatus.active'); } },
  { value: 'inactive', get label() { return tr('formStatus.inactive'); } },
];

export const FORM_STATUS_LABELS = optionsToLabelMap(FORM_STATUS_OPTIONS);

export const FORM_STATUS_BADGE_COLOR = { active: 'green', inactive: 'gray' };

export const CURRENCY_OPTIONS = [
  { value: 'USD', get label() { return tr('currency.USD'); } },
  { value: 'EUR', get label() { return tr('currency.EUR'); } },
  { value: 'GBP', get label() { return tr('currency.GBP'); } },
  { value: 'CAD', get label() { return tr('currency.CAD'); } },
  { value: 'AUD', get label() { return tr('currency.AUD'); } },
  { value: 'AED', get label() { return tr('currency.AED'); } },
  { value: 'INR', get label() { return tr('currency.INR'); } },
  { value: 'SGD', get label() { return tr('currency.SGD'); } },
  { value: 'JPY', get label() { return tr('currency.JPY'); } },
  { value: 'CNY', get label() { return tr('currency.CNY'); } },
];
