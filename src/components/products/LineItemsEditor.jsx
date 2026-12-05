import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components';
import { formatCurrency } from '../../utils/formatters';
import ProductSearchSelect from './ProductSearchSelect';
import ProductPickerModal from './ProductPickerModal';
import ProductThumb from './ProductThumb';

const inputClass = 'w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';

// Allow only digits and a single decimal point as the user types.
const sanitizeNumeric = (raw) => {
  const cleaned = String(raw ?? '').replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  return parts.length <= 1 ? cleaned : `${parts[0]}.${parts.slice(1).join('')}`;
};

// Numeric cell with custom up/down stepper buttons, Arrow Up/Down key support,
// and mouse-wheel-to-change. Built on a text input (no native spinner) so the
// value never overlaps the arrows. Wheel only changes the value while focused.
function NumberStepper({ value, onChange, min = 0, max, step = 1, ariaLabel }) {
  const { t } = useTranslation('products');
  const inputRef = useRef(null);
  const stateRef = useRef({ value, onChange, min, max, step });
  stateRef.current = { value, onChange, min, max, step };

  const bump = (dir) => {
    const s = stateRef.current;
    const cur = parseFloat(s.value);
    let next = (Number.isNaN(cur) ? 0 : cur) + dir * s.step;
    if (s.min != null && next < s.min) next = s.min;
    if (s.max != null && next > s.max) next = s.max;
    next = Math.round(next * 100) / 100;
    s.onChange(String(next));
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (document.activeElement !== el) return;
      e.preventDefault();
      bump(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex items-stretch overflow-hidden rounded-lg border border-slate-300 transition-colors focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100">
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={value ?? ''}
        onChange={(e) => onChange(sanitizeNumeric(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
        }}
        className="w-full min-w-0 bg-transparent px-2 py-1.5 text-end text-sm text-slate-900 focus:outline-none"
      />
      <div className="flex shrink-0 flex-col border-s border-slate-200">
        <button type="button" tabIndex={-1} aria-label={t('lineItems.increase')} onClick={() => bump(1)}
          className="flex flex-1 items-center justify-center px-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700">
          <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
        </button>
        <button type="button" tabIndex={-1} aria-label={t('lineItems.decrease')} onClick={() => bump(-1)}
          className="flex flex-1 items-center justify-center border-t border-slate-200 px-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700">
          <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
        </button>
      </div>
    </div>
  );
}

const num = (v) => (v === '' || v == null ? 0 : Number(v));

// A discount amount (percent|fixed), capped at the base. Mirrors the backend.
const discountAmount = (base, type, value) => {
  const v = num(value);
  if (base <= 0 || !type || v <= 0) return 0;
  const amt = type === 'percent' ? base * (v / 100) : v;
  return Math.round(Math.min(amt, base) * 100) / 100;
};

// Per-line total: line discount applied, no quote-level factor (matches the doc).
const lineTotal = (it) => {
  const base = num(it.quantity) * num(it.unit_price);
  const discountedBase = Math.max(0, base - discountAmount(base, it.discount_type, it.discount_value));
  const tax = it.tax_rate ? discountedBase * (num(it.tax_rate) / 100) : 0;
  return Math.round((discountedBase + tax) * 100) / 100;
};

/**
 * Roll items + an optional quote-level discount into totals. The quote-level
 * discount is distributed proportionally across lines so per-line tax stays
 * correct: total = subtotal − discount_total + tax_total. Mirrors the backend
 * Quote::recomputeTotals(). Backward compatible — called with one arg (no
 * quote discount, no per-line discounts), it returns the same subtotal/tax/total.
 */
export function summarizeItems(items = [], quoteDiscount = null) {
  let subtotal = 0;
  let lineDiscount = 0;
  const discountedBases = [];
  const rates = [];
  for (const it of items) {
    const base = num(it.quantity) * num(it.unit_price);
    const disc = discountAmount(base, it.discount_type, it.discount_value);
    subtotal += base;
    lineDiscount += disc;
    discountedBases.push(Math.max(0, base - disc));
    rates.push(it.tax_rate ? num(it.tax_rate) : 0);
  }
  const netBase = discountedBases.reduce((a, b) => a + b, 0);
  const qDisc = quoteDiscount ? discountAmount(netBase, quoteDiscount.type, quoteDiscount.value) : 0;
  const factor = netBase > 0 ? Math.max(0, 1 - qDisc / netBase) : 1;
  let tax = 0;
  discountedBases.forEach((db, i) => { tax += db * factor * (rates[i] / 100); });

  const sub = Math.round(subtotal * 100) / 100;
  const discount_total = Math.round((lineDiscount + qDisc) * 100) / 100;
  const tax_total = Math.round(tax * 100) / 100;
  return {
    subtotal: sub,
    discount_total,
    tax_total,
    total: Math.round((sub - discount_total + tax_total) * 100) / 100,
  };
}

const blankRow = () => ({ product_id: '', name: '', image_url: '', quantity: 1, unit_price: '', tax_rate: '', discount_type: '', discount_value: '' });

/**
 * Reusable product line-item editor for quotes, subscriptions, and invoices.
 * `value` is an array of items; `onChange` receives the updated array.
 *
 * Quote-only extras (opt-in, so invoices/subscriptions are unaffected):
 *  - enableDiscount: show a per-line discount column + a quote-level discount control
 *  - discount / onDiscountChange: the quote-level discount { type, value }
 */
export default function LineItemsEditor({
  value = [],
  onChange,
  currency = 'USD',
  enableDiscount = false,
  discount = null,
  onDiscountChange,
  documentDiscount = null, // fixed doc-level discount (e.g. from a coupon) — overrides the editable one
  defaultTaxRate,
  showImages = false, // show a product thumbnail per row (quote images toggle)
}) {
  const { t } = useTranslation('products');
  const [pickerOpen, setPickerOpen] = useState(false);
  const rows = value.length ? value : [blankRow()];
  const disc = enableDiscount ? (discount || { type: 'percent', value: '' }) : null;
  // A coupon's discount (documentDiscount) owns the doc-level discount when present.
  const effectiveDiscount = documentDiscount || disc;

  const update = (idx, patch) => {
    const next = rows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    onChange(next);
  };

  const onPickProduct = (idx, p) => {
    if (!p) { update(idx, { product_id: '', image_url: '' }); return; }
    update(idx, {
      product_id: p.id,
      name: p.name,
      image_url: p.image_url || '',
      unit_price: p.price ?? '',
      tax_rate: p.tax_rate ?? (defaultTaxRate ?? ''),
    });
  };

  const addRow = () => onChange([...rows, { ...blankRow(), tax_rate: defaultTaxRate ?? '' }]);
  const removeRow = (idx) => {
    const next = rows.filter((_, i) => i !== idx);
    onChange(next.length ? next : [blankRow()]);
  };

  // Multi-add: drop the empty placeholder rows, then append the chosen products.
  const addProducts = (items) => {
    const kept = rows.filter((r) => r.product_id || (r.name || '').trim());
    onChange([...kept, ...items]);
  };

  const totals = useMemo(() => summarizeItems(rows, effectiveDiscount), [rows, effectiveDiscount]);
  const colCount = enableDiscount ? 8 : 7;

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-2 py-2 w-44">{t('fields.product')}</th>
                <th className="px-2 py-2">{t('fields.description')}</th>
                <th className="px-2 py-2 w-20 text-end">{t('fields.qty')}</th>
                <th className="px-2 py-2 w-24 text-end">{t('fields.price')}</th>
                {enableDiscount && <th className="px-2 py-2 w-28 text-end">{t('fields.discount')}</th>}
                <th className="px-2 py-2 w-20 text-end">{t('fields.taxPercent')}</th>
                <th className="px-2 py-2 w-24 text-end">{t('fields.total')}</th>
                <th className="px-2 py-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((it, idx) => (
                <tr key={idx}>
                  <td className="px-2 py-1.5 align-top">
                    {showImages && <div className="mb-1.5"><ProductThumb url={it.image_url} size="h-10 w-10" rounded="rounded-md" /></div>}
                    <ProductSearchSelect value={it.product_id || ''} label={it.name} onPick={(p) => onPickProduct(idx, p)} currency={currency} />
                  </td>
                  <td className="px-2 py-1.5 align-top">
                    <input value={it.name || ''} onChange={(e) => update(idx, { name: e.target.value })} placeholder={t('lineItems.itemNamePlaceholder')} className={inputClass} />
                  </td>
                  <td className="px-2 py-1.5 align-top"><NumberStepper value={it.quantity ?? ''} onChange={(v) => update(idx, { quantity: v })} min={0} step={1} ariaLabel={t('lineItems.quantityLabel')} /></td>
                  <td className="px-2 py-1.5 align-top"><NumberStepper value={it.unit_price ?? ''} onChange={(v) => update(idx, { unit_price: v })} min={0} step={1} ariaLabel={t('lineItems.unitPriceLabel')} /></td>
                  {enableDiscount && (
                    <td className="px-2 py-1.5 align-top">
                      <div className="flex items-stretch gap-1">
                        <button
                          type="button"
                          onClick={() => update(idx, { discount_type: it.discount_type === 'fixed' ? 'percent' : 'fixed' })}
                          title={t('lineItems.toggleDiscountTitle')}
                          className="rounded-lg border border-slate-300 px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100"
                        >
                          {it.discount_type === 'fixed' ? t('lineItems.amtLabel') : '%'}
                        </button>
                        <NumberStepper value={it.discount_value ?? ''} onChange={(v) => update(idx, { discount_value: v, discount_type: it.discount_type || 'percent' })} min={0} step={1} ariaLabel={t('fields.discount')} />
                      </div>
                    </td>
                  )}
                  <td className="px-2 py-1.5 align-top"><NumberStepper value={it.tax_rate ?? ''} onChange={(v) => update(idx, { tax_rate: v })} min={0} max={100} step={1} ariaLabel={t('fields.taxPercent')} /></td>
                  <td className="px-2 py-1.5 text-end align-middle font-medium text-slate-700 whitespace-nowrap">{formatCurrency(lineTotal(it), currency)}</td>
                  <td className="px-2 py-1.5 text-center align-middle">
                    <button type="button" onClick={() => removeRow(idx)} className="text-slate-400 hover:text-red-500" title={t('lineItems.removeTitle')}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>{t('actions.addProducts')}</Button>
          <Button type="button" variant="secondary" size="sm" onClick={addRow}>{t('actions.customLine')}</Button>
        </div>
        <div className="w-full space-y-1.5 text-sm sm:w-72">
          <div className="flex justify-between text-slate-500"><span>{t('fields.subtotal')}</span><span>{formatCurrency(totals.subtotal, currency)}</span></div>
          {(enableDiscount && !documentDiscount) ? (
            <div className="flex items-center justify-between gap-2 text-slate-500">
              <span>{t('fields.discount')}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDiscountChange?.({ ...disc, type: disc.type === 'fixed' ? 'percent' : 'fixed' })}
                  title={t('lineItems.toggleDiscountTitle')}
                  className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100"
                >
                  {disc.type === 'fixed' ? t('lineItems.amtLabel') : '%'}
                </button>
                <input
                  value={disc.value ?? ''}
                  onChange={(e) => onDiscountChange?.({ type: disc.type || 'percent', value: sanitizeNumeric(e.target.value) })}
                  placeholder="0"
                  className="w-16 rounded-md border border-slate-300 px-2 py-1 text-end text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
                <span className="w-20 text-end text-red-600">{totals.discount_total > 0 ? `−${formatCurrency(totals.discount_total, currency)}` : '—'}</span>
              </div>
            </div>
          ) : (totals.discount_total > 0 && (
            <div className="flex justify-between text-slate-500"><span>{t('fields.discount')}</span><span className="text-red-600">−{formatCurrency(totals.discount_total, currency)}</span></div>
          ))}
          <div className="flex justify-between text-slate-500"><span>{t('fields.tax')}</span><span>{formatCurrency(totals.tax_total, currency)}</span></div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-semibold text-slate-800"><span>{t('fields.total')}</span><span>{formatCurrency(totals.total, currency)}</span></div>
        </div>
      </div>

      <ProductPickerModal open={pickerOpen} onClose={() => setPickerOpen(false)} onAdd={addProducts} currency={currency} />
    </div>
  );
}
