import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Input, Select, Textarea, LoadingState } from '../../components';
import { formatDate, formatCurrency, todayInput } from '../../utils/formatters';
import financeService from '../../services/financeService';
import { vendorPaymentService } from '../../services/dealLifecycleService';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import DealFirstCreateModal from '../../components/finance/DealFirstCreateModal';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import usePagePermissions from '../../hooks/usePagePermissions';
import { PAYMENT_METHOD_COLORS } from '../../constants/financeColors';
import exportRowsToCsv, { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { created, deleted } from '../../constants/messages';

const PAYMENT_METHOD_VALUES = Object.keys(PAYMENT_METHOD_COLORS);
const methodColors = PAYMENT_METHOD_COLORS;

const todayIso = () => todayInput();
const initialForm = () => ({ vendor_cost_id: '', amount: '', payment_date: todayIso(), payment_method: 'bank_transfer', payment_reference: '', notes: '' });

function VendorCostPaymentFields({ deal, form, setForm, errors }) {
  const { t } = useTranslation('finance');
  const methodFormOptions = PAYMENT_METHOD_VALUES.map((value) => ({ value, label: t(`paymentMethod.${value}`, { defaultValue: value }) }));
  const [costs, setCosts] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true; setLoading(true);
    (async () => {
      try {
        const rows = await fetchAllPages(financeService.getVendorCosts, { deal_id: deal.id });
        const allowed = rows.filter((vc) => vc.status !== 'cancelled' && Number(vc.remaining_balance ?? vc.cost_amount) > 0);
        if (alive) setCosts(allowed);
      } catch (e) { console.error('Failed to load vendor costs', e); if (alive) setCosts([]); } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [deal.id]);
  if (loading) return <LoadingState message={t('payments.loadingVendorCosts')} className="py-16" spinnerClassName="h-8 w-8" />;
  if (costs.length === 0) return <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{t('payments.noOpenVendorCosts')}</div>;
  const options = [{ value: '', label: t('filters.selectVendorCost') }, ...costs.map((vc) => ({ value: vc.id, label: t('misc.vendorCostOptionDue', { name: vc.vendor_name, amount: formatCurrency(vc.remaining_balance ?? vc.cost_amount) }) }))];
  return (
    <div className="space-y-4">
      <Select label={`${t('fields.vendorCost')} *`} id="w-vp-cost" value={form.vendor_cost_id} onChange={(e) => setForm({ ...form, vendor_cost_id: e.target.value })} options={options} error={errors.vendor_cost_id} />
      <div className="grid grid-cols-2 gap-3">
        <Input label={`${t('fields.amount')} *`} id="w-vp-amount" type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} error={errors.amount} placeholder="0.00" />
        <Input label={`${t('fields.paymentDate')} *`} id="w-vp-date" type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} error={errors.payment_date} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Select label={t('fields.paymentMethod')} id="w-vp-method" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} options={methodFormOptions} error={errors.payment_method} />
        <Input label={t('fields.reference')} id="w-vp-ref" value={form.payment_reference} onChange={(e) => setForm({ ...form, payment_reference: e.target.value })} error={errors.payment_reference} placeholder={t('payments.referencePlaceholder')} />
      </div>
      <Textarea label={t('fields.notes')} id="w-vp-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} error={errors.notes} placeholder={t('payments.notesPlaceholderShort')} />
    </div>
  );
}

export default function FinanceVendorPayments() {
  const { t } = useTranslation('finance');
  const navigate = useNavigate();
  const { canCreate, canDelete } = usePagePermissions();
  const [searchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ payment_method: '' });
  const [sortBy, setSortBy] = useState('payment_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [summary, setSummary] = useState({});
  const [selectedRows, setSelectedRows] = useState([]);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(initialForm());
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const methodFilter = filterValues.payment_method || '';

  const methodLabel = (v) => (v ? t(`paymentMethod.${v}`, { defaultValue: v }) : v);
  const methodFilterOptions = [
    { value: '', label: t('filters.allMethods') },
    ...PAYMENT_METHOD_VALUES.map((value) => ({ value, label: methodLabel(value) })),
  ];
  const boardStages = PAYMENT_METHOD_VALUES.map((value) => ({ value, label: methodLabel(value) }));
  // Flat columns for the full-dataset CSV export (the whole filtered set).
  const VENDOR_PAYMENT_EXPORT_COLUMNS = [
    { key: 'id', label: t('fields.id') },
    { key: 'vendor', label: t('fields.vendor') },
    { key: 'deal', label: t('fields.deal') },
    { key: 'client_po', label: t('fields.clientPo') },
    { key: 'payment_date', label: t('fields.paymentDate') },
    { key: 'amount', label: t('fields.amount') },
    { key: 'payment_method', label: t('fields.method') },
    { key: 'payment_reference', label: t('fields.reference') },
  ];

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchData = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true); setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy || 'payment_date', sort_order: sortOrder || 'desc' };
      if (debouncedSearch) params.search = debouncedSearch;
      if (methodFilter) params.payment_method = methodFilter;
      const res = await financeService.getVendorPayments(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setItems(res.data?.items || []);
      setSummary(res.data?.summary || {});
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) { if (myReq !== reqIdRef.current) return; setError(getErrorMessage(err, { action: 'load', entity: t('entities.vendorPayments') })); } finally { if (myReq === reqIdRef.current) setLoading(false); }
  }, [debouncedSearch, methodFilter, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchData already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchData(1); }, [fetchData]);

  const openCreate = () => { setForm(initialForm()); setFormErrors({}); setShowCreate(true); };

  const action = searchParams.get('action');
  useEffect(() => {
    if (action === 'create') {
      openCreate();
      navigate('/finance/vendor-payments', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  const handleCreate = async () => {
    const errors = {};
    if (!form.vendor_cost_id) errors.vendor_cost_id = t('validation.vendorCostRequired');
    if (!form.amount || Number(form.amount) <= 0) errors.amount = t('validation.amountGreaterThanZero');
    if (!form.payment_date) errors.payment_date = t('validation.paymentDateRequired');
    if (Object.keys(errors).length) { setFormErrors(errors); return; }

    setSaving(true);
    try {
      const payload = { amount: Number(form.amount), payment_date: form.payment_date, payment_method: form.payment_method };
      if (form.payment_reference.trim()) payload.payment_reference = form.payment_reference.trim();
      if (form.notes.trim()) payload.notes = form.notes.trim();
      await vendorPaymentService.create(form.vendor_cost_id, payload);
      setShowCreate(false);
      toast.success(created(t('entities.payment')));
      fetchData(1);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setFormErrors(Object.keys(fieldErrors).length ? fieldErrors : { amount: getErrorMessage(err, { action: 'create', entity: t('entities.payment') }) });
    } finally { setSaving(false); }
  };

  const handleDelete = async (row) => {
    const ok = await confirm({ title: t('confirm.deletePaymentTitle'), message: t('confirm.deletePaymentMessage', { amount: formatCurrency(row.amount) }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await vendorPaymentService.delete(row.vendor_cost_record_id, row.id);
      toast.success(deleted(t('entities.payment')));
      fetchData(pagination.current_page);
    } catch (err) {
      // A failed single-row delete is a transient action failure — surface it as a
      // toast, not the full-page ErrorState (which is reserved for list-load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.payment') }));
    }
  };

  // Export the full filtered set (every page), not just the rows on screen.
  const handleExportAll = useCallback(async () => {
    const params = { sort_by: sortBy || 'payment_date', sort_order: sortOrder || 'desc' };
    if (debouncedSearch) params.search = debouncedSearch;
    if (methodFilter) params.payment_method = methodFilter;
    const rows = await fetchAllPages(financeService.getVendorPayments, params);
    exportRowsToCsv(rows.map((r) => ({
      id: `#${r.id}`,
      vendor: r.vendor_cost_record?.vendor_name || '',
      deal: r.vendor_cost_record?.deal?.title || (r.vendor_cost_record?.deal_id ? t('fallbacks.dealNumber', { id: r.vendor_cost_record.deal_id }) : ''),
      client_po: r.vendor_cost_record?.sub_deal?.po_number || '',
      payment_date: r.payment_date ? formatDate(r.payment_date) : '',
      amount: r.amount,
      payment_method: methodLabel(r.payment_method),
      payment_reference: r.payment_reference || '',
    })), VENDOR_PAYMENT_EXPORT_COLUMNS, 'vendor-payments');
  }, [debouncedSearch, methodFilter, sortBy, sortOrder, t]);

  const dealIdOf = (row) => row.vendor_cost_record?.deal_id;

  const columns = [
    { key: 'id', label: t('fields.id'), render: (v) => `#${v}` },
    { key: 'vendor', label: t('fields.vendor'), sortable: false, render: (_, row) => row.vendor_cost_record?.vendor_name || '—' },
    {
      key: 'deal',
      label: t('fields.deal'),
      sortable: false,
      render: (_, row) => {
        const vcr = row.vendor_cost_record;
        return vcr?.deal_id ? (vcr.deal?.title || t('fallbacks.dealNumber', { id: vcr.deal_id })) : '—';
      },
    },
    { key: 'client_po', label: t('fields.clientPo'), sortable: false, render: (_, row) => row.vendor_cost_record?.sub_deal?.po_number || '—' },
    { key: 'payment_date', label: t('fields.paymentDate'), render: (v) => formatDate(v) },
    { key: 'amount', label: t('fields.amount'), render: (v) => formatCurrency(v) },
    { key: 'payment_method', label: t('fields.method'), render: (v) => methodLabel(v) || '—' },
    { key: 'payment_reference', label: t('fields.reference'), render: (v) => v || '—' },
  ];

  const actions = [
    {
      label: t('actions.viewDeal'),
      onClick: (row) => { const id = dealIdOf(row); if (id) navigate(`/deals/${id}`); },
    },
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) }] : []),
  ];

  const filters = [
    { key: 'payment_method', label: t('fields.method'), options: methodFilterOptions },
  ];

  const boardConfig = {
    stages: boardStages,
    stageKey: 'payment_method',
    cardTitle: (row) => row.vendor_cost_record?.vendor_name || t('fallbacks.paymentNumber', { id: row.id }),
    cardSubtitle: (row) => formatCurrency(row.amount),
    badgeColors: methodColors,
  };

  const metrics = [
    { label: t('metrics.payments'), value: pagination.total },
    { label: t('metrics.totalPaid'), value: formatCurrency(summary.total_amount || 0) },
    { label: t('metrics.paidThisMonth'), value: formatCurrency(summary.this_month_amount || 0) },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('module.vendorPayments')}
        storageKey="finance-vendor-payments"
        primaryAction={canCreate ? { label: t('actions.recordVendorPayment'), onClick: openCreate } : undefined}
        onExport={handleExportAll}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={() => fetchData(pagination.current_page, pagination.per_page)}
        emptyMessage={t('payments.emptyVendor')}
        pagination={pagination}
        onPageChange={(page) => fetchData(page, pagination.per_page)}
        onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('payments.searchVendorPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => { const id = dealIdOf(row); if (id) navigate(`/deals/${id}`); }}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
        metrics={metrics}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
      />

      <DealFirstCreateModal
        isOpen={showCreate} onClose={() => setShowCreate(false)} accent="rose"
        icon={<svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M7 17L17 7M9 7h8v8" /></svg>}
        title={t('payments.vendorCreateTitle')} subtitle={t('payments.vendorCreateSubtitle')}
        detailStepLabel={t('payments.detailStepLabel')} submitLabel={t('actions.recordPayment')}
        submitting={saving} canSubmit={!!form.vendor_cost_id} onSubmit={handleCreate}
      >
        {(deal) => <VendorCostPaymentFields deal={deal} form={form} setForm={setForm} errors={formErrors} />}
      </DealFirstCreateModal>

      <ConfirmDialogEl />
    </div>
  );
}
