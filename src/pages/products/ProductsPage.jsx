import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Badge, RecordsView } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import ProductModal, { emptyProductForm, productToForm } from '../../components/products/ProductModal';
import BulkEditModal from '../../components/records/BulkEditModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import productService from '../../services/productService';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';

const TYPES = ['physical', 'digital'];
const TYPE_COLOR = { physical: 'blue', digital: 'navy' };
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

function Thumb({ url }) {
  if (url) {
    return <img src={url} alt="" className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover" />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-300">
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M6 4h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z" />
      </svg>
    </span>
  );
}

export default function ProductsPage() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const toast = useToast();
  const typeLabel = (v) => t(`status.productType.${v}`, { defaultValue: cap(v) });
  const typeFilterOptions = useMemo(() => [
    { value: '', label: t('productsPage.allTypes') },
    ...TYPES.map((v) => ({ value: v, label: typeLabel(v) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [t]);
  const boardStages = useMemo(() => TYPES.map((v) => ({ value: v, label: typeLabel(v) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ type: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [selectedRows, setSelectedRows] = useState([]);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const reqRef = useRef(0);

  // Server-paginated fetch. A request counter ignores stale responses when the
  // user types/filters faster than the API answers.
  const load = useCallback(async (page = 1, perPage) => {
    const reqId = ++reqRef.current;
    try {
      setLoading(true); setError(null);
      const res = await productService.list({
        page,
        per_page: perPage || pagination.per_page,
        search: search.trim() || undefined,
        type: filterValues.type || undefined,
        sort_by: sortBy || undefined,
        sort_order: sortOrder,
      });
      if (reqId !== reqRef.current) return;
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      if (reqId === reqRef.current) setError(getErrorMessage(err, { action: 'load', entity: 'products' }));
    } finally {
      if (reqId === reqRef.current) setLoading(false);
    }
  }, [search, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Whole-catalog metrics + category list (so the page numbers stay correct past page 1).
  const loadMeta = useCallback(async () => {
    try { const res = await productService.meta(); setMeta(res.data || null); } catch { /* metrics fall back to 0 */ }
  }, []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  // Debounced refetch on search / filter / sort change → back to page 1.
  useEffect(() => {
    const t = setTimeout(() => { load(1); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filterValues, sortBy, sortOrder]);

  const refresh = () => { load(pagination.current_page); loadMeta(); };

  // Coerce the select-string is_active ('true'/'false') to a real boolean so the
  // boolean column persists correctly across MySQL/Postgres/sqlite.
  const updateProduct = (pid, patch) => {
    const p = { ...patch };
    if ('is_active' in p) p.is_active = p.is_active === true || p.is_active === 'true';
    return productService.update(pid, p);
  };
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: refresh,
    remove: (id) => productService.remove(id),
    update: updateProduct,
    entityLabel: t('productsPage.entityLabel'),
    confirm,
    toast,
  });
  const bulkActions = [
    { label: tc('actions.edit'), onClick: bulk.openBulkEdit },
    { label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];
  const bulkEditFields = [
    { key: 'type', label: t('fields.type'), options: [{ value: 'physical', label: t('status.productType.physical') }, { value: 'digital', label: t('status.productType.digital') }] },
    { key: 'is_active', label: t('fields.status'), options: [{ value: 'true', label: t('fields.active') }, { value: 'false', label: t('fields.inactive') }] },
  ];

  const remove = async (p) => {
    const ok = await confirm({ title: t('confirm.deleteProductTitle'), message: t('confirm.deleteProductMessage', { name: p.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await productService.remove(p.id); toast.success(deleted('Product')); refresh(); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the product' })); }
  };

  const metrics = useMemo(() => {
    const c = meta?.counts || {};
    return [
      { label: t('productsPage.totalProducts'), value: c.total ?? pagination.total ?? 0 },
      { label: t('status.productType.physical'), value: c.physical ?? 0 },
      { label: t('status.productType.digital'), value: c.digital ?? 0 },
      { label: t('fields.active'), value: c.active ?? 0 },
      { label: t('productsPage.lowStock'), value: c.low_stock ?? 0 },
      { label: t('productsPage.avgMargin'), value: meta?.avg_margin != null ? `${meta.avg_margin}%` : '—' },
    ];
  }, [meta, pagination.total, t]);

  const handleCellSave = async (row, key, value) => {
    let v = value;
    if (['price'].includes(key)) { v = (value === '' || value == null) ? null : Number(value); if (Number.isNaN(v)) throw new Error(t('inventoryPage.validNumberError')); }
    const prev = { [key]: row[key] };
    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await productService.update(row.id, { [key]: v }); loadMeta(); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    {
      key: 'name',
      label: t('fields.name'),
      editable: true,
      editType: 'text',
      sortable: true,
      render: (v, row) => (
        <div className="flex items-center gap-2.5">
          <Thumb url={row.image_url} />
          <span className="font-medium text-slate-800">{v}</span>
        </div>
      ),
    },
    { key: 'type', label: t('fields.type'), editable: true, editType: 'select', editOptions: boardStages, sortable: true, render: (v) => <Badge color={TYPE_COLOR[v] || 'gray'}>{typeLabel(v)}</Badge> },
    { key: 'sku', label: t('fields.sku'), editable: true, editType: 'text', sortable: true, render: (v) => v || '—' },
    { key: 'category', label: t('fields.category'), editable: true, editType: 'text', sortable: true, render: (v) => v || '—' },
    { key: 'unit', label: t('fields.unit'), editable: true, editType: 'text', render: (v) => v || '—' },
    { key: 'price', label: t('fields.price'), editable: true, editType: 'text', sortable: true, render: (v, row) => formatCurrency(v, row.currency) },
    {
      key: 'margin',
      label: t('fields.margin'),
      sortable: false, // computed client-side from price/cost — the server can't sort it
      render: (_, row) => {
        const price = Number(row.price) || 0;
        const cost = row.cost != null && row.cost !== '' ? Number(row.cost) : null;
        if (cost == null) return <span className="text-slate-300">—</span>;
        const diff = price - cost;
        const pct = price > 0 ? (diff / price) * 100 : null;
        return <span className={diff < 0 ? 'text-rose-600' : 'text-slate-700'}>{pct != null ? `${pct.toFixed(0)}%` : formatCurrency(diff, row.currency)}</span>;
      },
    },
    {
      key: 'stock_quantity',
      label: t('fields.stock'),
      sortable: true,
      render: (v, row) => (row.track_inventory
        ? <Badge color={row.is_low_stock ? 'red' : 'green'}>{t('productsPage.inStock', { count: v })}</Badge>
        : '—'),
    },
    {
      key: 'is_active',
      label: t('fields.active'),
      render: (v) => (v !== false ? <Badge color="green">{t('fields.active')}</Badge> : <Badge color="gray">{t('fields.inactive')}</Badge>),
    },
  ];

  const filters = [
    { key: 'type', label: t('fields.type'), options: typeFilterOptions },
  ];

  const actions = [
    { label: tc('actions.edit'), onClick: (row) => setModal(productToForm(row)) },
    { label: t('actions.duplicate'), onClick: (row) => setModal({ ...productToForm(row), id: undefined, sku: '', name: t('productsPage.copyName', { name: row.name }), images: [] }) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('productsPage.title')}
        storageKey="products"
        primaryAction={{ label: t('productsPage.createProduct'), onClick: () => setModal(emptyProductForm()) }}
        importConfig={{ target: 'product', label: t('productsPage.title'), onImported: refresh }}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={() => load(pagination.current_page)}
        emptyMessage={t('productsPage.emptyMessage')}
        pagination={pagination}
        onPageChange={(p) => load(p)}
        onPerPageChange={(pp) => load(1, pp)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('productsPage.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(row) => navigate(`/products/${row.id}`)}
        metrics={metrics}
        allowedViewTypes={['table']}
      />

      {modal ? (
        <ProductModal
          initial={modal}
          onClose={() => { setModal(null); refresh(); }}
          onSaved={(isEdit) => { setModal(null); toast.success(isEdit ? updated('Product') : created('Product')); refresh(); }}
        />
      ) : null}
      <BulkEditModal
        isOpen={bulk.bulkEditOpen}
        onClose={bulk.closeBulkEdit}
        count={selectedRows.length}
        entityLabel={t('productsPage.entityLabel')}
        fields={bulkEditFields}
        applying={bulk.applying}
        onApply={bulk.handleBulkEdit}
      />
      <ConfirmDialogEl />
    </div>
  );
}
