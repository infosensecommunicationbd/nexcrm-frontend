import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Badge, Modal, Input, Select, EmptyState } from '../../../components';
import { formatDate, formatCurrency, todayInput } from '../../../utils/formatters';
import { invoiceService, clientPaymentService } from '../../../services/dealLifecycleService';
import LineItemsEditor, { summarizeItems } from '../../../components/products/LineItemsEditor';
import CouponField from '../../../components/products/CouponField';
import SendInvoiceEmailModal from '../../../components/finance/SendInvoiceEmailModal';
import usePagePermissions from '../../../hooks/usePagePermissions';
import SpreadsheetImport from '../../../components/imports/SpreadsheetImport';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import { getErrorMessage, validationMessage } from '../../../utils/apiError';
import { INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '../../../constants/financeColors';
import { created, updated, deleted } from '../../../constants/messages';
import { useToast } from '../../../components/ui/Toast';

// Only these invoice statuses are user-selectable in the form; labels come from
// the shared Finance source so they can't drift from the Finance list pages.
const statusOptions = ['draft', 'sent', 'overdue', 'cancelled'].map((value) => ({
  value, label: INVOICE_STATUS_LABELS[value],
}));

const paymentMethodOptions = [
  { value: '', label: i18n.t('crm:fields.selectMethod') },
  ...Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label })),
];

const emptyForm = {
  invoice_number: '', invoice_date: '', due_date: '', amount: '',
  status: 'draft', sub_deal_id: '', project_id: '', notes: '',
};

// Local date, not toISOString() — the UTC date is "yesterday" behind UTC.
const todayStr = () => todayInput();

export default function InvoicesSection({ dealId, invoices = [], subDeals = [], projects = [], onRefresh }) {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [sendInv, setSendInv] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [payingInvoice, setPayingInvoice] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [items, setItems] = useState([]);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(null); // { type, value } from an applied coupon
  const [payForm, setPayForm] = useState({ amount: '', payment_date: '', payment_method: '', payment_reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [payError, setPayError] = useState('');
  const [showImport, setShowImport] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handlePayChange = (e) => setPayForm({ ...payForm, [e.target.name]: e.target.value });

  const openAdd = () => { setForm({ ...emptyForm, invoice_date: todayStr() }); setItems([]); setCouponCode(''); setCouponDiscount(null); setEditing(null); setError(''); setShowModal(true); };

  const openEdit = (inv) => {
    setForm({
      invoice_number: inv.invoice_number || '', invoice_date: inv.invoice_date || '',
      // For amount-only invoices, edit the GROSS base (subtotal) not the discounted
      // net (amount) — otherwise re-saving would re-discount the already-discounted value.
      due_date: inv.due_date || '', amount: (inv.subtotal ?? inv.amount) || '', status: inv.status || 'draft',
      sub_deal_id: inv.sub_deal_id || '', project_id: inv.project_id || '', notes: inv.notes || '',
    });
    setItems((inv.items || []).map((it) => ({
      product_id: it.product_id || '', name: it.name, description: it.description || '',
      quantity: it.quantity, unit_price: it.unit_price, tax_rate: it.tax_rate ?? '',
    })));
    setCouponCode(inv.coupon_code || '');
    setCouponDiscount(inv.coupon_code ? { type: inv.discount_type, value: String(inv.discount_value ?? '') } : null);
    setEditing(inv);
    setError('');
    setShowModal(true);
  };

  const openPay = (inv) => {
    setPayingInvoice(inv);
    setPayForm({
      amount: inv.remaining_balance > 0 ? String(inv.remaining_balance) : '',
      payment_date: todayInput(),
      payment_method: '', payment_reference: '', notes: '',
    });
    setPayError('');
    setShowPayModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.invoice_number.trim()) { setError(t('crm:sections.invoiceNumberRequired')); return; }
    if (!form.invoice_date) { setError(t('crm:sections.invoiceDateRequired')); return; }
    try {
      setSaving(true);
      const cleanItems = items.filter((it) => (it.name || '').trim() && (Number(it.quantity) || 0) > 0);
      const useItems = cleanItems.length > 0;
      const payload = {
        ...form,
        amount: useItems ? summarizeItems(cleanItems, couponDiscount).total : (form.amount || 0),
        coupon_code: couponCode || null,
        sub_deal_id: form.sub_deal_id || null, project_id: form.project_id || null,
        invoice_date: form.invoice_date || null, due_date: form.due_date || null,
        ...(useItems ? {
          items: cleanItems.map((it) => ({
            product_id: it.product_id || null, name: it.name, description: it.description || null,
            quantity: Number(it.quantity) || 1, unit_price: Number(it.unit_price) || 0,
            tax_rate: it.tax_rate === '' || it.tax_rate == null ? null : Number(it.tax_rate),
          })),
        // Editing an invoice that HAD line items but the user cleared them all:
        // send an explicit empty array so the backend drops the stale items and
        // honors the manual amount (omitting the key makes it keep the old items).
        } : (editing && (editing.items || []).length ? { items: [] } : {})),
      };
      if (editing) { await invoiceService.update(dealId, editing.id, payload); }
      else { await invoiceService.create(dealId, payload); }
      toast.success(editing ? updated('Invoice') : created('Invoice'));
      setShowModal(false);
      onRefresh();
    } catch (err) { setError(validationMessage(err, t('crm:sections.failedToSave'))); } finally { setSaving(false); }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    const amount = parseFloat(payForm.amount);
    if (!amount || amount <= 0) { setPayError(t('crm:sections.amountGreaterThanZero')); return; }
    const remaining = Math.max(0, Number(payingInvoice.remaining_balance) || 0);
    if (amount > remaining) {
      setPayError(t('crm:sections.amountExceedsBalance', { amount: formatCurrency(remaining) }));
      return;
    }
    try {
      setSaving(true);
      setPayError('');
      await clientPaymentService.create(payingInvoice.id, {
        ...payForm,
        amount,
        payment_method: payForm.payment_method || null,
      });
      toast.success(t('crm:sections.paymentRecorded'));
      setShowPayModal(false);
      onRefresh();
    } catch (err) { setPayError(getErrorMessage(err, { fallback: t('crm:sections.failedToRecordPayment') })); } finally { setSaving(false); }
  };

  const handleDelete = async (inv) => {
    const ok = await confirm({
      title: t('crm:sections.deleteInvoiceTitle'),
      message: t('crm:sections.deleteInvoiceMessage', { number: inv.invoice_number, amount: formatCurrency(inv.amount) }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await invoiceService.delete(dealId, inv.id);
      toast.success(deleted('Invoice'));
      onRefresh();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'Invoice' }));
    } finally { setSaving(false); }
  };

  const cleanItems = items.filter((it) => (it.name || '').trim() && (Number(it.quantity) || 0) > 0);
  const useItems = cleanItems.length > 0;
  const subDealOptions = [{ value: '', label: t('crm:fields.none') }, ...subDeals.filter(s => !['superseded', 'cancelled'].includes(s.status)).map(s => ({ value: s.id, label: s.po_number }))];
  const projectOptions = [{ value: '', label: t('crm:fields.none') }, ...projects.map(p => ({ value: p.id, label: p.name }))];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-slate-800">{t('crm:sections.clientInvoices')}</h3>
        {canCreate && (
          <div className="flex items-center gap-2">
            <Tooltip title={t('crm:sections.importFromSheet')} description={t('crm:sections.importInvoicesDesc')}>
              <span className="inline-flex"><Button size="sm" variant="secondary" onClick={() => setShowImport(true)}>{t('crm:sections.importFromSheet')}</Button></span>
            </Tooltip>
            <Tooltip title={t('crm:sections.createInvoiceTitle')} description={t('crm:sections.createInvoiceDesc')}>
              <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('crm:sections.createInvoice')}</Button></span>
            </Tooltip>
          </div>
        )}
      </div>

      <SpreadsheetImport
        target="invoice"
        label={t('crm:sections.invoiceLabel')}
        context={{ deal_id: dealId }}
        sheetScope={{ documentable_type: 'deal', documentable_id: dealId }}
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => onRefresh?.()}
      />

      {invoices.length === 0 ? (
        <EmptyState title={t('crm:sections.noInvoices')} description={t('crm:sections.noInvoicesDesc')} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-300">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-start">
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.invoiceHash')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.date')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.due')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.amount')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.paid')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.balance')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.status')}</th>
                  <th className="px-3 py-2 text-end text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-slate-200 hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2 text-sm font-medium whitespace-nowrap">
                      <Tooltip title={t('crm:sections.viewInvoice')} description={t('crm:sections.viewInvoiceDesc')}>
                        <button type="button" onClick={() => navigate(`/finance/invoices/${dealId}/${inv.id}`)} className="text-primary-600 hover:underline">
                          {inv.invoice_number}
                        </button>
                      </Tooltip>
                    </td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{inv.invoice_date ? formatDate(inv.invoice_date) : '—'}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{inv.due_date ? formatDate(inv.due_date) : '—'}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(inv.amount)}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(inv.total_paid)}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(inv.remaining_balance)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Badge color={INVOICE_STATUS_COLORS[inv.status]}>{INVOICE_STATUS_LABELS[inv.status]}</Badge>
                      {inv.sent_at && <div className="mt-0.5 text-[11px] text-slate-400">{t('crm:shared.sentLabel', { date: formatDate(inv.sent_at) })}</div>}
                    </td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">
                      <div className="flex gap-1 justify-end">
                        <Tooltip title={t('common:actions.view')} description={t('crm:sections.viewInvoiceDesc')}>
                          <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => navigate(`/finance/invoices/${dealId}/${inv.id}`)}>{t('common:actions.view')}</Button></span>
                        </Tooltip>
                        {canEdit && (
                          <Tooltip title={t('crm:sections.sendTitle')} description={t('crm:sections.sendDesc')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => setSendInv(inv)}>{t('crm:sections.sendTitle')}</Button></span>
                          </Tooltip>
                        )}
                        {canCreate && !['paid', 'cancelled', 'draft'].includes(inv.status) && (
                          <Tooltip title={t('crm:sections.payTitle')} description={t('crm:sections.payDescInvoice')}>
                            <span className="inline-flex"><Button variant="primary" size="sm" onClick={() => openPay(inv)}>{t('crm:sections.payTitle')}</Button></span>
                          </Tooltip>
                        )}
                        {canEdit && (
                          <Tooltip title={t('crm:sections.editTitle')} description={t('crm:sections.editDescInvoice')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => openEdit(inv)}>{t('common:actions.edit')}</Button></span>
                          </Tooltip>
                        )}
                        {canDelete && (
                          <Tooltip title={t('crm:sections.deleteTitleInvoice')} description={t('crm:sections.deleteDescInvoice')}>
                            <span className="inline-flex"><Button variant="danger" size="sm" onClick={() => handleDelete(inv)}>{t('common:actions.delete')}</Button></span>
                          </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? t('crm:sections.editInvoice') : t('crm:sections.createInvoice')}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button></div>}
      >
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label={t('crm:fields.invoiceNumber')} name="invoice_number" value={form.invoice_number} onChange={handleChange} required />
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('crm:fields.invoiceDate')} name="invoice_date" type="date" value={form.invoice_date} onChange={handleChange} required />
              <Input label={t('crm:fields.dueDate')} name="due_date" type="date" value={form.due_date} onChange={handleChange} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('crm:sections.lineItemsLabel')}</label>
              <LineItemsEditor value={items} onChange={setItems} documentDiscount={couponDiscount} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('crm:sections.couponLabel')}</label>
              <CouponField
                subtotal={useItems ? summarizeItems(cleanItems).subtotal : Number(form.amount || 0)}
                productIds={cleanItems.map((i) => i.product_id).filter(Boolean)}
                appliedCode={couponCode}
                onApply={(code, d) => { setCouponCode(code); setCouponDiscount({ type: d.discount_type || 'percent', value: String(d.discount_value ?? '') }); }}
                onRemove={() => { setCouponCode(''); setCouponDiscount(null); }}
              />
            </div>
            {useItems ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{t('crm:sections.amountFromLineItems', { amount: '' })}<span className="font-semibold text-slate-800">{formatCurrency(summarizeItems(cleanItems, couponDiscount).total)}</span></p>
            ) : (
              <Input label={t('crm:fields.amount')} name="amount" type="number" value={form.amount} onChange={handleChange} />
            )}
            <Select label={t('crm:fields.status')} name="status" options={statusOptions} value={form.status} onChange={handleChange} />
            <Select label={t('crm:sections.clientPo')} name="sub_deal_id" options={subDealOptions} value={form.sub_deal_id} onChange={handleChange} />
            <Select label={t('crm:fields.project')} name="project_id" options={projectOptions} value={form.project_id} onChange={handleChange} />
            <Input label={t('crm:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      {/* Client Payment Modal */}
      <Modal isOpen={showPayModal} onClose={() => setShowPayModal(false)} title={t('crm:sections.recordClientPaymentTitle', { number: payingInvoice?.invoice_number || '' })}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowPayModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handlePay} disabled={saving}>{saving ? t('crm:shared.recording') : t('crm:sections.recordClientPayment')}</Button></div>}
      >
        <form onSubmit={handlePay}>
          {payError && <p className="text-red-600 text-sm mb-3">{payError}</p>}
          {payingInvoice && (
            <div className="mb-4 p-3 bg-slate-50 rounded text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('crm:sections.invoiceTotal')}</span><span className="font-medium">{formatCurrency(payingInvoice.amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('crm:sections.alreadyPaid')}</span><span className="font-medium">{formatCurrency(payingInvoice.total_paid)}</span></div>
              <div className="flex justify-between border-t border-slate-200 mt-1 pt-1"><span className="text-slate-500">{t('crm:sections.remaining')}</span><span className="font-semibold">{formatCurrency(payingInvoice.remaining_balance)}</span></div>
            </div>
          )}
          <div className="space-y-3">
            <Input label={t('crm:fields.amount')} name="amount" type="number" step="0.01" value={payForm.amount} onChange={handlePayChange} required />
            <Input label={t('crm:fields.paymentDate')} name="payment_date" type="date" value={payForm.payment_date} onChange={handlePayChange} required />
            <Select label={t('crm:fields.paymentMethod')} name="payment_method" options={paymentMethodOptions} value={payForm.payment_method} onChange={handlePayChange} />
            <Input label={t('crm:fields.paymentReference')} name="payment_reference" value={payForm.payment_reference} onChange={handlePayChange} />
            <Input label={t('crm:fields.notes')} name="notes" value={payForm.notes} onChange={handlePayChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />

      <SendInvoiceEmailModal
        open={!!sendInv}
        onClose={() => setSendInv(null)}
        dealId={dealId}
        invoiceId={sendInv?.id}
        invoiceNumber={sendInv?.invoice_number}
        onSent={() => onRefresh?.()}
      />
    </Card>
  );
}
