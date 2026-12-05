import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Button, Input, Textarea, PageHeader, LoadingState, ErrorState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import marketingService from '../../services/marketingService';
import { getErrorMessage } from '../../utils/apiError';

const MAX_BYTES = 20 * 1024 * 1024;

function ColorField({ label, value, onChange }) {
  const { t } = useTranslation('marketing');
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-900">{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={value || '#000000'} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-slate-300" aria-label={t('brand.colorAria', { label })} />
        <Input className="flex-1" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="#1C2E4D" />
      </div>
    </div>
  );
}

export default function BrandIdentity() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [identity, setIdentity] = useState(null);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await marketingService.getBrand();
      setIdentity(res.data?.identity || {});
      setAssets(res.data?.assets || []);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'brand identity' })); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const set = (k, v) => setIdentity((s) => ({ ...s, [k]: v }));

  const save = async () => {
    try {
      setSaving(true);
      const res = await marketingService.updateBrand({
        primary_color: identity.primary_color || null,
        secondary_color: identity.secondary_color || null,
        accent_color: identity.accent_color || null,
        font_heading: identity.font_heading || null,
        font_body: identity.font_body || null,
        tagline: identity.tagline || null,
        voice: identity.voice || null,
      });
      setIdentity(res.data?.identity || identity);
      setAssets(res.data?.assets || assets);
      toast.success(t('toasts.brandSaved'));
    } catch (err) { toast.error(getErrorMessage(err, { action: 'save', entity: 'brand identity' })); }
    finally { setSaving(false); }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) { toast.error(t('toasts.fileTooLarge')); return; }
    try { setUploading(true); const res = await marketingService.uploadBrandAsset(file); setAssets(res.data?.assets || assets); toast.success(t('toasts.assetUploaded')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'save', entity: 'the asset' })); }
    finally { setUploading(false); }
  };

  const download = async (asset) => {
    try { await marketingService.downloadBrandAsset(asset.id, asset.original_name || asset.name); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'load', entity: 'the asset' })); }
  };

  const removeAsset = async (asset) => {
    const ok = await confirm({ title: t('confirms.deleteAsset.title'), message: t('confirms.deleteAsset.message', { name: asset.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { const res = await marketingService.removeBrandAsset(asset.id); setAssets(res.data?.assets || []); toast.success(t('toasts.assetDeleted')); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the asset' })); }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <PageHeader title={t('brand.title')} actions={<Button onClick={save} disabled={saving}>{saving ? tc('actions.saving') : t('shared.saveChanges')}</Button>} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('brand.colorsTypography')}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <ColorField label={t('brand.primary')} value={identity.primary_color} onChange={(v) => set('primary_color', v)} />
            <ColorField label={t('brand.secondary')} value={identity.secondary_color} onChange={(v) => set('secondary_color', v)} />
            <ColorField label={t('brand.accent')} value={identity.accent_color} onChange={(v) => set('accent_color', v)} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('brand.headingFont')} value={identity.font_heading || ''} onChange={(e) => set('font_heading', e.target.value)} placeholder={t('brand.headingFontPlaceholder')} />
            <Input label={t('brand.bodyFont')} value={identity.font_body || ''} onChange={(e) => set('font_body', e.target.value)} placeholder={t('brand.bodyFontPlaceholder')} />
          </div>
          <Input className="mt-4" label={t('brand.tagline')} value={identity.tagline || ''} onChange={(e) => set('tagline', e.target.value)} />
          <Textarea className="mt-4" label={t('brand.toneOfVoice')} rows={4} value={identity.voice || ''} onChange={(e) => set('voice', e.target.value)} />
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t('brand.brandAssets')}</h3>
            <input ref={fileRef} type="file" className="hidden" onChange={handleFile} accept=".png,.jpg,.jpeg,.gif,.svg,.pdf,.ai,.eps,.zip" />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? t('brand.uploading') : t('brand.uploadAsset')}</Button>
          </div>
          {assets.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t('brand.noAssets')}</p>
          ) : (
            <div className="space-y-2">
              {assets.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0">
                  <div className="min-w-0"><p className="truncate text-sm text-slate-800">{a.name}</p><p className="text-xs text-slate-400">{a.mime_type}</p></div>
                  <div className="flex flex-shrink-0 items-center gap-3 text-xs">
                    <button onClick={() => download(a)} className="font-medium text-primary-600 hover:underline">{tc('actions.download')}</button>
                    <button onClick={() => removeAsset(a)} className="font-medium text-red-600 hover:underline">{tc('actions.delete')}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialogEl />
    </div>
  );
}
