import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Input, Select, Textarea } from '../../components';
import marketingService from '../../services/marketingService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { CAMPAIGN_TYPE_OPTIONS, CAMPAIGN_STATUS_OPTIONS } from '../../constants/crmOptions';

const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

function formFrom(c) {
  return {
    name: c?.name || '',
    description: c?.description || '',
    type: c?.type || 'email',
    status: c?.status || 'draft',
    start_date: c?.start_date || '',
    end_date: c?.end_date || '',
    budget: c?.budget ?? '',
    actual_cost: c?.actual_cost ?? '',
    impressions: c?.impressions ?? '',
    clicks: c?.clicks ?? '',
    conversions: c?.conversions ?? '',
    revenue: c?.revenue ?? '',
  };
}

/**
 * Shared create/edit campaign form. `campaign` null → create. Used by both the
 * Campaigns list and the campaign detail page so the form stays identical.
 */
export default function CampaignFormModal({ campaign = null, onClose, onSaved }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const isEdit = Boolean(campaign?.id);
  const [form, setForm] = useState(formFrom(campaign));
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const onChange = (e) => set(e.target.name, e.target.value);

  const typeOptions = CAMPAIGN_TYPE_OPTIONS.map((o) => ({ ...o, label: t(`enums.campaignType.${o.value}`, { defaultValue: o.label }) }));
  const statusOptions = CAMPAIGN_STATUS_OPTIONS.map((o) => ({ ...o, label: t(`enums.campaignStatus.${o.value}`, { defaultValue: o.label }) }));

  const submit = async () => {
    if (!form.name.trim()) { setErrors({ name: t('campaignForm.nameRequired') }); return; }
    setErrors({});
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        type: form.type,
        status: form.status,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        budget: num(form.budget),
        actual_cost: num(form.actual_cost) ?? 0,
        impressions: num(form.impressions) ?? 0,
        clicks: num(form.clicks) ?? 0,
        conversions: num(form.conversions) ?? 0,
        revenue: num(form.revenue) ?? 0,
      };
      const res = isEdit ? await marketingService.update(campaign.id, payload) : await marketingService.create(payload);
      onSaved(res.data, isEdit);
    } catch (err) {
      setErrors({
        general: getErrorMessage(err, { action: isEdit ? 'update' : 'create', entity: 'campaign' }),
        ...getFieldErrors(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const isEmail = form.type === 'email';

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? t('campaignForm.edit', { name: campaign.name }) : t('campaignForm.new')}
      size="lg"
      placement="right"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? t('shared.saveChanges') : t('campaignForm.create')}</Button>
        </div>
      )}
    >
      <div className="space-y-4">
        {errors.general ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{errors.general}</p> : null}
        <Input label={t('fields.name')} name="name" value={form.name} onChange={onChange} error={errors.name} placeholder={t('campaignForm.namePlaceholder')} required />
        <Textarea label={t('fields.description')} name="description" rows={2} value={form.description} onChange={onChange} error={errors.description} />
        <div className="grid grid-cols-2 gap-4">
          <Select label={t('fields.type')} name="type" options={typeOptions} value={form.type} onChange={onChange} error={errors.type} />
          <Select label={t('fields.status')} name="status" options={statusOptions} value={form.status} onChange={onChange} error={errors.status} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('fields.startDate')} name="start_date" type="date" value={form.start_date} onChange={onChange} error={errors.start_date} />
          <Input label={t('fields.endDate')} name="end_date" type="date" value={form.end_date} onChange={onChange} error={errors.end_date} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('fields.budget')} name="budget" type="number" min={0} step="0.01" value={form.budget} onChange={onChange} error={errors.budget} />
          <Input label={t('fields.actualSpend')} name="actual_cost" type="number" min={0} step="0.01" value={form.actual_cost} onChange={onChange} error={errors.actual_cost} />
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t('campaignForm.performance')}</p>
          {isEmail ? (
            <p className="mt-1 text-xs text-slate-400">{t('campaignForm.emailPerformanceNote')}</p>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Input label={t('fields.impressions')} name="impressions" type="number" min={0} value={form.impressions} onChange={onChange} error={errors.impressions} />
          <Input label={t('fields.clicks')} name="clicks" type="number" min={0} value={form.clicks} onChange={onChange} error={errors.clicks} />
          <Input label={t('fields.conversions')} name="conversions" type="number" min={0} value={form.conversions} onChange={onChange} error={errors.conversions} />
          <Input label={t('fields.revenue')} name="revenue" type="number" min={0} step="0.01" value={form.revenue} onChange={onChange} error={errors.revenue} />
        </div>
      </div>
    </Modal>
  );
}
