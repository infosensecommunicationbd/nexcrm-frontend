import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';
import { useState, useEffect, useCallback } from 'react';
import { Button, Card, Badge, DataTable, Modal, Input, Select, Textarea, EmptyState, LoadingState } from '../../../../components';
import { LABELS } from '../../../../constants/labels';
import { formatDate, formatCurrency } from '../../../../utils/formatters';
import projectFinanceService from '../../../../services/projectFinanceService';
import { clientPaymentService } from '../../../../services/dealLifecycleService';
import LineItemsEditor, { summarizeItems } from '../../../../components/products/LineItemsEditor';
import CouponField from '../../../../components/products/CouponField';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import useAuth from '../../../../hooks/useAuth';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import { useToast } from '../../../../components/ui/Toast';
import Tooltip from '../../../../components/ui/Tooltip';
import { getErrorMessage, getFieldErrors } from '../../../../utils/apiError';
import { INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS, PAYMENT_METHOD_OPTIONS } from '../../../../constants/financeColors';

// Manual statuses only — paid / partially_paid are derived from recorded payments
// (UpdateInvoiceRequest rejects them), so they are never offered or sent.
const statusOptions = [
  { value: 'draft', label: 'Draft' }, { value: 'sent', label: 'Sent' },
  { value: 'overdue', label: i18n.t('projects:milestones.overdue') }, { value: 'cancelled', label: 'Cancelled' },
];
const PAYMENT_DERIVED_STATUSES = ['paid', 'partially_paid'];
const paymentMethodOptions = [{ value: '', label: 'Select Method' }, ...PAYMENT_METHOD_OPTIONS];

// Heroicons for the DataTable action strip (an explicit icon keeps the action inline).
const PDF_ICON = 'M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3';
const SEND_ICON = 'M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5';
const PAY_ICON = 'M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z';

const emptyForm = { invoice_number: '', invoice_date: '', due_date: '', amount: '', status: 'draft', notes: '' };
const todayStr = () => new Date().toISOString().split('T')[0];

/**
 * Project-scoped client invoices (accounts receivable). Self-fetching; mirrors
 * the deal InvoicesSection but works on a project. Send uses the backend SMTP
 * endpoint (PDF auto-attached); View downloads the PDF.
 */
export default function ProjectInvoicesSection({ projectId, onChanged, onFlash }) {
  const { t } = useTranslation('projects');
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  // POST /invoices/{id}/payments is gated by the Deals key (create_or_edit),
  // not the Projects key this section is mounted under.
  const { can } = useAuth();
  const canPay = can('deals', 'create') || can('deals', 'edit');
  const toast = useToast();
  // Prefer the host page's flash when given; fall back to the global toast.
  const notify = (message, tone = 'success') => (onFlash ? onFlash(message, tone) : toast[tone === 'error' ? 'error' : 'success'](message));
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [sendInv, setSendInv] = useState(null);
  const [sendForm, setSendForm] = useState({ to: '', message: '' });
  const [editing, setEditing] = useState(null);
  const [payingInvoice, setPayingInvoice] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [items, setItems] = useState([]);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', payment_date: '', payment_method: '', payment_reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [payError, setPayError] = useState('');

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await projectFinanceService.listInvoices(projectId);
      setInvoices(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'invoices' }));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchInvoices(); }, [fetchInvoices]);

  const refresh = () => { fetchInvoices(); onChanged?.(); };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handlePayChange = (e) => setPayForm({ ...payForm, [e.target.name]: e.target.value });

  const openAdd = () => { setForm({ ...emptyForm, invoice_date: todayStr() }); setItems([]); setCouponCode(''); setCouponDiscount(null); setEditing(null); setError(''); setFieldErrors({}); setShowModal(true); };
  const openEdit = (inv) => {
    setForm({
      invoice_number: inv.invoice_number || '', invoice_date: inv.invoice_date || '',
      due_date: inv.due_date || '', amount: (inv.subtotal ?? inv.amount) || '', status: inv.status || 'draft',
      notes: inv.notes || '',
    });
    setItems((inv.items || []).map((it) => ({
      product_id: it.product_id || '', name: it.name, description: it.description || '',
      quantity: it.quantity, unit_price: it.unit_price, tax_rate: it.tax_rate ?? '',
    })));
    setCouponCode(inv.coupon_code || '');
    setCouponDiscount(inv.coupon_code ? { type: inv.discount_type, value: String(inv.discount_value ?? '') } : null);
    setEditing(inv); setError(''); setFieldErrors({}); setShowModal(true);
  };
  const openPay = (inv) => {
    setPayingInvoice(inv);
    setPayForm({ amount: inv.remaining_balance > 0 ? String(inv.remaining_balance) : '', payment_date: todayStr(), payment_method: '', payment_reference: '', notes: '' });
    setPayError(''); setShowPayModal(true);
  };

  const cleanItems = items.filter((it) => (it.name || '').trim() && (Number(it.quantity) || 0) > 0);
  const useItems = cleanItems.length > 0;
  // Editing an invoice that previously had line items: switching to a plain
  // amount must send `items: []` so the backend drops the stale rows (omitting
  // `items` means "unchanged" and the old subtotal would silently win).
  const hadItems = !!editing && (editing.items || []).length > 0;
  // paid / partially_paid are payment-derived: the API refuses them on update,
  // so the status is shown read-only and left out of the payload.
  const statusLocked = !!editing && PAYMENT_DERIVED_STATUSES.includes(editing.status);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.invoice_number.trim()) { setError('Invoice number is required'); return; }
    if (!form.invoice_date) { setError('Invoice date is required'); return; }
    try {
      setSaving(true);
      setFieldErrors({});
      const { status, ...rest } = form;
      const payload = {
        ...rest,
        ...(statusLocked ? {} : { status }),
        amount: useItems ? summarizeItems(cleanItems, couponDiscount).total : (form.amount || 0),
        coupon_code: couponCode || null,
        invoice_date: form.invoice_date || null, due_date: form.due_date || null,
        ...(useItems ? {
          items: cleanItems.map((it) => ({
            product_id: it.product_id || null, name: it.name, description: it.description || null,
            quantity: Number(it.quantity) || 1, unit_price: Number(it.unit_price) || 0,
            tax_rate: it.tax_rate === '' || it.tax_rate == null ? null : Number(it.tax_rate),
          })),
        } : (hadItems ? { items: [] } : {})),
      };
      if (editing) await projectFinanceService.updateInvoice(projectId, editing.id, payload);
      else await projectFinanceService.createInvoice(projectId, payload);
      setShowModal(false);
      refresh();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'invoice' }));
      setFieldErrors(getFieldErrors(err));
    } finally { setSaving(false); }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    const amount = parseFloat(payForm.amount);
    if (!amount || amount <= 0) { setPayError('Amount must be greater than 0'); return; }
    const remaining = Math.max(0, Number(payingInvoice.remaining_balance) || 0);
    if (amount > remaining) { setPayError(`Amount exceeds remaining balance of ${formatCurrency(remaining)}`); return; }
    try {
      setSaving(true); setPayError('');
      await clientPaymentService.create(payingInvoice.id, { ...payForm, amount, payment_method: payForm.payment_method || null });
      setShowPayModal(false);
      refresh();
    } catch (err) { setPayError(getErrorMessage(err, { fallback: 'Failed to record payment' })); } finally { setSaving(false); }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await projectFinanceService.sendInvoice(projectId, sendInv.id, { to: sendForm.to || undefined, message: sendForm.message || undefined });
      setSendInv(null);
      notify(res?.message || 'Invoice sent', 'success');
      refresh();
    } catch (err) { notify(getErrorMessage(err, { fallback: 'Failed to send invoice' }), 'error'); } finally { setSaving(false); }
  };

  const handleDownload = async (inv) => {
    try { await projectFinanceService.downloadInvoicePdf(projectId, inv.id, `Invoice-${inv.invoice_number || inv.id}.pdf`); }
    catch (err) { notify(getErrorMessage(err, { action: 'load', entity: 'invoice PDF' }), 'error'); }
  };

  const handleDelete = async (inv) => {
    const ok = await confirm({ title: t('projects:finance.deleteInvoiceTitle'), message: t('projects:finance.deleteInvoiceMessage', { number: inv.invoice_number, amount: formatCurrency(inv.amount) }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await projectFinanceService.deleteInvoice(projectId, inv.id); refresh(); }
    catch (err) { setError(getErrorMessage(err, { action: 'delete', entity: 'invoice' })); }
  };

  const columns = [
    { key: 'invoice_number', label: 'Invoice #', sortable: false, render: (v) => <span className="font-medium text-slate-800">{v}</span> },
    { key: 'invoice_date', label: t('projects:fields.date'), sortable: false, render: (v) => (v ? formatDate(v) : '—') },
    { key: 'due_date', label: t('projects:tasks.due'), sortable: false, render: (v) => (v ? formatDate(v) : '—') },
    { key: 'amount', label: t('projects:fields.amount'), sortable: false, render: (v) => formatCurrency(v) },
    { key: 'total_paid', label: 'Paid', sortable: false, render: (v) => formatCurrency(v) },
    { key: 'remaining_balance', label: t('projects:fields.balance'), sortable: false, render: (v) => formatCurrency(v) },
    {
      key: 'status', label: t('projects:fields.status'), sortable: false,
      render: (v, inv) => (
        <div>
          <Badge color={INVOICE_STATUS_COLORS[v] || 'gray'}>{INVOICE_STATUS_LABELS[v] || v}</Badge>
          {inv.sent_at && <div className="mt-0.5 text-[11px] text-slate-400">Sent {formatDate(inv.sent_at)}</div>}
        </div>
      ),
    },
  ];

  const rowActions = [
    { label: 'Download PDF', icon: PDF_ICON, onClick: handleDownload },
    { label: 'Send', icon: SEND_ICON, onClick: (inv) => { setSendForm({ to: '', message: '' }); setSendInv(inv); } },
    { label: 'Pay', icon: PAY_ICON, onClick: openPay, hidden: (inv) => !canPay || ['paid', 'cancelled', 'draft'].includes(inv.status) },
    { label: t('common:actions.edit'), onClick: openEdit, hidden: () => !canEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: handleDelete, hidden: () => !canDelete },
  ];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">Client Invoices</h3>
          <p className="text-xs text-slate-500 mt-0.5">What the client owes you for this project (accounts receivable).</p>
        </div>
        {canCreate && (
          <Tooltip title={t('projects:actions.createInvoice')} description="Create a new invoice to bill the client for this project.">
            <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('projects:actions.createInvoice') || 'Create Invoice'}</Button></span>
          </Tooltip>
        )}
      </div>

      {error && !showModal && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : invoices.length === 0 ? (
        <EmptyState title="No invoices" description="Create an invoice to bill the client for this project's work." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={invoices}
            actions={rowActions}
            moduleLabel="Invoices"
            emptyMessage="No invoices yet."
            hideToolbar
          />
        </div>
      )}

      {/* Invoice editor */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Invoice' : (t('projects:actions.createInvoice') || 'Create Invoice')} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button></div>}>
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label="Invoice Number" name="invoice_number" value={form.invoice_number} onChange={handleChange} required error={fieldErrors.invoice_number} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Invoice Date" name="invoice_date" type="date" value={form.invoice_date} onChange={handleChange} required error={fieldErrors.invoice_date} />
              <Input label={t('projects:fields.dueDate')} name="due_date" type="date" value={form.due_date} onChange={handleChange} error={fieldErrors.due_date} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Line Items (optional — from your product catalog)</label>
              <LineItemsEditor value={items} onChange={setItems} documentDiscount={couponDiscount} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Coupon</label>
              <CouponField
                subtotal={useItems ? summarizeItems(cleanItems).subtotal : Number(form.amount || 0)}
                productIds={cleanItems.map((i) => i.product_id).filter(Boolean)}
                appliedCode={couponCode}
                onApply={(code, d) => { setCouponCode(code); setCouponDiscount({ type: d.discount_type || 'percent', value: String(d.discount_value ?? '') }); }}
                onRemove={() => { setCouponCode(''); setCouponDiscount(null); }}
              />
            </div>
            {useItems ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Amount is calculated from line items: <span className="font-semibold text-slate-800">{formatCurrency(summarizeItems(cleanItems, couponDiscount).total)}</span></p>
            ) : (
              <Input label={t('projects:fields.amount')} name="amount" type="number" value={form.amount} onChange={handleChange} error={fieldErrors.amount} />
            )}
            {statusLocked ? (
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">{t('projects:fields.status')}</label>
                <div className="flex items-center gap-2">
                  <Badge color={INVOICE_STATUS_COLORS[editing.status] || 'gray'}>{INVOICE_STATUS_LABELS[editing.status] || editing.status}</Badge>
                  <span className="text-xs text-slate-400">Set by recorded payments</span>
                </div>
              </div>
            ) : (
              <Select label={t('projects:fields.status')} name="status" options={statusOptions} value={form.status} onChange={handleChange} error={fieldErrors.status} />
            )}
            <Input label={t('projects:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      {/* Payment */}
      <Modal isOpen={showPayModal} onClose={() => setShowPayModal(false)} title={`Record Payment — ${payingInvoice?.invoice_number || ''}`} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowPayModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handlePay} disabled={saving}>{saving ? 'Recording…' : t('projects:actions.recordPayment')}</Button></div>}>
        <form onSubmit={handlePay}>
          {payError && <p className="text-red-600 text-sm mb-3">{payError}</p>}
          {payingInvoice && (
            <div className="mb-4 p-3 bg-slate-50 rounded text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Invoice Total</span><span className="font-medium">{formatCurrency(payingInvoice.amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('projects:finance.alreadyPaid')}</span><span className="font-medium">{formatCurrency(payingInvoice.total_paid)}</span></div>
              <div className="flex justify-between border-t border-slate-200 mt-1 pt-1"><span className="text-slate-500">{t('projects:finance.remaining')}</span><span className="font-semibold">{formatCurrency(payingInvoice.remaining_balance)}</span></div>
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

      {/* Send (SMTP, PDF auto-attached) */}
      <Modal isOpen={!!sendInv} onClose={() => setSendInv(null)} title={`Email Invoice ${sendInv?.invoice_number || ''}`} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setSendInv(null)}>{t('common:actions.cancel')}</Button><Button onClick={handleSend} disabled={saving}>{saving ? 'Sending…' : 'Send'}</Button></div>}>
        <form onSubmit={handleSend}>
          <p className="text-xs text-slate-500 mb-3">The invoice PDF is attached automatically. Leave the recipient blank to use the project's company/contact email.</p>
          <div className="space-y-3">
            <Input label="To (optional)" name="to" type="email" value={sendForm.to} onChange={(e) => setSendForm({ ...sendForm, to: e.target.value })} placeholder={t('projects:members.invitePlaceholder')} />
            <Textarea label="Message (optional)" name="message" rows={3} value={sendForm.message} onChange={(e) => setSendForm({ ...sendForm, message: e.target.value })} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
