import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Badge, Button, Input, Select, Textarea, Modal } from '../../components';
import DealFirstCreateModal from '../../components/finance/DealFirstCreateModal';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { formatCurrency } from '../../utils/formatters';
import financeService from '../../services/financeService';
import { subDealService } from '../../services/dealLifecycleService';
import usePagePermissions from '../../hooks/usePagePermissions';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { PO_STATUS_COLORS } from '../../constants/financeColors';
import exportRowsToCsv, { fetchAllPages } from '../../utils/exportCsv';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { created, updated, deleted } from '../../constants/messages';

const statusColors = PO_STATUS_COLORS;
const PO_STATUS_VALUES = Object.keys(PO_STATUS_COLORS);

// Allowed status transitions (mirrors the server-side state machine in
// SubDealsSection). 'superseded' is terminal — those POs are revision history.
const SUBDEAL_STATUS_TRANSITIONS = {
  draft: ['draft', 'active', 'cancelled'],
  active: ['active', 'in_progress', 'completed', 'cancelled'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
  superseded: ['superseded'],
};
const statusOptionsFor = (t, current) =>
  (SUBDEAL_STATUS_TRANSITIONS[current] || ['draft', 'active', 'cancelled'])
    .map((value) => ({ value, label: t(`status.po.${value}`, { defaultValue: value }) }));

const poCreateForm = () => ({ po_number: '', po_date: '', po_amount: '', status: 'active', notes: '' });

export default function FinanceClientPOs() {
  const { t } = useTranslation('finance');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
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

  // Edit a Client PO (sub-deal) inline from this list.
  const [showEdit, setShowEdit] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ po_number: '', po_date: '', po_amount: '', status: 'active', notes: '' });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Create a Client PO via the deal-first wizard (step 1 picks the parent deal).
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(poCreateForm());
  const [createErrors, setCreateErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const status = filterValues.status || '';

  const statusLabel = (v) => (v ? t(`status.po.${v}`, { defaultValue: v }) : v);
  // Derived from the shared status map so the filter can never drift from the badges.
  const statusFilterOptions = [
    { value: '', label: t('filters.allStatuses') },
    ...PO_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) })),
  ];
  const boardStages = PO_STATUS_VALUES.map((value) => ({ value, label: statusLabel(value) }));
  // Flat columns for the full-dataset CSV export (the whole filtered ledger).
  const PO_EXPORT_COLUMNS = [
    { key: 'po_number', label: t('fields.poNumber') },
    { key: 'deal', label: t('fields.deal') },
    { key: 'company', label: t('fields.company') },
    { key: 'po_amount', label: t('fields.poAmount') },
    { key: 'total_vendor_cost', label: t('fields.vendorCost') },
    { key: 'total_invoiced', label: t('fields.invoiced') },
    { key: 'total_client_paid', label: t('fields.paid') },
    { key: 'outstanding_balance', label: t('fields.balance') },
    { key: 'status', label: t('fields.status') },
  ];

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchData = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy || 'created_at', sort_order: sortOrder || 'desc' };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status) params.status = status;
      const res = await financeService.getSubDeals(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setItems(res.data?.items || []);
      setSummary(res.data?.summary || {});
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) { if (myReq !== reqIdRef.current) return; setError(getErrorMessage(err, { action: 'load', entity: t('module.clientPos') })); } finally { if (myReq === reqIdRef.current) setLoading(false); }
  }, [debouncedSearch, status, sortBy, sortOrder, pagination.per_page]);

  // Records fetch. fetchData already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchData(1); }, [fetchData]);

  const openCreate = () => { setCreateForm(poCreateForm()); setCreateErrors({}); setCreateError(''); setShowCreate(true); };

  // Deep link: /finance/client-pos?action=create opens the wizard, then cleans the URL.
  const action = searchParams.get('action');
  useEffect(() => {
    if (action === 'create' && canCreate) { openCreate(); navigate('/finance/client-pos', { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  // Export the full filtered ledger (every page), not just the rows on screen.
  const handleExportAll = useCallback(async () => {
    const params = { sort_by: sortBy || 'created_at', sort_order: sortOrder || 'desc' };
    if (debouncedSearch) params.search = debouncedSearch;
    if (status) params.status = status;
    const rows = await fetchAllPages(financeService.getSubDeals, params);
    exportRowsToCsv(rows.map((r) => ({
      po_number: r.po_number || `#${r.id}`,
      deal: r.deal?.title || t('fallbacks.dealNumber', { id: r.deal_id }),
      company: r.company?.name || r.deal?.company?.name || '',
      po_amount: r.po_amount,
      total_vendor_cost: r.total_vendor_cost,
      total_invoiced: r.total_invoiced,
      total_client_paid: r.total_client_paid,
      outstanding_balance: r.outstanding_balance,
      status: statusLabel(r.status),
    })), PO_EXPORT_COLUMNS, 'client-pos');
  }, [debouncedSearch, status, sortBy, sortOrder, t]);

  // company_id/contact_id are inherited silently from the picked deal (not shown as fields).
  const handleCreate = async (deal) => {
    if (!createForm.po_number.trim()) { setCreateErrors({ po_number: t('validation.poNumberRequired') }); return; }
    setCreating(true); setCreateError('');
    try {
      await subDealService.create(deal.id, {
        po_number: createForm.po_number.trim(),
        po_date: createForm.po_date || null,
        po_amount: createForm.po_amount || 0,
        status: createForm.status,
        notes: createForm.notes.trim() || null,
        company_id: deal.company_id ?? null,
        contact_id: deal.contact_id ?? null,
      });
      setShowCreate(false);
      toast.success(created(t('entities.clientPo')));
      fetchData(1);
    } catch (err) {
      const flat = getFieldErrors(err);
      if (Object.keys(flat).length) setCreateErrors(flat); else setCreateError(getErrorMessage(err, { action: 'create', entity: t('entities.clientPo') }));
    } finally { setCreating(false); }
  };

  const columns = [
    { key: 'po_number', label: t('fields.poNumber') },
    {
      key: 'deal',
      label: t('fields.deal'),
      sortable: false,
      render: (_, row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    },
    {
      key: 'company',
      label: t('fields.company'),
      sortable: false,
      render: (_, row) => row.company?.name || row.deal?.company?.name || '—',
    },
    { key: 'po_amount', label: t('fields.poAmount'), render: (v) => formatCurrency(v) },
    { key: 'total_vendor_cost', label: t('fields.vendorCost'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'total_invoiced', label: t('fields.invoiced'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'total_client_paid', label: t('fields.paid'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'outstanding_balance', label: t('fields.balance'), sortable: false, render: (v) => formatCurrency(v) },
    {
      key: 'status',
      label: t('fields.status'),
      render: (v) => <Badge color={statusColors[v]}>{statusLabel(v)}</Badge>,
    },
  ];

  const openEdit = (row) => {
    setEditing(row);
    setEditForm({
      po_number: row.po_number || '',
      po_date: row.po_date || '',
      po_amount: row.po_amount ?? '',
      status: row.status || 'active',
      notes: row.notes || '',
    });
    setModalError('');
    setShowEdit(true);
  };

  const handleEditSave = async () => {
    if (!editForm.po_number.trim()) { setModalError(t('validation.poNumberRequired')); return; }
    try {
      setSaving(true);
      setModalError('');
      // Send only the fields this form edits — the backend does a partial update
      // ($request->validated()), so omitted fields (company, contact) are preserved.
      await subDealService.update(editing.deal_id, editing.id, {
        po_number: editForm.po_number.trim(),
        po_date: editForm.po_date || null,
        po_amount: editForm.po_amount || 0,
        status: editForm.status,
        notes: editForm.notes || null,
      });
      setShowEdit(false);
      toast.success(updated(t('entities.clientPo')));
      fetchData(pagination.current_page);
    } catch (err) {
      setModalError(getErrorMessage(err, { action: 'save', entity: t('entities.clientPo') }));
    } finally { setSaving(false); }
  };

  const handleDelete = async (row) => {
    const ok = await confirm({
      title: t('confirm.deleteClientPoTitle'),
      message: t('confirm.deleteClientPoMessage', { number: row.po_number || '' }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await subDealService.delete(row.deal_id, row.id);
      toast.success(deleted(t('entities.clientPo')));
      fetchData(pagination.current_page);
    } catch (err) {
      // A failed single-row delete is a transient action failure — surface it as a
      // toast, not the full-page ErrorState (which is reserved for list-load failures).
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.clientPo') }));
    }
  };

  // Edit/Delete appear only when the role is allowed (usePagePermissions) and the
  // PO isn't superseded (superseded POs are immutable revision history).
  const notSuperseded = (row) => row.status !== 'superseded';
  const actions = [
    { label: t('actions.viewPo'), onClick: (row) => navigate(`/deals/${row.deal_id}/sub-deals/${row.id}`) },
    { label: t('actions.viewDeal'), onClick: (row) => navigate(`/deals/${row.deal_id}`) },
    ...(canEdit ? [{ label: t('common:actions.edit'), onClick: openEdit, hidden: (row) => !notSuperseded(row) }] : []),
    ...(canDelete ? [{ label: t('common:actions.delete'), variant: 'danger', onClick: (row) => handleDelete(row), hidden: (row) => !notSuperseded(row) }] : []),
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const boardConfig = {
    stages: boardStages,
    stageKey: 'status',
    cardTitle: (row) => row.po_number,
    cardSubtitle: (row) => row.deal?.title || t('fallbacks.dealNumber', { id: row.deal_id }),
    badgeColors: statusColors,
  };

  const metrics = [
    { label: t('metrics.clientPos'), value: pagination.total },
    { label: t('metrics.totalPoAmount'), value: formatCurrency(summary.total_po_amount || 0) },
    { label: t('metrics.active'), value: summary.active_count || 0 },
    { label: t('metrics.completed'), value: summary.completed_count || 0 },
  ];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('module.clientPos')}
        storageKey="finance-client-pos"
        onExport={handleExportAll}
        columns={columns}
        data={items}
        loading={loading}
        error={error}
        onRetry={() => fetchData(pagination.current_page, pagination.per_page)}
        emptyMessage={t('pos.empty')}
        pagination={pagination}
        onPageChange={(page) => fetchData(page, pagination.per_page)}
        onPerPageChange={(perPage) => setPagination((c) => ({ ...c, per_page: perPage, current_page: 1 }))}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('pos.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/deals/${row.deal_id}/sub-deals/${row.id}`)}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
        metrics={metrics}
        primaryAction={canCreate ? { label: t('actions.newClientPo'), onClick: openCreate } : undefined}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
      />

      {/* Edit Client PO */}
      <Modal
        isOpen={showEdit}
        onClose={() => setShowEdit(false)}
        title={t('pos.editTitle')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowEdit(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleEditSave} disabled={saving}>{saving ? t('common:actions.saving') : t('actions.saveChanges')}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          {modalError && <p className="text-red-600 text-sm">{modalError}</p>}
          <Input label={t('fields.poNumber')} id="po-number" value={editForm.po_number} onChange={(e) => setEditForm({ ...editForm, po_number: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('fields.poDate')} id="po-date" type="date" value={editForm.po_date} onChange={(e) => setEditForm({ ...editForm, po_date: e.target.value })} />
            <Input label={t('fields.poAmount')} id="po-amount" type="number" step="0.01" min="0" value={editForm.po_amount} onChange={(e) => setEditForm({ ...editForm, po_amount: e.target.value })} />
          </div>
          <Select label={t('fields.status')} id="po-status" value={editForm.status} options={statusOptionsFor(t, editing?.status)} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} />
          <Textarea label={t('fields.notes')} id="po-notes" rows={3} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
        </div>
      </Modal>

      {/* Create Client PO — deal-first wizard (step 1 picks the parent deal) */}
      <DealFirstCreateModal
        isOpen={showCreate} onClose={() => setShowCreate(false)}
        accent="primary"
        icon={<svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>}
        title={t('pos.newTitle')} subtitle={t('pos.createSubtitle')}
        detailStepLabel={t('pos.detailStepLabel')} submitLabel={t('actions.createClientPo')}
        submitting={creating} canSubmit error={createError} onSubmit={handleCreate}
      >
        {() => (
          <div className="space-y-4">
            <Input label={`${t('fields.poNumber')} *`} id="cpo-number" value={createForm.po_number} onChange={(e) => setCreateForm({ ...createForm, po_number: e.target.value })} error={createErrors.po_number} placeholder={t('pos.poNumberPlaceholder')} />
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('fields.poDate')} id="cpo-date" type="date" value={createForm.po_date} onChange={(e) => setCreateForm({ ...createForm, po_date: e.target.value })} error={createErrors.po_date} />
              <Input label={t('fields.poAmount')} id="cpo-amount" type="number" step="0.01" min="0" value={createForm.po_amount} onChange={(e) => setCreateForm({ ...createForm, po_amount: e.target.value })} error={createErrors.po_amount} placeholder="0.00" />
            </div>
            <Select label={t('fields.status')} id="cpo-status" value={createForm.status} options={[{ value: 'draft', label: t('status.po.draft') }, { value: 'active', label: t('status.po.active') }, { value: 'cancelled', label: t('status.po.cancelled') }]} onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })} error={createErrors.status} />
            <Textarea label={t('fields.notes')} id="cpo-notes" rows={3} value={createForm.notes} onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })} error={createErrors.notes} placeholder={t('pos.notesPlaceholder')} />
          </div>
        )}
      </DealFirstCreateModal>

      <ConfirmDialogEl />
    </div>
  );
}
