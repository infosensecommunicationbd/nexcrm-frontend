import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SignaturePad from './SignaturePad';
import ImageCropModal from '../media/ImageCropModal';

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Signature capture with two modes — Draw (the canvas SignaturePad) or Upload
 * (pick an image of a signature, crop/resize it in ImageCropModal, use it).
 * Either way the parent receives a PNG data URL via onChange ('' when cleared),
 * so the backend's PNG-only signature endpoint is unchanged.
 */
export default function SignatureInput({ onChange, height = 130, disabled = false }) {
  const { t } = useTranslation('common');
  const [mode, setMode] = useState('draw');
  const [cropFile, setCropFile] = useState(null);
  const [uploaded, setUploaded] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  // Switching modes always resets the parent's value so a stale draw/upload
  // can't be submitted from the other tab.
  useEffect(() => {
    setUploaded('');
    setError('');
    onChange?.('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError(t('signature.invalidFile')); return; }
    if (file.size > MAX_BYTES) { setError(t('signature.fileTooLarge')); return; }
    setError('');
    setCropFile(file);
  };

  const onCropped = async (file) => {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    setUploaded(dataUrl);
    onChange?.(dataUrl);
    setCropFile(null);
  };

  const clearUpload = () => {
    setUploaded('');
    onChange?.('');
  };

  const tab = (key, label) => (
    <button
      type="button"
      onClick={() => setMode(key)}
      disabled={disabled}
      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
        mode === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="mb-2 inline-flex rounded-lg bg-slate-100 p-0.5">
        {tab('draw', t('signature.draw'))}
        {tab('upload', t('signature.uploadImage'))}
      </div>

      {mode === 'draw' ? (
        <SignaturePad onChange={onChange} height={height} />
      ) : uploaded ? (
        <div>
          <div
            className="flex items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white"
            style={{ height }}
          >
            <img src={uploaded} alt={t('signature.uploadedAlt')} className="max-h-full max-w-full object-contain p-2" />
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs text-slate-400">{t('signature.imageReady')}</span>
            <div className="flex gap-3">
              <button type="button" onClick={() => inputRef.current?.click()} className="text-xs font-medium text-slate-500 hover:text-slate-700">
                {t('signature.replace')}
              </button>
              <button type="button" onClick={clearUpload} className="text-xs font-medium text-slate-500 hover:text-slate-700">
                {t('signature.clear')}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ height }}
          >
            <svg className="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" />
            </svg>
            <span className="mt-1 text-sm font-medium text-slate-700">{t('signature.uploadPrompt')}</span>
            <span className="text-xs text-slate-400">{t('signature.uploadFormats')}</span>
          </button>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs text-slate-400">{t('signature.uploadHint')}</span>
          </div>
        </div>
      )}

      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
      <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={pick} />

      <ImageCropModal
        open={!!cropFile}
        file={cropFile}
        title={t('signature.adjustTitle')}
        cropShape="rect"
        aspect={3}
        helperText={t('signature.adjustHelper')}
        saveLabel={t('signature.useSignature')}
        outputType="image/png"
        outputName="signature.png"
        onCancel={() => setCropFile(null)}
        onCropped={onCropped}
      />
    </div>
  );
}
