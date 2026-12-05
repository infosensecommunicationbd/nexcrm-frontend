import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Badge, Modal } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { formatDate, formatCurrency, todayInput } from '../../utils/formatters';
import financeService from '../../services/financeService';
import { vendorCostService } from '../../services/dealLifecycleService';
import DealFirstCreateModal from '../../components/finance/DealFirstCreateModal';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import usePagePermissions from '../../hooks/usePagePermissions';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { VENDOR_COST_STATUS_COLORS } from '../../constants/financeColors';
import exportRowsToCsv, { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { created, updated, deleted } from '../../constants/messages';

const statusColors = VENDOR_COST_STATUS_COLORS;
const VENDOR_COST_STATUS_VALUES = Object.keys(VENDOR_COST_STATUS_COLORS);

const todayIso = () => todayInput();
const initialForm = () => ({
  deal_id: '',
  vendor_name: '',
  vendor_po_number: '',
  cost_amount: '',
  cost_date: todayIso(),
  status: 'unpaid',
  custom_fields: {},
});

export default function FinanceVendorCosts() {
  const { t } = useTranslation('finance');
  const navigate = useNavigate();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [summary, setSummary] = useState({});
  const [selectedRows, setSelectedRows] = useState([]);

  const [showModal, setShowModal] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm());
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const sys = useSystemFieldConfig('vendor_cost', ['vendor_name', 'cost_amount']);

  const status = filterValues.status || '';

  const statusLabel = (v) => (v ? t(`status.vendorCost.${v}`, { defaultValue: v }) : v);
  // Derived from the shared status map so the filter can never drift from the badges.
  const statusFilterOptions = [
    { value: '', label: t('filters.allStatuses') },
    ...VENDOR_COST_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) })),
  ];
  // 'paid' / 'partially_paid' are payment-derived: the backend recomputes them from
  // recorded vendor payments and rejects them on create/update. Only offer the
  // manually-settable statuses here.
  const statusFormOptions = [
    { value: 'unpaid', label: t('status.vendorCost.unpaid') }, { value: 'cancelled', label: t('status.vendorCost.cancelled') },
  ];
  const boardStages = VENDOR_COST_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) }));
  // Flat columns for the full-dataset CSV export (the whole filtered set).
  const VENDOR_COST_EXPORT_COLUMNS = [
    { key: 'vendor_name', label: t('fields.vendor') },
    { key: 'vendor_po_number', label: t('fields.vendorPoNumber') },
    { key: 'deal', label: t('fields.deal') },
    { key: 'client_po', label: t('fields.clientPo') },
    { key: 'cost_date', label: t('fields.costDate') },
    { key: 'cost_amount', label: t('fields.amount') },
    { key: 'total_paid', label: t('fields.paid') },
    { key: 'remaining_balance', label: t('fields.balance') },
    { key: 'status', label: t('fields.status') },
  ];

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchData = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true); setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy || 'created_at', sort_order: sortOrder || 'desc' };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status) params.status = status;
      const res = await financeService.getVendorCosts(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setItems(res.data?.items || []);
      setSummary(res.data?.summary || {});
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) { if (myReq !== reqIdRef.current) return; setError(getErrorMessage(err, { action: 'load', entity: t('entities.vendorCosts') })); } finally { if (myReq === reqIdRef.current) setLoading(false); }
  }, [debouncedSearch, status, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchData already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchData(1); }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm());
    setFormErrors({});
    setShowCreate(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      deal_id: row.deal_id || '',
      vendor_name: row.vendor_name || '',
      vendor_po_number: row.vendor_po_number || '',
      cost_amount: row.cost_amount ?? '',
      cost_date: row.cost_date ? String(row.cost_date).slice(0, 10) : '',
      status: row.status || 'unpaid',
      custom_fields: row.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleDelete = async (row) => {
    const ok = await confirm({ title: t('confirm.deleteVendorCostTitle'), message: t('confirm.deleteVendorCostMessage', { name: row.vendor_name || '' }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try {
      await vendorCostService.delete(row.deal_id, row.id);
      toast.success(deleted(t('entities.vendorCost')));
      fetchData(pagination.current_page);
    } catch (err) {
      // A failed single-row delete is a transient action failure — surface it as a
      // toast, not the full-page ErrorState (which is reserved for list-load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.vendorCost') }));
    }
  };

  const action = searchParams.get('action');
  useEffect(() => {
    if (action === 'create') {
      openCreate();
      navigate('/finance/vendor-costs', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  // Status deep-link: /finance/vendor-costs?status=unpaid lands here pre-filtered
  // (used by the Overview "Outstanding Vendor" card), then cleans the URL.
  const statusParam = searchParams.get('status');
  useEffect(() => {
    if (statusParam && statusFilterOptions.some((o) => o.value === statusParam)) {
      setFilterValues((v) => ({ ...v, status: statusParam }));
      navigate('/finance/vendor-costs', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusParam]);

  // Export the full filtered ledger (every page), not just the rows on screen.
  const handleExportAll = useCallback(async () => {
    const params = { sort_by: sortBy || 'created_at', sort_order: sortOrder || 'desc' };
    if (debouncedSearch) params.search = debouncedSearch;
    if (status) params.status = status;
    const rows = await fetchAllPages(financeService.getVendorCosts, params);
    exportRowsToCsv(rows.map((r) => ({
      vendor_name: r.vendor_name || '',
      vendor_po_number: r.vendor_po_number || '',
      deal: r.deal?.title || (r.deal_id ? t('fallbacks.dealNumber', { id: r.deal_id }) : ''),
      client_po: r.sub_deal?.po_number || '',
      cost_date: r.cost_date ? formatDate(r.cost_date) : '',
      cost_amount: r.cost_amount,
      total_paid: r.total_paid,
      remaining_balance: r.remaining_balance,
      status: statusLabel(r.status),
    })), VENDOR_COST_EXPORT_COLUMNS, 'vendor-costs');
  }, [debouncedSearch, status, sortBy, sortOrder, t]);

  const handleSave = async () => {
    const errors = { ...sys.missingRequired(form) };
    if (!editing && !form.deal_id) errors.deal_id = t('validation.dealRequired');
    if (!form.vendor_name.trim()) errors.vendor_name = t('validation.vendorNameRequired');
    if (!form.cost_amount || Number(form.cost_amount) <= 0) errors.cost_amount = t('validation.amountGreaterThanZero');
    if (Object.keys(errors).length) { setFormErrors(errors); return; }

    setSaving(true);
    try {
      const payload = {
        vendor_name: form.vendor_name.trim(),
        cost_amount: Number(form.cost_amount),
        status: form.status,
        vendor_po_number: form.vendor_po_number.trim() || null,
        custom_fields: form.custom_fields || {},
      };
      // Payment-derived statuses (paid/partially_paid) are recomputed by the backend; never send them.
      if (!statusFormOptions.some((o) => o.value === payload.status)) delete payload.status;
      if (form.cost_date) payload.cost_date = form.cost_date;
      if (editing) {
        await vendorCostService.update(editing.deal_id, editing.id, payload);
      } else {
        await vendorCostService.create(form.deal_id, payload);
      }
      setShowModal(false);
      toast.success(editing ? updated(t('entities.vendorCost')) : created(t('entities.vendorCost')));
      fetchData(editing ? pagination.current_page : 1);
    } catch (err) {
      const flat = getFieldErrors(err);
      setFormErrors(Object.keys(flat).length ? flat : { vendor_name: getErrorMessage(err, { action: 'save', entity: t('entities.vendorCost') }) });
    } finally { setSaving(false); }
  };

  const handleCreate = async (deal) => {
    const errors = { ...sys.missingRequired(form) };
    if (!form.vendor_name.trim()) errors.vendor_name = t('validation.vendorNameRequired');
    if (!form.cost_amount || Number(form.cost_amount) <= 0) errors.cost_amount = t('validation.amountGreaterThanZero');
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    setSaving(true);
    try {
      const payload = { vendor_name: form.vendor_name.trim(), cost_amount: Number(form.cost_amount), status: form.status, vendor_po_number: form.vendor_po_number.trim() || null, custom_fields: form.custom_fields || {} };
      if (!statusFormOptions.some((o) => o.value === payload.status)) delete payload.status;
      if (form.cost_date) payload.cost_date = form.cost_date;
      await vendorCostService.create(deal.id, payload);
      setShowCreate(false);
      toast.success(created(t('entities.vendorCost')));
      fetchData(1);
    } catch (err) {
      const flat = getFieldErrors(err);
      setFormErrors(Object.keys(flat).length ? flat : { vendor_name: getErrorMessage(err, { action: 'create', entity: t('entities.vendorCost') }) });
    } finally { setSaving(false); }
  };

  const columns = [
    { key: 'vendor_name', label: t('fields.vendor') },
    { key: 'vendor_po_number', label: t('fields.vendorPoNumber'), render: (v) => v || '—' },
    {
      key: 'deal',
      label: t('fields.deal'),
      sortable: false,
      render: (_, row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    },
    { key: 'sub_deal', label: t('fields.clientPo'), sortable: false, render: (_, row) => row.sub_deal?.po_number || '—' },
    { key: 'cost_date', label: t('fields.costDate'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'cost_amount', label: t('fields.amount'), render: (v) => formatCurrency(v) },
    { key: 'total_paid', label: t('fields.paid'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'remaining_balance', label: t('fields.balance'), sortable: false, render: (v) => formatCurrency(v) },
    {
      key: 'status',
      label: t('fields.status'),
      render: (v) => <Badge color={statusColors[v]}>{statusLabel(v)}</Badge>,
    },
  ];

  const actions = [
    { label: t('actions.viewDeal'), onClick: (row) => navigate(`/deals/${row.deal_id}`) },
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEdit }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row) }] : []),
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const boardConfig = {
    stages: boardStages,
    stageKey: 'status',
    cardTitle: (row) => row.vendor_name,
    cardSubtitle: (row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    badgeColors: statusColors,
  };

  const metrics = [
    { label: t('metrics.vendorCosts'), value: pagination.total },
    { label: t('metrics.totalCost'), value: formatCurrency(summary.total_cost || 0) },
    { label: t('metrics.unpaid'), value: summary.unpaid_count || 0 },
    { label: t('metrics.paid'), value: summary.paid_count || 0 },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('module.vendorCosts')}
        storageKey="finance-vendor-costs"
        primaryAction={canCreate ? { label: t('actions.newVendorCost'), onClick: openCreate } : undefined}
        onExport={handleExportAll}
        columns={columns}
        data={items}
        metrics={metrics}
        loading={loading}
        error={error}
        onRetry={() => fetchData(pagination.current_page, pagination.per_page)}
        emptyMessage={t('vendorCosts.empty')}
        pagination={pagination}
        onPageChange={(page) => fetchData(page, pagination.per_page)}
        onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('vendorCosts.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/deals/${row.deal_id}`)}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
      />

      <Modal
        isOpen={showModal && !!editing}
        onClose={() => setShowModal(false)}
        title={editing ? t('vendorCosts.editTitle') : t('vendorCosts.newTitle')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : (editing ? t('actions.saveChanges') : t('actions.createVendorCost'))}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{t('fields.deal')}</label>
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{editing?.deal?.title || t('fallbacks.dealNumber', { id: editing?.deal_id })}</p>
          </div>
          <Input
            label={`${t('fields.vendorName')} *`}
            id="vc-vendor"
            value={form.vendor_name}
            onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
            error={formErrors.vendor_name}
            placeholder={t('vendorCosts.vendorNamePlaceholder')}
          />
          <div className="grid grid-cols-2 gap-3">
            {sys.isVisible('vendor_po_number') && (
              <Input
                label={t('fields.vendorPoNumber')}
                id="vc-po"
                value={form.vendor_po_number}
                onChange={(e) => setForm({ ...form, vendor_po_number: e.target.value })}
                error={formErrors.vendor_po_number}
                placeholder={t('vendorCosts.poNumberPlaceholder')}
                required={sys.isRequired('vendor_po_number')}
              />
            )}
            {sys.isVisible('cost_date') && (
              <Input
                label={t('fields.costDate')}
                id="vc-date"
                type="date"
                value={form.cost_date}
                onChange={(e) => setForm({ ...form, cost_date: e.target.value })}
                error={formErrors.cost_date}
                required={sys.isRequired('cost_date')}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={`${t('fields.amount')} *`}
              id="vc-amount"
              type="number"
              step="0.01"
              min="0"
              value={form.cost_amount}
              onChange={(e) => setForm({ ...form, cost_amount: e.target.value })}
              error={formErrors.cost_amount}
              placeholder="0.00"
            />
            {sys.isVisible('status') && (
              <Select
                label={t('fields.status')}
                id="vc-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                options={editing && !statusFormOptions.some((o) => o.value === form.status)
                  ? [{ value: form.status, label: statusLabel(form.status) }, ...statusFormOptions]
                  : statusFormOptions}
                error={formErrors.status}
                required={sys.isRequired('status')}
              />
            )}
          </div>
          {editing && !statusFormOptions.some((o) => o.value === form.status) && (
            <p className="text-xs text-slate-400">{t('vendorCosts.derivedStatus', { status: statusLabel(form.status) })}</p>
          )}
          <div className="mt-6">
            <DynamicFormFields entityType="vendor_cost" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
          </div>
        </div>
      </Modal>

      <DealFirstCreateModal
        isOpen={showCreate} onClose={() => setShowCreate(false)} accent="amber"
        icon={<svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
        title={t('vendorCosts.newTitle')} subtitle={t('vendorCosts.createSubtitle')}
        detailStepLabel={t('vendorCosts.detailStepLabel')} submitLabel={t('actions.createVendorCost')}
        submitting={saving} canSubmit onSubmit={handleCreate}
      >
        {() => (
          <div className="space-y-4">
            <Input label={`${t('fields.vendorName')} *`} id="w-vc-vendor" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} error={formErrors.vendor_name} placeholder={t('vendorCosts.vendorNamePlaceholder')} />
            <div className="grid grid-cols-2 gap-3">
              {sys.isVisible('vendor_po_number') && (
                <Input label={t('fields.vendorPoNumber')} id="w-vc-po" value={form.vendor_po_number} onChange={(e) => setForm({ ...form, vendor_po_number: e.target.value })} error={formErrors.vendor_po_number} placeholder={t('vendorCosts.poNumberPlaceholder')} required={sys.isRequired('vendor_po_number')} />
              )}
              {sys.isVisible('cost_date') && (
                <Input label={t('fields.costDate')} id="w-vc-date" type="date" value={form.cost_date} onChange={(e) => setForm({ ...form, cost_date: e.target.value })} error={formErrors.cost_date} required={sys.isRequired('cost_date')} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label={`${t('fields.amount')} *`} id="w-vc-amount" type="number" step="0.01" min="0" value={form.cost_amount} onChange={(e) => setForm({ ...form, cost_amount: e.target.value })} error={formErrors.cost_amount} placeholder="0.00" />
              {sys.isVisible('status') && (
                <Select label={t('fields.status')} id="w-vc-status" value={form.status} options={statusFormOptions} onChange={(e) => setForm({ ...form, status: e.target.value })} error={formErrors.status} required={sys.isRequired('status')} />
              )}
            </div>
            <div className="mt-6">
              <DynamicFormFields entityType="vendor_cost" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
            </div>
          </div>
        )}
      </DealFirstCreateModal>

      <ConfirmDialogEl />
    </div>
  );
}
