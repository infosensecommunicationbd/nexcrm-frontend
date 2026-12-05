import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Select } from '../../components';
import LineItemsEditor, { summarizeItems } from './LineItemsEditor';
import CouponField from './CouponField';
import subscriptionBillingService from '../../services/subscriptionBillingService';
import contactService from '../../services/contactService';
import companyService from '../../services/companyService';
import dealService from '../../services/dealService';
import {
  CURRENCY_OPTIONS, BILLING_CYCLE_OPTIONS, SUBSCRIPTION_STATUS_OPTIONS,
} from '../../constants/crmOptions';
import { getErrorMessage } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import { todayInput } from '../../utils/formatters';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

const contactLabel = (c) => `${c.first_name || ''} ${c.last_name || ''}`.trim() || c.full_name || c.email || `Contact #${c.id}`;
const todayStr = () => todayInput();

function Toggle({ checked, onChange, label, hint }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-start">
      <span>
        <span className="block text-sm font-medium text-slate-700">{label}</span>
        {hint && <span className="block text-xs text-slate-400">{hint}</span>}
      </span>
      <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-primary-600' : 'bg-slate-300'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

/**
 * Shared create/edit subscription form. `subscription` null → create.
 * `lockedDealId` pre-links (and locks) the deal when launched from inside a deal.
 */
export default function SubscriptionFormModal({ subscription = null, lockedDealId = null, dealLabel = '', onClose, onSaved }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const statusOptions = useMemo(() => SUBSCRIPTION_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`status.subscriptionStatus.${o.value}`) })), [t]);
  const cycleOptions = useMemo(() => BILLING_CYCLE_OPTIONS.map((o) => ({ ...o, label: t(`status.billingCycle.${o.value}`) })), [t]);
  const isEdit = !!subscription;
  const [form, setForm] = useState({
    name: subscription?.name || '',
    contact_id: subscription?.contact_id || '',
    company_id: subscription?.company_id || '',
    deal_id: subscription?.deal_id || lockedDealId || '',
    billing_cycle: subscription?.billing_cycle || 'monthly',
    currency: subscription?.currency || 'USD',
    status: subscription?.status || 'active',
    start_date: subscription?.start_date || todayStr(),
    next_billing_date: subscription?.next_billing_date || '',
    end_date: subscription?.end_date || '',
    auto_generate_invoice: subscription?.auto_generate_invoice ?? true,
    auto_email_invoice: subscription?.auto_email_invoice ?? true,
    send_reminders: subscription?.send_reminders ?? true,
    reminder_days_before: subscription?.reminder_days_before ?? 3,
    notes: subscription?.notes || '',
  });
  const [items, setItems] = useState((subscription?.items || []).map((it) => ({
    product_id: it.product_id || '', name: it.name, description: it.description || '',
    quantity: it.quantity, unit_price: it.unit_price, tax_rate: it.tax_rate ?? '',
  })));
  const [couponCode, setCouponCode] = useState(subscription?.coupon_code || '');
  const [couponDiscount, setCouponDiscount] = useState(
    subscription?.coupon_code ? { type: subscription.discount_type, value: String(subscription.discount_value ?? '') } : null
  );

  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [deals, setDeals] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    // Page through the full lists (the API caps per_page at 100) so records
    // beyond the newest 100 stay pickable.
    fetchAllPages(contactService.getAll).then(setContacts).catch(() => {});
    fetchAllPages(companyService.getAll).then(setCompanies).catch(() => {});
    fetchAllPages(dealService.getAll).then(setDeals).catch(() => {});
  }, []);

  const onPickDeal = (dealId) => {
    set('deal_id', dealId);
    const d = deals.find((x) => String(x.id) === String(dealId));
    if (d) {
      setForm((f) => ({ ...f, company_id: f.company_id || d.company_id || '', contact_id: f.contact_id || d.contact_id || '' }));
    }
  };

  const contactOptions = useMemo(() => [{ value: '', label: t('fields.none') }, ...contacts.map((c) => ({ value: String(c.id), label: contactLabel(c) }))], [contacts, t]);
  const companyOptions = useMemo(() => [{ value: '', label: t('fields.none') }, ...companies.map((c) => ({ value: String(c.id), label: c.name }))], [companies, t]);
  const dealOptions = useMemo(() => [{ value: '', label: t('fields.noDeal') }, ...deals.map((d) => ({ value: String(d.id), label: d.title }))], [deals, t]);

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) { setError(t('subscriptionForm.nameRequired')); return; }
    const cleanItems = items
      .filter((it) => (it.name || '').trim() && (Number(it.quantity) || 0) > 0)
      .map((it) => ({
        product_id: it.product_id || null,
        name: it.name,
        description: it.description || null,
        quantity: Number(it.quantity) || 1,
        unit_price: Number(it.unit_price) || 0,
        tax_rate: it.tax_rate === '' || it.tax_rate == null ? null : Number(it.tax_rate),
      }));
    if (!cleanItems.length) { setError(t('subscriptionForm.lineItemRequired')); return; }

    const payload = {
      name: form.name.trim(),
      contact_id: form.contact_id || null,
      company_id: form.company_id || null,
      deal_id: form.deal_id || null,
      billing_cycle: form.billing_cycle,
      currency: (form.currency || 'USD').toUpperCase(),
      status: form.status,
      start_date: form.start_date,
      end_date: form.end_date || null,
      auto_generate_invoice: Boolean(form.auto_generate_invoice),
      auto_email_invoice: Boolean(form.auto_email_invoice),
      send_reminders: Boolean(form.send_reminders),
      reminder_days_before: Number(form.reminder_days_before) || 0,
      notes: form.notes.trim() || null,
      coupon_code: couponCode || null,
      items: cleanItems,
    };
    if (isEdit && form.next_billing_date) payload.next_billing_date = form.next_billing_date;

    try {
      setSaving(true);
      const res = isEdit ? await subscriptionBillingService.update(subscription.id, payload) : await subscriptionBillingService.create(payload);
      onSaved(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'subscription' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('subscriptionForm.editTitle', { name: subscription.name }) : t('subscriptionForm.newTitle')}
      size="2xl"
      placement="right"
      footer={(
        <>
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">{tc('actions.cancel')}</button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : (isEdit ? t('modals.saveChanges') : t('subscriptionForm.create'))}</Button>
        </>
      )}
    >
      <div className="space-y-4">
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div>
          <label className={labelClass}>{t('fields.name')}</label>
          <input value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClass} placeholder={t('subscriptionForm.namePlaceholder')} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>{t('fields.deal')}</label>
            {lockedDealId ? (
              <input value={dealLabel || t('quoteBuilder.dealFallback', { id: lockedDealId })} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
            ) : (
              <Select options={dealOptions} value={String(form.deal_id || '')} onChange={(e) => onPickDeal(e.target.value)} searchable placeholder={t('fields.noDeal')} />
            )}
          </div>
          <div>
            <label className={labelClass}>{t('fields.status')}</label>
            {isEdit ? (
              <Select options={statusOptions} value={form.status} onChange={(e) => set('status', e.target.value)} />
            ) : (
              <input value={t('status.subscriptionStatus.active')} disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
            )}
          </div>
          <div>
            <label className={labelClass}>{t('fields.contact')}</label>
            <Select options={contactOptions} value={String(form.contact_id || '')} onChange={(e) => set('contact_id', e.target.value)} searchable placeholder={t('fields.none')} />
          </div>
          <div>
            <label className={labelClass}>{t('fields.company')}</label>
            <Select options={companyOptions} value={String(form.company_id || '')} onChange={(e) => set('company_id', e.target.value)} searchable placeholder={t('fields.none')} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>{t('subscriptionForm.billingCycle')}</label>
            <Select options={cycleOptions} value={form.billing_cycle} onChange={(e) => set('billing_cycle', e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>{t('fields.currency')}</label>
            <Select options={CURRENCY_OPTIONS} value={form.currency} onChange={(e) => set('currency', e.target.value)} searchable />
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-4 ${isEdit ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <div>
            <label className={labelClass}>{t('subscriptionForm.startDate')}</label>
            <input type="date" value={form.start_date || ''} onChange={(e) => set('start_date', e.target.value)} className={inputClass} />
          </div>
          {isEdit && (
            <div>
              <label className={labelClass}>{t('subscriptionForm.nextBillingDate')}</label>
              <input type="date" value={form.next_billing_date || ''} onChange={(e) => set('next_billing_date', e.target.value)} className={inputClass} />
            </div>
          )}
          <div>
            <label className={labelClass}>{t('subscriptionForm.endDate')} <span className="font-normal text-slate-400">{t('subscriptionForm.optionalTag')}</span></label>
            <input type="date" value={form.end_date || ''} onChange={(e) => set('end_date', e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <label className={labelClass}>{t('subscriptionForm.lineItemsLabel')}</label>
          <LineItemsEditor value={items} onChange={setItems} currency={form.currency} documentDiscount={couponDiscount} />
        </div>

        <div className="sm:w-80">
          <label className={labelClass}>{t('subscriptionForm.couponLabel')} <span className="font-normal text-slate-400">{t('subscriptionForm.couponRecurringTag')}</span></label>
          <CouponField
            subtotal={summarizeItems(items).subtotal}
            currency={form.currency}
            productIds={items.map((i) => i.product_id).filter(Boolean)}
            appliedCode={couponCode}
            onApply={(code, d) => { setCouponCode(code); setCouponDiscount({ type: d.discount_type || 'percent', value: String(d.discount_value ?? '') }); }}
            onRemove={() => { setCouponCode(''); setCouponDiscount(null); }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Toggle checked={form.auto_generate_invoice} onChange={(v) => set('auto_generate_invoice', v)} label={t('subscriptionForm.autoGenerate')} hint={t('subscriptionForm.autoGenerateHint')} />
          <Toggle checked={form.auto_email_invoice} onChange={(v) => set('auto_email_invoice', v)} label={t('subscriptionForm.autoEmail')} hint={t('subscriptionForm.autoEmailHint')} />
          <Toggle checked={form.send_reminders} onChange={(v) => set('send_reminders', v)} label={t('subscriptionForm.reminders')} hint={t('subscriptionForm.remindersHint')} />
        </div>
        {form.send_reminders && (
          <div className="w-48">
            <label className={labelClass}>{t('subscriptionForm.remindDaysBefore')}</label>
            <input type="number" min={0} max={60} value={form.reminder_days_before} onChange={(e) => set('reminder_days_before', e.target.value)} className={inputClass} />
          </div>
        )}

        <div>
          <label className={labelClass}>{t('fields.notes')}</label>
          <textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} className={inputClass} />
        </div>
      </div>
    </Modal>
  );
}
