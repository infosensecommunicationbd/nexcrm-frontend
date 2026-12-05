/**
 * Single source of truth for field-type metadata. Both DynamicFormFields
 * and DynamicDetailFields import from here so one change propagates.
 *
 * Also home to the table-cell formatter used by definition-driven columns
 * (useDefinitionColumns). Kept JSX-free on purpose: this is a `.js` module and
 * Vite only runs the JSX transform on `.jsx` files.
 */
import { createElement } from 'react';
import i18n from '../../i18n';
import { formatCurrency, formatDate, formatDateTime, humanize } from '../../utils/formatters';
import { formatPhoneDisplay } from '../../utils/phoneFormat';
import {
  BILLING_CYCLE_LABELS,
  COMPANY_INDUSTRY_LABELS,
  COMPANY_TYPE_LABELS,
  DEAL_LIFECYCLE_LABELS,
  DEAL_PIPELINE_LABELS,
  DEAL_PRIORITY_LABELS,
  DEAL_STAGE_LABELS,
  GOAL_CATEGORY_LABELS,
  GOAL_METRIC_TYPE_LABELS,
  GOAL_PRIORITY_LABELS,
  GOAL_STATUS_LABELS,
  GOAL_TYPE_LABELS,
  HR_EMPLOYEE_STATUS_LABELS,
  LEAD_SOURCE_LABELS,
  LEAD_STAGE_LABELS,
  LEAD_STATUS_LABELS,
  LEAVE_DURATION_LABELS,
  LEAVE_STATUS_LABELS,
  LIFECYCLE_STAGE_LABELS,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  PROJECT_VISIBILITY_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_RECURRENCE_LABELS,
  TASK_STATUS_LABELS,
  TASK_VISIBILITY_LABELS,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_VISIBILITY_SCOPE_LABELS,
} from '../../constants/crmOptions';

export const FIELD_TYPE_META = {
  text:            { label: 'Single line text', labelKey: 'fieldTypes.text',  icon: 'T' },
  textarea:        { label: 'Multi-line text', labelKey: 'fieldTypes.textarea',   icon: '¶' },
  number:          { label: 'Number', labelKey: 'fieldTypes.number',            icon: '#' },
  currency:        { label: 'Currency', labelKey: 'fieldTypes.currency',          icon: '$' },
  email:           { label: 'Email', labelKey: 'fieldTypes.email',             icon: '@' },
  phone:           { label: 'Phone', labelKey: 'fieldTypes.phone',             icon: '☎' },
  url:             { label: 'URL', labelKey: 'fieldTypes.url',               icon: '↗' },
  date:            { label: 'Date', labelKey: 'fieldTypes.date',              icon: '📅' },
  dropdown_single: { label: 'Dropdown (single)', labelKey: 'fieldTypes.dropdown_single', icon: '▾' },
  dropdown_multi:  { label: 'Dropdown (multi)', labelKey: 'fieldTypes.dropdown_multi',  icon: '▾▾' },
  checkbox:        { label: 'Checkbox', labelKey: 'fieldTypes.checkbox',          icon: '☑' },
};

export const FIELD_TYPE_OPTIONS = Object.entries(FIELD_TYPE_META).map(([value, meta]) => ({
  value,
  label: meta.label,
  labelKey: meta.labelKey,
}));

export function defaultValueForType(type) {
  switch (type) {
    case 'checkbox':
      return false;
    case 'dropdown_multi':
      return [];
    case 'number':
    case 'currency':
    default:
      return '';
  }
}

export function formatDisplay(type, value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  switch (type) {
    case 'checkbox':
      return value ? i18n.t('common:actions.yes') : i18n.t('common:actions.no');
    case 'dropdown_multi':
      return Array.isArray(value) ? value.join(', ') : String(value);
    case 'currency':
      return typeof value === 'number'
        ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
        : String(value);
    default:
      return String(value);
  }
}

// ---------------------------------------------------------------------------
// Table-cell rendering for definition-driven columns (useDefinitionColumns).
// ---------------------------------------------------------------------------

const EMPTY = '—';

/**
 * Label maps for system enum fields, keyed by field_key. Entity-specific maps
 * (status / priority differ per record type) live in ENTITY_LABEL_MAPS and win
 * over these generic ones.
 */
const GENERIC_LABEL_MAPS = {
  lifecycle_stage: LIFECYCLE_STAGE_LABELS,
  lead_status: LEAD_STATUS_LABELS,
  lead_source: LEAD_SOURCE_LABELS,
  source: LEAD_SOURCE_LABELS,
  original_source: LEAD_SOURCE_LABELS,
  industry: COMPANY_INDUSTRY_LABELS,
  company_type: COMPANY_TYPE_LABELS,
  pipeline: DEAL_PIPELINE_LABELS,
  lifecycle_status: DEAL_LIFECYCLE_LABELS,
  visibility_scope: TICKET_VISIBILITY_SCOPE_LABELS,
  billing_cycle: BILLING_CYCLE_LABELS,
  metric_type: GOAL_METRIC_TYPE_LABELS,
};

const ENTITY_LABEL_MAPS = {
  lead: { stage: LEAD_STAGE_LABELS, status: LEAD_STAGE_LABELS },
  deal: { stage: DEAL_STAGE_LABELS, priority: DEAL_PRIORITY_LABELS, status: DEAL_LIFECYCLE_LABELS },
  project: { status: PROJECT_STATUS_LABELS, priority: PROJECT_PRIORITY_LABELS, visibility: PROJECT_VISIBILITY_LABELS },
  task: { status: TASK_STATUS_LABELS, priority: TASK_PRIORITY_LABELS, visibility: TASK_VISIBILITY_LABELS, recurrence: TASK_RECURRENCE_LABELS },
  ticket: { status: TICKET_STATUS_LABELS, priority: TICKET_PRIORITY_LABELS },
  hr_employee: { status: HR_EMPLOYEE_STATUS_LABELS, employment_status: HR_EMPLOYEE_STATUS_LABELS },
  leave_request: { status: LEAVE_STATUS_LABELS, duration_type: LEAVE_DURATION_LABELS },
  goal: { status: GOAL_STATUS_LABELS, priority: GOAL_PRIORITY_LABELS, goal_type: GOAL_TYPE_LABELS, category: GOAL_CATEGORY_LABELS },
};

/**
 * System field keys whose values are enum slugs rather than free text — these
 * get humanised (snake_case → Title Case) when no label map covers the value.
 */
const ENUM_LIKE_KEYS = new Set([
  'status', 'priority', 'stage', 'pipeline', 'type', 'visibility', 'source', 'lead_source',
  'original_source', 'lead_status', 'lifecycle_stage', 'lifecycle_status', 'preferred_contact_method',
  'industry', 'company_type', 'billing_cycle', 'metric_type', 'recurrence', 'employment_status',
  'employment_type', 'duration_type', 'gender', 'marital_status', 'payment_method', 'direction',
  'outcome', 'category', 'goal_type', 'approval_status', 'visibility_scope', 'role',
]);

/** The curated label map for a system field, if one exists. */
export function defaultLabelMapFor(entityType, fieldKey) {
  return ENTITY_LABEL_MAPS[entityType]?.[fieldKey] || GENERIC_LABEL_MAPS[fieldKey] || null;
}

function isBlank(value) {
  return value === null || value === undefined || value === ''
    || (Array.isArray(value) && value.length === 0);
}

function objectToText(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(objectToText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    return value.name ?? value.label ?? value.title ?? value.full_name ?? value.email ?? '';
  }
  return String(value);
}

function optionLabelMap(definition) {
  const map = {};
  for (const opt of definition?.options || []) {
    if (typeof opt === 'string') map[opt] = opt;
    else if (opt && opt.value !== undefined) map[opt.value] = opt.label ?? String(opt.value);
  }
  return map;
}

function looksLikeSlug(value) {
  return typeof value === 'string' && /^[a-z0-9]+(?:[_-][a-z0-9]+)+$/.test(value);
}

/**
 * Turn a system enum-ish string into its display label: explicit map → curated
 * map → humanised slug → raw value.
 */
function enumLabel(definition, value, labelMap) {
  if (typeof value !== 'string') return objectToText(value);
  const key = definition?.field_key;
  const map = labelMap || defaultLabelMapFor(definition?.entity_type, key);
  if (map && map[value] !== undefined) return map[value];
  if (looksLikeSlug(value) || (definition?.is_system && ENUM_LIKE_KEYS.has(key))) return humanize(value);
  return value;
}

function formatNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/**
 * Plain-text rendering of a field value (used for CSV export and titles).
 *
 * @param {object} definition  the field definition ({ field_key, field_type, options, is_system, entity_type })
 * @param {*} value            the raw value read from the row
 * @param {{ labels?: Record<string,string> }} [opts]  explicit label map for this field's values
 */
export function fieldValueToText(definition, value, opts = {}) {
  if (isBlank(value)) return '';
  const type = definition?.field_type || 'text';
  const labelMap = opts.labels || null;

  switch (type) {
    case 'checkbox':
    case 'boolean':
      return value === true || value === 1 || value === '1' || value === 'true' ? i18n.t('common:actions.yes') : i18n.t('common:actions.no');
    case 'number':
      return formatNumber(value);
    case 'currency':
      return formatCurrency(Number(value), definition?.currency || 'USD');
    case 'percent':
      return `${formatNumber(value)}%`;
    case 'date':
      return formatDate(value);
    case 'datetime':
      return formatDateTime(value);
    case 'dropdown_single':
    case 'select': {
      const map = optionLabelMap(definition);
      return map[value] ?? enumLabel(definition, value, labelMap);
    }
    case 'dropdown_multi':
    case 'multiselect': {
      const map = optionLabelMap(definition);
      const list = Array.isArray(value) ? value : String(value).split(',').map((v) => v.trim()).filter(Boolean);
      return list.map((v) => map[v] ?? objectToText(v)).join(', ');
    }
    case 'phone':
      return formatPhoneDisplay(objectToText(value));
    case 'url':
    case 'email':
      return objectToText(value);
    case 'textarea':
    case 'text':
    default:
      if (Array.isArray(value) || typeof value === 'object') return objectToText(value);
      if (typeof value === 'boolean') return value ? i18n.t('common:actions.yes') : i18n.t('common:actions.no');
      return definition?.is_system || labelMap ? enumLabel(definition, String(value), labelMap) : String(value);
  }
}

/**
 * React node rendering of a field value for a DataTable cell.
 * Text is truncated with a `title` tooltip; URLs become external links that
 * don't trigger the row click; everything empty renders as "—".
 */
export function formatFieldValue(definition, value, opts = {}) {
  if (isBlank(value)) return EMPTY;
  const type = definition?.field_type || 'text';
  const text = fieldValueToText(definition, value, opts);
  if (text === '') return EMPTY;

  if (type === 'url') {
    const href = /^https?:\/\//i.test(text) ? text : `https://${text}`;
    return createElement('a', {
      href,
      target: '_blank',
      rel: 'noreferrer',
      title: text,
      onClick: (e) => e.stopPropagation(),
      className: 'block max-w-[220px] truncate text-primary-600 hover:text-primary-700 hover:underline',
    }, text);
  }

  if (type === 'textarea' || type === 'text' || type === 'dropdown_multi' || type === 'multiselect') {
    return createElement('span', { title: text, className: 'block max-w-[240px] truncate' }, text);
  }

  return text;
}
