import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../components';
import { useConfirm } from '../ui/ConfirmDialog';
import { downscaleImage } from '../../utils/image';
import productService from '../../services/productService';

/**
 * Manage a product's image gallery: add (multi-file), remove, and set the primary
 * image (the one shown as the product's table thumbnail). Controlled via `images`;
 * emits the updated list + product through `onChange(images, product)`. Requires a
 * saved product (`productId`) for its live API calls — use the staged picker in the
 * create flow before a product exists.
 */
export default function ProductImageGallery({ productId, images = [], onChange }) {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const fileRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const emit = (product) => onChange?.(product?.images || [], product);

  const run = async (fn, fallback) => {
    setError('');
    setBusy(true);
    try {
      const res = await fn();
      emit(res.data);
    } catch (e) {
      setError(e?.data?.message || e?.message || fallback);
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const prepared = await Promise.all(files.map((f) => downscaleImage(f)));
    await run(() => productService.uploadImages(productId, prepared), t('gallery.uploadFailed'));
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeImage = async (img) => {
    const ok = await confirm({ title: t('gallery.removeImageTitle'), message: t('gallery.removeImageMessage'), confirmLabel: tc('actions.remove'), variant: 'danger' });
    if (!ok) return;
    await run(() => productService.deleteImage(productId, img.id), t('gallery.removeFailed'));
  };

  const makePrimary = (img) => run(() => productService.setPrimaryImage(productId, img.id), t('gallery.primaryFailed'));

  return (
    <div>
      {error ? <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
      <div className="flex flex-wrap gap-3">
        {images.map((img) => (
          <div key={img.id} className="group relative h-28 w-28 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            {img.is_primary ? (
              <span className="absolute start-1.5 top-1.5"><Badge color="green">{t('gallery.primary')}</Badge></span>
            ) : null}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900/45 opacity-0 transition-opacity group-hover:opacity-100">
              {!img.is_primary ? (
                <button type="button" disabled={busy} onClick={() => makePrimary(img)} className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-50">{t('actions.setPrimary')}</button>
              ) : null}
              <button type="button" disabled={busy} onClick={() => removeImage(img)} className="rounded-md bg-white/90 px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-white disabled:opacity-50">{tc('actions.remove')}</button>
            </div>
          </div>
        ))}

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-400 transition-colors hover:border-primary-300 hover:text-primary-600 disabled:opacity-50"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
          <span className="text-xs font-medium">{busy ? t('gallery.uploading') : t('gallery.addImages')}</span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handleFiles(e.currentTarget.files)} />
      <ConfirmDialogEl />
    </div>
  );
}
