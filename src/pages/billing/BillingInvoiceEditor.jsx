import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import billingService from '../../services/billingService';
import contactService from '../../services/contactService';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';

const emptyItem = () => ({ name: '', description: '', quantity: 1, unit_price: 0, tax_rate: 0 });

export default function BillingInvoiceEditor() {
  const { t } = useTranslation('billing');
  const { t: tc } = useTranslation('common');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const editing = Boolean(id);

  const [contacts, setContacts] = useState([]);
  const [form, setForm] = useState({ contact_id: '', invoice_date: '', due_date: '', notes: '' });
  const [items, setItems] = useState([emptyItem()]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(editing);

  useEffect(() => {
    (async () => {
      try {
        const res = await contactService.getAll({ per_page: 200 });
        const rows = res?.data?.data || res?.data || res || [];
        setContacts(Array.isArray(rows) ? rows : []);
      } catch { /* picker is optional */ }
    })();
  }, []);

  useEffect(() => {
    if (!editing) return;
    (async () => {
      try {
        const res = await billingService.getInvoice(id);
        const inv = res.data;
        setForm({
          contact_id: inv.contact?.id || '',
          invoice_date: inv.invoice_date || '',
          due_date: inv.due_date || '',
          notes: inv.notes || '',
        });
        setItems((inv.items && inv.items.length ? inv.items : [emptyItem()]).map((it) => ({
          name: it.name || '', description: it.description || '',
          quantity: Number(it.quantity) || 0, unit_price: Number(it.unit_price) || 0, tax_rate: Number(it.tax_rate) || 0,
        })));
      } catch (err) {
        toast.error(getErrorMessage(err, { action: 'load', entity: 'the invoice' }));
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const totals = useMemo(() => {
    let subtotal = 0; let tax = 0;
    items.forEach((it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
      subtotal += base;
      tax += base * ((Number(it.tax_rate) || 0) / 100);
    });
    return { subtotal, tax, total: subtotal + tax };
  }, [items]);

  const setItem = (idx, key, value) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: value } : it)));

  const save = async () => {
    try {
      setSaving(true);
      const payload = {
        contact_id: form.contact_id || undefined,
        invoice_date: form.invoice_date || undefined,
        due_date: form.due_date || undefined,
        notes: form.notes || undefined,
        items: items.filter((it) => it.name.trim() !== '' || Number(it.unit_price) > 0),
      };
      const res = editing ? await billingService.updateInvoice(id, payload) : await billingService.createInvoice(payload);
      toast.success(editing ? t('hub.updated') : t('hub.created'));
      navigate(`/billing/invoices/${res.data.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'the invoice' }));
    } finally { setSaving(false); }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">{t('hub.loading')}</div>;

  const inputCls = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none';

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold text-slate-800">{editing ? t('hub.editInvoice') : t('hub.newInvoice')}</h1>

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.client')}</span>
          <select className={inputCls} value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
            <option value="">{t('hub.noClient')}</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>{`${c.first_name || ''} ${c.last_name || ''}`.trim() || c.email || `#${c.id}`}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.invoiceDate')}</span>
          <input type="date" className={inputCls} value={form.invoice_date} onChange={(e) => setForm({ ...form, invoice_date: e.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.colDue')}</span>
          <input type="date" className={inputCls} value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        </label>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">{t('hub.lineItems')}</h2>
        <div className="space-y-2">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <input className={`${inputCls} col-span-4`} placeholder={t('hub.itemName')} value={it.name} onChange={(e) => setItem(idx, 'name', e.target.value)} />
              <input type="number" min="0" step="0.01" className={`${inputCls} col-span-2`} placeholder={t('hub.qty')} value={it.quantity} onChange={(e) => setItem(idx, 'quantity', e.target.value)} />
              <input type="number" min="0" step="0.01" className={`${inputCls} col-span-2`} placeholder={t('hub.unitPrice')} value={it.unit_price} onChange={(e) => setItem(idx, 'unit_price', e.target.value)} />
              <input type="number" min="0" step="0.1" className={`${inputCls} col-span-2`} placeholder={t('hub.taxPct')} value={it.tax_rate} onChange={(e) => setItem(idx, 'tax_rate', e.target.value)} />
              <div className="col-span-1 text-right text-sm font-medium text-slate-600">
                {formatCurrency((Number(it.quantity) || 0) * (Number(it.unit_price) || 0) * (1 + (Number(it.tax_rate) || 0) / 100))}
              </div>
              <button className="col-span-1 text-rose-500 hover:text-rose-700" onClick={() => setItems(items.filter((_, i) => i !== idx))} aria-label={tc('actions.delete')}>×</button>
            </div>
          ))}
        </div>
        <button className="mt-3 text-sm font-medium text-indigo-600 hover:underline" onClick={() => setItems([...items, emptyItem()])}>{t('hub.addItem')}</button>

        <div className="mt-5 space-y-1 border-t border-slate-100 pt-4 text-sm">
          <div className="flex justify-between text-slate-500"><span>{t('hub.subtotal')}</span><span>{formatCurrency(totals.subtotal)}</span></div>
          <div className="flex justify-between text-slate-500"><span>{t('hub.tax')}</span><span>{formatCurrency(totals.tax)}</span></div>
          <div className="flex justify-between text-base font-semibold text-slate-800"><span>{t('hub.total')}</span><span>{formatCurrency(totals.total)}</span></div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">{t('hub.notes')}</span>
        <textarea className={inputCls} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('hub.notesPlaceholder')} />
      </section>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => navigate(-1)}>{tc('actions.cancel')}</Button>
        <Button onClick={save} disabled={saving}>{saving ? t('hub.saving') : t('hub.saveInvoice')}</Button>
      </div>
    </div>
  );
}
