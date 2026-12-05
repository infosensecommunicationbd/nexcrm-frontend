import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Input, Select } from '../../components';
import marketingService from '../../services/marketingService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { AD_PLATFORM_OPTIONS, AD_STATUS_OPTIONS } from '../../constants/crmOptions';

const num = (v) => (v === '' || v == null ? null : Number(v));

function formFrom(a) {
  return {
    name: a?.name || '', platform: a?.platform || 'google', status: a?.status || 'draft', objective: a?.objective || '',
    budget: a?.budget ?? '', spend: a?.spend ?? '', impressions: a?.impressions ?? '', clicks: a?.clicks ?? '',
    conversions: a?.conversions ?? '', start_date: a?.start_date || '', end_date: a?.end_date || '',
  };
}

/** Shared create/edit ad-campaign form (list + detail page). `ad` null → create. */
export default function AdFormModal({ ad = null, onClose, onSaved }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const isEdit = Boolean(ad?.id);
  const [form, setForm] = useState(formFrom(ad));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const onChange = (e) => set(e.target.name, e.target.value);

  const platformOptions = AD_PLATFORM_OPTIONS.map((o) => ({ ...o, label: t(`enums.adPlatform.${o.value}`, { defaultValue: o.label }) }));
  const statusOptions = AD_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`enums.adStatus.${o.value}`, { defaultValue: o.label }) }));

  const submit = async () => {
    if (!form.name.trim()) { setErrors({ name: t('adForm.nameRequired') }); return; }
    setErrors({});
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(), platform: form.platform, status: form.status, objective: form.objective.trim() || null,
        budget: num(form.budget), spend: num(form.spend) ?? 0, impressions: num(form.impressions) ?? 0,
        clicks: num(form.clicks) ?? 0, conversions: num(form.conversions) ?? 0,
        start_date: form.start_date || null, end_date: form.end_date || null,
      };
      const res = isEdit ? await marketingService.updateAd(ad.id, payload) : await marketingService.createAd(payload);
      onSaved(res.data, isEdit);
    } catch (err) {
      setErrors({
        general: getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'ad campaign' }),
        ...getFieldErrors(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? t('adForm.edit', { name: ad.name }) : t('adForm.new')} size="lg" placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? t('shared.saveChanges') : tc('actions.create')}</Button>
        </div>
      )}>
      <div className="space-y-4">
        {errors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{errors.general}</p> : null}
        <Input label={t('fields.name')} name="name" value={form.name} onChange={onChange} error={errors.name} required />
        <div className="grid grid-cols-2 gap-4">
          <Select label={t('fields.platform')} name="platform" options={platformOptions} value={form.platform} onChange={onChange} error={errors.platform} />
          <Select label={t('fields.status')} name="status" options={statusOptions} value={form.status} onChange={onChange} error={errors.status} />
        </div>
        <Input label={t('fields.objective')} name="objective" value={form.objective} onChange={onChange} error={errors.objective} placeholder={t('adForm.objectivePlaceholder')} />
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('fields.budget')} name="budget" type="number" min={0} step="0.01" value={form.budget} onChange={onChange} error={errors.budget} />
          <Input label={t('fields.spend')} name="spend" type="number" min={0} step="0.01" value={form.spend} onChange={onChange} error={errors.spend} />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Input label={t('fields.impressions')} name="impressions" type="number" min={0} value={form.impressions} onChange={onChange} error={errors.impressions} />
          <Input label={t('fields.clicks')} name="clicks" type="number" min={0} value={form.clicks} onChange={onChange} error={errors.clicks} />
          <Input label={t('fields.conversions')} name="conversions" type="number" min={0} value={form.conversions} onChange={onChange} error={errors.conversions} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('fields.startDate')} name="start_date" type="date" value={form.start_date} onChange={onChange} error={errors.start_date} />
          <Input label={t('fields.endDate')} name="end_date" type="date" value={form.end_date} onChange={onChange} error={errors.end_date} />
        </div>
      </div>
    </Modal>
  );
}
