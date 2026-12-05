import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Input, Select, Textarea, Checkbox } from '../../components';
import ProductImageGallery from './ProductImageGallery';
import { downscaleImage } from '../../utils/image';
import productService from '../../services/productService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

const num = (v) => (v === '' || v == null ? null : Number(v));

export function emptyProductForm() {
  return {
    name: '', sku: '', type: 'physical', category: '', unit: '', description: '',
    price: '', cost: '', tax_rate: '', currency: 'USD',
    track_inventory: false, stock_quantity: '', low_stock_threshold: '', is_active: true,
  };
}

export function productToForm(p) {
  return {
    id: p.id,
    name: p.name || '', sku: p.sku || '', type: p.type || 'physical', category: p.category || '',
    unit: p.unit || '', description: p.description || '', price: p.price ?? '', cost: p.cost ?? '',
    tax_rate: p.tax_rate ?? '', currency: p.currency || 'USD', track_inventory: Boolean(p.track_inventory),
    stock_quantity: p.stock_quantity ?? '', low_stock_threshold: p.low_stock_threshold ?? '',
    is_active: p.is_active !== false,
    images: p.images || [],
  };
}

/**
 * Create/edit a product (right drawer). On edit the image gallery manages images
 * live; on create images are staged and uploaded right after the product is saved.
 * `onSaved(isEdit, product)` fires with the persisted product.
 */
export default function ProductModal({ initial, onClose, onSaved }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const TYPE_OPTIONS = [
    { value: 'physical', label: t('status.productType.physical') },
    { value: 'digital', label: t('status.productType.digital') },
  ];
  const isEdit = Boolean(initial.id);
  const [form, setForm] = useState(initial);
  const [images, setImages] = useState(initial.images || []);
  const [pendingFiles, setPendingFiles] = useState([]); // create flow only
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const stageRef = useRef(null);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((fe) => (fe[k] ? { ...fe, [k]: '' } : fe));
  };
  const isPhysical = form.type === 'physical';

  const submit = async () => {
    setError(null);
    setFieldErrors({});
    if (!form.name.trim()) { setFieldErrors({ name: t('productModal.nameRequired') }); return; }
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(), sku: form.sku.trim() || null, type: form.type,
        category: form.category.trim() || null, unit: form.unit.trim() || null,
        description: form.description.trim() || null,
        price: num(form.price) ?? 0, cost: num(form.cost), tax_rate: num(form.tax_rate),
        currency: (form.currency || 'USD').toUpperCase(),
        track_inventory: isPhysical ? Boolean(form.track_inventory) : false,
        stock_quantity: isPhysical ? (num(form.stock_quantity) ?? 0) : 0,
        low_stock_threshold: isPhysical ? num(form.low_stock_threshold) : null,
        is_active: Boolean(form.is_active),
      };
      let saved;
      if (isEdit) {
        saved = (await productService.update(initial.id, payload)).data;
      } else {
        saved = (await productService.create(payload)).data;
        if (pendingFiles.length && saved?.id) {
          const prepared = await Promise.all(pendingFiles.map((f) => downscaleImage(f)));
          saved = (await productService.uploadImages(saved.id, prepared)).data;
        }
      }
      onSaved(isEdit, saved);
    } catch (err) {
      setError(getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'product' }));
      setFieldErrors(getFieldErrors(err));
    } finally { setSaving(false); }
  };

  const addStaged = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length) setPendingFiles((prev) => [...prev, ...files]);
    if (stageRef.current) stageRef.current.value = '';
  };
  const removeStaged = (idx) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('productModal.editTitle') : t('productModal.createTitle')}
      size="lg"
      placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? t('modals.saveChanges') : t('modals.create')}</Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <Input label={t('fields.name')} name="name" value={form.name} onChange={(e) => set('name', e.target.value)} error={fieldErrors.name} required />
        <div className="grid grid-cols-2 gap-4">
          <Select label={t('fields.type')} name="type" options={TYPE_OPTIONS} value={form.type} onChange={(e) => set('type', e.target.value)} />
          <Input label={t('fields.sku')} name="sku" value={form.sku} onChange={(e) => set('sku', e.target.value)} placeholder={t('productModal.optional')} error={fieldErrors.sku} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('fields.category')} name="category" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder={t('productModal.categoryPlaceholder')} />
          <Input label={t('fields.unit')} name="unit" value={form.unit} onChange={(e) => set('unit', e.target.value)} placeholder={t('productModal.unitPlaceholder')} />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Input label={t('fields.price')} type="number" min={0} step="0.01" name="price" value={form.price} onChange={(e) => set('price', e.target.value)} />
          <Input label={t('fields.cost')} type="number" min={0} step="0.01" name="cost" value={form.cost} onChange={(e) => set('cost', e.target.value)} />
          <Input label={t('fields.taxPercent')} type="number" min={0} max={100} step="0.01" name="tax_rate" value={form.tax_rate} onChange={(e) => set('tax_rate', e.target.value)} />
          <Input label={t('fields.currency')} name="currency" value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} maxLength={3} placeholder={t('productModal.currencyPlaceholder')} />
        </div>
        <Textarea label={t('fields.description')} rows={3} name="description" value={form.description} onChange={(e) => set('description', e.target.value)} />

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-900">{t('productDetails.images')}</label>
          {isEdit ? (
            <ProductImageGallery productId={initial.id} images={images} onChange={(imgs) => setImages(imgs)} />
          ) : (
            <div>
              <div className="flex flex-wrap gap-3">
                {pendingFiles.map((f, idx) => (
                  <div key={idx} className="group relative h-28 w-28 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <img src={URL.createObjectURL(f)} alt="" className="h-full w-full object-cover" />
                    <button type="button" onClick={() => removeStaged(idx)} className="absolute end-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/55 text-white opacity-0 transition-opacity group-hover:opacity-100" aria-label={tc('actions.remove')}>
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => stageRef.current?.click()} className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 transition-colors hover:border-primary-300 hover:text-primary-600">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
                  <span className="text-xs font-medium">{t('productModal.addImages')}</span>
                </button>
              </div>
              <input ref={stageRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addStaged(e.currentTarget.files)} />
              <p className="mt-1.5 text-xs text-slate-400">{t('productModal.imagesNote')}</p>
            </div>
          )}
        </div>

        {isPhysical ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <Checkbox checked={form.track_inventory} onChange={(e) => set('track_inventory', e.target.checked)} aria-label={t('productModal.trackInventory')} />
              <span
                className="cursor-pointer text-sm font-medium text-slate-700"
                onClick={() => set('track_inventory', !form.track_inventory)}
              >
                {t('productModal.trackInventory')}
              </span>
            </div>
            {form.track_inventory ? (
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <Input label={t('productModal.openingStock')} type="number" name="stock_quantity" value={form.stock_quantity} onChange={(e) => set('stock_quantity', e.target.value)} disabled={isEdit} />
                  {isEdit ? <p className="mt-1 text-xs text-slate-400">{t('productModal.adjustStockHint')}</p> : null}
                </div>
                <Input label={t('productModal.lowStockAlertAt')} type="number" min={0} name="low_stock_threshold" value={form.low_stock_threshold} onChange={(e) => set('low_stock_threshold', e.target.value)} />
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <Checkbox checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} aria-label={t('fields.active')} />
          <span
            className="cursor-pointer text-sm font-medium text-slate-700"
            onClick={() => set('is_active', !form.is_active)}
          >
            {t('productModal.activeHint')}
          </span>
        </div>
      </div>
    </Modal>
  );
}
