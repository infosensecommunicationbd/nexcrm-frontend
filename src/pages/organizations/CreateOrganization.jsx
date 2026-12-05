import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Input, Select, Textarea } from '../../components';
import { AuthShell } from '../../layouts/AuthLayout';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { timezoneOptionsFor, detectTimezone } from '../../constants/timezones';
import signupOptionsService from '../../services/signupOptionsService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { getReferralCode } from '../../utils/referral';

/**
 * "Add another company" — the same deliberate step as sign-up, in the same
 * chrome (AuthShell: logo, centred card, no sidebar/topbar) and with the same
 * company form (industry + address required). The account step is already
 * done — the signed-in account becomes the new organization's owner, keeps
 * its sign-in, and is switched into the new organization on success (where
 * the first-run onboarding wizard runs for it).
 */

const STEP_KEYS = ['org.stepAccount', 'org.stepCompany'];

// Same indicator as sign-up: step 1 (account) is done, step 2 (company) is current.
function StepIndicator() {
  const { t } = useTranslation('settings');
  const step = 2;
  return (
    <div className="mb-6 flex items-center justify-center gap-3">
      {STEP_KEYS.map((labelKey, i) => {
        const s = { n: i + 1, label: t(labelKey) };
        const isDone = step > s.n;
        const isCurrent = step === s.n;
        return (
          <div key={s.n} className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                  isDone
                    ? 'bg-primary-100 text-primary-700'
                    : isCurrent
                    ? 'bg-primary-600 text-white ring-2 ring-primary-200'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {isDone ? (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  s.n
                )}
              </span>
              <span className={`text-xs font-medium ${isCurrent ? 'text-slate-900' : isDone ? 'text-slate-500' : 'text-slate-400'}`}>
                {s.label}
              </span>
            </div>
            {i < STEP_KEYS.length - 1 && <span className={`h-px w-6 ${isDone ? 'bg-primary-300' : 'bg-slate-200'}`} />}
          </div>
        );
      })}
    </div>
  );
}

export default function CreateOrganization() {
  const { t } = useTranslation('settings');
  const navigate = useNavigate();
  const { user, createOrganization } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    website: '',
    industry: '',
    size: '',
    timezone: detectTimezone(),
    address: '',
    designation: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [options, setOptions] = useState({ industries: [], company_sizes: [] });

  // Same super-admin-configured Industry / Company Size lists as sign-up.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await signupOptionsService.get();
        if (cancelled) return;
        const d = res.data || {};
        setOptions({ industries: d.industries || [], company_sizes: d.company_sizes || [] });
      } catch {
        /* non-fatal — industry stays free-text */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const toOptions = (values, placeholder) => [
    { value: '', label: placeholder },
    ...values.map((v) => ({ value: v, label: v })),
  ];
  const industryOptions = useMemo(() => toOptions(options.industries, t('company.selectIndustry')), [options.industries]);
  const sizeOptions = useMemo(() => toOptions(options.company_sizes, t('company.selectSize')), [options.company_sizes]);
  const timezoneOptions = useMemo(() => timezoneOptionsFor(form.timezone, t('company.selectTimezone')), [form.timezone]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = t('org.nameRequired');
    if (!form.industry.trim()) next.industry = t('org.industryRequired');
    if (!form.address.trim()) next.address = t('org.addressRequired');
    return next;
  };

  // Platform policy for this account (cap + paid-plan gate) — from /auth/me.
  const limits = user?.organization_limits || null;
  const blocked = !!(limits && !limits.can_create);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    if (blocked) {
      setApiError(limits.create_blocked_reason);
      return;
    }
    const validationErrors = validate();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }
    setIsSubmitting(true);
    try {
      await createOrganization({
        name: form.name.trim(),
        industry: form.industry.trim(),
        address: form.address.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        website: form.website.trim() || null,
        size: form.size || null,
        timezone: form.timezone || null,
        designation: form.designation.trim() || null,
        // Reseller attribution for organizations created by an already
        // signed-in user who arrived via a partner's ?ref= link.
        referral_code: getReferralCode() || undefined,
      });
      // createOrganization() reloads the app inside the new organization.
    } catch (err) {
      setErrors(getFieldErrors(err));
      setApiError(getErrorMessage(err, { action: 'create', entity: 'your organization' }));
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell caption={<p className="mt-1 text-sm text-slate-500">{t('org.caption')}</p>}>
      <Card>
        <h2 className="text-xl font-semibold text-slate-900 text-center mb-1">
          {t('org.title')}
        </h2>
        <p className="text-sm text-slate-500 text-center mb-5">
          {t('org.subtitle')}
        </p>

        <StepIndicator />

        <div className="mb-4 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-600">
          {t('org.signedInAs')} <span className="font-medium text-slate-800">{user?.email}</span>
          {limits && (
            <span className="text-slate-400"> · {t('org.orgCount', { used: limits.used, max: limits.max_per_account })}</span>
          )}
        </div>

        {blocked && (
          <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
            {limits.create_blocked_reason}
          </div>
        )}

        {apiError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{apiError}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-slate-500">
            {t('org.detailsNote')}
          </p>

          <Input
            label={t('org.name')}
            id="org_name"
            name="name"
            placeholder={t('org.namePlaceholder')}
            value={form.name}
            onChange={handleChange}
            error={errors.name}
            required
            autoFocus
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('company.email')} id="org_email" name="email" type="email" placeholder="info@acme.com"
              value={form.email} onChange={handleChange} error={errors.email} />
            <Input label={t('company.phone')} id="org_phone" name="phone" type="tel" placeholder="+1 (555) 000-0000"
              value={form.phone} onChange={handleChange} error={errors.phone} />
            <Input label={t('company.website')} id="org_website" name="website" placeholder="https://acme.com"
              value={form.website} onChange={handleChange} error={errors.website} />
            <Select label={t('company.industry')} id="org_industry" name="industry"
              options={industryOptions} value={form.industry} onChange={handleChange}
              error={errors.industry} required searchable creatable
              placeholder={t('company.selectIndustry')} />
            <Select label={t('company.size')} id="org_size" name="size"
              options={sizeOptions} value={form.size} onChange={handleChange}
              error={errors.size} placeholder={t('company.selectSize')} />
            <Select label={t('company.timezone')} id="org_timezone" name="timezone"
              options={timezoneOptions} value={form.timezone} onChange={handleChange}
              error={errors.timezone} searchable placeholder={t('company.selectTimezone')} className="sm:col-span-2" />
          </div>

          <Textarea
            label={t('company.address')}
            id="org_address"
            name="address"
            rows={2}
            required
            placeholder={t('company.addressPlaceholder')}
            value={form.address}
            onChange={handleChange}
            error={errors.address}
          />

          <div className="border-t border-slate-100 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('org.aboutYou')}</p>
            <Input label={t('org.designation')} id="org_designation" name="designation"
              placeholder={t('org.designationPlaceholder')} value={form.designation} onChange={handleChange}
              error={errors.designation} />
          </div>

          <div className="flex items-center gap-3">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => navigate(-1)} disabled={isSubmitting}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" className="flex-1" disabled={isSubmitting || blocked}>
              {isSubmitting ? t('common:actions.loading') : t('org.create')}
            </Button>
          </div>
        </form>
      </Card>
    </AuthShell>
  );
}
