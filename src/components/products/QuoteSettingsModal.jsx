import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Select, LoadingState } from '../../components';
import quoteService from '../../services/quoteService';
import { CURRENCY_OPTIONS } from '../../constants/crmOptions';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

/**
 * Org-level quote defaults — standard terms/notes, default validity, currency and
 * tax — prefilled into every new quote. Writes to Organization.settings.
 */
export default function QuoteSettingsModal({ onClose, onSaved }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const PAYMENT_TERMS_OPTIONS = [
    { value: '', label: t('quoteBuilder.noPaymentTerms') },
    { value: 'due_on_receipt', label: t('quoteBuilder.paymentTermsOptions.dueOnReceipt') },
    { value: 'net_15', label: t('quoteBuilder.paymentTermsOptions.net15') },
    { value: 'net_30', label: t('quoteBuilder.paymentTermsOptions.net30') },
    { value: 'net_45', label: t('quoteBuilder.paymentTermsOptions.net45') },
    { value: 'net_60', label: t('quoteBuilder.paymentTermsOptions.net60') },
  ];
  const [form, setForm] = useState({
    quote_default_currency: 'USD', quote_valid_days: '', quote_default_tax_rate: '',
    quote_default_terms: '', quote_default_notes: '', quote_default_intro: '', quote_default_footer: '',
    quote_default_payment_terms: '', quote_show_images: false,
    quote_multi_page: false, quote_include_cover: false, quote_terms_on_own_page: false,
    quote_require_signature: false, quote_accent_color: '#2B3E62',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    quoteService.settings().then((r) => {
      const s = r.data || {};
      setForm({
        quote_default_currency: s.quote_default_currency || 'USD',
        quote_valid_days: s.quote_valid_days ? String(s.quote_valid_days) : '',
        quote_default_tax_rate: s.quote_default_tax_rate != null ? String(s.quote_default_tax_rate) : '',
        quote_default_terms: s.quote_default_terms || '',
        quote_default_notes: s.quote_default_notes || '',
        quote_default_intro: s.quote_default_intro || '',
        quote_default_footer: s.quote_default_footer || '',
        quote_default_payment_terms: s.quote_default_payment_terms || '',
        quote_show_images: Boolean(s.quote_show_images),
        quote_multi_page: Boolean(s.quote_multi_page),
        quote_include_cover: Boolean(s.quote_include_cover),
        quote_terms_on_own_page: Boolean(s.quote_terms_on_own_page),
        quote_require_signature: Boolean(s.quote_require_signature),
        quote_accent_color: s.quote_accent_color || '#2B3E62',
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    setError(null);
    try {
      setSaving(true);
      await quoteService.updateSettings({
        quote_default_currency: (form.quote_default_currency || 'USD').toUpperCase(),
        quote_valid_days: form.quote_valid_days === '' ? 0 : Number(form.quote_valid_days),
        quote_default_tax_rate: form.quote_default_tax_rate === '' ? null : Number(form.quote_default_tax_rate),
        quote_default_terms: form.quote_default_terms || null,
        quote_default_notes: form.quote_default_notes || null,
        quote_default_intro: form.quote_default_intro || null,
        quote_default_footer: form.quote_default_footer || null,
        quote_default_payment_terms: form.quote_default_payment_terms || null,
        quote_show_images: Boolean(form.quote_show_images),
        quote_multi_page: Boolean(form.quote_multi_page),
        quote_include_cover: Boolean(form.quote_include_cover),
        quote_terms_on_own_page: Boolean(form.quote_terms_on_own_page),
        quote_require_signature: Boolean(form.quote_require_signature),
        quote_accent_color: form.quote_accent_color || '#2B3E62',
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err?.message || t('quoteSettings.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('quoteSettings.title')}
      size="lg"
      placement="right"
      footer={(
        <>
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">{tc('actions.cancel')}</button>
          <Button onClick={submit} disabled={saving || loading}>{saving ? tc('actions.saving') : t('quoteSettings.saveSettings')}</Button>
        </>
      )}
    >
      {loading ? (
        <LoadingState message={tc('actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : (
        <div className="space-y-4">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <p className="text-sm text-slate-500">{t('quoteSettings.intro')}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>{t('quoteSettings.defaultCurrency')}</label>
              <Select options={CURRENCY_OPTIONS} value={form.quote_default_currency} onChange={(e) => set('quote_default_currency', e.target.value)} searchable />
            </div>
            <div>
              <label className={labelClass}>{t('quoteSettings.validForDays')}</label>
              <input type="number" min={0} max={365} value={form.quote_valid_days} onChange={(e) => set('quote_valid_days', e.target.value)} className={inputClass} placeholder="e.g. 30" />
            </div>
            <div>
              <label className={labelClass}>{t('quoteSettings.defaultTaxPercent')}</label>
              <input type="number" min={0} max={100} value={form.quote_default_tax_rate} onChange={(e) => set('quote_default_tax_rate', e.target.value)} className={inputClass} placeholder="e.g. 8" />
            </div>
            <div>
              <label className={labelClass}>{t('quoteSettings.defaultPaymentTerms')}</label>
              <Select options={PAYMENT_TERMS_OPTIONS} value={form.quote_default_payment_terms} onChange={(e) => set('quote_default_payment_terms', e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelClass}>{t('quoteSettings.defaultIntro')}</label>
            <textarea rows={3} value={form.quote_default_intro} onChange={(e) => set('quote_default_intro', e.target.value)} className={inputClass} placeholder={t('quoteSettings.introPlaceholder')} />
          </div>
          <div>
            <label className={labelClass}>{t('quoteSettings.defaultTerms')}</label>
            <textarea rows={4} value={form.quote_default_terms} onChange={(e) => set('quote_default_terms', e.target.value)} className={inputClass} placeholder={t('quoteSettings.termsPlaceholder')} />
          </div>
          <div>
            <label className={labelClass}>{t('quoteSettings.defaultNotes')}</label>
            <textarea rows={3} value={form.quote_default_notes} onChange={(e) => set('quote_default_notes', e.target.value)} className={inputClass} placeholder={t('quoteSettings.notesPlaceholder')} />
          </div>
          <div>
            <label className={labelClass}>{t('quoteSettings.defaultFooter')}</label>
            <input value={form.quote_default_footer} onChange={(e) => set('quote_default_footer', e.target.value)} className={inputClass} placeholder={t('quoteSettings.footerPlaceholder')} />
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-800">{t('quoteSettings.defaultAccentColor')}</p>
              <p className="text-xs text-slate-500">{t('quoteSettings.accentColorHint')}</p>
            </div>
            <input type="color" value={form.quote_accent_color || '#2B3E62'} onChange={(e) => set('quote_accent_color', e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-slate-200 p-0.5" />
          </div>
          {[
            ['quote_multi_page', t('quoteSettings.toggles.multiPage')],
            ['quote_include_cover', t('quoteSettings.toggles.cover')],
            ['quote_terms_on_own_page', t('quoteSettings.toggles.termsOwnPage')],
            ['quote_require_signature', t('quoteSettings.toggles.requireSignature')],
            ['quote_show_images', t('quoteSettings.toggles.showImages')],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => set(key, !form[key])}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-start"
            >
              <span className="text-sm font-medium text-slate-800">{label}</span>
              <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${form[key] ? 'bg-primary-600' : 'bg-slate-300'}`}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${form[key] ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
