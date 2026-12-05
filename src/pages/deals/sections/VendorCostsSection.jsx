import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, Badge, Modal, Input, Select, EmptyState } from '../../../components';
import usePagePermissions from '../../../hooks/usePagePermissions';
import { formatCurrency } from '../../../utils/formatters';
import { vendorCostService, vendorPaymentService } from '../../../services/dealLifecycleService';
import SpreadsheetImport from '../../../components/imports/SpreadsheetImport';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import { getErrorMessage } from '../../../utils/apiError';
import { VENDOR_COST_STATUS_COLORS, VENDOR_COST_STATUS_LABELS, PAYMENT_METHOD_OPTIONS } from '../../../constants/financeColors';
import { CURRENCY_OPTIONS } from '../../../constants/crmOptions';

const emptyForm = {
  vendor_name: '', vendor_po_number: '', vendor_invoice_number: '',
  cost_amount: '', currency: 'USD', cost_date: '', due_date: '',
  sub_deal_id: '', project_id: '', notes: '',
};

export default function VendorCostsSection({ dealId, vendorCosts = [], subDeals = [], projects = [], onRefresh }) {
  const { t } = useTranslation('crm');
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [showModal, setShowModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [payingRecord, setPayingRecord] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [payForm, setPayForm] = useState({ amount: '', payment_date: '', payment_method: '', payment_reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [payError, setPayError] = useState('');
  const [showImport, setShowImport] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handlePayChange = (e) => setPayForm({ ...payForm, [e.target.name]: e.target.value });

  const openAdd = () => { setForm(emptyForm); setEditing(null); setError(''); setShowModal(true); };

  const openEdit = (vc) => {
    setForm({
      vendor_name: vc.vendor_name || '', vendor_po_number: vc.vendor_po_number || '',
      vendor_invoice_number: vc.vendor_invoice_number || '', cost_amount: vc.cost_amount || '',
      currency: vc.currency || 'USD', cost_date: vc.cost_date || '', due_date: vc.due_date || '',
      sub_deal_id: vc.sub_deal_id || '', project_id: vc.project_id || '', notes: vc.notes || '',
    });
    setEditing(vc);
    setError('');
    setShowModal(true);
  };

  const openPay = (vc) => {
    setPayingRecord(vc);
    setPayForm({
      amount: vc.remaining_balance > 0 ? String(vc.remaining_balance) : '',
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: '', payment_reference: '', notes: '',
    });
    setPayError('');
    setShowPayModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.vendor_name.trim()) { setError(t('crm:sections.vendorNameRequired')); return; }
    try {
      setSaving(true);
      const payload = { ...form, cost_amount: form.cost_amount || 0, sub_deal_id: form.sub_deal_id || null, project_id: form.project_id || null, cost_date: form.cost_date || null, due_date: form.due_date || null };
      if (editing) { await vendorCostService.update(dealId, editing.id, payload); }
      else { await vendorCostService.create(dealId, payload); }
      setShowModal(false);
      onRefresh();
    } catch (err) { setError(getErrorMessage(err, { action: 'save', entity: 'vendor cost' })); } finally { setSaving(false); }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    const amount = parseFloat(payForm.amount);
    if (!amount || amount <= 0) { setPayError(t('crm:sections.amountGreaterThanZero')); return; }
    const remaining = Math.max(0, Number(payingRecord.remaining_balance) || 0);
    if (amount > remaining) {
      setPayError(t('crm:sections.amountExceedsBalance', { amount: formatCurrency(remaining, payingRecord.currency) }));
      return;
    }
    try {
      setSaving(true);
      setPayError('');
      await vendorPaymentService.create(payingRecord.id, {
        ...payForm,
        amount,
        payment_method: payForm.payment_method || null,
      });
      setShowPayModal(false);
      onRefresh();
    } catch (err) { setPayError(getErrorMessage(err, { fallback: t('crm:sections.failedToRecordPayment') })); } finally { setSaving(false); }
  };

  const openDelete = async (vc) => {
    const ok = await confirm({
      title: t('crm:sections.deleteVendorCostTitle'),
      message: t('crm:sections.deleteVendorCostMessage', { name: vc.vendor_name, amount: formatCurrency(vc.cost_amount, vc.currency) }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await vendorCostService.delete(dealId, vc.id);
      onRefresh();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'delete', entity: 'vendor cost' }));
    } finally { setSaving(false); }
  };

  const subDealOptions = [{ value: '', label: t('crm:fields.none') }, ...subDeals.filter(s => !['superseded', 'cancelled'].includes(s.status)).map(s => ({ value: s.id, label: s.po_number }))];
  const projectOptions = [{ value: '', label: t('crm:fields.none') }, ...projects.map(p => ({ value: p.id, label: p.name }))];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-slate-800">{t('crm:sections.vendorCostRecords')}</h3>
        {canCreate && (
          <div className="flex items-center gap-2">
            <Tooltip title={t('crm:sections.importFromSheet')} description={t('crm:sections.importVendorDesc')}>
              <span className="inline-flex"><Button size="sm" variant="secondary" onClick={() => setShowImport(true)}>{t('crm:sections.importFromSheet')}</Button></span>
            </Tooltip>
            <Tooltip title={t('crm:sections.addVendorCostTitle')} description={t('crm:sections.addVendorCostDesc')}>
              <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('crm:sections.addVendorCost')}</Button></span>
            </Tooltip>
          </div>
        )}
      </div>

      <SpreadsheetImport
        target="vendor_cost"
        label={t('crm:sections.vendorCostLabel')}
        context={{ deal_id: dealId }}
        sheetScope={{ documentable_type: 'deal', documentable_id: dealId }}
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => onRefresh?.()}
      />

      {error && !showModal && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {vendorCosts.length === 0 ? (
        <EmptyState title={t('crm:sections.noVendorCosts')} description={t('crm:sections.noVendorCostsDesc')} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-300">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-start">
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.vendor')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.poHash')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.amount')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.paid')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.balance')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.status')}</th>
                  <th className="px-3 py-2 text-end text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {vendorCosts.map((vc) => (
                  <tr key={vc.id} className="border-b border-slate-200 hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2 text-sm font-medium text-slate-800 whitespace-nowrap">{vc.vendor_name}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{vc.vendor_po_number || '—'}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(vc.cost_amount, vc.currency)}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(vc.total_paid, vc.currency)}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(vc.remaining_balance, vc.currency)}</td>
                    <td className="px-3 py-2 whitespace-nowrap"><Badge color={VENDOR_COST_STATUS_COLORS[vc.status]}>{VENDOR_COST_STATUS_LABELS[vc.status] || vc.status}</Badge></td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">
                      <div className="flex gap-1 justify-end">
                        {vc.status !== 'paid' && vc.status !== 'cancelled' && (
                          <Tooltip title={t('crm:sections.payTitle')} description={t('crm:sections.payDescVendor')}>
                            <span className="inline-flex"><Button variant="primary" size="sm" onClick={() => openPay(vc)}>{t('crm:sections.payTitle')}</Button></span>
                          </Tooltip>
                        )}
                        {canEdit && (
                          <Tooltip title={t('crm:sections.editTitle')} description={t('crm:sections.editDescVendor')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => openEdit(vc)}>{t('common:actions.edit')}</Button></span>
                          </Tooltip>
                        )}
                        {canDelete && (
                          <Tooltip title={t('common:actions.delete')} description={t('crm:sections.deleteDescVendor')}>
                            <span className="inline-flex"><Button variant="danger" size="sm" onClick={() => openDelete(vc)}>{t('common:actions.delete')}</Button></span>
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

      {/* Vendor Cost Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? t('crm:sections.editVendorCost') : t('crm:sections.addVendorCost')}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button></div>}
      >
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label={t('crm:fields.vendorName')} name="vendor_name" value={form.vendor_name} onChange={handleChange} required />
            <Input label={t('crm:sections.vendorPoNumber')} name="vendor_po_number" value={form.vendor_po_number} onChange={handleChange} />
            <Input label={t('crm:sections.vendorInvoiceNumber')} name="vendor_invoice_number" value={form.vendor_invoice_number} onChange={handleChange} />
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('crm:sections.costAmount')} name="cost_amount" type="number" value={form.cost_amount} onChange={handleChange} />
              <Select label={t('crm:fields.currency')} name="currency" options={CURRENCY_OPTIONS} value={form.currency} onChange={handleChange} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('crm:sections.costDate')} name="cost_date" type="date" value={form.cost_date} onChange={handleChange} />
              <Input label={t('crm:fields.dueDate')} name="due_date" type="date" value={form.due_date} onChange={handleChange} />
            </div>
            <Select label={t('crm:sections.clientPo')} name="sub_deal_id" options={subDealOptions} value={form.sub_deal_id} onChange={handleChange} />
            <Select label={t('crm:fields.project')} name="project_id" options={projectOptions} value={form.project_id} onChange={handleChange} />
            <Input label={t('crm:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      {/* Payment Modal */}
      <Modal isOpen={showPayModal} onClose={() => setShowPayModal(false)} title={t('crm:sections.recordVendorPaymentTitle', { name: payingRecord?.vendor_name || '' })}
        placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowPayModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handlePay} disabled={saving}>{saving ? t('crm:shared.recording') : t('crm:sections.recordVendorPayment')}</Button></div>}
      >
        <form onSubmit={handlePay}>
          {payError && <p className="text-red-600 text-sm mb-3">{payError}</p>}
          {payingRecord && (
            <div className="mb-4 p-3 bg-slate-50 rounded text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t('crm:sections.totalCost')}</span><span className="font-medium">{formatCurrency(payingRecord.cost_amount, payingRecord.currency)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">{t('crm:sections.alreadyPaid')}</span><span className="font-medium">{formatCurrency(payingRecord.total_paid, payingRecord.currency)}</span></div>
              <div className="flex justify-between border-t border-slate-200 mt-1 pt-1"><span className="text-slate-500">{t('crm:sections.remaining')}</span><span className="font-semibold">{formatCurrency(payingRecord.remaining_balance, payingRecord.currency)}</span></div>
            </div>
          )}
          <div className="space-y-3">
            <Input label={t('crm:fields.amount')} name="amount" type="number" step="0.01" value={payForm.amount} onChange={handlePayChange} required />
            <Input label={t('crm:fields.paymentDate')} name="payment_date" type="date" value={payForm.payment_date} onChange={handlePayChange} required />
            <Select label={t('crm:fields.paymentMethod')} name="payment_method" options={PAYMENT_METHOD_OPTIONS} value={payForm.payment_method} onChange={handlePayChange} />
            <Input label={t('crm:fields.paymentReference')} name="payment_reference" value={payForm.payment_reference} onChange={handlePayChange} />
            <Input label={t('crm:fields.notes')} name="notes" value={payForm.notes} onChange={handlePayChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
