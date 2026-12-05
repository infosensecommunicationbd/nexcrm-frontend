/**
 * useDefinitionColumns — turn a record type's field definitions (built-in
 * system fields + org custom fields, from GET /field-definitions) into extra
 * DataTable column defs so "Edit Columns" can offer every field a record has,
 * not just the handful the page hard-codes.
 *
 *   const defCols = useDefinitionColumns('contact', columns);
 *   const effectiveColumns = useMemo(() => [...columns, ...defCols], [columns, defCols]);
 *
 * Emitted columns are hidden by default (they show up unchecked in the column
 * manager), never sortable (the API can't sort on them), and carry `group`
 * ('More Fields' for system fields, 'Custom Fields' for org fields) so the
 * manager can section them. A definition already covered by a base column
 * (same key, or a known alias such as first_name → full_name) is skipped so a
 * page never grows a duplicate "Email" column.
 *
 * Kept JSX-free: this is a `.js` module (Vite only JSX-transforms `.jsx`).
 */
import { useMemo, useRef } from 'react';
import useFieldDefinitions from './useFieldDefinitions';
import { fieldValueToText, formatFieldValue } from './fieldTypeRegistry';
import i18n from '../../i18n';

/**
 * A definition key is "covered" when a base column has the same key, or one
 * of these alias keys (the page renders that field under a different name).
 */
/** Stable empty result so DataTable's `[columns]` effect never re-fires for "no extra columns". */
const EMPTY_COLUMNS = Object.freeze([]);

const COVERAGE_ALIASES = {
  first_name: ['full_name', 'name'],
  last_name: ['full_name', 'name'],
  company_id: ['company'],
  owner_id: ['creator', 'owner'],
  created_by: ['creator', 'owner'],
  assigned_to: ['assignee'],
  contact_id: ['contact'],
  project_id: ['project'],
  manager_id: ['manager'],
};

function personName(obj) {
  if (!obj || typeof obj !== 'object') return null;
  if (obj.name) return obj.name;
  if (obj.full_name) return obj.full_name;
  const parts = [obj.first_name, obj.last_name].filter(Boolean);
  return parts.length ? parts.join(' ') : (obj.title ?? obj.label ?? obj.email ?? null);
}

/** Relation lookups for `*_id` system keys — read the eager-loaded object. */
const RELATION_RESOLVERS = {
  company_id: (row) => row.company?.name ?? row.company_name ?? null,
  owner_id: (row) => row.creator?.name ?? row.owner?.name ?? personName(row.creator) ?? personName(row.owner),
  created_by: (row) => row.creator?.name ?? row.owner?.name ?? personName(row.creator) ?? personName(row.owner),
  assigned_to: (row) => row.assignee?.name ?? row.assigned_user?.name ?? personName(row.assignee) ?? personName(row.assigned_user),
  contact_id: (row) => (row.contact ? personName(row.contact) : null),
  project_id: (row) => row.project?.name ?? row.project_name ?? null,
  milestone_id: (row) => row.milestone?.name ?? row.milestone_name ?? null,
  manager_id: (row) => row.manager?.name ?? personName(row.manager),
  client_user_id: (row) => row.client_user?.name ?? personName(row.client_user),
  section_id: (row) => row.section?.name ?? null,
};

/** Generic fallback for any other `foo_id`: row.foo → name/title, else row.foo_name. */
function genericRelation(row, fieldKey) {
  const base = fieldKey.slice(0, -3);
  const rel = row[base];
  if (rel && typeof rel === 'object') return personName(rel);
  if (row[`${base}_name`] !== undefined) return row[`${base}_name`];
  return null;
}

function readValue(definition, row, getResolver) {
  if (!row) return null;
  const key = definition.field_key;
  const override = getResolver?.(key);
  if (typeof override === 'function') return override(row);

  if (!definition.is_system) {
    return row.custom_fields?.[key] ?? null;
  }

  if (RELATION_RESOLVERS[key]) {
    const resolved = RELATION_RESOLVERS[key](row);
    return resolved ?? (row[key] && typeof row[key] === 'object' ? personName(row[key]) : null);
  }
  if (/_id$/.test(key)) {
    const resolved = genericRelation(row, key);
    if (resolved !== null && resolved !== undefined) return resolved;
    // Never print a bare foreign key — it reads as garbage in a table.
    return null;
  }
  return row[key] ?? null;
}

function coveredKeys(baseColumns) {
  const keys = new Set();
  for (const column of baseColumns || []) {
    if (!column || !column.key) continue;
    keys.add(column.key);
    if (column.key.startsWith('cf_')) keys.add(column.key.slice(3));
    if (column.fieldKey) keys.add(column.fieldKey);
  }
  return keys;
}

function isCovered(definition, covered) {
  const key = definition.field_key;
  if (covered.has(key)) return true;
  if (!definition.is_system) return covered.has(`cf_${key}`);
  const aliases = COVERAGE_ALIASES[key] || [];
  return aliases.some((alias) => covered.has(alias));
}

/**
 * Pure builder: definitions + base columns → extra DataTable column defs.
 *
 * @param {Array} definitions   field definitions for one entity type
 * @param {Array} baseColumns   the page's own column defs (used only for coverage)
 * @param {object} options
 * @param {Record<string,(row)=>any>} [options.resolvers]  per-key value overrides
 * @param {Record<string,Record<string,string>>} [options.labels]  per-key value→label maps
 * @param {boolean} [options.includeSystem=true]
 * @param {boolean} [options.includeCustom=true]
 * @param {boolean} [options.hidden=true]   emitted columns start hidden (unchecked in Edit Columns)
 * @param {(key:string)=>Function|undefined} [options.getResolver]  accessor form of `resolvers` (wins)
 * @param {(key:string)=>object|undefined}   [options.getLabels]    accessor form of `labels` (wins)
 */
export function buildDefinitionColumns(definitions, baseColumns = [], options = {}) {
  const {
    includeSystem = true,
    includeCustom = true,
    hidden = true,
  } = options;
  const getResolver = options.getResolver || ((key) => options.resolvers?.[key]);
  const getLabels = options.getLabels || ((key) => options.labels?.[key]);

  const covered = coveredKeys(baseColumns);
  const visible = (definitions || [])
    .filter((d) => d && d.field_key && d.is_visible !== false)
    .filter((d) => (d.is_system ? includeSystem : includeCustom))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || (a.id ?? 0) - (b.id ?? 0));

  const emitted = new Set();
  const columns = [];
  for (const definition of visible) {
    if (isCovered(definition, covered)) continue;
    const key = definition.is_system ? definition.field_key : `cf_${definition.field_key}`;
    if (emitted.has(key)) continue;
    emitted.add(key);

    const read = (row) => readValue(definition, row, getResolver);
    columns.push({
      key,
      label: definition.label || definition.field_key,
      hidden,
      sortable: false,
      group: definition.is_system ? i18n.t('settings:fields.moreFields') : i18n.t('settings:fields.customFieldsGroup'),
      definition,
      render: (_, row) => formatFieldValue(definition, read(row), { labels: getLabels(definition.field_key) }),
      exportValue: (row) => fieldValueToText(definition, read(row), { labels: getLabels(definition.field_key) }),
    });
  }
  return columns;
}

/**
 * Hook form. Skips the definitions fetch when `entityType` is falsy and returns
 * a stable (memoised) array: the reference only changes when the definitions,
 * the set of base column keys, or the include/hidden flags change. `resolvers`
 * and `labels` are read through a ref at render time, so callers may pass
 * inline objects without invalidating the columns every render.
 *
 * @param {string|null} entityType
 * @param {Array} baseColumns
 * @param {object} options  see buildDefinitionColumns
 * @returns {Array} DataTable column defs
 */
export default function useDefinitionColumns(entityType, baseColumns = [], options = {}) {
  const { definitions } = useFieldDefinitions(entityType || null);
  const { includeSystem = true, includeCustom = true, hidden = true } = options;

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const baseKeysSignature = (baseColumns || [])
    .map((column) => (column?.key ? `${column.key}${column.fieldKey ? `:${column.fieldKey}` : ''}` : ''))
    .join('|');

  return useMemo(() => {
    if (!entityType || !definitions || definitions.length === 0) return EMPTY_COLUMNS;
    // Rebuild the coverage set from the signature so the memo does not depend on
    // the (often inline) baseColumns array identity.
    const base = baseKeysSignature
      ? baseKeysSignature.split('|').filter(Boolean).map((entry) => {
        const [key, fieldKey] = entry.split(':');
        return fieldKey ? { key, fieldKey } : { key };
      })
      : [];
    return buildDefinitionColumns(definitions, base, {
      includeSystem,
      includeCustom,
      hidden,
      getResolver: (key) => optionsRef.current?.resolvers?.[key],
      getLabels: (key) => optionsRef.current?.labels?.[key],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, definitions, baseKeysSignature, includeSystem, includeCustom, hidden]);
}
