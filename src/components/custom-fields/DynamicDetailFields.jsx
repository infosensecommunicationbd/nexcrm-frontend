import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Select, Textarea, DatePicker, MultiSelect, Checkbox } from '..';
import Tooltip from '../ui/Tooltip';
import useFieldDefinitions from './useFieldDefinitions';
import { formatDisplay } from './fieldTypeRegistry';

/**
 * DynamicDetailFields — read-only display of custom fields on detail pages,
 * with click-to-edit per field.
 *
 * Props:
 *   entityType — 'contact' | 'company' | 'deal' | 'plan'
 *   record     — the entity record (API shape: includes `custom_fields` map)
 *   onSave     — async (nextCustomFields) => void
 *                Called with { [field_key]: newValue } — only the one field
 *                that was just edited. Parent should PUT to the entity API.
 *
 * System fields are NOT rendered here — the detail page already shows them
 * in its own layout. We only render `is_system=false && is_visible=true` fields.
 */
export default function DynamicDetailFields({ entityType, record, onSave, readOnly = false }) {
  const { t } = useTranslation('settings');
  const { definitions, loading } = useFieldDefinitions(entityType);
  const [editingKey, setEditingKey] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  const customDefinitions = useMemo(
    () => definitions.filter((d) => !d.is_system && d.is_visible).sort((a, b) => a.sort_order - b.sort_order),
    [definitions]
  );

  const groups = useMemo(() => {
    const map = new Map();
    for (const def of customDefinitions) {
      const key = def.group_name || t('fields.customGroup');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(def);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [customDefinitions]);

  if (loading && definitions.length === 0) {
    return null;
  }

  if (customDefinitions.length === 0) {
    return null;
  }

  const currentValue = (def) => record?.custom_fields?.[def.field_key] ?? null;

  const startEdit = (def) => {
    setEditingKey(def.field_key);
    setDraft(currentValue(def));
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setDraft(null);
  };

  const commitEdit = async (def) => {
    setSaving(true);
    try {
      await onSave?.({ [def.field_key]: draft });
      setEditingKey(null);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {groups.map(([groupName, defs]) => (
        <section key={groupName}>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{groupName}</h3>
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <dl className="divide-y divide-slate-100">
              {defs.map((def) => {
                const isEditing = editingKey === def.field_key;
                const value = currentValue(def);
                const display = formatDisplay(def.field_type, value);

                return (
                  <div key={def.id} className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-3 sm:gap-3">
                    <dt className="text-sm font-medium text-slate-600">{def.label}</dt>
                    <dd className="text-sm text-slate-900 sm:col-span-2">
                      {isEditing ? (
                        <div className="space-y-2">
                          <EditInput definition={def} value={draft} onChange={setDraft} />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => commitEdit(def)} disabled={saving}>
                              {saving ? t('common:actions.saving') : t('common:actions.save')}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={cancelEdit} disabled={saving}>
                              {t('common:actions.cancel')}
                            </Button>
                          </div>
                        </div>
                      ) : readOnly ? (
                        <span className="block px-1 py-0.5">
                          {display || <span className="text-slate-400">{t('fields.notSet')}</span>}
                        </span>
                      ) : (
                        <Tooltip title={t('fields.clickToEdit')}>
                          <button
                            type="button"
                            onClick={() => startEdit(def)}
                            className="w-full rounded px-1 py-0.5 text-start hover:bg-slate-50"
                          >
                            {display || <span className="text-slate-400">{t('fields.notSet')}</span>}
                          </button>
                        </Tooltip>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </section>
      ))}
    </div>
  );
}

function EditInput({ definition, value, onChange }) {
  const { t } = useTranslation('settings');
  const options = (definition.options || []).map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const id = `edit-${definition.id}`;

  switch (definition.field_type) {
    case 'textarea':
      return <Textarea id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return <Input id={id} type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'currency':
      return <Input id={id} type="number" step="0.01" min="0" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="0.00" />;
    case 'email':
      return <Input id={id} type="email" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'phone':
      return <Input id={id} type="tel" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'url':
      return <Input id={id} type="url" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'date':
      return <DatePicker id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'dropdown_single':
      return (
        <Select
          id={id}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          options={[{ value: '', label: t('fields.selectPlaceholder') }, ...options]}
        />
      );
    case 'dropdown_multi':
      return <MultiSelect id={id} options={options} value={Array.isArray(value) ? value : []} onChange={onChange} />;
    case 'checkbox':
      return (
        <div className="flex items-center gap-2">
          <Checkbox id={id} checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          <span className="text-sm text-slate-700">{value ? t('common:actions.yes') : t('common:actions.no')}</span>
        </div>
      );
    case 'text':
    default:
      return <Input id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}
