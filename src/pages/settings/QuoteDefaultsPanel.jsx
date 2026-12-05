import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, ErrorState, Input, LoadingState, Select, Textarea } from '../../components';
import Toggle from '../../components/ui/Toggle';
import quoteService from '../../services/quoteService';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { updated } from '../../constants/messages';
import { useRegisterSettingsSave } from './settingsSaveContext';

/**
 * Quote Defaults — the organization's defaults for new quotations (currency,
 * validity window, tax rate, payment terms, terms/notes boilerplate, and the
 * "show product images" toggle), fetched from and saved to /api/quotes/settings.
 * The backend genuinely honors these: they prefill every new quote. This is the
 * same set of defaults editable from the Quotes page, surfaced in Settings.
 * Save is surfaced in the shared Settings header (top-right) via
 * useRegisterSettingsSave.
 */
const EMPTY = {
  quote_default_currency: '',
  quote_valid_days: '',
  quote_default_tax_rate: '',
  quote_default_payment_terms: '',
  quote_default_terms: '',
  quote_default_notes: '',
  quote_default_intro: '',
  quote_default_footer: '',
  quote_show_images: false,
  quote_multi_page: false,
  quote_include_cover: false,
  quote_terms_on_own_page: false,
  quote_require_signature: false,
  quote_accent_color: '#2B3E62',
};

// Common currencies offered in the Select; the saved value is always kept
// selectable even when it's outside this list (handled in currencyOptions).
const COMMON_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'AED', 'SGD'];

const PAYMENT_TERMS_VALUES = ['due_on_receipt', 'net_15', 'net_30', 'net_45', 'net_60'];

export default function QuoteDefaultsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // `loadError` drives the blocking "couldn't load this page" state; transient
  // save feedback goes through the global toast.
  const [loadError, setLoadError] = useState(null);

  // Common currencies plus the already-saved value (if it's not one of them),
  // so an org on an uncommon currency never loses its setting on save.
  const currencyOptions = useMemo(() => {
    const codes = [...COMMON_CURRENCIES];
    const saved = (form.quote_default_currency || '').toUpperCase();
    if (saved && !codes.includes(saved)) codes.push(saved);
    return [
      { value: '', label: t('quotes.selectCurrency') },
      ...codes.map((c) => ({ value: c, label: c })),
    ];
  }, [form.quote_default_currency]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await quoteService.settings();
      const d = res.data || {};
      setForm({
        quote_default_currency: d.quote_default_currency || '',
        quote_valid_days: d.quote_valid_days ?? '',
        quote_default_tax_rate: d.quote_default_tax_rate ?? '',
        quote_default_payment_terms: d.quote_default_payment_terms || '',
        quote_default_terms: d.quote_default_terms || '',
        quote_default_notes: d.quote_default_notes || '',
        quote_default_intro: d.quote_default_intro || '',
        quote_default_footer: d.quote_default_footer || '',
        quote_show_images: !!d.quote_show_images,
        quote_multi_page: !!d.quote_multi_page,
        quote_include_cover: !!d.quote_include_cover,
        quote_terms_on_own_page: !!d.quote_terms_on_own_page,
        quote_require_signature: !!d.quote_require_signature,
        quote_accent_color: d.quote_accent_color || '#2B3E62',
      });
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'quote settings' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  // Coerce an empty number input to null (not 0) so "leave it unset" stays unset.
  const numOrNull = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
  };

  const handleSave = async () => {
    // Never let a save run while the page failed to load — the form is empty and
    // would otherwise overwrite real quote defaults with blanks.
    if (loadError) {
      toast.error(t('quotes.reloadBeforeSave'));
      return;
    }
    setSaving(true);
    try {
      await quoteService.updateSettings({
        quote_default_currency: form.quote_default_currency || null,
        quote_valid_days: numOrNull(form.quote_valid_days),
        quote_default_tax_rate: numOrNull(form.quote_default_tax_rate),
        quote_default_payment_terms: form.quote_default_payment_terms || null,
        quote_default_terms: form.quote_default_terms || null,
        quote_default_notes: form.quote_default_notes || null,
        quote_default_intro: form.quote_default_intro || null,
        quote_default_footer: form.quote_default_footer || null,
        quote_show_images: !!form.quote_show_images,
        quote_multi_page: !!form.quote_multi_page,
        quote_include_cover: !!form.quote_include_cover,
        quote_terms_on_own_page: !!form.quote_terms_on_own_page,
        quote_require_signature: !!form.quote_require_signature,
        quote_accent_color: form.quote_accent_color || '#2B3E62',
      });
      toast.success(updated(t('quotes.entity')));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'quote settings' }));
    } finally {
      setSaving(false);
    }
  };

  // Surface Save in the shared Settings header (top-right); pass the live saving
  // flag so the header button disables mid-save.
  useRegisterSettingsSave(handleSave, { saving });

  if (loading) {
    return (
      <Card>
        <LoadingState message={t('quotes.loading')} />
      </Card>
    );
  }

  // Hard-fail the whole panel on load error so the empty form can never be saved
  // over real defaults; offer a retry instead.
  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={load} />
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <p className="mb-4 text-xs text-slate-500 sm:text-sm">
        {t('quotes.description')}
      </p>

      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select
            label={t('quotes.currency')}
            id="quote_default_currency"
            name="quote_default_currency"
            options={currencyOptions}
            value={form.quote_default_currency}
            onChange={onChange}
            placeholder={t('quotes.selectCurrency')}
          />
          <Input
            label={t('quotes.validFor')}
            id="quote_valid_days"
            name="quote_valid_days"
            type="number"
            min={0}
            max={365}
            step={1}
            value={form.quote_valid_days}
            onChange={onChange}
            placeholder="30"
          />
          <Input
            label={t('quotes.taxRate')}
            id="quote_default_tax_rate"
            name="quote_default_tax_rate"
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={form.quote_default_tax_rate}
            onChange={onChange}
            placeholder="0"
          />
          <Select
            label={t('quotes.paymentTerms')}
            id="quote_default_payment_terms"
            name="quote_default_payment_terms"
            options={[{ value: '', label: t('quotes.selectPaymentTerms') }, ...PAYMENT_TERMS_VALUES.map((v) => ({ value: v, label: t(`quotes.terms.${v}`) }))]}
            value={form.quote_default_payment_terms}
            onChange={onChange}
            placeholder={t('quotes.selectPaymentTerms')}
          />
        </div>

        <Textarea
          label={t('quotes.introduction')}
          id="quote_default_intro"
          name="quote_default_intro"
          rows={3}
          maxLength={10000}
          value={form.quote_default_intro}
          onChange={onChange}
          placeholder={t('quotes.introductionPlaceholder')}
        />

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Textarea
            label={t('quotes.termsLabel')}
            id="quote_default_terms"
            name="quote_default_terms"
            rows={3}
            maxLength={5000}
            value={form.quote_default_terms}
            onChange={onChange}
            placeholder={t('quotes.termsPlaceholder')}
          />
          <Textarea
            label={t('quotes.notes')}
            id="quote_default_notes"
            name="quote_default_notes"
            rows={3}
            maxLength={5000}
            value={form.quote_default_notes}
            onChange={onChange}
            placeholder={t('quotes.notesPlaceholder')}
          />
        </div>

        <Input
          label={t('quotes.footer')}
          id="quote_default_footer"
          name="quote_default_footer"
          value={form.quote_default_footer}
          onChange={onChange}
          placeholder={t('quotes.footerPlaceholder')}
        />

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900">{t('quotes.accentColor')}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{t('quotes.accentColorHint')}</p>
          </div>
          <input
            type="color"
            value={form.quote_accent_color || '#2B3E62'}
            onChange={(e) => setForm((prev) => ({ ...prev, quote_accent_color: e.target.value }))}
            className="h-9 w-12 cursor-pointer rounded border border-slate-200 p-0.5"
          />
        </div>

        {[
          ['quote_multi_page', 'quotes.toggleMultiPage', 'quotes.toggleMultiPageHint'],
          ['quote_include_cover', 'quotes.toggleCover', 'quotes.toggleCoverHint'],
          ['quote_terms_on_own_page', 'quotes.toggleTermsPage', 'quotes.toggleTermsPageHint'],
          ['quote_require_signature', 'quotes.toggleSignature', 'quotes.toggleSignatureHint'],
          ['quote_show_images', 'quotes.toggleImages', 'quotes.toggleImagesHint'],
        ].map(([key, labelKey, hintKey]) => (
          <div key={key} className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <label htmlFor={key} className="block text-sm font-medium text-slate-900">{t(labelKey)}</label>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{t(hintKey)}</p>
            </div>
            <Toggle
              id={key}
              label={t(labelKey)}
              checked={!!form[key]}
              onChange={(next) => setForm((prev) => ({ ...prev, [key]: next }))}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
