import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Bulk editor for a group of fields: edit several at once and commit them in a
 * single save (one API call + one refetch) instead of the per-field inline
 * editors. Sends only the fields the user actually changed; blanks normalize to
 * null. Supports text/number/date/datetime-local inputs, selects, and toggles.
 *
 * Shared across CRM record detail pages. `fields` = [{ key, label, type, options,
 * validator, placeholder }]. `error` renders a top-level save error.
 */
export default function SectionEditor({ fields, record, onSave, onCancel, saving, error }) {
  const { t } = useTranslation('records');
  const initial = useMemo(() => {
    const draft = {};
    fields.forEach((f) => {
      const raw = record?.[f.key];
      if (f.type === 'toggle') draft[f.key] = !!raw;
      else if (f.type === 'datetime-local') draft[f.key] = raw ? String(raw).slice(0, 16) : '';
      else draft[f.key] = raw ?? '';
    });
    return draft;
  }, [fields, record]);

  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState({});

  const setField = (key, val) => {
    setDraft((d) => ({ ...d, [key]: val }));
    setErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
  };

  const handleSave = () => {
    const errs = {};
    fields.forEach((f) => {
      if (f.validator) {
        const msg = f.validator(draft[f.key]);
        if (msg) errs[f.key] = msg;
      }
    });
    if (Object.keys(errs).length) { setErrors(errs); return; }

    // Send only the fields the user actually changed; normalize blanks to null.
    const changes = {};
    fields.forEach((f) => {
      if (f.type === 'toggle') {
        if (!!draft[f.key] !== !!initial[f.key]) changes[f.key] = !!draft[f.key];
        return;
      }
      const next = draft[f.key] === '' ? null : draft[f.key];
      const orig = initial[f.key] === '' ? null : initial[f.key];
      if (next !== orig) changes[f.key] = next;
    });
    onSave(changes);
  };

  const fieldClass = 'w-full text-sm border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500';

  return (
    <div className="space-y-3">
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      {fields.map((f) => (
        <div key={f.key}>
          <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-0.5">{f.label}</p>
          {f.type === 'toggle' ? (
            <button
              type="button"
              onClick={() => setField(f.key, !draft[f.key])}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${draft[f.key] ? 'bg-rose-500' : 'bg-slate-200'}`}
              aria-label={f.label}
            >
              <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${draft[f.key] ? 'translate-x-5' : 'translate-x-1'}`} />
            </button>
          ) : f.options ? (
            <select value={draft[f.key]} onChange={(e) => setField(f.key, e.target.value)} className={fieldClass}>
              {!f.options.find((o) => o.value === '') && <option value="">—</option>}
              {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea
              value={draft[f.key]}
              onChange={(e) => setField(f.key, e.target.value)}
              placeholder={f.placeholder}
              rows={3}
              className={fieldClass}
            />
          ) : (
            <input
              type={f.type || 'text'}
              value={draft[f.key]}
              onChange={(e) => setField(f.key, e.target.value)}
              placeholder={f.placeholder}
              className={fieldClass}
            />
          )}
          {errors[f.key] && <p className="mt-1 text-[11px] text-rose-600">{errors[f.key]}</p>}
        </div>
      ))}
      <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-md bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-60"
        >
          {saving ? t('common:actions.saving') : t('fields.saveChanges')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          {t('common:actions.cancel')}
        </button>
      </div>
    </div>
  );
}
