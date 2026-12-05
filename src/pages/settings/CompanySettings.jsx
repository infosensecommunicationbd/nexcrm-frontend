import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, ErrorState, Input, LoadingState, Select, Textarea } from '../../components';
import BrandLogo from '../../components/ui/BrandLogo';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import ImageCropModal from '../../components/media/ImageCropModal';
import workspaceService from '../../services/workspaceService';
import signupOptionsService from '../../services/signupOptionsService';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import { updated } from '../../constants/messages';
import { useRegisterSettingsSave } from './settingsSaveContext';
import { timezoneOptionsFor } from '../../constants/timezones';

/**
 * Company Settings — the organization's real profile (name, contact, address,
 * industry, size), fetched from and saved to /api/workspace. Replaces the old
 * hardcoded "NexCRM Inc." placeholders. Save is surfaced in the shared Settings
 * header (top-right) via useRegisterSettingsSave.
 */
const EMPTY = {
  name: '',
  email: '',
  phone: '',
  website: '',
  address: '',
  industry: '',
  size: '',
  timezone: '',
};

export default function CompanySettings() {
  const { t } = useTranslation('settings');
  const { checkAuth } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [form, setForm] = useState(EMPTY);
  const [logoUrl, setLogoUrl] = useState(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  // `loadError` drives the blocking "couldn't load this page" state; transient
  // action feedback (save / logo) goes through the global toast.
  const [loadError, setLoadError] = useState(null);
  const [options, setOptions] = useState({ industries: [], company_sizes: [], timezones: [] });
  // Picked file pending crop — opens <ImageCropModal>; the upload runs once the
  // user confirms the crop (matches the profile-photo / CompanyLogoUploader flow).
  const [cropFile, setCropFile] = useState(null);
  const fileInputRef = useRef(null);

  // Option lists for Industry / Company Size / Timezone dropdowns.
  useEffect(() => {
    let cancelled = false;
    signupOptionsService.get()
      .then((res) => {
        if (cancelled) return;
        const d = res.data || {};
        setOptions({
          industries: d.industries || [],
          company_sizes: d.company_sizes || [],
          timezones: d.timezones || [],
        });
      })
      .catch(() => { /* non-fatal — industry stays free-text */ });
    return () => { cancelled = true; };
  }, []);

  const toOptions = (values, placeholder) => [
    { value: '', label: placeholder },
    ...values.map((v) => ({ value: v, label: v })),
  ];
  const industryOptions = useMemo(() => toOptions(options.industries, t('company.selectIndustry')), [options.industries]);
  const sizeOptions = useMemo(() => toOptions(options.company_sizes, t('company.selectSize')), [options.company_sizes]);
  // Use the shared, curated, keyword-searchable timezone list (same as Profile),
  // keeping any already-saved value selectable even if it's outside the list.
  const timezoneOptions = useMemo(() => timezoneOptionsFor(form.timezone, t('company.selectTimezone')), [form.timezone]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await workspaceService.get();
      const d = res.data || {};
      setLogoUrl(d.logo_url || null);
      setForm({
        name: d.name || '',
        email: d.email || '',
        phone: d.phone || '',
        website: d.website || '',
        address: d.address || '',
        industry: d.industry || '',
        size: d.size || '',
        timezone: d.timezone || '',
      });
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'company settings' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (e.target.name === 'phone' && phoneError) setPhoneError('');
  };

  // Pick a file → open the crop modal first; the upload happens on confirm.
  // SVGs are vector + already transparent and can't be meaningfully raster-cropped,
  // so they upload as-is (the backend stores SVG without rasterizing).
  const onLogoPick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-picking the same file
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('company.logoTooLarge'));
      return;
    }
    if (file.type === 'image/svg+xml') {
      uploadCroppedLogo(file);
      return;
    }
    setCropFile(file);
  };

  // Runs the same upload as before, on the cropped blob from <ImageCropModal>.
  const uploadCroppedLogo = async (file) => {
    setLogoBusy(true);
    try {
      const res = await workspaceService.uploadLogo(file);
      setLogoUrl(res.data?.logo_url || null);
      setCropFile(null);
      toast.success(t('company.logoUpdated'));
      await checkAuth(); // refresh user.organization → sidebar + favicon update
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'company logo' }));
    } finally {
      setLogoBusy(false);
    }
  };

  const onLogoRemove = async () => {
    const ok = await confirm({
      title: t('company.removeLogoTitle'),
      message: t('company.removeLogoMessage', { name: form.name || t('company.companyLogoFallback') }),
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setLogoBusy(true);
    try {
      await workspaceService.deleteLogo();
      setLogoUrl(null);
      toast.success(t('company.logoRemoved'));
      await checkAuth();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'company logo' }));
    } finally {
      setLogoBusy(false);
    }
  };

  const handleSave = async () => {
    // Never let a save run while the page failed to load — the form is empty and
    // would otherwise overwrite real company data with blanks.
    if (loadError) {
      toast.error(t('company.reloadBeforeSave'));
      return;
    }
    if (!form.name.trim()) {
      toast.error(t('company.nameRequired'));
      return;
    }
    if (!isValidPhone(form.phone)) {
      setPhoneError(PHONE_ERROR);
      toast.error(PHONE_ERROR);
      return;
    }
    setSaving(true);
    try {
      await workspaceService.update({
        name: form.name.trim(),
        email: form.email || null,
        phone: form.phone || null,
        website: form.website || null,
        address: form.address || null,
        industry: form.industry || null,
        size: form.size || null,
        timezone: form.timezone || null,
      });
      toast.success(updated(t('company.entity')));
      await checkAuth(); // refresh user.organization → sidebar name + browser tab title
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'company settings' }));
    } finally {
      setSaving(false);
    }
  };

  // Surface Save in the shared Settings header (top-right).
  useRegisterSettingsSave(handleSave, { saving });

  if (loading) {
    return (
      <Card>
        <LoadingState message={t('company.loading')} />
      </Card>
    );
  }

  // Hard-fail the whole panel on load error so the empty form can never be saved
  // over real data; offer a retry instead.
  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={load} />
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <ConfirmDialogEl />
      {/* Company logo — shown in the sidebar and as the browser favicon. */}
      <div className="mb-4 border-b border-slate-100 pb-4">
        <label className="mb-2 block text-sm font-medium text-slate-900">{t('company.logo')}</label>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5">
            <BrandLogo
              variant="mark"
              src={logoUrl || undefined}
              alt={form.name || t('company.logo')}
              className="h-full w-full"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={logoBusy}>
                {logoBusy ? t('company.uploading') : (logoUrl ? t('company.changeLogo') : t('company.uploadLogo'))}
              </Button>
              {logoUrl && (
                <Button type="button" size="sm" variant="secondary" onClick={onLogoRemove} disabled={logoBusy}>
                  {t('common:actions.remove')}
                </Button>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {t('company.logoHint')}
            </p>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp,image/svg+xml"
          onChange={onLogoPick}
          className="hidden"
        />
        <ImageCropModal
          open={!!cropFile}
          file={cropFile}
          title={t('company.adjustLogo')}
          busy={logoBusy}
          cropShape="rect"
          aspect={1}
          outputType="image/png"
          outputName="logo.png"
          helperText={t('company.cropHelper')}
          saveLabel={t('company.saveLogo')}
          onCancel={() => setCropFile(null)}
          onCropped={uploadCroppedLogo}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Input label={t('company.name')} id="company_name" name="name" value={form.name} onChange={onChange} placeholder="Acme Inc." required />
        <Input label={t('company.email')} id="company_email" name="email" type="email" value={form.email} onChange={onChange} placeholder="info@acme.com" />
        <Input label={t('company.phone')} id="company_phone" name="phone" type="tel" value={form.phone} onChange={onChange} placeholder="+1 (555) 000-0000" error={phoneError} />
        <Input label={t('company.website')} id="company_website" name="website" value={form.website} onChange={onChange} placeholder="https://acme.com" />
        <Select label={t('company.industry')} id="company_industry" name="industry" options={industryOptions}
          value={form.industry} onChange={onChange} searchable creatable
          placeholder={t('company.selectIndustry')} />
        <Select label={t('company.size')} id="company_size" name="size" options={sizeOptions}
          value={form.size} onChange={onChange} placeholder={t('company.selectSize')} />
        <Select label={t('company.timezone')} id="company_timezone" name="timezone" options={timezoneOptions}
          value={form.timezone} onChange={onChange} searchable placeholder={t('company.selectTimezone')} />
        <div className="sm:col-span-2 xl:col-span-3">
          <Textarea
            label={t('company.address')}
            id="company_address"
            name="address"
            rows={2}
            value={form.address}
            onChange={onChange}
            placeholder={t('company.addressPlaceholder')}
          />
        </div>
      </div>
    </Card>
  );
}
