import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Badge, Button, Checkbox, Modal, LoadingState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import marketingService from '../../services/marketingService';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { FORM_STATUS_OPTIONS, FORM_STATUS_BADGE_COLOR, withAllOption } from '../../constants/crmOptions';
import i18n from '../../i18n';

const statusFilterOptions = withAllOption(FORM_STATUS_OPTIONS.map((o) => ({ ...o, label: i18n.t(`marketing:enums.formStatus.${o.value}`, { defaultValue: o.label }) })), i18n.t('marketing:forms.allStatuses'));
const formStatusLabel = (v) => i18n.t(`marketing:enums.formStatus.${v}`, { defaultValue: v });
const statusColors = FORM_STATUS_BADGE_COLOR;

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

// Field catalogue — the palette the builder offers. `kind` drives which editors
// and which preview/public renderer a field uses.
const FIELD_TYPES = [
  { type: 'text', labelKey: 'enums.formFieldType.text', icon: 'T', kind: 'input' },
  { type: 'textarea', labelKey: 'enums.formFieldType.textarea', icon: '¶', kind: 'input' },
  { type: 'email', labelKey: 'enums.formFieldType.email', icon: '@', kind: 'input' },
  { type: 'phone', labelKey: 'enums.formFieldType.phone', icon: '☎', kind: 'input' },
  { type: 'number', labelKey: 'enums.formFieldType.number', icon: '#', kind: 'input' },
  { type: 'url', labelKey: 'enums.formFieldType.url', icon: '🔗', kind: 'input' },
  { type: 'date', labelKey: 'enums.formFieldType.date', icon: '📅', kind: 'input' },
  { type: 'select', labelKey: 'enums.formFieldType.select', icon: '▾', kind: 'choice' },
  { type: 'radio', labelKey: 'enums.formFieldType.radio', icon: '◉', kind: 'choice' },
  { type: 'checkboxes', labelKey: 'enums.formFieldType.checkboxes', icon: '☑', kind: 'choice' },
  { type: 'checkbox', labelKey: 'enums.formFieldType.checkbox', icon: '✔', kind: 'bool' },
  { type: 'heading', labelKey: 'enums.formFieldType.heading', icon: 'H', kind: 'layout' },
  { type: 'paragraph', labelKey: 'enums.formFieldType.paragraph', icon: '≡', kind: 'layout' },
];
const META = Object.fromEntries(FIELD_TYPES.map((t) => [t.type, t]));
const kindOf = (t) => META[t]?.kind || 'input';
const hasPlaceholder = (t) => kindOf(t) === 'input';
const hasOptions = (t) => kindOf(t) === 'choice';
const isLayout = (t) => kindOf(t) === 'layout';

export function emptyForm() {
  return {
    name: '', description: '', status: 'active',
    fields: [
      { label: i18n.t('marketing:fields.name'), type: 'text', required: true },
      { label: i18n.t('marketing:fields.email'), type: 'email', required: true },
    ],
    settings: { submit_label: '', success_message: '', redirect_url: '', create_contact: false, create_lead: false },
  };
}
export function fromForm(f) {
  return {
    name: f.name || '',
    description: f.description || '',
    status: f.status || 'active',
    fields: (f.fields || []).map((x) => ({
      label: x.label || '',
      type: x.type || 'text',
      required: !!x.required,
      placeholder: x.placeholder || '',
      help: x.help || '',
      width: x.width === 'half' ? 'half' : 'full',
      options: Array.isArray(x.options) ? x.options : [],
    })),
    settings: {
      submit_label: f.settings?.submit_label || '',
      success_message: f.settings?.success_message || '',
      redirect_url: f.settings?.redirect_url || '',
      create_contact: !!f.settings?.create_contact,
      create_lead: !!f.settings?.create_lead,
    },
  };
}

/* Read-only render of a single field, used by the builder's Preview tab. */
function PreviewField({ f }) {
  const { t: tr } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const t = f.type;
  if (t === 'heading') return <h3 className="text-base font-semibold text-slate-900">{f.label || tr('formBuilder.headingFallback')}</h3>;
  if (t === 'paragraph') return <p className="text-sm text-slate-600">{f.label || tr('formBuilder.textBlockFallback')}</p>;
  const lbl = (
    <label className="mb-1 block text-sm font-medium text-slate-700">
      {f.label || tr('formBuilder.untitledFallback')}{f.required ? <span className="text-red-500"> *</span> : null}
    </label>
  );
  const help = f.help ? <p className="mt-1 text-xs text-slate-400">{f.help}</p> : null;
  const opts = (f.options || []).filter(Boolean);
  let control;
  if (t === 'textarea') control = <textarea rows={3} disabled placeholder={f.placeholder} className={inputClass} />;
  else if (t === 'select') control = <select disabled className={inputClass}><option>{f.placeholder || tr('formBuilder.choosePlaceholder')}</option>{opts.map((o, i) => <option key={i}>{o}</option>)}</select>;
  else if (t === 'radio') control = <div className="space-y-1">{(opts.length ? opts : [tr('formBuilder.optionDefault', { number: 1 })]).map((o, i) => <label key={i} className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" disabled />{o}</label>)}</div>;
  else if (t === 'checkboxes') control = <div className="space-y-1">{(opts.length ? opts : [tr('formBuilder.optionDefault', { number: 1 })]).map((o, i) => <label key={i} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled />{o}</label>)}</div>;
  else if (t === 'checkbox') return <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" disabled className="mt-0.5" /><span>{f.label}{f.required ? <span className="text-red-500"> *</span> : null}</span></label>;
  else control = <input type={t === 'number' ? 'number' : t === 'date' ? 'date' : 'text'} disabled placeholder={f.placeholder} className={inputClass} />;
  return <div>{lbl}{control}{help}</div>;
}

export function FormModal({ initial, onClose, onSaved }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const isEdit = Boolean(initial.id);
  const [form, setForm] = useState(initial);
  const [tab, setTab] = useState('build'); // build | preview
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(''); // '' | 'full' | 'fields'
  const [aiError, setAiError] = useState(null);

  const toBuilderField = (x) => ({
    label: x.label || '', type: x.type || 'text', required: !!x.required,
    placeholder: x.placeholder || '', help: x.help || '',
    width: x.width === 'half' ? 'half' : 'full',
    options: Array.isArray(x.options) ? x.options : [],
  });
  const runAi = async (mode) => {
    if (!aiPrompt.trim()) { setAiError(t('formBuilder.aiPromptRequired')); return; }
    setAiError(null); setAiBusy(mode);
    try {
      const res = await marketingService.aiGenerateForm(aiPrompt.trim(), mode);
      const d = res.data || {};
      const newFields = (d.fields || []).map(toBuilderField);
      if (mode === 'fields') {
        if (!newFields.length) { setAiError(t('formBuilder.aiNoFields')); return; }
        setForm((f) => ({ ...f, fields: [...f.fields, ...newFields] }));
      } else {
        setForm((f) => ({
          ...f,
          name: d.name || f.name,
          description: d.description || f.description,
          status: 'active',
          fields: newFields.length ? newFields : f.fields,
          settings: {
            submit_label: d.settings?.submit_label || '',
            success_message: d.settings?.success_message || '',
            redirect_url: f.settings.redirect_url || '',
          },
        }));
      }
      setAiPrompt('');
      setTab('build');
    } catch (err) { setAiError(getErrorMessage(err, { fallback: t('formBuilder.aiFailedFallback') })); }
    finally { setAiBusy(''); }
  };

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setSetting = (k, v) => setForm((f) => ({ ...f, settings: { ...f.settings, [k]: v } }));
  const setField = (i, patch) => setForm((f) => ({ ...f, fields: f.fields.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));
  const addField = (type) => setForm((f) => ({
    ...f,
    fields: [...f.fields, { label: isLayout(type) ? (type === 'heading' ? t('formBuilder.sectionHeadingDefault') : t('formBuilder.descriptiveTextDefault')) : '', type, required: false, placeholder: '', help: '', width: 'full', options: hasOptions(type) ? [t('formBuilder.optionDefault', { number: 1 }), t('formBuilder.optionDefault', { number: 2 })] : [] }],
  }));
  const removeField = (i) => setForm((f) => ({ ...f, fields: f.fields.filter((_, idx) => idx !== i) }));
  const duplicateField = (i) => setForm((f) => { const c = { ...f.fields[i] }; const next = [...f.fields]; next.splice(i + 1, 0, c); return { ...f, fields: next }; });
  const moveField = (i, dir) => setForm((f) => {
    const j = i + dir; if (j < 0 || j >= f.fields.length) return f;
    const next = [...f.fields]; [next[i], next[j]] = [next[j], next[i]]; return { ...f, fields: next };
  });
  const setOption = (fi, oi, v) => setForm((f) => ({ ...f, fields: f.fields.map((x, idx) => idx === fi ? { ...x, options: x.options.map((o, k) => (k === oi ? v : o)) } : x) }));
  const addOption = (fi) => setForm((f) => ({ ...f, fields: f.fields.map((x, idx) => idx === fi ? { ...x, options: [...(x.options || []), t('formBuilder.optionDefault', { number: (x.options?.length || 0) + 1 })] } : x) }));
  const removeOption = (fi, oi) => setForm((f) => ({ ...f, fields: f.fields.map((x, idx) => idx === fi ? { ...x, options: x.options.filter((_, k) => k !== oi) } : x) }));

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) return setError(t('formBuilder.nameRequired'));
    const fields = form.fields.filter((x) => (x.label || '').trim());
    if (fields.length === 0) return setError(t('formBuilder.atLeastOneField'));
    const badChoice = fields.find((x) => hasOptions(x.type) && (x.options || []).filter((o) => o.trim()).length === 0);
    if (badChoice) return setError(t('formBuilder.fieldNeedsOption', { label: badChoice.label }));
    try {
      setSaving(true);
      const settings = {
        submit_label: form.settings.submit_label?.trim() || null,
        success_message: form.settings.success_message?.trim() || null,
        redirect_url: form.settings.redirect_url?.trim() || null,
        create_contact: !!form.settings.create_contact,
        create_lead: !!form.settings.create_lead,
      };
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        status: form.status,
        fields: fields.map((x) => ({
          label: x.label.trim(),
          type: x.type,
          required: isLayout(x.type) ? false : !!x.required,
          placeholder: hasPlaceholder(x.type) ? (x.placeholder?.trim() || null) : null,
          help: !isLayout(x.type) ? (x.help?.trim() || null) : null,
          width: x.width === 'half' ? 'half' : 'full',
          options: hasOptions(x.type) ? (x.options || []).map((o) => o.trim()).filter(Boolean) : undefined,
        })),
        settings,
      };
      if (isEdit) await marketingService.updateForm(initial.id, payload);
      else await marketingService.createForm(payload);
      onSaved(isEdit);
    } catch (err) { setError(getErrorMessage(err, { action: 'save', entity: 'the form' })); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? t('formBuilder.edit') : t('formBuilder.create')} size="xl" placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? t('shared.saveChanges') : t('formBuilder.create')}</Button>
        </div>
      )}>
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

        {/* Tabs */}
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
          {[['build', t('formBuilder.buildTab')], ['preview', t('formBuilder.previewTab')]].map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`flex-1 rounded-md px-3 py-1.5 font-medium transition-colors ${tab === k ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{lbl}</button>
          ))}
        </div>

        {tab === 'preview' ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-lg font-bold text-slate-900">{form.name || t('formBuilder.untitledForm')}</h2>
            {form.description ? <p className="mt-1 text-sm text-slate-600">{form.description}</p> : null}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {form.fields.filter((f) => (f.label || '').trim()).map((f, i) => (
                <div key={i} className={f.width === 'half' ? 'sm:col-span-1' : 'sm:col-span-2'}><PreviewField f={f} /></div>
              ))}
            </div>
            <button type="button" disabled className="mt-5 w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white opacity-90">
              {form.settings.submit_label?.trim() || t('formBuilder.submitDefault')}
            </button>
          </div>
        ) : (
          <>
            {/* Build with AI */}
            <div className="rounded-xl border border-primary-100 bg-primary-50/50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <svg className="h-4 w-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
                </svg>
                <p className="text-sm font-semibold text-slate-800">{t('formBuilder.buildWithAi')}</p>
              </div>
              <textarea rows={2} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={t('formBuilder.aiPlaceholder')}
                className={inputClass} />
              {aiError ? <p className="mt-1 text-xs text-red-600">{aiError}</p> : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => runAi('full')} disabled={!!aiBusy}>{aiBusy === 'full' ? t('formBuilder.generating') : t('formBuilder.generateForm')}</Button>
                <Button size="sm" variant="secondary" onClick={() => runAi('fields')} disabled={!!aiBusy}>{aiBusy === 'fields' ? t('formBuilder.adding') : t('formBuilder.addFields')}</Button>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">{t('formBuilder.aiNote')}</p>
            </div>

            {/* Basic info */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className={labelClass}>{t('formBuilder.formName')}</label><input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('formBuilder.formNamePlaceholder')} className={inputClass} /></div>
              <div className="sm:col-span-2"><label className={labelClass}>{t('fields.description')} <span className="font-normal text-slate-400">{t('formBuilder.descriptionHint')}</span></label><textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} className={inputClass} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={form.status === 'active'} onChange={(e) => set('status', e.target.checked ? 'active' : 'inactive')} />
              {t('formBuilder.activeAccepting')}
            </label>

            {/* Fields */}
            <div>
              <label className={labelClass}>{t('formBuilder.fieldsLabel')}</label>
              <div className="space-y-3">
                {form.fields.map((f, i) => (
                  <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="flex flex-col">
                        <button type="button" onClick={() => moveField(i, -1)} disabled={i === 0} className="text-slate-300 hover:text-slate-600 disabled:opacity-30" title={t('formBuilder.moveUp')}>▲</button>
                        <button type="button" onClick={() => moveField(i, 1)} disabled={i === form.fields.length - 1} className="text-slate-300 hover:text-slate-600 disabled:opacity-30" title={t('formBuilder.moveDown')}>▼</button>
                      </div>
                      <input value={f.label} onChange={(e) => setField(i, { label: e.target.value })} placeholder={isLayout(f.type) ? t('formBuilder.layoutPlaceholder') : t('formBuilder.fieldLabelPlaceholder')} className={inputClass + ' flex-1'} />
                      <select value={f.type} onChange={(e) => setField(i, { type: e.target.value, options: hasOptions(e.target.value) && !(f.options?.length) ? [t('formBuilder.optionDefault', { number: 1 }), t('formBuilder.optionDefault', { number: 2 })] : f.options })} className="rounded-lg border border-slate-300 px-2 py-2 text-sm">
                        {FIELD_TYPES.map((ft) => <option key={ft.type} value={ft.type}>{t(ft.labelKey)}</option>)}
                      </select>
                      <button type="button" onClick={() => duplicateField(i)} className="px-1 text-slate-400 hover:text-primary-600" title={t('formBuilder.duplicate')}>⧉</button>
                      <button type="button" onClick={() => removeField(i)} className="px-1 text-slate-400 hover:text-red-600" title={t('formBuilder.remove')}>✕</button>
                    </div>

                    {/* Per-field options */}
                    {!isLayout(f.type) && (
                      <div className="mt-2 grid grid-cols-1 gap-2 ps-7 sm:grid-cols-2">
                        {hasPlaceholder(f.type) && (
                          <input value={f.placeholder} onChange={(e) => setField(i, { placeholder: e.target.value })} placeholder={t('formBuilder.placeholderOptional')} className={inputClass + ' text-xs'} />
                        )}
                        <input value={f.help} onChange={(e) => setField(i, { help: e.target.value })} placeholder={t('formBuilder.helpTextOptional')} className={inputClass + ' text-xs'} />
                        <div className="flex items-center gap-4 sm:col-span-2">
                          <label className="flex items-center gap-1.5 text-xs text-slate-600"><Checkbox checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} />{t('formBuilder.required')}</label>
                          <label className="flex items-center gap-1.5 text-xs text-slate-600"><Checkbox checked={f.width === 'half'} onChange={(e) => setField(i, { width: e.target.checked ? 'half' : 'full' })} />{t('formBuilder.halfWidth')}</label>
                        </div>
                      </div>
                    )}

                    {/* Choice options editor */}
                    {hasOptions(f.type) && (
                      <div className="mt-2 space-y-1.5 ps-7">
                        <p className="text-xs font-medium text-slate-500">{t('formBuilder.options')}</p>
                        {(f.options || []).map((o, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <input value={o} onChange={(e) => setOption(i, oi, e.target.value)} className={inputClass + ' text-xs'} />
                            <button type="button" onClick={() => removeOption(i, oi)} className="px-1 text-slate-400 hover:text-red-600" title={t('formBuilder.removeOption')}>✕</button>
                          </div>
                        ))}
                        <button type="button" onClick={() => addOption(i)} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('formBuilder.addOption')}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add-field palette */}
              <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3">
                <p className="mb-2 text-xs font-medium text-slate-500">{t('formBuilder.addFieldTitle')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {FIELD_TYPES.map((ft) => (
                    <button key={ft.type} type="button" onClick={() => addField(ft.type)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700">
                      <span className="text-slate-400">{ft.icon}</span>{t(ft.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Form settings */}
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 text-sm font-medium text-slate-700">{t('formBuilder.afterSubmit')}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className={labelClass + ' text-xs'}>{t('formBuilder.submitButtonLabel')}</label><input value={form.settings.submit_label} onChange={(e) => setSetting('submit_label', e.target.value)} placeholder={t('formBuilder.submitDefault')} className={inputClass} /></div>
                <div><label className={labelClass + ' text-xs'}>{t('formBuilder.redirectUrl')} <span className="font-normal text-slate-400">{t('formBuilder.optional')}</span></label><input value={form.settings.redirect_url} onChange={(e) => setSetting('redirect_url', e.target.value)} placeholder="https://…" className={inputClass} /></div>
                <div className="sm:col-span-2"><label className={labelClass + ' text-xs'}>{t('formBuilder.successMessage')}</label><input value={form.settings.success_message} onChange={(e) => setSetting('success_message', e.target.value)} placeholder={t('formBuilder.successPlaceholder')} className={inputClass} /></div>
              </div>
            </div>

            {/* Lead capture */}
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-1 text-sm font-medium text-slate-700">{t('formBuilder.leadCapture')}</p>
              <p className="mb-2 text-xs text-slate-400">{t('formBuilder.leadCaptureNote')}</p>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={!!form.settings.create_contact} onChange={(e) => setSetting('create_contact', e.target.checked)} />
                  {t('formBuilder.createContactEach')}
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={!!form.settings.create_lead} onChange={(e) => setSetting('create_lead', e.target.checked)} />
                  {t('formBuilder.createLeadEach')}
                </label>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function SubmissionsModal({ form, onClose }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    (async () => {
      try { const res = await marketingService.formSubmissions(form.id); if (active) setRows(res.data || []); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [form.id]);

  const render = (v) => Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? tc('actions.yes') : tc('actions.no')) : String(v ?? '');

  return (
    <Modal isOpen onClose={onClose} title={t('submissionsModal.title', { name: form.name })} size="lg"
      footer={<Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>}>
      {loading ? <LoadingState message={tc('actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        : rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">{t('submissionsModal.noSubmissions')}</p>
        : (
          <div className="space-y-3">
            {rows.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 p-3">
                <p className="mb-2 text-xs text-slate-400">{formatDate(s.created_at)}</p>
                <dl className="space-y-1">
                  {Object.entries(s.data || {}).map(([k, v]) => (
                    <div key={k} className="flex gap-2 text-sm">
                      <dt className="w-32 flex-shrink-0 truncate text-slate-500">{k}</dt>
                      <dd className="min-w-0 break-words text-slate-800">{render(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}
    </Modal>
  );
}

export default function Forms() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [subsFor, setSubsFor] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const [selectedRows, setSelectedRows] = useState([]);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const load = async () => {
    try { setLoading(true); setError(null); const res = await marketingService.forms(); setItems(Array.isArray(res.data) ? res.data : []); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'forms' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const copyLink = async (url) => { try { await navigator.clipboard.writeText(url); toast.success(t('toasts.formLinkCopied')); } catch { toast.info(t('toasts.linkWithUrl', { url })); } };
  const remove = async (f) => {
    const ok = await confirm({ title: t('confirms.deleteForm.title'), message: t('confirms.deleteForm.message', { name: f.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.removeForm(f.id); toast.success(t('toasts.formDeleted')); load(); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the form' })); }
  };

  // Client-side search + filter + sort over the full fetched array (no server pagination).
  const data = useMemo(() => {
    const statusFilter = filterValues.status || '';
    const q = search.trim().toLowerCase();
    let rows = items.slice();

    if (q) {
      rows = rows.filter((f) =>
        [f.name, f.description, f.public_url]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }
    if (statusFilter) {
      rows = rows.filter((f) => (f.status || '') === statusFilter);
    }

    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      const ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}|$)/;
      rows.sort((a, b) => {
        const av = a?.[sortBy];
        const bv = b?.[sortBy];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        const as = String(av);
        const bs = String(bv);
        if (ISO.test(as) && ISO.test(bs)) {
          return (new Date(as).getTime() - new Date(bs).getTime()) * dir;
        }
        const an = Number(av);
        const bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn) && as.trim() !== '' && bs.trim() !== '') {
          return (an - bn) * dir;
        }
        return as.localeCompare(bs) * dir;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const columns = [
    { key: 'name', label: t('fields.name') },
    { key: 'description', label: t('fields.description'), sortable: false, render: (v) => v || '—' },
    { key: 'status', label: t('fields.status'), render: (v) => <Badge color={statusColors[v] || 'gray'}>{formStatusLabel(v)}</Badge> },
    { key: 'fields', label: t('fields.fields'), sortable: false, render: (v) => (Array.isArray(v) ? v.length : 0) },
    { key: 'submissions_count', label: t('fields.submissions'), render: (v) => v ?? 0 },
    {
      key: 'public_url',
      label: t('fields.publicLink'),
      sortable: false,
      render: (v) => (v
        ? <a href={v} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="block max-w-[220px] truncate text-primary-600 hover:underline">{v}</a>
        : '—'),
    },
    { key: 'created_at', label: t('fields.created'), render: (v) => (v ? formatDate(v) : '—') },
  ];

  const actions = [
    { label: t('actions.copyLink'), onClick: (row) => copyLink(row.public_url) },
    { label: t('actions.preview'), onClick: (row) => window.open(row.public_url, '_blank', 'noopener,noreferrer') },
    { label: t('fields.submissions'), onClick: (row) => setSubsFor(row) },
    { label: tc('actions.edit'), onClick: (row) => setModal({ ...fromForm(row), id: row.id }) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: load,
    remove: (id) => marketingService.removeForm(id),
    entityLabel: 'forms',
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const metrics = useMemo(() => {
    const total = items.length;
    const active = items.filter((f) => f.status === 'active').length;
    const submissions = items.reduce((sum, f) => sum + (Number(f.submissions_count) || 0), 0);
    return [
      { label: t('forms.totalForms'), value: total },
      { label: t('forms.active'), value: active },
      { label: t('forms.totalSubmissions'), value: submissions },
    ];
  }, [items]);

  const boardConfig = {
    stages: FORM_STATUS_OPTIONS.map((o) => ({ ...o, label: formStatusLabel(o.value) })),
    stageKey: 'status',
    cardTitle: (row) => row.name,
    cardSubtitle: (row) => `${t('forms.fieldsCount', { count: (row.fields || []).length })} · ${t('forms.submissionsCount', { count: row.submissions_count ?? 0 })}`,
    badgeColors: statusColors,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('forms.moduleLabel')}
        storageKey="marketing-forms"
        primaryAction={{ label: t('forms.create'), onClick: () => setModal(emptyForm()) }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('forms.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('forms.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/marketing/forms/${row.id}`)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {modal ? <FormModal initial={modal} onClose={() => setModal(null)} onSaved={(isEdit) => { setModal(null); toast.success(isEdit ? t('toasts.formUpdated') : t('toasts.formCreated')); load(); }} /> : null}
      {subsFor ? <SubmissionsModal form={subsFor} onClose={() => setSubsFor(null)} /> : null}
      <ConfirmDialogEl />
    </div>
  );
}
