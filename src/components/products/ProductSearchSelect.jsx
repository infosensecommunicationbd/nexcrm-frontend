import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from '../ui/FloatingPopover';
import productService from '../../services/productService';
import { formatCurrency } from '../../utils/formatters';
import ProductThumb from './ProductThumb';

/**
 * Searchable, async product picker for a single line item — queries the API as
 * you type (debounced), so it scales to thousands of products. A top "Custom
 * item" option keeps the manual-entry path. `onPick(product|null)` fires with the
 * chosen product, or null for a custom line.
 */
export default function ProductSearchSelect({ value, label, onPick, currency = 'USD', disabled = false }) {
  const { t } = useTranslation('products');
  const btnRef = useRef(null);
  const searchRef = useRef(null);
  const debounceRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setLoading(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      productService
        .list({ search: query.trim() || undefined, active_only: 1, per_page: 50 })
        .then((res) => setResults((Array.isArray(res.data?.items) ? res.data.items : []).slice(0, 50)))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(debounceRef.current);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      const f = requestAnimationFrame(() => searchRef.current?.focus());
      return () => cancelAnimationFrame(f);
    }
    setQuery('');
    return undefined;
  }, [open]);

  const triggerText = value ? (label || t('searchSelect.productFallback')) : t('searchSelect.customItem');

  return (
    <>
      <button
        type="button"
        ref={btnRef}
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-start text-sm transition-colors hover:border-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
      >
        <span className={`truncate ${value ? 'text-slate-900' : 'text-slate-500'}`}>{triggerText}</span>
        <svg className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      <FloatingPopover
        open={open}
        anchorRef={btnRef}
        onClose={() => setOpen(false)}
        matchTriggerWidth
        minWidth={260}
        zIndex={120}
        className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex flex-col">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <svg className="pointer-events-none absolute start-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />
              </svg>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchSelect.searchPlaceholder')}
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 ps-8 pe-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
            </div>
          </div>
          <ul className="max-h-64 overflow-auto py-1">
            <li>
              <button
                type="button"
                onClick={() => { onPick(null); setOpen(false); }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-start text-sm hover:bg-primary-50 ${!value ? 'font-semibold text-primary-700' : 'text-slate-600'}`}
              >
                <span className="text-base leading-none">＋</span> {t('searchSelect.customItem')}
              </button>
            </li>
            {loading && <li className="px-3 py-2 text-sm text-slate-400">{t('searchSelect.searching')}</li>}
            {!loading && results.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">{t('searchSelect.noProducts')}</li>}
            {!loading && results.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => { onPick(p); setOpen(false); }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-start text-sm hover:bg-primary-50 ${String(p.id) === String(value) ? 'bg-primary-50' : ''}`}
                >
                  <ProductThumb url={p.image_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-700">{p.name}</span>
                    {p.sku && <span className="block text-[11px] text-slate-400">{p.sku}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{formatCurrency(p.price ?? 0, p.currency || currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </FloatingPopover>
    </>
  );
}
