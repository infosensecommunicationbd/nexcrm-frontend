import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback } from 'react';
import { Button, Card, Badge, DataTable, Modal, Input, Select, EmptyState, LoadingState } from '../../../../components';
import { LABELS } from '../../../../constants/labels';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import useAuth from '../../../../hooks/useAuth';
import { formatCurrency } from '../../../../utils/formatters';
import projectFinanceService from '../../../../services/projectFinanceService';
import { vendorPaymentService } from '../../../../services/dealLifecycleService';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import Tooltip from '../../../../components/ui/Tooltip';
import { getErrorMessage } from '../../../../utils/apiError';
import { VENDOR_COST_STATUS_COLORS, VENDOR_COST_STATUS_LABELS, PAYMENT_METHOD_OPTIONS } from '../../../../constants/financeColors';

const currencyOptions = ['USD', 'EUR', 'GBP', 'AED', 'INR', 'CAD', 'AUD'].map((c) => ({ value: c, label: c }));

const emptyForm = {
  vendor_name: '', vendor_po_number: '', vendor_invoice_number: '',
  cost_amount: '', currency: 'USD', cost_date: '', due_date: '', status: 'unpaid', notes: '',
};

const paymentMethodOptions = [{ value: '', label: 'Select Method' }, ...PAYMENT_METHOD_OPTIONS];

// Heroicon "currency-dollar" — gives Pay an inline icon in the DataTable action strip.
const PAY_ICON = 'M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z';

/**
 * Project-scoped vendor bills (purchases / accounts payable). Self-fetches its
 * list; mirrors the deal VendorCostsSection but works on a project (no deal
 * needed). Calls onChanged after a mutation so the Finance summary re-totals.
 */
export default function ProjectPurchasesSection({ projectId, onChanged }) {
  const { t } = useTranslation('projects');
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  // POST /vendor-costs/{id}/payments is gated by the Deals key (create_or_edit),
  // not the Projects key this section is mounted under.
  const { can } = useAuth();
  const canPay = can('deals', 'create') || can('deals', 'edit');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [payingRecord, setPayingRecord] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [payForm, setPayForm] = useState({ amount: '', payment_date: '', payment_method: '', payment_reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [payError, setPayError] = useState('');

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await projectFinanceService.listVendorCosts(projectId);
      setRecords(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'vendor costs' }));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const refresh = () => { fetchRecords(); onChanged?.(); };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handlePayChange = (e) => setPayForm({ ...payForm, [e.target.name]: e.target.value });

  const openAdd = () => { setForm(emptyForm); setEditing(null); setError(''); setShowModal(true); };
  const openEdit = (vc) => {
    setForm({
      vendor_name: vc.vendor_name || '', vendor_po_number: vc.vendor_po_number || '',
      vendor_invoice_number: vc.vendor_invoice_number || '', cost_amount: vc.cost_amount || '',
      currency: vc.currency || 'USD', cost_date: vc.cost_date || '', due_date: vc.due_date || '',
      status: vc.status || 'unpaid', notes: vc.notes || '',
    });
    setEditing(vc); setError(''); setShowModal(true);
  };
  const openPay = (vc) => {
    setPayingRecord(vc);
    setPayForm({
      amount: vc.remaining_balance > 0 ? String(vc.remaining_balance) : '',
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: '', payment_reference: '', notes: '',
    });
    setPayError(''); setShowPayModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.vendor_name.trim()) { setError('Vendor name is required'); return; }
    try {
      setSaving(true);
      const payload = { ...form, cost_amount: form.cost_amount || 0, cost_date: form.cost_date || null, due_date: form.due_date || null };
      if (editing) await projectFinanceService.updateVendorCost(projectId, editing.id, payload);
      else await projectFinanceService.createVendorCost(projectId, payload);
      setShowModal(false);
      refresh();
    } catch (err) { setError(getErrorMessage(err, { action: 'save', entity: 'vendor cost' })); } finally { setSaving(false); }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    const amount = parseFloat(payForm.amount);
    if (!amount || amount <= 0) { setPayError('Amount must be greater than 0'); return; }
    const remaining = Math.max(0, Number(payingRecord.remaining_balance) || 0);
    if (amount > remaining) { setPayError(`Amount exceeds remaining balance of ${formatCurrency(remaining, payingRecord.currency)}`); return; }
    try {
      setSaving(true); setPayError('');
      await vendorPaymentService.create(payingRecord.id, { ...payForm, amount, payment_method: payForm.payment_method || null });
      setShowPayModal(false);
      refresh();
    } catch (err) { setPayError(getErrorMessage(err, { fallback: 'Failed to record payment' })); } finally { setSaving(false); }
  };

  const openDelete = async (vc) => {
    const ok = await confirm({
      title: 'Delete Vendor Bill',
      message: t('projects:finance.deleteVendorBillMessage', { vendor: vc.vendor_name, amount: formatCurrency(vc.cost_amount, vc.currency) }),
      confirmLabel: t('common:actions.delete'), variant: 'danger',
    });
    if (!ok) return;
    try { await projectFinanceService.deleteVendorCost(projectId, vc.id); refresh(); }
    catch (err) { setError(getErrorMessage(err, { action: 'delete', entity: 'vendor cost' })); }
  };

  const columns = [
    { key: 'vendor_name', label: 'Vendor', sortable: false, render: (v) => <span className="font-medium text-slate-800">{v}</span> },
    { key: 'vendor_po_number', label: 'PO #', sortable: false, render: (v) => v || '—' },
    { key: 'vendor_invoice_number', label: 'Invoice #', sortable: false, render: (v) => v || '—' },
    { key: 'cost_amount', label: t('projects:fields.amount'), sortable: false, render: (v, vc) => formatCurrency(v, vc.currency) },
    { key: 'total_paid', label: 'Paid', sortable: false, render: (v, vc) => formatCurrency(v, vc.currency) },
    { key: 'remaining_balance', label: t('projects:fields.balance'), sortable: false, render: (v, vc) => formatCurrency(v, vc.currency) },
    { key: 'status', label: t('projects:fields.status'), sortable: false, render: (v) => <Badge color={VENDOR_COST_STATUS_COLORS[v] || 'gray'}>{VENDOR_COST_STATUS_LABELS[v] || v}</Badge> },
  ];

  const rowActions = [
    { label: 'Pay', icon: PAY_ICON, onClick: openPay, hidden: (vc) => !canPay || vc.status === 'paid' || vc.status === 'cancelled' },
    { label: t('common:actions.edit'), onClick: openEdit, hidden: () => !canEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: openDelete, hidden: () => !canDelete },
  ];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">Purchases &amp; Vendor Bills</h3>
          <p className="text-xs text-slate-500 mt-0.5">What you owe vendors for this project (accounts payable).</p>
        </div>
        {canCreate && (
          <Tooltip title={t('projects:finance.addVendorBill')} description={t('projects:finance.recordVendorHint')}>
            <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('projects:finance.addVendorBill')}</Button></span>
          </Tooltip>
        )}
      </div>

      {error && !showModal && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : records.length === 0 ? (
        <EmptyState title={t('projects:finance.noVendorBills')} description={t('projects:finance.noVendorBillsHint')} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={records}
            actions={rowActions}
            moduleLabel="Vendor Bills"
            emptyMessage={t('projects:finance.noVendorBillsYet')}
            hideToolbar
          />
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Vendor Bill' : 'Add Vendor Bill'} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button></div>}>
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label="Vendor Name" name="vendor_name" value={form.vendor_name} onChange={handleChange} required />
            <Input label="Vendor PO Number" name="vendor_po_number" value={form.vendor_po_number} onChange={handleChange} />
            <Input label="Vendor Invoice Number" name="vendor_invoice_number" value={form.vendor_invoice_number} onChange={handleChange} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Cost Amount" name="cost_amount" type="number" value={form.cost_amount} onChange={handleChange} />
              <Select label={t('projects:fields.currency')} name="currency" options={currencyOptions} value={form.currency} onChange={handleChange} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Cost Date" name="cost_date" type="date" value={form.cost_date} onChange={handleChange} />
              <Input label={t('projects:fields.dueDate')} name="due_date" type="date" value={form.due_date} onChange={handleChange} />
            </div>
            <Input label={t('projects:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      <Modal isOpen={showPayModal} onClose={() => setShowPayModal(false)} title={`Record Payment — ${payingRecord?.vendor_name || ''}`} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowPayModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handlePay} disabled={saving}>{saving ? 'Recording…' : t('projects:actions.recordPayment')}</Button></div>}>
        <form onSubmit={handlePay}>
          {payError && <p className="text-red-600 text-sm mb-3">{payError}</p>}
          {payingRecord && (
            <div className="mb-4 p-3 bg-slate-50 rounded text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('projects:finance.totalCost')}</span><span className="font-medium">{formatCurrency(payingRecord.cost_amount, payingRecord.currency)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('projects:finance.alreadyPaid')}</span><span className="font-medium">{formatCurrency(payingRecord.total_paid, payingRecord.currency)}</span></div>
              <div className="flex justify-between border-t border-slate-200 mt-1 pt-1"><span className="text-slate-500">{t('projects:finance.remaining')}</span><span className="font-semibold">{formatCurrency(payingRecord.remaining_balance, payingRecord.currency)}</span></div>
            </div>
          )}
          <div className="space-y-3">
            <Input label={t('projects:fields.amount')} name="amount" type="number" step="0.01" value={payForm.amount} onChange={handlePayChange} required />
            <Input label={t('projects:finance.paymentDate')} name="payment_date" type="date" value={payForm.payment_date} onChange={handlePayChange} required />
            <Select label={t('projects:finance.paymentMethod')} name="payment_method" options={paymentMethodOptions} value={payForm.payment_method} onChange={handlePayChange} />
            <Input label={t('projects:finance.paymentReference')} name="payment_reference" value={payForm.payment_reference} onChange={handlePayChange} />
            <Input label={t('projects:fields.notes')} name="notes" value={payForm.notes} onChange={handlePayChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
