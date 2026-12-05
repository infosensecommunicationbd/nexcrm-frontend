import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Badge, Modal, Textarea } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { formatDate, formatCurrency, todayInput } from '../../utils/formatters';
import financeService from '../../services/financeService';
import dealService from '../../services/dealService';
import { invoiceService } from '../../services/dealLifecycleService';
import DealFirstCreateModal from '../../components/finance/DealFirstCreateModal';
import SendInvoiceEmailModal from '../../components/finance/SendInvoiceEmailModal';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import usePagePermissions from '../../hooks/usePagePermissions';
import { INVOICE_STATUS_COLORS } from '../../constants/financeColors';
import exportRowsToCsv, { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { created, updated, deleted } from '../../constants/messages';

const statusColors = INVOICE_STATUS_COLORS;
const INVOICE_STATUS_VALUES = Object.keys(INVOICE_STATUS_COLORS);

const todayIso = () => todayInput();
const initialForm = () => ({
  deal_id: '',
  invoice_number: '',
  invoice_date: todayIso(),
  due_date: '',
  amount: '',
  status: 'draft',
  notes: '',
  custom_fields: {},
});

export default function FinanceInvoices() {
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
  const [deals, setDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [form, setForm] = useState(initialForm());
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  // invoice_number + amount are hard-required by the create/save handlers below
  // (and the backend rules), so pin them essential — an admin hiding them in
  // Settings → Custom Fields must not be able to deadlock invoice creation.
  const sys = useSystemFieldConfig('invoice', ['invoice_date', 'invoice_number', 'amount']);

  const status = filterValues.status || '';

  const statusLabel = (v) => (v ? t(`status.invoice.${v}`, { defaultValue: v }) : v);
  // Derived from the shared status map so the filter can never drift from the badges.
  const statusFilterOptions = [
    { value: '', label: t('filters.allStatuses') },
    ...INVOICE_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) })),
  ];
  // 'paid' / 'partially_paid' are payment-derived: the backend recomputes them from
  // recorded client payments and rejects them on create/update. Only offer the
  // manually-settable statuses here.
  const statusFormOptions = [
    { value: 'draft', label: t('status.invoice.draft') }, { value: 'sent', label: t('status.invoice.sent') },
    { value: 'overdue', label: t('status.invoice.overdue') }, { value: 'cancelled', label: t('status.invoice.cancelled') },
  ];
  const boardStages = INVOICE_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) }));
  // Flat columns for the full-dataset CSV export (the whole filtered ledger, not
  // just the page on screen). Keys match the mapped export rows below.
  const INVOICE_EXPORT_COLUMNS = [
    { key: 'invoice_number', label: t('fields.invoiceNumber') },
    { key: 'deal', label: t('fields.deal') },
    { key: 'client_po', label: t('fields.clientPo') },
    { key: 'project', label: t('fields.project') },
    { key: 'invoice_date', label: t('fields.invoiceDate') },
    { key: 'due_date', label: t('fields.dueDate') },
    { key: 'amount', label: t('fields.amount') },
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
      const res = await financeService.getInvoices(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setItems(res.data?.items || []);
      setSummary(res.data?.summary || {});
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) { if (myReq !== reqIdRef.current) return; setError(getErrorMessage(err, { action: 'load', entity: t('entities.invoices') })); } finally { if (myReq === reqIdRef.current) setLoading(false); }
  }, [debouncedSearch, status, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchData already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchData(1); }, [fetchData]);

  const loadDeals = async () => {
    if (deals.length > 0) return;
    try {
      setDealsLoading(true);
      // Page through every deal (the API caps per_page at 100).
      setDeals(await fetchAllPages(dealService.getAll, { sort_by: 'created_at', sort_order: 'desc' }));
    } catch (err) {
      setFormErrors((prev) => ({ ...prev, deal_id: getErrorMessage(err, { action: 'load', entity: t('entities.deals') }) }));
    } finally { setDealsLoading(false); }
  };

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
      invoice_number: row.invoice_number || '',
      invoice_date: row.invoice_date ? row.invoice_date.slice(0, 10) : todayIso(),
      due_date: row.due_date ? row.due_date.slice(0, 10) : '',
      amount: row.amount != null ? String(row.amount) : '',
      status: row.status || 'draft',
      notes: row.notes || '',
      custom_fields: row.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
    loadDeals();
  };

  const handleDelete = async (row) => {
    const ok = await confirm({
      title: t('confirm.deleteInvoiceTitle'),
      message: t('confirm.deleteInvoiceMessage', { number: row.invoice_number }),
      confirmLabel: t('confirm.yesDelete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await invoiceService.delete(row.deal_id, row.id);
      toast.success(deleted(t('entities.invoiceTitle')));
      fetchData(pagination.current_page, pagination.per_page);
    } catch (err) {
      // A failed single-row delete is a transient action failure — surface it as a
      // toast, not the full-page ErrorState (which is reserved for list-load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.invoice') }));
    }
  };

  // Export the full filtered ledger (every page), not just the rows on screen.
  const handleExportAll = useCallback(async () => {
    const params = { sort_by: sortBy || 'created_at', sort_order: sortOrder || 'desc' };
    if (debouncedSearch) params.search = debouncedSearch;
    if (status) params.status = status;
    const rows = await fetchAllPages(financeService.getInvoices, params);
    exportRowsToCsv(rows.map((r) => ({
      invoice_number: r.invoice_number || `#${r.id}`,
      deal: r.deal?.title || t('fallbacks.dealNumber', { id: r.deal_id }),
      client_po: r.sub_deal?.po_number || '',
      project: r.project?.name || '',
      invoice_date: r.invoice_date ? formatDate(r.invoice_date) : '',
      due_date: r.due_date ? formatDate(r.due_date) : '',
      amount: r.amount,
      total_paid: r.total_paid,
      remaining_balance: r.remaining_balance,
      status: statusLabel(r.status),
    })), INVOICE_EXPORT_COLUMNS, 'invoices');
  }, [debouncedSearch, status, sortBy, sortOrder, t]);

  const action = searchParams.get('action');
  useEffect(() => {
    if (action === 'create') {
      openCreate();
      navigate('/finance/invoices', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  // Status deep-link: /finance/invoices?status=overdue lands here pre-filtered
  // (used by the Overview KPI cards), then cleans the URL.
  const statusParam = searchParams.get('status');
  useEffect(() => {
    if (statusParam && statusFilterOptions.some((o) => o.value === statusParam)) {
      setFilterValues((v) => ({ ...v, status: statusParam }));
      navigate('/finance/invoices', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusParam]);

  const handleSave = async () => {
    const errors = { ...sys.missingRequired(form) };
    if (!form.deal_id) errors.deal_id = t('validation.dealRequired');
    if (!form.invoice_number.trim()) errors.invoice_number = t('validation.invoiceNumberRequired');
    if (!form.invoice_date) errors.invoice_date = t('validation.invoiceDateRequired');
    if (!form.amount || Number(form.amount) <= 0) errors.amount = t('validation.amountGreaterThanZero');
    if (Object.keys(errors).length) { setFormErrors(errors); return; }

    setSaving(true);
    try {
      const payload = {
        invoice_number: form.invoice_number.trim(),
        invoice_date: form.invoice_date,
        amount: Number(form.amount),
        status: form.status,
        due_date: form.due_date || null,
        notes: form.notes.trim() || null,
        custom_fields: form.custom_fields || {},
      };
      // Payment-derived statuses (paid/partially_paid) are recomputed by the backend; never send them.
      if (!statusFormOptions.some((o) => o.value === payload.status)) delete payload.status;
      if (editing) {
        // Backend recomputes status/total_paid/remaining_balance authoritatively; refetch the list.
        await invoiceService.update(editing.deal_id, editing.id, payload);
      } else {
        await invoiceService.create(form.deal_id, payload);
      }
      setShowModal(false);
      toast.success(editing ? updated(t('entities.invoiceTitle')) : created(t('entities.invoiceTitle')));
      fetchData(editing ? pagination.current_page : 1, pagination.per_page);
    } catch (err) {
      const flat = getFieldErrors(err);
      setFormErrors(Object.keys(flat).length ? flat : { invoice_number: getErrorMessage(err, { action: 'save', entity: t('entities.invoice') }) });
    } finally { setSaving(false); }
  };

  const handleCreate = async (deal) => {
    const errs = { ...sys.missingRequired(form) };
    if (!form.invoice_number.trim()) errs.invoice_number = t('validation.invoiceNumberRequired');
    if (!form.invoice_date) errs.invoice_date = t('validation.invoiceDateRequired');
    if (!form.amount || Number(form.amount) <= 0) errs.amount = t('validation.amountGreaterThanZero');
    if (Object.keys(errs).length) { setFormErrors(errs); return; }
    setSaving(true);
    try {
      const payload = { invoice_number: form.invoice_number.trim(), invoice_date: form.invoice_date, amount: Number(form.amount), status: form.status, due_date: form.due_date || null, notes: form.notes.trim() || null, custom_fields: form.custom_fields || {} };
      if (!statusFormOptions.some((o) => o.value === payload.status)) delete payload.status;
      await invoiceService.create(deal.id, payload);
      setShowCreate(false);
      toast.success(created(t('entities.invoiceTitle')));
      fetchData(1);
    } catch (err) {
      const flat = getFieldErrors(err);
      setFormErrors(Object.keys(flat).length ? flat : { invoice_number: getErrorMessage(err, { action: 'create', entity: t('entities.invoice') }) });
    } finally { setSaving(false); }
  };

  const dealOptions = [
    { value: '', label: dealsLoading ? t('filters.loadingDeals') : t('filters.selectDeal') },
    ...deals.map((d) => ({ value: d.id, label: t('misc.dealOptionWithId', { title: d.title, id: d.id }) })),
  ];
  // When editing, ensure the (disabled) deal Select can resolve a label even before the deal list loads.
  if (editing && editing.deal_id && !deals.some((d) => d.id === editing.deal_id)) {
    dealOptions.push({ value: editing.deal_id, label: t('misc.dealOptionWithId', { title: editing.deal?.title || t('fallbacks.dealNumber', { id: editing.deal_id }), id: editing.deal_id }) });
  }

  const openDocument = (row) => navigate(`/finance/invoices/${row.deal_id}/${row.id}`);

  const [sendRow, setSendRow] = useState(null);

  const columns = [
    {
      key: 'invoice_number',
      label: t('fields.invoiceNumber'),
      render: (v, row) => (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); openDocument(row); }}
          className="font-medium text-primary-600 hover:underline"
        >
          {v || `#${row.id}`}
        </button>
      ),
    },
    {
      key: 'deal',
      label: t('fields.deal'),
      sortable: false,
      render: (_, row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    },
    { key: 'sub_deal', label: t('fields.clientPo'), sortable: false, render: (_, row) => row.sub_deal?.po_number || '—' },
    { key: 'project', label: t('fields.project'), sortable: false, render: (_, row) => row.project?.name || '—' },
    { key: 'invoice_date', label: t('fields.invoiceDate'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'due_date', label: t('fields.dueDate'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'amount', label: t('fields.amount'), render: (v) => formatCurrency(v) },
    { key: 'total_paid', label: t('fields.paid'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'remaining_balance', label: t('fields.balance'), sortable: false, render: (v) => formatCurrency(v) },
    {
      key: 'status',
      label: t('fields.status'),
      render: (v, row) => (
        <div>
          <div className="flex items-center gap-1.5">
            <Badge color={statusColors[v]}>{statusLabel(v)}</Badge>
            {row.is_overdue && v !== 'overdue' && <span className="text-[10px] font-semibold uppercase text-amber-600">{t('status.invoice.overdue')}</span>}
          </div>
          {row.sent_at && <p className="mt-0.5 text-[11px] text-slate-400">{t('invoices.sent', { date: formatDate(row.sent_at) })}</p>}
        </div>
      ),
    },
  ];

  const actions = [
    { label: t('actions.viewInvoice'), onClick: (row) => openDocument(row) },
    ...(canEdit ? [{ label: t('actions.sendToCustomer'), onClick: (row) => setSendRow(row) }] : []),
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: (row) => openEdit(row) }] : []),
    { label: t('actions.viewDeal'), onClick: (row) => navigate(`/deals/${row.deal_id}`) },
    ...(canDelete ? [{ label: t('common:actions.delete'), onClick: (row) => handleDelete(row), variant: 'danger' }] : []),
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const boardConfig = {
    stages: boardStages,
    stageKey: 'status',
    cardTitle: (row) => row.invoice_number || `#${row.id}`,
    cardSubtitle: (row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    badgeColors: statusColors,
  };

  const metrics = [
    { label: t('metrics.invoices'), value: pagination.total },
    { label: t('metrics.totalInvoiced'), value: formatCurrency(summary.total_amount || 0) },
    { label: t('metrics.paid'), value: summary.paid_count || 0 },
    { label: t('metrics.overdue'), value: summary.overdue_count || 0 },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('module.invoices')}
        storageKey="finance-invoices"
        primaryAction={canCreate ? { label: t('actions.newInvoice'), onClick: openCreate } : undefined}
        onExport={handleExportAll}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={() => fetchData(pagination.current_page, pagination.per_page)}
        emptyMessage={t('invoices.empty')}
        pagination={pagination}
        onPageChange={(page) => fetchData(page, pagination.per_page)}
        onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('invoices.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => openDocument(row)}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
        metrics={metrics}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
      />

      <Modal
        isOpen={showModal && !!editing}
        onClose={() => setShowModal(false)}
        title={editing ? t('invoices.editTitle') : t('actions.newInvoice')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : (editing ? t('actions.saveChanges') : t('actions.createInvoice'))}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select
            label={t('fields.deal')}
            id="invoice-deal"
            value={form.deal_id}
            onChange={(e) => setForm({ ...form, deal_id: e.target.value })}
            options={dealOptions}
            error={formErrors.deal_id}
            disabled={!!editing}
            required
          />
          {sys.isVisible('invoice_number') && (
            <Input
              label={t('fields.invoiceNumber')}
              id="invoice-number"
              value={form.invoice_number}
              onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
              error={formErrors.invoice_number}
              placeholder={t('invoices.invoiceNumberPlaceholder')}
              required={sys.isRequired('invoice_number')}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={t('fields.invoiceDate')}
              id="invoice-date"
              type="date"
              value={form.invoice_date}
              onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
              error={formErrors.invoice_date}
              required
            />
            {sys.isVisible('due_date') && (
              <Input
                label={t('fields.dueDate')}
                id="invoice-due-date"
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                error={formErrors.due_date}
                required={sys.isRequired('due_date')}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {sys.isVisible('amount') && (
              <Input
                label={t('fields.amount')}
                id="invoice-amount"
                type="number"
                step="0.01"
                min="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                error={formErrors.amount}
                placeholder="0.00"
                required={sys.isRequired('amount')}
                disabled={(editing?.items_count ?? 0) > 0}
              />
            )}
            {sys.isVisible('status') && (
              <Select
                label={t('fields.status')}
                id="invoice-status"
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
          {(editing?.items_count ?? 0) > 0 && (
            <p className="text-xs text-slate-400">{t('invoices.amountFromItems')}</p>
          )}
          {editing && !statusFormOptions.some((o) => o.value === form.status) && (
            <p className="text-xs text-slate-400">
              {t('invoices.derivedStatus', { status: statusLabel(form.status) })}
            </p>
          )}
          {sys.isVisible('notes') && (
            <Textarea
              label={t('fields.notes')}
              id="invoice-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              error={formErrors.notes}
              rows={3}
              placeholder={t('invoices.notesPlaceholder')}
              required={sys.isRequired('notes')}
            />
          )}
          <div className="mt-6">
            <DynamicFormFields entityType="invoice" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
          </div>
        </div>
      </Modal>

      <ConfirmDialogEl />

      <SendInvoiceEmailModal
        open={!!sendRow}
        onClose={() => setSendRow(null)}
        dealId={sendRow?.deal_id}
        invoiceId={sendRow?.id}
        invoiceNumber={sendRow?.invoice_number}
        onSent={() => fetchData(pagination.current_page)}
      />

      <DealFirstCreateModal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        accent="primary"
        icon={<svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" /></svg>}
        title={t('actions.newInvoice')}
        subtitle={t('invoices.createSubtitle')}
        detailStepLabel={t('invoices.detailStepLabel')}
        submitLabel={t('actions.createInvoice')}
        submitting={saving}
        canSubmit
        onSubmit={handleCreate}
      >
        {() => (
          <div className="space-y-4">
            {sys.isVisible('invoice_number') && (
              <Input label={t('fields.invoiceNumber')} id="w-inv-number" value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })} error={formErrors.invoice_number} placeholder={t('invoices.invoiceNumberPlaceholder')} required={sys.isRequired('invoice_number')} />
            )}
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('fields.invoiceDate')} id="w-inv-date" type="date" value={form.invoice_date} onChange={(e) => setForm({ ...form, invoice_date: e.target.value })} error={formErrors.invoice_date} required />
              {sys.isVisible('due_date') && (
                <Input label={t('fields.dueDate')} id="w-inv-due" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} error={formErrors.due_date} required={sys.isRequired('due_date')} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {sys.isVisible('amount') && (
                <Input label={t('fields.amount')} id="w-inv-amount" type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} error={formErrors.amount} placeholder="0.00" required={sys.isRequired('amount')} />
              )}
              {sys.isVisible('status') && (
                <Select label={t('fields.status')} id="w-inv-status" value={form.status} options={statusFormOptions} onChange={(e) => setForm({ ...form, status: e.target.value })} error={formErrors.status} required={sys.isRequired('status')} />
              )}
            </div>
            {sys.isVisible('notes') && (
              <Textarea label={t('fields.notes')} id="w-inv-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} error={formErrors.notes} placeholder={t('invoices.notesPlaceholder')} required={sys.isRequired('notes')} />
            )}
            <div className="mt-6">
              <DynamicFormFields entityType="invoice" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
            </div>
          </div>
        )}
      </DealFirstCreateModal>
    </div>
  );
}
