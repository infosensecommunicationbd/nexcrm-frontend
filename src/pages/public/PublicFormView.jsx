import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import marketingService from '../../services/marketingService';
import LoadingState from '../../components/ui/LoadingState';
import { useTranslation } from 'react-i18next';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';

// Defined at module scope — NOT inside the component. A component defined inside
// the render body gets a fresh identity every render, so React remounts its whole
// subtree on each keystroke, and the focused input loses focus after one character.
function Wrap({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-sm">{children}</div>
    </div>
  );
}

export default function PublicFormView() {
  const { t } = useTranslation('admin');
  const { slug } = useParams();
  const [form, setForm] = useState(null);
  const [values, setValues] = useState({});
  const [loadErr, setLoadErr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await marketingService.getPublicForm(slug);
        if (active) setForm(res.data);
      } catch (err) {
        if (active) setLoadErr(err.response?.data?.message || t('public.form.unavailableFallback'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [slug]);

  const settings = form?.settings || {};
  const setVal = (name, v) => setValues((s) => ({ ...s, [name]: v }));
  const toggleMulti = (name, option) => setValues((s) => {
    const cur = Array.isArray(s[name]) ? s[name] : [];
    return { ...s, [name]: cur.includes(option) ? cur.filter((o) => o !== option) : [...cur, option] };
  });

  const submit = async (e) => {
    e.preventDefault();
    setSubmitErr(null);
    try {
      setSubmitting(true);
      await marketingService.submitForm(slug, values);
      if (settings.redirect_url) { window.location.href = settings.redirect_url; return; }
      setDone(true);
    } catch (err) {
      const errs = err.response?.data?.errors;
      const first = errs && Object.values(errs)[0];
      setSubmitErr((Array.isArray(first) ? first[0] : null) || err.response?.data?.message || t('public.form.submissionFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Wrap><LoadingState message={t('shared.loading')} className="py-12" spinnerClassName="h-8 w-8" /></Wrap>;
  if (loadErr) return <Wrap><h1 className="text-center text-lg font-semibold text-slate-900">{t('public.unavailable')}</h1><p className="mt-2 text-center text-sm text-slate-500">{loadErr}</p></Wrap>;
  if (done) {
    return (
      <Wrap>
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50">
            <svg className="h-7 w-7 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
          </div>
          <h1 className="text-lg font-semibold text-slate-900">{t('public.form.thankYou')}</h1>
          <p className="mt-2 text-sm text-slate-500">{settings.success_message || t('public.form.responseRecorded')}</p>
        </div>
      </Wrap>
    );
  }

  const renderField = (f) => {
    const type = f.type || 'text';
    if (type === 'heading') return <h3 className="text-base font-semibold text-slate-900">{f.label}</h3>;
    if (type === 'paragraph') return <p className="text-sm text-slate-600">{f.label}</p>;

    if (type === 'checkbox') {
      return (
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" required={!!f.required} checked={!!values[f.name]} onChange={(e) => setVal(f.name, e.target.checked)} className="mt-0.5" />
          <span>{f.label}{f.required ? <span className="text-red-500"> *</span> : null}</span>
        </label>
      );
    }

    const labelEl = (
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {f.label}{f.required ? <span className="text-red-500"> *</span> : null}
      </label>
    );
    const help = f.help ? <p className="mt-1 text-xs text-slate-400">{f.help}</p> : null;
    const opts = (f.options || []).filter(Boolean);

    let control;
    if (type === 'textarea') {
      control = <textarea rows={4} required={!!f.required} placeholder={f.placeholder || ''} value={values[f.name] || ''} onChange={(e) => setVal(f.name, e.target.value)} className={inputClass} />;
    } else if (type === 'select') {
      control = (
        <select required={!!f.required} value={values[f.name] || ''} onChange={(e) => setVal(f.name, e.target.value)} className={inputClass}>
          <option value="">{f.placeholder || t('public.form.choosePlaceholder')}</option>
          {opts.map((o, i) => <option key={i} value={o}>{o}</option>)}
        </select>
      );
    } else if (type === 'radio') {
      control = (
        <div className="space-y-1.5">
          {opts.map((o, i) => (
            <label key={i} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name={f.name} required={!!f.required} checked={values[f.name] === o} onChange={() => setVal(f.name, o)} />{o}
            </label>
          ))}
        </div>
      );
    } else if (type === 'checkboxes') {
      control = (
        <div className="space-y-1.5">
          {opts.map((o, i) => (
            <label key={i} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={Array.isArray(values[f.name]) && values[f.name].includes(o)} onChange={() => toggleMulti(f.name, o)} />{o}
            </label>
          ))}
        </div>
      );
    } else {
      const inputType = type === 'email' ? 'email' : type === 'number' ? 'number' : type === 'phone' ? 'tel' : type === 'url' ? 'url' : type === 'date' ? 'date' : 'text';
      control = <input type={inputType} required={!!f.required} placeholder={f.placeholder || ''} value={values[f.name] || ''} onChange={(e) => setVal(f.name, e.target.value)} className={inputClass} />;
    }
    return <div>{labelEl}{control}{help}</div>;
  };

  return (
    <Wrap>
      <h1 className="text-xl font-bold text-slate-900">{form.name}</h1>
      {form.description ? <p className="mt-2 text-sm text-slate-600">{form.description}</p> : null}
      <form onSubmit={submit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(form.fields || []).map((f, i) => (
          <div key={f.name || i} className={f.width === 'half' ? 'sm:col-span-1' : 'sm:col-span-2'}>
            {renderField(f)}
          </div>
        ))}
        {submitErr ? <p className="text-sm text-red-600 sm:col-span-2">{submitErr}</p> : null}
        <button type="submit" disabled={submitting} className="w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60 sm:col-span-2">
          {submitting ? t('public.form.submitting') : (settings.submit_label || t('public.form.submitFallback'))}
        </button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-400">{t('public.poweredBy')}</p>
    </Wrap>
  );
}
