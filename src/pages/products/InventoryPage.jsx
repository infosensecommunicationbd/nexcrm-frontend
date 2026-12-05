import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RecordsView, Badge, Button, Modal, LoadingState, ErrorState, EmptyState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import AdjustStockModal from '../../components/products/AdjustStockModal';
import productService from '../../services/productService';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';

const MOVE_COLOR = { purchase: 'green', sale: 'blue', adjustment: 'yellow', return: 'navy' };
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

function HistoryModal({ product, onClose }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try { setLoading(true); const res = await productService.movements(product.id); setRows(Array.isArray(res.data) ? res.data : []); }
      catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the movement history' })); } finally { setLoading(false); }
    })();
  }, [product.id]);

  return (
    <Modal isOpen onClose={onClose} title={t('inventoryPage.stockHistoryTitle', { name: product.name })} size="lg" placement="right"
      footer={<Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>}>
      {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : rows.length === 0 ? (
        <EmptyState title={t('inventoryPage.noMovementsTitle')} description={t('inventoryPage.noMovementsDescription')} />
      ) : (
        <div className="space-y-2">
          {rows.map((m) => (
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
    </Modal>
  );
}

const stockValueOf = (p) => (Number(p.cost) || 0) * Number(p.stock_quantity || 0);

export default function InventoryPage() {
  const { t } = useTranslation('products');
  const toast = useToast();
  const stockStatusFilterOptions = [
    { value: '', label: t('inventoryPage.allStock') },
    { value: 'low', label: t('inventoryPage.lowStock') },
    { value: 'out', label: t('inventoryPage.outOfStock') },
  ];
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ stock: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [adjust, setAdjust] = useState(null);
  const [history, setHistory] = useState(null);
  const reqRef = useRef(0);

  // Server-paginated tracked products (search + stock-status filter + sort run server-side).
  const load = useCallback(async (page = 1, perPage) => {
    const reqId = ++reqRef.current;
    try {
      setLoading(true); setError(null);
      const res = await productService.inventory({
        page,
        per_page: perPage || pagination.per_page,
        search: search.trim() || undefined,
        stock: filterValues.stock || undefined,
        sort_by: sortBy || undefined,
        sort_order: sortOrder,
      });
      if (reqId !== reqRef.current) return;
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) { if (reqId === reqRef.current) setError(getErrorMessage(err, { action: 'load', entity: 'inventory' })); }
    finally { if (reqId === reqRef.current) setLoading(false); }
  }, [search, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Whole-catalog rollups for the metric cards (correct past page 1).
  const loadSummary = useCallback(async () => {
    try { const res = await productService.inventorySummary(); setSummary(res.data || null); } catch { /* metrics fall back to 0 */ }
  }, []);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  useEffect(() => {
    const t = setTimeout(() => { load(1); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filterValues, sortBy, sortOrder]);

  const refresh = () => { load(pagination.current_page); loadSummary(); };

  const s = summary || {};
  const metrics = [
    { label: t('inventoryPage.trackedSkus'), value: s.tracked_skus ?? 0 },
    { label: t('inventoryPage.totalUnits'), value: s.total_units ?? 0 },
    { label: t('fields.stockValue'), value: formatCurrency(s.stock_value ?? 0) },
    { label: t('productsPage.lowStock'), value: s.low_stock ?? 0 },
    { label: t('inventoryPage.outOfStock'), value: s.out_of_stock ?? 0 },
  ];

  const handleCellSave = async (row, key, value) => {
    let v = value;
    if (['low_stock_threshold'].includes(key)) { v = (value === '' || value == null) ? null : parseInt(value, 10); if (Number.isNaN(v)) throw new Error(t('inventoryPage.validNumberError')); }
    const prev = { [key]: row[key] };
    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    // Refetch the page so the server-computed is_low_stock (the Low badge) reflects
    // a just-edited reorder point; also refresh the rollup metrics.
    try { await productService.update(row.id, { [key]: v }); load(pagination.current_page); loadSummary(); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    {
      key: 'name',
      label: t('fields.product'),
      editable: true,
      editType: 'text',
      sortable: true,
      render: (value, p) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-800">{p.name}</span>
            {p.stock_quantity <= 0 ? <Badge color="red">{t('inventoryPage.outBadge')}</Badge> : p.is_low_stock ? <Badge color="yellow">{t('inventoryPage.lowBadge')}</Badge> : null}
          </div>
          {p.category ? <p className="text-xs text-slate-400">{p.category}</p> : null}
        </div>
      ),
    },
    { key: 'sku', label: t('fields.sku'), editable: true, editType: 'text', sortable: true, render: (v) => v || '—' },
    { key: 'stock_quantity', label: t('fields.onHand'), sortable: true, render: (v) => <span className="font-semibold text-slate-800">{v}</span> },
    { key: 'low_stock_threshold', label: t('fields.reorderAt'), editable: true, editType: 'text', sortable: true, render: (v) => (v ?? '—') },
    { key: 'stock_value', label: t('fields.stockValue'), sortable: false, render: (_, p) => formatCurrency(stockValueOf(p), p.currency) }, // computed client-side — the server can't sort it
  ];

  const actions = [
    { label: t('actions.adjust'), onClick: (row) => setAdjust(row) },
    { label: t('actions.history'), onClick: (row) => setHistory(row) },
  ];

  const filters = [
    { key: 'stock', label: t('fields.stock'), options: stockStatusFilterOptions },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('inventoryPage.title')}
        storageKey="inventory"
        importConfig={{ target: 'inventory', label: t('inventoryPage.title'), onImported: refresh }}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={() => load(pagination.current_page)}
        emptyMessage={t('inventoryPage.emptyMessage')}
        pagination={pagination}
        onPageChange={(p) => load(p)}
        onPerPageChange={(pp) => load(1, pp)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('inventoryPage.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        metrics={metrics}
        onCellSave={handleCellSave}
      />

      {adjust ? <AdjustStockModal product={adjust} onClose={() => setAdjust(null)} onSaved={() => { setAdjust(null); toast.success(t('inventoryPage.movementRecorded')); refresh(); }} /> : null}
      {history ? <HistoryModal product={history} onClose={() => setHistory(null)} /> : null}
    </div>
  );
}
