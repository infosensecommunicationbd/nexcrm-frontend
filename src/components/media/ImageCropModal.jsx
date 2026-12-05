import { useCallback, useEffect, useState } from 'react';
import Cropper from 'react-easy-crop';
import { useTranslation } from 'react-i18next';
import getCroppedImg from '../../utils/cropImage';

/**
 * Drag + zoom image cropper. Opens on a picked File and emits a cropped File via
 * onCropped — JPEG by default, or the `outputType` you pass.
 *
 * Defaults to a round 1:1 frame for avatars/photos (the original behavior). Pass
 * `cropShape="rect"` for non-portrait images such as a company logo. `aspect`
 * stays 1 by default so the square output canvas in `getCroppedImg` is correct —
 * keep aspect at 1 unless `getCroppedImg` is updated for non-square output.
 * Pass `outputType="image/png"` (and a matching `outputName`) to preserve
 * transparency — JPEG flattens any alpha onto an opaque background.
 *
 * The backend still re-squares avatar uploads and derives the 512px main + 128px
 * thumbnail, so for photos this only controls framing. Used by the HR employee
 * photo upload, the Settings account avatar, contact photo, and the company logo.
 */
export default function ImageCropModal({
  open,
  file,
  title,
  busy = false,
  onCancel,
  onCropped,
  aspect = 1,
  cropShape = 'round',
  helperText,
  saveLabel,
  outputType = 'image/jpeg',
  outputName = 'photo.jpg',
}) {
  const { t } = useTranslation('portal');
  title = title ?? t('media.defaultTitle');
  helperText = helperText ?? t('media.defaultHelper');
  saveLabel = saveLabel ?? t('media.defaultSave');
  const [imageSrc, setImageSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [areaPixels, setAreaPixels] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) {
      setImageSrc(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setError('');
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const onCropComplete = useCallback((_area, areaPx) => setAreaPixels(areaPx), []);

  const handleSave = async () => {
    if (!imageSrc || !areaPixels) return;
    setWorking(true);
    setError('');
    try {
      const cropped = await getCroppedImg(imageSrc, areaPixels, outputName, outputType);
      await onCropped(cropped);
    } catch (err) {
      setError(err?.message || t('media.saveError'));
    } finally {
      setWorking(false);
    }
  };

  if (!open || !file) return null;
  const disabled = busy || working;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="border-b border-slate-100 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{helperText}</p>
        </div>

        <div className="relative h-72 w-full bg-slate-900">
          {imageSrc && (
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              cropShape={cropShape}
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          )}
        </div>

        <div className="flex items-center gap-3 px-5 py-3">
          <span className="text-xs text-slate-500">{t('media.zoom')}</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-primary-600"
            aria-label={t('media.zoom')}
          />
        </div>

        {error && <p className="px-5 pb-1 text-xs text-rose-600">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={disabled}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {t('common:actions.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={disabled || !areaPixels}
            className="rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {disabled ? t('common:actions.saving') : saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
