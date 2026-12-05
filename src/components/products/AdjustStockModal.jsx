import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Select, Input, Textarea } from '../../components';
import productService from '../../services/productService';
import { getErrorMessage } from '../../utils/apiError';

/**
 * Record a stock movement against a product. Shared by the Inventory page and
 * the product detail Inventory tab so both surfaces behave identically.
 * `onSaved` fires after a successful movement (the caller toasts + reloads).
 */
export default function AdjustStockModal({ product, onClose, onSaved }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const MOVE_TYPES = [
    { value: 'purchase', label: t('status.movementType.purchase') },
    { value: 'sale', label: t('status.movementType.sale') },
    { value: 'adjustment', label: t('status.movementType.adjustment') },
    { value: 'return', label: t('status.movementType.return') },
  ];
  const HINTS = {
    purchase: t('adjustStock.hints.purchase'),
    return: t('adjustStock.hints.return'),
    sale: t('adjustStock.hints.sale'),
    adjustment: t('adjustStock.hints.adjustment'),
  };
  const [form, setForm] = useState({ type: 'purchase', quantity: '', reference: '', note: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setError(null);
    const qty = Number(form.quantity);
    if (!qty || Number.isNaN(qty)) { setError(t('adjustStock.enterQuantityError')); return; }
    try {
      setSaving(true);
      await productService.recordMovement(product.id, {
        type: form.type, quantity: qty, reference: form.reference.trim() || null, note: form.note.trim() || null,
      });
      onSaved();
    } catch (err) { setError(getErrorMessage(err, { action: 'create', entity: 'the stock movement' })); }
    finally { setSaving(false); }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t('adjustStock.title', { name: product.name })}
      size="md"
      placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : t('actions.recordMovement')}</Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <p className="text-sm text-slate-500">{t('adjustStock.currentOnHand')} <span className="font-semibold text-slate-800">{product.stock_quantity}</span></p>
        <Select label={t('adjustStock.movementType')} name="type" options={MOVE_TYPES} value={form.type} onChange={(e) => set('type', e.target.value)} />
        <div>
          <Input
            label={form.type === 'adjustment' ? t('adjustStock.quantityAdjustment') : t('adjustStock.quantity')}
            type="number"
            name="quantity"
            value={form.quantity}
            onChange={(e) => set('quantity', e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-400">{HINTS[form.type]}</p>
        </div>
        <Input label={t('adjustStock.reference')} name="reference" value={form.reference} onChange={(e) => set('reference', e.target.value)} placeholder={t('adjustStock.referencePlaceholder')} />
        <Textarea label={t('adjustStock.note')} name="note" rows={2} value={form.note} onChange={(e) => set('note', e.target.value)} />
      </div>
    </Modal>
  );
}
