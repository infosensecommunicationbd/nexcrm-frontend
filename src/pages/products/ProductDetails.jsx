import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import RecordDetailShell from '../../components/records/RecordDetailShell';
import { FieldRow, FieldGrid } from '../../components/records/fields/FieldRow';
import { StatRow } from '../../components/records/StatRow';
import RelatedRecordsCard from '../../components/records/RelatedRecordsCard';
import { Badge, Button, LoadingState, ErrorState, EmptyState, InlineField } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import ProductImageGallery from '../../components/products/ProductImageGallery';
import AdjustStockModal from '../../components/products/AdjustStockModal';
import ProductModal, { productToForm } from '../../components/products/ProductModal';
import productService from '../../services/productService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';
import { ROUTES } from '../../constants/routes';
import { QUOTE_STATUS_BADGE_COLOR, CURRENCY_OPTIONS } from '../../constants/crmOptions';
import { INVOICE_STATUS_COLORS } from '../../constants/financeColors';

const TYPE_COLOR = { physical: 'blue', digital: 'navy' };
const MOVE_COLOR = { purchase: 'green', sale: 'blue', adjustment: 'yellow', return: 'navy' };
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const titleize = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const INVOICE_STATUS_KEY = { draft: 'draft', sent: 'sent', overdue: 'overdue', partially_paid: 'partiallyPaid', paid: 'paid', cancelled: 'cancelled' };

const ICONS = {
  overview: 'M4 6a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm4 3h8M8 13h8M8 17h5',
  inventory: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  value: 'M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z',
  margin: 'M3 17l6-6 4 4 8-8m0 0h-5m5 0v5',
  revenue: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  quotes: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  subscriptions: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  invoices: 'M9 14l6-6M9 7h.01M15 13h.01M5 3h14a2 2 0 012 2v14l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 012-2z',
};
const PHOTO_ICON = 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M6 4h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z';

const stockValueOf = (p) => (Number(p?.cost) || 0) * Number(p?.stock_quantity || 0);

export default function ProductDetails() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const TYPE_OPTIONS = [
    { value: 'physical', label: t('status.productType.physical') },
    { value: 'digital', label: t('status.productType.digital') },
  ];
  const STATUS_OPTIONS = [
    { value: 'true', label: t('fields.active') },
    { value: 'false', label: t('fields.inactive') },
  ];
  const typeLabel = (v) => t(`status.productType.${v}`, { defaultValue: cap(v) });
  const quoteStatusLabel = (v) => t(`status.quoteStatus.${v}`, { defaultValue: titleize(v) });
  const invoiceStatusLabel = (v) => (INVOICE_STATUS_KEY[v] ? t(`status.invoiceStatus.${INVOICE_STATUS_KEY[v]}`) : titleize(v));
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [product, setProduct] = useState(null);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [duplicating, setDuplicating] = useState(null);
  const [adjusting, setAdjusting] = useState(false);
  const [movements, setMovements] = useState([]);

  const activeTab = searchParams.get('tab') || 'overview';
  const setTab = (t) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    next.set('tab', t);
    return next;
  }, { replace: true });

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await productService.get(id);
      setProduct(res.data);
    } catch (e) {
      setError(getErrorMessage(e, { action: 'load', entity: 'the product' }));
    } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const loadUsage = useCallback(async () => {
    try {
      const res = await productService.usage(id);
      setUsage(res.data || null);
    } catch { setUsage(null); }
  }, [id]);
  useEffect(() => { loadUsage(); }, [loadUsage]);

  const loadMovements = useCallback(async () => {
    try {
      const res = await productService.movements(id);
      setMovements(Array.isArray(res.data) ? res.data : []);
    } catch { setMovements([]); }
  }, [id]);

  const tracks = Boolean(product?.track_inventory);
  useEffect(() => { if (tracks) loadMovements(); }, [tracks, loadMovements]);

  // Inline single-field save (mirrors the project Overview tab + Contact/Company/Deal pages).
  const saveField = async (field, value) => {
    // Activate/deactivate is impactful (pickers, quotes) — confirm before committing.
    // A cancelled confirm leaves the field showing the original value.
    if (field === 'is_active') {
      const ok = await confirm(
        value === false
          ? {
              title: t('productDetails.deactivateTitle'),
              message: t('productDetails.deactivateMessage', { name: product.name }),
              confirmLabel: t('productDetails.deactivateConfirm'),
              variant: 'danger',
              requireText: false,
            }
          : {
              title: t('productDetails.activateTitle'),
              message: t('productDetails.activateMessage', { name: product.name }),
              confirmLabel: t('productDetails.activateConfirm'),
              variant: 'info',
            }
      );
      if (!ok) return;
    }
    await productService.update(id, { [field]: value === '' ? null : value });
    await load();
  };

  const remove = async () => {
    const ok = await confirm({ title: t('confirm.deleteProductTitle'), message: t('confirm.deleteProductMessage', { name: product.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await productService.remove(id); toast.success(deleted('Product')); navigate(ROUTES.PRODUCTS); }
    catch (e) { toast.error(getErrorMessage(e, { action: 'delete', entity: 'the product' })); }
  };

  // Duplicate = open the create modal pre-filled, with a fresh (blank) SKU since
  // SKUs are org-unique, and no images carried over.
  const startDuplicate = () => setDuplicating({
    ...productToForm(product),
    id: undefined,
    sku: '',
    name: t('productsPage.copyName', { name: product.name }),
    images: [],
  });

  const quoteInitialItems = useMemo(() => (product ? [{
    product_id: product.id,
    name: product.name,
    description: product.description || '',
    image_url: product.image_url || '',
    quantity: 1,
    unit_price: product.price ?? 0,
    tax_rate: product.tax_rate ?? '',
  }] : []), [product]);

  // Margin = price − cost (gross margin % of price). Null when cost isn't set.
  const margin = useMemo(() => {
    if (!product) return { abs: null, pct: null };
    const price = Number(product.price) || 0;
    const cost = product.cost != null && product.cost !== '' ? Number(product.cost) : null;
    if (cost == null) return { abs: null, pct: null };
    const abs = price - cost;
    return { abs, pct: price > 0 ? (abs / price) * 100 : null };
  }, [product]);

  if (loading && !product) return <LoadingState />;
  if (error && !product) return <ErrorState message={error} onRetry={load} />;
  if (!product) return <EmptyState title={t('productDetails.notFound')} />;

  const tabs = [
    { key: 'overview', label: t('productDetails.overview'), icon: ICONS.overview },
    ...(tracks ? [{ key: 'inventory', label: t('productDetails.inventoryTab'), icon: ICONS.inventory, count: movements.length }] : []),
  ];

  const avatar = product.image_url ? (
    <img src={product.image_url} alt="" className="h-11 w-11 rounded-lg border border-slate-200 object-cover" />
  ) : (
    <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-300">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d={PHOTO_ICON} /></svg>
    </span>
  );

  const badges = (
    <>
      <Badge color={TYPE_COLOR[product.type] || 'gray'}>{typeLabel(product.type)}</Badge>
      {product.is_active !== false ? <Badge color="green">{t('fields.active')}</Badge> : <Badge color="gray">{t('fields.inactive')}</Badge>}
      {product.is_low_stock ? <Badge color="red">{t('productDetails.lowStockBadge')}</Badge> : null}
    </>
  );

  const subtitle = [
    product.sku ? t('productDetails.skuLabel', { sku: product.sku }) : null,
    product.category || null,
    formatCurrency(product.price, product.currency),
  ].filter(Boolean).join(' · ');

  const actions = (
    <>
      <Button onClick={() => navigate('/products/quotations/new', { state: { initialItems: quoteInitialItems, initialTitle: product.name, initialShowImages: true } })}>{t('productDetails.sendQuotation')}</Button>
      <Button variant="secondary" onClick={() => setEditing(true)}>{tc('actions.edit')}</Button>
    </>
  );

  // Stat tiles: inventory (tracked only) + margin + sales pulled from the usage aggregate.
  const stats = [
    ...(tracks ? [
      { key: 'onhand', label: t('fields.onHand'), value: `${product.stock_quantity}${product.unit ? ` ${product.unit}` : ''}`, icon: ICONS.inventory },
      { key: 'stockval', label: t('fields.stockValue'), value: formatCurrency(stockValueOf(product), product.currency), icon: ICONS.value },
    ] : []),
    {
      key: 'margin',
      label: t('fields.margin'),
      value: margin.pct != null ? `${margin.pct.toFixed(0)}%` : '—',
      subtitle: margin.abs != null ? t('productDetails.marginPerUnit', { amount: formatCurrency(margin.abs, product.currency), unit: product.unit || t('productDetails.unitFallback') }) : t('productDetails.setCostForMargin'),
      icon: ICONS.margin,
      iconColor: margin.abs != null && margin.abs < 0 ? 'text-rose-600' : 'text-emerald-600',
      bg: margin.abs != null && margin.abs < 0 ? 'bg-rose-50' : 'bg-emerald-50',
    },
    { key: 'units', label: t('productDetails.unitsSold'), value: usage ? (Number(usage.units_sold) || 0) : '—', subtitle: t('productDetails.unitsSoldSubtitle'), icon: ICONS.inventory },
    { key: 'revenue', label: t('productDetails.revenue'), value: usage ? formatCurrency(usage.revenue, product.currency) : '—', subtitle: usage?.mrr ? t('productDetails.mrr', { amount: formatCurrency(usage.mrr, product.currency) }) : null, icon: ICONS.revenue },
  ];

  const overview = (
    <div className="space-y-4">
      <StatRow stats={stats} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('productDetails.images')}</h3>
            <ProductImageGallery
              productId={product.id}
              images={product.images || []}
              onChange={(images) => setProduct((p) => ({ ...p, images, image_url: images.find((i) => i.is_primary)?.url || images[0]?.url || null }))}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('productDetails.details')}</h3>
            <FieldGrid>
              <InlineField
                label={t('fields.type')}
                value={product.type || 'physical'}
                options={TYPE_OPTIONS}
                display={() => <Badge color={TYPE_COLOR[product.type] || 'gray'}>{typeLabel(product.type)}</Badge>}
                onSave={(v) => saveField('type', v)}
              />
              <InlineField label={t('fields.sku')} value={product.sku || ''} type="text" placeholder="—" onSave={(v) => saveField('sku', v)} />
              <InlineField label={t('fields.category')} value={product.category || ''} type="text" placeholder="—" onSave={(v) => saveField('category', v)} />
              <InlineField label={t('fields.unit')} value={product.unit || ''} type="text" placeholder="—" onSave={(v) => saveField('unit', v)} />
              <InlineField
                label={t('fields.price')}
                value={product.price ?? ''}
                type="number"
                display={() => formatCurrency(product.price, product.currency)}
                onSave={(v) => saveField('price', v)}
              />
              <InlineField
                label={t('fields.cost')}
                value={product.cost ?? ''}
                type="number"
                display={() => (product.cost != null ? formatCurrency(product.cost, product.currency) : <span className="text-slate-400">--</span>)}
                onSave={(v) => saveField('cost', v)}
              />
              <FieldRow
                label={t('fields.margin')}
                value={margin.abs != null
                  ? <span className={margin.abs < 0 ? 'text-rose-600' : 'text-slate-700'}>{formatCurrency(margin.abs, product.currency)}{margin.pct != null ? ` · ${margin.pct.toFixed(0)}%` : ''}</span>
                  : <span className="text-slate-400">--</span>}
              />
              <InlineField
                label={t('fields.taxPercent')}
                value={product.tax_rate ?? ''}
                type="number"
                display={() => (product.tax_rate != null ? `${product.tax_rate}%` : <span className="text-slate-400">--</span>)}
                onSave={(v) => saveField('tax_rate', v)}
              />
              <InlineField
                label={t('fields.currency')}
                value={product.currency || 'USD'}
                options={CURRENCY_OPTIONS}
                display={() => product.currency || 'USD'}
                onSave={(v) => saveField('currency', v)}
              />
              <InlineField
                label={t('fields.status')}
                value={product.is_active !== false ? 'true' : 'false'}
                options={STATUS_OPTIONS}
                display={() => (product.is_active !== false ? <Badge color="green">{t('fields.active')}</Badge> : <Badge color="gray">{t('fields.inactive')}</Badge>)}
                onSave={(v) => saveField('is_active', v === 'true')}
              />
            </FieldGrid>
            {product.description ? (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-0.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('fields.description')}</p>
                <p className="whitespace-pre-line text-sm text-slate-700">{product.description}</p>
              </div>
            ) : null}
          </div>

          {tracks ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">{t('productDetails.inventoryTab')}</h3>
                <button type="button" onClick={() => setTab('inventory')} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('productDetails.viewMovements')} →</button>
              </div>
              <FieldGrid>
                <FieldRow label={t('fields.onHand')} value={<span className="font-semibold text-slate-800">{product.stock_quantity}{product.unit ? ` ${product.unit}` : ''}</span>} />
                <FieldRow label={t('fields.stockValue')} value={formatCurrency(stockValueOf(product), product.currency)} />
                <FieldRow label={t('productDetails.lowStockAt')} value={product.low_stock_threshold ?? null} />
              </FieldGrid>
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <RelatedRecordsCard
            title={t('productDetails.openQuotes')}
            icon={ICONS.quotes}
            count={usage?.open_quotes_count}
            items={usage?.open_quotes || []}
            loading={!usage}
            emptyText={t('productDetails.noOpenQuotes')}
            onItemClick={(q) => navigate(`/products/quotations/${q.id}`)}
            onViewAll={usage?.open_quotes?.length ? () => navigate('/products/quotations') : undefined}
            renderItem={(q) => (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{q.quote_number}{q.customer ? ` · ${q.customer}` : ''}</p>
                  <p className="truncate text-xs text-slate-400">{q.title || '—'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge color={QUOTE_STATUS_BADGE_COLOR[q.status] || 'gray'}>{quoteStatusLabel(q.status)}</Badge>
                  <span className="text-xs font-semibold text-slate-700">{formatCurrency(q.total, q.currency || product.currency)}</span>
                </div>
              </div>
            )}
          />

          <RelatedRecordsCard
            title={t('productDetails.activeSubscriptions')}
            icon={ICONS.subscriptions}
            count={usage?.active_subscriptions_count}
            items={usage?.active_subscriptions || []}
            loading={!usage}
            emptyText={t('productDetails.noActiveSubscriptions')}
            onItemClick={(s) => navigate(`/products/subscriptions/${s.id}`)}
            onViewAll={usage?.active_subscriptions?.length ? () => navigate('/products/subscriptions') : undefined}
            renderItem={(s) => (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{s.name || s.customer || t('productDetails.subscriptionFallback', { id: s.id })}</p>
                  <p className="truncate text-xs text-slate-400">{t(`status.billingCycle.${s.billing_cycle}`, { defaultValue: cap(s.billing_cycle) })}</p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-slate-700">{formatCurrency(s.monthly_value, s.currency || product.currency)}{t('status.billingCycleSuffix.monthly')}</span>
              </div>
            )}
          />

          <RelatedRecordsCard
            title={t('productDetails.recentInvoices')}
            icon={ICONS.invoices}
            count={usage?.invoices_count}
            items={usage?.recent_invoices || []}
            loading={!usage}
            emptyText={t('productDetails.notYetInvoiced')}
            renderItem={(inv) => (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{inv.invoice_number || t('productDetails.invoiceFallback', { id: inv.id })}</p>
                  <p className="truncate text-xs text-slate-400">{inv.date || '—'}{inv.units ? ` · ${t('productDetails.unitsCount', { count: inv.units })}` : ''}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge color={INVOICE_STATUS_COLORS[inv.status] || 'gray'}>{invoiceStatusLabel(inv.status)}</Badge>
                  <span className="text-xs font-semibold text-slate-700">{formatCurrency(inv.amount, product.currency)}</span>
                </div>
              </div>
            )}
          />
        </div>
      </div>
    </div>
  );

  const inventoryTab = (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{t('fields.onHand')}</p>
          <p className="text-2xl font-bold text-slate-900">{product.stock_quantity}{product.unit ? <span className="ms-1 text-base font-medium text-slate-400">{product.unit}</span> : null}</p>
        </div>
        <Button onClick={() => setAdjusting(true)}>{t('productDetails.adjustStock')}</Button>
      </div>
      {movements.length === 0 ? (
        <EmptyState title={t('inventoryPage.noMovementsTitle')} description={t('inventoryPage.noMovementsDescription')} />
      ) : (
        <div className="space-y-2">
          {movements.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
              <div>
                <div className="flex items-center gap-2">
                  <Badge color={MOVE_COLOR[m.type] || 'gray'}>{t(`status.movementType.${m.type}`, { defaultValue: cap(m.type) })}</Badge>
                  <span className={`text-sm font-semibold ${m.quantity >= 0 ? 'text-green-600' : 'text-red-600'}`}>{m.quantity >= 0 ? `+${m.quantity}` : m.quantity}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{formatDateTime(m.created_at)}{m.creator?.name ? ` · ${m.creator.name}` : ''}{m.reference ? ` · ${m.reference}` : ''}</p>
                {m.note ? <p className="mt-0.5 text-xs text-slate-500">{m.note}</p> : null}
              </div>
              <div className="text-end"><p className="text-xs text-slate-400">{t('fields.balance')}</p><p className="text-sm font-semibold text-slate-800">{m.balance_after}</p></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <RecordDetailShell
        pageTitle={product.name}
        avatar={avatar}
        title={product.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate(ROUTES.PRODUCTS)}
        backLabel={t('productDetails.backLabel')}
        actions={actions}
        menuItems={[
          { label: t('actions.duplicate'), onClick: startDuplicate },
          { label: tc('actions.delete'), onClick: remove, danger: true },
        ]}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setTab}
      >
        {activeTab === 'inventory' && tracks ? inventoryTab : overview}
      </RecordDetailShell>

      {editing ? (
        <ProductModal
          initial={productToForm(product)}
          onClose={() => { setEditing(false); load(); }}
          onSaved={(_isEdit, saved) => { setEditing(false); toast.success(updated('Product')); if (saved) setProduct(saved); else load(); loadUsage(); }}
        />
      ) : null}

      {duplicating ? (
        <ProductModal
          initial={duplicating}
          onClose={() => setDuplicating(null)}
          onSaved={(_isEdit, saved) => { setDuplicating(null); toast.success(created('Product')); if (saved?.id) navigate(`/products/${saved.id}`); }}
        />
      ) : null}

      {adjusting ? (
        <AdjustStockModal
          product={product}
          onClose={() => setAdjusting(false)}
          onSaved={() => { setAdjusting(false); toast.success(t('inventoryPage.movementRecorded')); load(); loadMovements(); loadUsage(); }}
        />
      ) : null}

      <ConfirmDialogEl />
    </>
  );
}
