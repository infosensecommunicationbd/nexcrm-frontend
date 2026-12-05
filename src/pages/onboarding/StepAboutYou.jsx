import { useMemo } from 'react';
import { Input, Select } from '../../components';
import { useTranslation } from 'react-i18next';
import { WIZARD } from './wizardShared';

const toOptions = (list, placeholder) => [
  { value: '', label: placeholder },
  ...(list || []).map((v) => (typeof v === 'string' ? { value: v, label: v } : { value: v.key, label: v.label })),
];

/**
 * Step 1 — role and an optional "what do you use today" field. Team size and
 * industry are company details the signup form collects, so they only appear
 * when the organization is still missing them (askTeamSize / askIndustry).
 */
export default function StepAboutYou({ form, errors, options, onChange, askTeamSize = true, askIndustry = true }) {
  const { t } = useTranslation('portal');
  const roleOptions = useMemo(() => toOptions(options.roles, t('onboarding.selectRole')), [options.roles]);
  const sizeOptions = useMemo(() => toOptions(options.team_sizes, t('onboarding.selectTeamSize')), [options.team_sizes]);
  const industryOptions = useMemo(() => toOptions(options.industries, t('onboarding.selectIndustry')), [options.industries]);

  const set = (name) => (e) => onChange(name, e?.target?.value ?? '');

  return (
    <div className="space-y-4">
      <Select
        id="role"
        name="role"
        label={WIZARD.ROLE}
        options={roleOptions}
        value={form.role}
        onChange={set('role')}
        error={errors.role}
        required
      />
      {askTeamSize ? (
        <Select
          id="team_size"
          name="team_size"
          label={WIZARD.TEAM_SIZE}
          options={sizeOptions}
          value={form.team_size}
          onChange={set('team_size')}
          error={errors.team_size}
          required
        />
      ) : null}
      {askIndustry ? (
        <Select
          id="industry"
          name="industry"
          label={WIZARD.INDUSTRY}
          options={industryOptions}
          value={form.industry}
          onChange={set('industry')}
          error={errors.industry}
          creatable
          searchable
        />
      ) : null}
      <Input
        id="current_crm"
        name="current_crm"
        label={WIZARD.CURRENT_CRM}
        placeholder={WIZARD.CURRENT_CRM_PLACEHOLDER}
        value={form.current_crm}
        onChange={set('current_crm')}
        error={errors.current_crm}
        maxLength={120}
      />
    </div>
  );
}
