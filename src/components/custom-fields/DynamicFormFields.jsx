import { useMemo } from 'react';
import { Input, Select, Textarea, DatePicker, MultiSelect, Checkbox, LoadingState } from '..';
import useFieldDefinitions from './useFieldDefinitions';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

/**
 * DynamicFormFields — the shared renderer for every CRM create/edit form.
 *
 * Props:
 *   entityType  — 'contact' | 'company' | 'deal' | 'plan'
 *   values      — flat form state object. Top-level keys map to real columns
 *                 (first_name, email, title, ...). Custom fields live under
 *                 `values.custom_fields[field_key]`.
 *   onChange    — (nextValues) => void  — called with the FULL next values object.
 *   errors      — validation errors. Top-level keyed by system field name.
 *                 Custom fields keyed under `errors.custom_fields` OR flat keys
 *                 like `'custom_fields.linkedin_url'` (Laravel style). Both are read.
 *   mode        — 'create' | 'edit' (reserved for future read-only rules)
 */
export default function DynamicFormFields({
  entityType,
  values = {},
  onChange,
  errors = {},
  mode = 'create',
  customOnly = false,
  definitions: definitionsProp = null,
  columns = 2,
  groupHeaders = true,
}) {
  const { t } = useTranslation('settings');
  // When a caller supplies definitions (e.g. the public invite-accept page, which
  // can't hit the authenticated /field-definitions endpoint), render from those and
  // skip the fetch entirely by passing a falsy entityType to the hook.
  const fetched = useFieldDefinitions(definitionsProp ? null : entityType);
  const definitions = definitionsProp ?? fetched.definitions;
  const loading = definitionsProp ? false : fetched.loading;
  const error = definitionsProp ? null : fetched.error;

  const visibleDefinitions = useMemo(
    () => definitions.filter((d) => d.is_visible && (!customOnly || !d.is_system)),
    [definitions, customOnly]
  );

  // Group by group_name. "General" always first, then alphabetical.
  const groups = useMemo(() => {
    const map = new Map();
    for (const def of visibleDefinitions) {
      const key = def.group_name || i18n.t('settings:fields.customGroup');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(def);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    }
    const ordered = [];
    if (map.has('General')) {
      ordered.push(['General', map.get('General')]);
      map.delete('General');
    }
    [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach((entry) => ordered.push(entry));
    return ordered;
  }, [visibleDefinitions]);

  const patchTop = (key, value) => {
    onChange?.({ ...values, [key]: value });
  };

  const patchCustom = (key, value) => {
    const nextCustom = { ...(values.custom_fields || {}), [key]: value };
    onChange?.({ ...values, custom_fields: nextCustom });
  };

  const readValue = (def) => {
    if (def.is_system) {
      return values[def.field_key];
    }
    return values.custom_fields?.[def.field_key];
  };

  const errorFor = (def) => {
    if (def.is_system) {
      return errors[def.field_key];
    }
    return (
      errors?.custom_fields?.[def.field_key] ||
      errors?.[`custom_fields.${def.field_key}`]
    );
  };

  if (loading && definitions.length === 0) {
    return <LoadingState message={t('fields.loading')} />;
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  if (groups.length === 0) {
    if (customOnly) return null; // silent — no custom fields for this entity
    return <p className="text-sm text-slate-400">{t('fields.noneDefined')}</p>;
  }

  return (
    <div className="space-y-6">
      {groups.map(([groupName, defs]) => (
        <section key={groupName} className="space-y-4">
          {groupHeaders && groups.length > 1 && (
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{groupName}</h4>
          )}
          <div className={columns === 1 ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
            {defs.map((def) => (
              <FieldInput
                key={def.id}
                definition={def}
                value={readValue(def)}
                onChange={(next) => (def.is_system ? patchTop(def.field_key, next) : patchCustom(def.field_key, next))}
                error={normalizeError(errorFor(def))}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function normalizeError(err) {
  if (!err) return undefined;
  if (Array.isArray(err)) return err[0];
  return err;
}

function FieldInput({ definition, value, onChange, error }) {
  const { t } = useTranslation('settings');
  const common = {
    id: `field-${definition.id}`,
    label: definition.label,
    required: definition.is_required,
    error,
  };

  const options = (definition.options || []).map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  switch (definition.field_type) {
    case 'textarea':
      return (
        <div className="sm:col-span-2">
          <Textarea {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        </div>
      );

    case 'number':
      return (
        <Input
          {...common}
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );

    case 'currency':
      return (
        <Input
          {...common}
          type="number"
          step="0.01"
          min="0"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0.00"
        />
      );

    case 'email':
      return <Input {...common} type="email" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;

    case 'phone':
      return <Input {...common} type="tel" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;

    case 'url':
      return <Input {...common} type="url" placeholder="https://..." value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;

    case 'date':
      return <DatePicker {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;

    case 'dropdown_single':
      return (
        <Select
          {...common}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          options={[{ value: '', label: t('fields.selectPlaceholder') }, ...options]}
        />
      );

    case 'dropdown_multi':
      return (
        <MultiSelect
          {...common}
          options={options}
          value={Array.isArray(value) ? value : []}
          onChange={onChange}
        />
      );

    case 'checkbox':
      return (
        <div className="flex items-center gap-2 pt-6">
          <Checkbox
            id={common.id}
            checked={!!value}
            onChange={(e) => onChange(e.target.checked)}
          />
          <label htmlFor={common.id} className="text-sm text-slate-700">
            {definition.label}
            {definition.is_required && <span className="ms-0.5 text-red-500">*</span>}
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      );

    case 'text':
    default:
      return <Input {...common} type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}
