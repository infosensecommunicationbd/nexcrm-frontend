import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components';
import couponService from '../../services/couponService';

/**
 * Apply-a-coupon control reused on the quote, invoice and subscription forms.
 * Validates the entered code against the current subtotal; on success calls
 * `onApply(code, { discount_type, discount_value })`. When a coupon is applied
 * (`appliedCode`) it shows a chip with a Remove action (`onRemove`).
 */
export default function CouponField({ subtotal = 0, currency = 'USD', productIds = [], appliedCode = '', onApply, onRemove, disabled = false }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const apply = async () => {
    const c = code.trim();
    if (!c) return;
    setError('');
    setBusy(true);
    try {
      const res = await couponService.validate(c, { subtotal, currency, product_ids: productIds });
      onApply?.(res.data?.coupon?.code || c, {
        discount_type: res.data?.discount_type,
        discount_value: res.data?.discount_value,
      });
      setCode('');
    } catch (e) {
      setError(
        e?.data?.errors?.coupon_code?.[0]
        || e?.data?.errors?.code?.[0]
        || e?.data?.message
        || e?.message
        || t('couponField.invalid')
      );
    } finally {
      setBusy(false);
    }
  };

  if (appliedCode) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
        <span className="text-sm text-emerald-700">
          {t('couponField.applied', { code: appliedCode })}
        </span>
        {!disabled ? (
          <button type="button" onClick={onRemove} className="text-xs font-medium text-emerald-700 underline-offset-2 hover:underline">{tc('actions.remove')}</button>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }}
          placeholder={t('couponField.placeholder')}
          disabled={disabled}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase tracking-wide text-slate-900 placeholder:normal-case focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 disabled:bg-slate-50"
        />
        <Button type="button" variant="secondary" onClick={apply} disabled={busy || disabled || !code.trim()}>
          {busy ? '…' : tc('actions.apply')}
        </Button>
      </div>
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}
