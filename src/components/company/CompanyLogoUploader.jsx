import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import companyService from '../../services/companyService';
import ImageCropModal from '../media/ImageCropModal';
import { getDomain, getFaviconUrl } from './companyDisplay';

/**
 * Company logo control. Works on both the create form (no companyId yet) and the
 * edit / detail forms:
 *  - Edit / detail (companyId set): a picked + cropped file uploads immediately to
 *    the logo endpoint and the new URL is reported via onChange. Remove / "use
 *    website logo" also persist immediately.
 *  - Create (no companyId): the cropped file is held locally with a live preview and
 *    reported via onFileChange, so the parent can upload it right after the company
 *    is created. Remove / hide state is reported via onHiddenChange and saved with
 *    the company.
 * When no logo has been uploaded, the company's website favicon is shown as a live
 * preview (the same source CompanyAvatar uses) — so an auto-detected logo appears
 * immediately and existing companies show their current logo while editing. That
 * favicon can be removed too: `hidden` opts the company out of it (persisted as
 * logo_hidden), and "Use website logo" brings it back.
 */
export default function CompanyLogoUploader({
  companyId,
  value,
  hidden = false,
  website = '',
  onChange,
  onHiddenChange,
  onFileChange,
  label,
}) {
  const { t } = useTranslation('records');
  const resolvedLabel = label ?? t('company.logo');
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cropFile, setCropFile] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingPreview, setPendingPreview] = useState('');
  const [faviconFailed, setFaviconFailed] = useState(false);

  const domain = getDomain(website);
  const faviconSrc = !hidden && !faviconFailed && domain ? getFaviconUrl(domain, 128) : '';
  // Preview priority: freshly-picked file → uploaded logo → website favicon.
  const previewSrc = pendingPreview || value || faviconSrc;
  const usingFavicon = !pendingPreview && !value && !!faviconSrc;
  // Anything currently visible (custom or favicon) can be removed.
  const hasVisibleLogo = !!(pendingPreview || value || faviconSrc);
  // A custom logo (uploaded or just picked) drives the Upload vs Replace label.
  const hasCustomLogo = !!(pendingFile || value);
  // When the favicon has been opted out and nothing else is set, offer it back.
  const canUseWebsiteLogo = hidden && !value && !pendingFile && !!domain;

  // Retry the favicon whenever the website (domain) changes.
  useEffect(() => { setFaviconFailed(false); }, [domain]);

  // Revoke the object URL when it changes or on unmount (no leaks).
  useEffect(() => () => { if (pendingPreview) URL.revokeObjectURL(pendingPreview); }, [pendingPreview]);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setCropFile(file);
  };

  // The crop modal returns the framed file. Upload now (edit) or stash it (create).
  const onCropped = async (file) => {
    setError('');
    if (companyId) {
      setBusy(true);
      try {
        const res = await companyService.uploadLogo(companyId, file);
        onChange?.(res?.data?.logo_url || '');
        onHiddenChange?.(false); // the endpoint clears logo_hidden when a logo is set
        setCropFile(null);
      } catch (err) {
        setError(err?.data?.message || err?.message || t('company.couldNotUpload'));
      } finally {
        setBusy(false);
      }
      return;
    }
    setPendingPreview(URL.createObjectURL(file));
    setPendingFile(file);
    onFileChange?.(file);
    onHiddenChange?.(false);
    setCropFile(null);
  };

  const remove = async () => {
    setError('');
    // Create mode with a pending pick: just drop it locally.
    if (pendingFile) {
      setPendingPreview('');
      setPendingFile(null);
      onFileChange?.(null);
      return;
    }
    // Existing company: clear any uploaded file AND hide the favicon fallback so the
    // logo actually stays gone (the endpoint sets logo_hidden). Works for an
    // auto-detected favicon too (there's simply no file to delete).
    if (companyId) {
      setBusy(true);
      try {
        await companyService.deleteLogo(companyId);
        onChange?.('');
        onHiddenChange?.(true);
      } catch (err) {
        setError(err?.data?.message || err?.message || t('company.couldNotRemove'));
      } finally {
        setBusy(false);
      }
      return;
    }
    // Create mode, favicon (or a prefilled value): hide it; saved with the company.
    onHiddenChange?.(true);
    if (value) onChange?.('');
  };

  const useWebsiteLogo = async () => {
    setError('');
    setFaviconFailed(false);
    if (companyId) {
      setBusy(true);
      try {
        await companyService.update(companyId, { logo_hidden: false });
        onHiddenChange?.(false);
      } catch (err) {
        setError(err?.data?.message || err?.message || t('company.couldNotRestore'));
      } finally {
        setBusy(false);
      }
      return;
    }
    onHiddenChange?.(false);
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-900">{resolvedLabel}</label>
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={t('company.logoAlt')}
              className="h-full w-full object-contain"
              onError={() => { if (usingFavicon) setFaviconFailed(true); }}
            />
          ) : (
            <svg className="h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
            </svg>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {busy ? t('company.uploading') : hasCustomLogo ? t('company.replaceLogo') : t('company.uploadLogo')}
            </button>
            {hasVisibleLogo ? (
              <button type="button" onClick={remove} disabled={busy} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-60">{t('company.remove')}</button>
            ) : null}
          </div>
          {usingFavicon ? (
            <p className="text-[11px] text-slate-400">{t('company.autoDetectedLogo')}</p>
          ) : canUseWebsiteLogo ? (
            <button type="button" onClick={useWebsiteLogo} disabled={busy} className="self-start text-[11px] font-medium text-primary-600 hover:underline disabled:opacity-60">{t('company.useWebsiteLogo')}</button>
          ) : (
            <p className="text-[11px] text-slate-400">{t('company.logoFormats')}</p>
          )}
        </div>
      </div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={handleFile} />
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
      <ImageCropModal
        open={!!cropFile}
        file={cropFile}
        title={t('company.adjustLogo')}
        busy={busy}
        cropShape="rect"
        aspect={1}
        helperText={t('company.cropHelper')}
        saveLabel={t('company.saveLogo')}
        onCancel={() => setCropFile(null)}
        onCropped={onCropped}
      />
    </div>
  );
}
