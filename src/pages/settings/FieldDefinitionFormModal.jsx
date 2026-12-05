import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Input, Modal, Select } from '../../components';
import { FIELD_TYPE_META } from '../../components/custom-fields/fieldTypeRegistry';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';


/**
 * Modal used to create or edit a single field definition.
 *
 * Props:
 *   open
 *   onClose()
 *   entityType   — 'contact' | 'company' | 'deal' | 'plan'
 *   initial      — when editing: existing definition object; null for create
 *   onSubmit(payload)  — async; parent handles the create/update API call
 */
export default function FieldDefinitionFormModal({ open, onClose, entityType, initial, onSubmit }) {
  const { t } = useTranslation('settings');
  const fieldTypeOptions = Object.entries(FIELD_TYPE_META).map(([value, meta]) => ({
    value,
    label: `${meta.icon} ${t(meta.labelKey)}`,
  }));
  const isEdit = !!initial;
  const isSystem = !!initial?.is_system;

  const [form, setForm] = useState(() => emptyForm(entityType));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (open) {
      setForm(initial ? hydrate(initial) : emptyForm(entityType));
      setError(null);
      setFieldErrors({});
    }
  }, [open, initial, entityType]);

  const usesOptions = form.field_type === 'dropdown_single' || form.field_type === 'dropdown_multi';

  const patch = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((fe) => (fe[key] ? { ...fe, [key]: '' } : fe));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // A dropdown needs at least one labeled option. Validate before we flip into
    // the submitting state so this guard catches both the button and the Enter key.
    let cleanedOptions = null;
    if (usesOptions && !isSystem) {
      cleanedOptions = buildUniqueOptions(form.options);
      if (cleanedOptions.length === 0) {
        setError(t('fieldForm.optionRequired'));
        setFieldErrors((fe) => ({ ...fe, options: t('fieldForm.optionLabelRequired') }));
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      const payload = {
        entity_type: entityType,
        label: form.label,
        field_type: form.field_type,
        group_name: form.group_name,
        is_required: form.is_required,
        is_visible: form.is_visible,
      };
      // The field key is auto-generated server-side from the label — never shown to or edited by the user.
      if (usesOptions) {
        // Empty-labeled options dropped + values de-duped (slugify can collide).
        payload.options = cleanedOptions;
      }
      if (isSystem) {
        // System fields only allow toggles + group renaming
        await onSubmit({
          is_required: form.is_required,
          is_visible: form.is_visible,
          group_name: form.group_name,
        });
      } else {
        await onSubmit(payload);
      }
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'field' }));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={isEdit ? (isSystem ? t('fieldForm.editSystemTitle') : t('fieldForm.editTitle')) : t('fieldForm.addTitle')}
      placement="right"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={submitting || !form.label.trim()}>
            {submitting ? t('common:actions.saving') : isEdit ? t('fieldForm.saveChanges') : t('fieldForm.createField')}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        <Input
          id="label"
          label={t('fieldForm.label')}
          value={form.label}
          onChange={(e) => patch('label', e.target.value)}
          disabled={isSystem}
          error={fieldErrors.label}
          required
        />

        <Select
          id="field_type"
          label={t('fieldForm.fieldType')}
          value={form.field_type}
          onChange={(e) => patch('field_type', e.target.value)}
          options={fieldTypeOptions}
          disabled={isSystem}
        />

        <Input
          id="group_name"
          label={t('fieldForm.group')}
          value={form.group_name}
          onChange={(e) => patch('group_name', e.target.value)}
          placeholder={t('fieldForm.groupPlaceholder')}
        />

        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={form.is_required} onChange={(e) => patch('is_required', e.target.checked)} />
            {t('customFields.required')}
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={form.is_visible} onChange={(e) => patch('is_visible', e.target.checked)} />
            {t('fieldForm.visibleOnForms')}
          </label>
        </div>
        {form.is_required && (
          <p className="-mt-2 text-xs text-slate-500">
            {t('fieldForm.requiredNote')}
          </p>
        )}

        {usesOptions && !isSystem && (
          <OptionsEditor options={form.options} error={fieldErrors.options} onChange={(opts) => patch('options', opts)} />
        )}
      </form>
    </Modal>
  );
}

function OptionsEditor({ options, onChange, error }) {
  const { t } = useTranslation('settings');
  const addOption = () => {
    onChange([...options, { label: '', value: '' }]);
  };

  const updateOption = (index, patch) => {
    const next = options.map((o, i) => {
      if (i !== index) return o;
      const merged = { ...o, ...patch };
      // Auto-derive the value from the label ONLY for never-saved options.
      // Renaming a saved option keeps its stored value (records point at it).
      if (patch.label !== undefined && !o.saved_value) {
        merged.value = slugify(patch.label);
      }
      return merged;
    });
    onChange(next);
  };

  const removeOption = (index) => {
    onChange(options.filter((_, i) => i !== index));
  };

  const move = (index, dir) => {
    const to = index + dir;
    if (to < 0 || to >= options.length) return;
    const next = [...options];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('fieldForm.options')}</h4>
        <button type="button" onClick={addOption} className="text-xs font-medium text-primary-600 hover:text-primary-700">
          {t('fieldForm.addOption')}
        </button>
      </div>
      {options.length === 0 ? (
        <p className="text-xs text-slate-400">{t('fieldForm.noOptions')}</p>
      ) : (
        <ul className="space-y-2">
          {options.map((opt, index) => (
            <li key={index} className="flex items-center gap-2">
              <input
                type="text"
                value={opt.label}
                onChange={(e) => updateOption(index, { label: e.target.value })}
                placeholder={t('fieldForm.optionLabel')}
                aria-label={t('fieldForm.optionLabelAria', { n: index + 1 })}
                className="flex-1 rounded-md border border-slate-200 px-2 py-1 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              <span className="font-mono text-[10px] text-slate-400">{opt.value || '—'}</span>
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label={t('fieldForm.moveOptionUp', { n: index + 1 })} className="text-slate-400 hover:text-primary-600 disabled:opacity-30">▲</button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === options.length - 1} aria-label={t('fieldForm.moveOptionDown', { n: index + 1 })} className="text-slate-400 hover:text-primary-600 disabled:opacity-30">▼</button>
              <button type="button" onClick={() => removeOption(index)} aria-label={t('fieldForm.removeOption', { n: index + 1 })} className="text-slate-400 hover:text-red-600">×</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function slugify(input) {
  return String(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
}

// Drop blank-labeled options and guarantee unique values — two labels that
// slugify to the same key (e.g. "In Progress" / "in-progress") get _2, _3 …
function buildUniqueOptions(options) {
  const seen = new Set();
  const out = [];
  for (const o of options) {
    const label = (o.label || '').trim();
    if (!label) continue;
    // Prefer the already-stored value (saved options) so renames never orphan
    // record data; only brand-new options derive a value from their label.
    const base = o.saved_value || o.value || slugify(label) || 'option';
    let value = base;
    let n = 2;
    while (seen.has(value)) value = `${base}_${n++}`;
    seen.add(value);
    out.push({ value, label });
  }
  return out;
}

function emptyForm(entityType) {
  return {
    entity_type: entityType,
    label: '',
    field_key: '',
    field_type: 'text',
    group_name: 'Custom',
    is_required: false,
    is_visible: true,
    options: [],
  };
}

function hydrate(def) {
  return {
    entity_type: def.entity_type,
    label: def.label || '',
    field_key: def.field_key || '',
    field_type: def.field_type || 'text',
    group_name: def.group_name || 'General',
    is_required: !!def.is_required,
    is_visible: !!def.is_visible,
    // Stamp saved_value so a later label edit never rewrites the stored value —
    // records hold these values; regenerating them would orphan saved data.
    options: Array.isArray(def.options)
      ? def.options.map((o) => ({ ...o, saved_value: o.value }))
      : [],
  };
}
