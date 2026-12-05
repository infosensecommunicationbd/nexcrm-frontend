import { useMemo } from 'react';
import useFieldDefinitions from './useFieldDefinitions';
import i18n from '../../i18n';

/**
 * Reads an entity's SYSTEM (mandatory) field definitions and exposes their
 * admin-controlled Required/Visible state so a create/edit form can honor the
 * toggles set in Settings → Custom Fields.
 *
 * System fields are hard-coded inputs in each modal (name, email, dates, pickers…),
 * so this composes with <DynamicFormFields customOnly> which handles the custom
 * (non-system) fields separately — no overlap.
 *
 * @param {string} entityType         e.g. 'contact', 'meeting'
 * @param {string[]} essentialKeys    field keys that are required by the backend and
 *                                     therefore always visible + required (toggles ignored)
 * @returns {{
 *   loading: boolean,
 *   config: Record<string, { visible: boolean, required: boolean, essential: boolean }>,
 *   isVisible: (key: string) => boolean,
 *   isRequired: (key: string) => boolean,
 * }}
 */
export default function useSystemFieldConfig(entityType, essentialKeys = []) {
  const { definitions, loading } = useFieldDefinitions(entityType);
  const essentialCsv = essentialKeys.join(',');

  return useMemo(() => {
    const config = {};
    for (const d of definitions) {
      if (!d.is_system) continue;
      const essential = essentialKeys.includes(d.field_key);
      config[d.field_key] = {
        visible: essential ? true : !!d.is_visible,
        required: essential ? true : !!d.is_required,
        essential,
      };
    }

    // Client-side required check for the built-in (system) fields this form renders.
    // Only checks keys actually present in the form's own state, so a field marked
    // required that this form does not collect can never block submission (mirrors
    // the backend's present-only rule).
    const missingRequired = (values) => {
      const errs = {};
      if (!values || typeof values !== 'object') return errs;
      for (const [key, cfg] of Object.entries(config)) {
        if (!cfg.required) continue;
        if (!Object.prototype.hasOwnProperty.call(values, key)) continue;
        const v = values[key];
        const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
        if (empty) errs[key] = i18n.t('settings:fields.fieldRequired', { label: labelFor(definitions, key) });
      }
      return errs;
    };

    return {
      loading,
      config,
      // Unknown / not-yet-loaded key → visible (safe default: never hide an input
      // just because its definition hasn't loaded or isn't registered).
      isVisible: (key) => (config[key] ? config[key].visible : true),
      isRequired: (key) => (config[key] ? config[key].required : false),
      missingRequired,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definitions, loading, entityType, essentialCsv]);
}

function labelFor(definitions, key) {
  const def = definitions.find((d) => d.field_key === key);
  return def?.label || key;
}
