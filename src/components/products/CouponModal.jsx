import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Checkbox } from '../../components';
import MultiSelect from '../ui/MultiSelect';
import couponService from '../../services/couponService';
import productService from '../../services/productService';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
const labelClass = 'mb-1 block text-sm font-medium text-slate-700';
const num = (v) => (v === '' || v == null ? null : Number(v));

export function emptyCoupon() {
  return {
    code: '', description: '', discount_type: 'percent', discount_value: '',
    min_subtotal: '', max_redemptions: '', starts_at: '', expires_at: '', is_active: true,
    applies_to: 'all', product_ids: [],
  };
}

export function couponToForm(c) {
  return {
    id: c.id,
    code: c.code || '', description: c.description || '',
    discount_type: c.discount_type || 'percent', discount_value: c.discount_value ?? '',
    min_subtotal: c.min_subtotal ?? '', max_redemptions: c.max_redemptions ?? '',
    starts_at: c.starts_at || '', expires_at: c.expires_at || '', is_active: c.is_active !== false,
    applies_to: c.applies_to || 'all', product_ids: Array.isArray(c.product_ids) ? c.product_ids : [],
  };
}

/** Small segmented (pill) toggle. */
function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${value === o.value ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function CouponModal({ initial, onClose, onSaved }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const isEdit = Boolean(initial.id);
  const [form, setForm] = useState(initial);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [previewBase, setPreviewBase] = useState(100);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((fe) => (fe[k] ? { ...fe, [k]: '' } : fe));
  };
  const isPercent = form.discount_type === 'percent';
  const scoped = form.applies_to === 'products';

  // Load the whole catalog into the "Specific products" picker. The list endpoint
  // is server-paginated (capped at 100/page), so page through to last_page.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const all = [];
        let page = 1;
        let lastPage = 1;
        do {
          const res = await productService.list({ per_page: 100, page });
          const items = Array.isArray(res.data?.items) ? res.data.items : [];
          all.push(...items);
          lastPage = res.data?.pagination?.last_page || 1;
          page += 1;
        } while (page <= lastPage && page <= 20); // safety cap (~2000 products)
        if (!cancelled) setProducts(all);
      } catch { if (!cancelled) setProducts([]); }
    })();
    return () => { cancelled = true; };
  }, []);

  // Percentage can never exceed 100; clamp as the user types.
  const setDiscountValue = (v) => {
    let next = v;
    if (isPercent && next !== '' && Number(next) > 100) next = '100';
    set('discount_value', next);
  };

  const submit = async () => {
    setError(null);
    setFieldErrors({});
    if (!form.code.trim()) { setFieldErrors({ code: t('couponModal.codeRequired') }); return; }
    if (num(form.discount_value) == null || Number(form.discount_value) <= 0) { setFieldErrors({ discount_value: t('couponModal.discountValueRequired') }); return; }
    if (isPercent && Number(form.discount_value) > 100) { setFieldErrors({ discount_value: t('couponModal.percentTooBig') }); return; }
    if (scoped && (!form.product_ids || form.product_ids.length === 0)) return setError(t('couponModal.selectProductError'));
    try {
      setSaving(true);
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim() || null,
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        min_subtotal: num(form.min_subtotal),
        max_redemptions: num(form.max_redemptions),
        starts_at: form.starts_at || null,
        expires_at: form.expires_at || null,
        is_active: Boolean(form.is_active),
        applies_to: form.applies_to,
        product_ids: scoped ? form.product_ids : [],
      };
      if (isEdit) await couponService.update(initial.id, payload);
      else await couponService.create(payload);
      onSaved(isEdit);
    } catch (err) {
      setError(getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'coupon' }));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  const productOptions = products.map((p) => ({ value: p.id, label: `${p.name}${p.sku ? ` (${p.sku})` : ''}` }));

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? t('couponModal.editTitle') : t('couponModal.createTitle')} size="md" placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? t('modals.saveChanges') : t('modals.create')}</Button>
        </div>
      )}>
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

        <div>
          <label className={labelClass}>{t('fields.code')}</label>
          <input value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder={t('couponModal.codePlaceholder')} className={`${inputClass} font-mono uppercase tracking-wide`} />
          {fieldErrors.code ? <p className="mt-1 text-xs text-red-600">{fieldErrors.code}</p> : null}
        </div>
        <div>
          <label className={labelClass}>{t('fields.description')}</label>
          <input value={form.description} onChange={(e) => set('description', e.target.value)} placeholder={t('couponModal.descriptionPlaceholder')} className={inputClass} />
        </div>

        <div>
          <label className={labelClass}>{t('fields.discount')}</label>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              value={form.discount_type}
              onChange={(v) => set('discount_type', v)}
              options={[{ value: 'percent', label: t('couponModal.percentage') }, { value: 'fixed', label: t('couponModal.fixedAmount') }]}
            />
            <div className="relative w-36">
              <span className={`pointer-events-none absolute inset-y-0 flex items-center text-sm text-slate-400 ${isPercent ? 'end-3' : 'start-3'}`}>{isPercent ? '%' : '$'}</span>
              <input
                type="number" min={0} max={isPercent ? 100 : undefined} step="0.01"
                value={form.discount_value}
                onChange={(e) => setDiscountValue(e.target.value)}
                className={`${inputClass} ${isPercent ? 'pe-8' : 'ps-7'}`}
              />
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-400">{isPercent ? t('couponModal.maxPercent') : t('couponModal.fixedHint')}</p>
          {fieldErrors.discount_value ? <p className="mt-1 text-xs text-red-600">{fieldErrors.discount_value}</p> : null}
        </div>

        {Number(form.discount_value) > 0 ? (() => {
          const base = Number(previewBase) || 0;
          const v = Number(form.discount_value) || 0;
          const discount = Math.min(isPercent ? base * (v / 100) : v, base);
          const minVal = num(form.min_subtotal);
          const belowMin = minVal != null && base < Number(minVal);
          return (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500">{t('couponModal.previewOnOrder')}</span>
                <div className="relative w-28">
                  <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-slate-400">$</span>
                  <input type="number" min={0} step="0.01" value={previewBase} onChange={(e) => setPreviewBase(e.target.value)} className={`${inputClass} ps-7`} />
                </div>
              </div>
              {belowMin ? (
                <p className="mt-2 text-xs text-amber-600">{t('couponModal.belowMin', { amount: formatCurrency(Number(minVal)) })}</p>
              ) : (
                <p className="mt-2 text-slate-700">{t('couponModal.previewResult', { discount: formatCurrency(discount), total: formatCurrency(Math.max(0, base - discount)) })}</p>
              )}
            </div>
          );
        })() : null}

        <div>
          <label className={labelClass}>{t('couponModal.appliesTo')}</label>
          <Segmented
            value={form.applies_to}
            onChange={(v) => set('applies_to', v)}
            options={[{ value: 'all', label: t('couponModal.allProducts') }, { value: 'products', label: t('couponModal.specificProducts') }]}
          />
          {scoped ? (
            <div className="mt-2">
              <MultiSelect options={productOptions} value={form.product_ids} onChange={(v) => set('product_ids', v)} placeholder={t('couponModal.selectProductsPlaceholder')} searchable />
              <p className="mt-1 text-xs text-slate-400">{t('couponModal.scopedHint')}</p>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t('couponModal.minimumOrder')}</label>
            <input type="number" min={0} step="0.01" value={form.min_subtotal} onChange={(e) => set('min_subtotal', e.target.value)} placeholder={t('couponModal.noMinimum')} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t('couponModal.usageLimit')}</label>
            <input type="number" min={1} step="1" value={form.max_redemptions} onChange={(e) => set('max_redemptions', e.target.value)} placeholder={t('couponModal.unlimited')} className={inputClass} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>{t('couponModal.starts')}</label>
            <input type="date" value={form.starts_at} onChange={(e) => set('starts_at', e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>{t('couponModal.expires')}</label>
            <input type="date" value={form.expires_at} onChange={(e) => set('expires_at', e.target.value)} className={inputClass} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} aria-label={t('fields.active')} />
          <span
            className="cursor-pointer text-sm font-medium text-slate-700"
            onClick={() => set('is_active', !form.is_active)}
          >
            {t('couponModal.activeAvailable')}
          </span>
        </div>
      </div>
    </Modal>
  );
}
