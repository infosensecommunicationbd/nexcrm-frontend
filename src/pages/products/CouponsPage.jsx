import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, RecordsView } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import CouponModal, { emptyCoupon, couponToForm } from '../../components/products/CouponModal';
import couponService from '../../services/couponService';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';

const STATUS_COLOR = { active: 'green', scheduled: 'blue', expired: 'gray', used_up: 'amber', inactive: 'gray' };
const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const STATUS_KEY = { active: 'active', scheduled: 'scheduled', expired: 'expired', used_up: 'usedUp', inactive: 'inactive' };

function discountLabel(c) {
  return c.discount_type === 'percent' ? `${Number(c.discount_value)}%` : formatCurrency(c.discount_value);
}

export default function CouponsPage() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const statusLabel = (v) => (STATUS_KEY[v] ? t(`status.couponStatus.${STATUS_KEY[v]}`) : cap(v));
  const statusFilterOptions = [
    { value: '', label: t('couponsPage.allCoupons') },
    ...Object.keys(STATUS_KEY).map((v) => ({ value: v, label: statusLabel(v) })),
  ];
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [confirm, ConfirmDialogEl] = useConfirm();

  const load = async () => {
    try {
      setLoading(true); setError(null);
      const res = await couponService.list();
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'coupons' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const remove = async (c) => {
    const ok = await confirm({ title: t('couponsPage.deleteTitle'), message: t('couponsPage.deleteMessage', { code: c.code }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await couponService.remove(c.id); toast.success(deleted('Coupon')); load(); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the coupon' })); }
  };

  const data = useMemo(() => {
    let rows = [...items];
    const q = search.trim().toLowerCase();
    if (q) rows = rows.filter((c) => [c.code, c.description].some((f) => String(f || '').toLowerCase().includes(q)));
    if (filterValues.status) rows = rows.filter((c) => c.status === filterValues.status);
    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        const av = a?.[sortBy]; const bv = b?.[sortBy];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        // Decimal columns arrive as strings ("10.00") — compare numerically,
        // not lexically ("10.00" would sort before "9.00").
        const an = Number(av); const bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') return (an - bn) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const metrics = useMemo(() => [
    { label: t('couponsPage.totalCoupons'), value: items.length },
    { label: t('fields.active'), value: items.filter((c) => c.status === 'active').length },
    { label: t('couponsPage.totalRedemptions'), value: items.reduce((sum, c) => sum + (Number(c.used_count) || 0), 0) },
  ], [items, t]);

  const columns = [
    { key: 'code', label: t('fields.code'), render: (v) => <span className="font-mono font-semibold text-slate-800">{v}</span> },
    { key: 'description', label: t('fields.description'), render: (v) => v || '—' },
    { key: 'discount_value', label: t('fields.discount'), render: (_, c) => <span className="font-medium text-slate-700">{discountLabel(c)}</span> },
    {
      key: 'applies_to',
      label: t('couponModal.appliesTo'),
      render: (v, c) => {
        if (v !== 'products') return t('couponModal.allProducts');
        const n = (c.product_ids || []).length;
        return t('couponsPage.productsCount', { count: n });
      },
    },
    { key: 'used_count', label: t('fields.used'), render: (v, c) => `${Number(v) || 0}${c.max_redemptions ? ` / ${c.max_redemptions}` : ''}` },
    { key: 'expires_at', label: t('fields.validity'), render: (_, c) => {
      const from = c.starts_at ? formatDate(c.starts_at) : null;
      const to = c.expires_at ? formatDate(c.expires_at) : null;
      if (!from && !to) return t('couponsPage.always');
      return `${from || '—'} → ${to || '—'}`;
    } },
    { key: 'status', label: t('fields.status'), render: (v) => <Badge color={STATUS_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge> },
  ];

  const filters = [{ key: 'status', label: t('fields.status'), options: statusFilterOptions }];

  const actions = [
    { label: tc('actions.edit'), onClick: (row) => setModal(couponToForm(row)) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: load,
    remove: (id) => couponService.remove(id),
    entityLabel: t('couponsPage.entityLabel'),
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('couponsPage.title')}
        storageKey="coupons"
        primaryAction={{ label: t('couponsPage.createCoupon'), onClick: () => setModal(emptyCoupon()) }}
        importConfig={{ target: 'coupon', label: t('couponsPage.title'), onImported: load }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('couponsPage.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('couponsPage.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => setModal(couponToForm(row))}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        allowedViewTypes={['table']}
      />

      {modal ? (
        <CouponModal
          initial={modal}
          onClose={() => setModal(null)}
          onSaved={(isEdit) => { setModal(null); toast.success(isEdit ? updated('Coupon') : created('Coupon')); load(); }}
        />
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
