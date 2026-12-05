import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button } from '../../components';
import productService from '../../services/productService';
import { formatCurrency } from '../../utils/formatters';
import ProductThumb from './ProductThumb';

/**
 * "Add products" — a searchable, multi-select catalog picker. Tick any number of
 * products (each with a quantity) and add them all as line items in one go.
 * `onAdd(items)` receives line-item rows ready to append to the editor.
 */
export default function ProductPickerModal({ open, onClose, onAdd, currency = 'USD' }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const debounceRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState({}); // id -> { product, qty }

  useEffect(() => {
    if (!open) return undefined;
    setLoading(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      productService
        .list({ search: query.trim() || undefined, active_only: 1, per_page: 100 })
        .then((res) => setResults((Array.isArray(res.data?.items) ? res.data.items : []).slice(0, 100)))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(debounceRef.current);
  }, [query, open]);

  useEffect(() => {
    if (!open) { setQuery(''); setSelected({}); setResults([]); }
  }, [open]);

  const toggle = (p) => setSelected((s) => {
    const next = { ...s };
    if (next[p.id]) delete next[p.id];
    else next[p.id] = { product: p, qty: 1 };
    return next;
  });
  const setQty = (id, qty) => setSelected((s) => (s[id] ? { ...s, [id]: { ...s[id], qty } } : s));

  const count = Object.keys(selected).length;

  const add = () => {
    const items = Object.values(selected).map(({ product, qty }) => ({
      product_id: product.id,
      name: product.name,
      description: '',
      image_url: product.image_url || '',
      quantity: Number(qty) || 1,
      unit_price: product.price ?? '',
      tax_rate: product.tax_rate ?? '',
      discount_type: '',
      discount_value: '',
    }));
    onAdd(items);
    onClose();
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('picker.title')}
      size="lg"
      footer={(
        <>
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">{tc('actions.cancel')}</button>
          <Button onClick={add} disabled={count === 0}>{count > 0 ? t('picker.addCount', { count }) : t('actions.addItems')}</Button>
        </>
      )}
    >
      <div className="space-y-3">
        <div className="relative">
          <svg className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />
          </svg>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('picker.searchPlaceholder')}
            className="w-full rounded-lg border border-slate-300 py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
        </div>

        <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
          {loading && <p className="px-3 py-6 text-center text-sm text-slate-400">{t('picker.searching')}</p>}
          {!loading && results.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-400">{t('picker.noProducts')}</p>}
          {!loading && results.map((p) => {
            const sel = selected[p.id];
            return (
              <div key={p.id} className={`flex items-center gap-3 border-b border-slate-100 px-3 py-2 last:border-0 ${sel ? 'bg-primary-50/40' : ''}`}>
                <button
                  type="button"
                  onClick={() => toggle(p)}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${sel ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-300'}`}
                  aria-label={sel ? t('picker.deselect') : t('picker.select')}
                >
                  {sel && (
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  )}
                </button>
                <button type="button" onClick={() => toggle(p)} className="flex min-w-0 flex-1 items-center gap-2.5 text-start">
                  <ProductThumb url={p.image_url} size="h-9 w-9" rounded="rounded-md" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">{p.name}</span>
                    <span className="block text-[11px] text-slate-400">{[p.sku, formatCurrency(p.price ?? 0, p.currency || currency)].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
                {sel && (
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-[11px] text-slate-400">{t('fields.qty')}</span>
                    <input
                      type="number"
                      min={1}
                      value={sel.qty}
                      onChange={(e) => setQty(p.id, e.target.value)}
                      className="w-16 rounded-md border border-slate-300 px-2 py-1 text-end text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {count > 0 && <p className="text-xs text-slate-500">{t('picker.selectedCount', { count })}</p>}
      </div>
    </Modal>
  );
}
