import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Button from '../../components/ui/Button';
import signupOptionsService from '../../services/signupOptionsService';
import { checkRegistration } from '../../services/authService';
import { timezoneOptionsFor, detectTimezone } from '../../constants/timezones';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { getReferralCode } from '../../utils/referral';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';

// Under an "already registered" email / phone error: a way back into the
// existing account instead of a dead end.
function ExistingAccountHint() {
  const { t } = useTranslation('auth');
  return (
    <p className="mt-1 text-sm text-slate-500">
      {t('signUp.existingAccount.prompt')}{' '}
      <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
        {t('signIn.title')}
      </Link>{' '}
      {t('signUp.existingAccount.or')}{' '}
      <Link to={ROUTES.FORGOT_PASSWORD} className="text-primary-600 hover:text-primary-700 font-medium">
        {t('signUp.existingAccount.forgotPasswordLink')}
      </Link>
    </p>
  );
}

const isTakenError = (message) => Boolean(message) && /already/i.test(message);

// Field ids in top→bottom order per step, so we can scroll to the first invalid one.
const STEP1_FIELDS = ['organization_name', 'name', 'email', 'password', 'confirmPassword', 'phone'];
const STEP2_FIELDS = ['company_phone', 'company_industry', 'company_address'];

// Scroll to + focus the first field that failed validation, so a required field
// below the fold (e.g. the phone field) can't be silently missed. `order` lists
// the field ids in visual order.
function focusFirstError(errs, order) {
  const firstId = order.find((id) => errs[id]);
  if (!firstId) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(firstId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { el.focus({ preventScroll: true }); } catch { /* custom control may be non-focusable — scroll is enough */ }
  });
}

export default function SignUp() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const STEPS = [
    { n: 1, label: t('signUp.steps.yourAccount') },
    { n: 2, label: t('signUp.steps.companyDetails') },
  ];
  const { register } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    // Step 1 — account + owner.
    organization_name: '',
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    designation: '',
    phone: '',
    // Step 2 — company details (all optional).
    company_email: '',
    company_phone: '',
    company_website: '',
    company_address: '',
    company_industry: '',
    company_size: '',
    timezone: detectTimezone(), // sensible default = the visitor's own timezone
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [options, setOptions] = useState({ industries: [], company_sizes: [], timezones: [] });
  useAutoDismiss(apiError, setApiError, 6000);

  // Load the super-admin-configured Industry / Company Size lists. Falls back
  // silently to empty lists (Industry stays free-text). Timezone uses the shared
  // curated list, pre-selected to the visitor's own timezone (see form init).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await signupOptionsService.get();
        if (cancelled) return;
        const d = res.data || {};
        setOptions({
          industries: d.industries || [],
          company_sizes: d.company_sizes || [],
          timezones: d.timezones || [],
        });
      } catch {
        /* non-fatal — the form still works with free-text industry */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const toOptions = (values, placeholder) => [
    { value: '', label: placeholder },
    ...values.map((v) => ({ value: v, label: v })),
  ];
  const industryOptions = useMemo(() => toOptions(options.industries, t('signUp.industryPlaceholder')), [options.industries, t]);
  const sizeOptions = useMemo(() => toOptions(options.company_sizes, t('signUp.companySizePlaceholder')), [options.company_sizes, t]);
  // Shared, curated, keyword-searchable timezone list (same as Profile), keeping
  // any pre-selected value selectable even if it's outside the curated list.
  const timezoneOptions = useMemo(() => timezoneOptionsFor(form.timezone, t('signUp.timezonePlaceholder')), [form.timezone, t]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
  };

  // Account + owner fields live on step 1.
  const validateStep1 = () => {
    const newErrors = {};
    if (!form.organization_name.trim()) newErrors.organization_name = t('signUp.validation.organizationNameRequired');
    if (!form.name.trim()) newErrors.name = t('signUp.validation.nameRequired');
    if (!form.email.trim()) newErrors.email = t('signUp.validation.emailRequired');
    // Mirror the backend rule (min 8, mixed case, a number) so users get
    // inline feedback instead of an opaque server-side "Validation failed".
    const password = form.password;
    if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      newErrors.password = t('signUp.validation.passwordRule');
    }
    if (form.password !== form.confirmPassword) newErrors.confirmPassword = t('signUp.validation.passwordsMismatch');
    if (!form.phone.trim()) newErrors.phone = t('signUp.validation.phoneRequired');
    else if (!isValidPhone(form.phone)) newErrors.phone = PHONE_ERROR;
    return newErrors;
  };

  // Company details live on step 2; industry and address are required.
  const validateStep2 = () => {
    const newErrors = {};
    if (!form.company_industry.trim()) newErrors.company_industry = t('signUp.validation.industryRequired');
    if (!form.company_address.trim()) newErrors.company_address = t('signUp.validation.companyAddressRequired');
    if (!isValidPhone(form.company_phone)) newErrors.company_phone = PHONE_ERROR;
    return newErrors;
  };

  const goNext = async (e) => {
    e.preventDefault();
    if (isChecking) return;
    setApiError('');
    const validationErrors = validateStep1();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      focusFirstError(validationErrors, STEP1_FIELDS);
      return;
    }
    // Catch an email or phone number that is already on an account now, not
    // after step 2. Advisory only: if the check can't run (offline, rate
    // limited) carry on — /auth/register re-validates both fields on submit.
    setIsChecking(true);
    try {
      await checkRegistration({ email: form.email, phone: form.phone });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      const taken = {};
      if (fieldErrors.email) taken.email = fieldErrors.email;
      if (fieldErrors.phone) taken.phone = fieldErrors.phone;
      if (Object.keys(taken).length) {
        setErrors((current) => ({ ...current, ...taken }));
        focusFirstError(taken, STEP1_FIELDS);
        return;
      }
    } finally {
      setIsChecking(false);
    }
    setStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    // Guard against a stray submit while still on step 1.
    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length) {
      setErrors(step1Errors);
      setStep(1);
      focusFirstError(step1Errors, STEP1_FIELDS);
      return;
    }
    const step2Errors = validateStep2();
    if (Object.keys(step2Errors).length) {
      setErrors(step2Errors);
      focusFirstError(step2Errors, STEP2_FIELDS);
      return;
    }
    setIsSubmitting(true);
    try {
      await register({
        organization_name: form.organization_name,
        name: form.name,
        email: form.email,
        password: form.password,
        password_confirmation: form.confirmPassword,
        phone: form.phone,
        company_industry: form.company_industry,
        company_address: form.company_address,
        // Optional — only sent when filled.
        designation: form.designation || undefined,
        company_email: form.company_email || undefined,
        company_phone: form.company_phone || undefined,
        company_website: form.company_website || undefined,
        company_size: form.company_size || undefined,
        timezone: form.timezone || undefined,
        // Reseller attribution — present only when the visitor arrived via a
        // partner's ?ref= link; the backend ignores unknown codes.
        referral_code: getReferralCode() || undefined,
      });
      navigate(ROUTES.VERIFY_EMAIL, { state: { email: form.email } });
    } catch (err) {
      // Surface per-field validation errors from the API (422) inline on the
      // matching inputs, instead of only showing the generic top-level message.
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length) {
        const mapped = {};
        Object.entries(fieldErrors).forEach(([key, message]) => {
          // The backend keys the password-confirmation failure under `password`.
          const field = key === 'password_confirmation' ? 'confirmPassword' : key;
          mapped[field] = message;
        });
        setErrors(mapped);
        // Jump back to step 1 if any of its fields failed, so the error is visible.
        const step1Fields = ['organization_name', 'name', 'email', 'password', 'confirmPassword', 'phone'];
        if (step1Fields.some((f) => mapped[f])) setStep(1);
        setApiError(getErrorMessage(err, { fallback: t('signUp.validation.fixHighlighted') }));
        focusFirstError(mapped, [...STEP1_FIELDS, ...STEP2_FIELDS]);
      } else {
        setApiError(getErrorMessage(err, { action: 'create', entity: 'your organization' }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-1">
        {t('signUp.title')}
      </h2>
      <p className="text-sm text-slate-500 text-center mb-5">
        {t('signUp.subtitle')}
      </p>

      {/* Step indicator — a completed step shows a check (lighter tint), the
          current step is filled with a ring, upcoming steps are muted. */}
      <div className="mb-6 flex items-center justify-center gap-3">
        {STEPS.map((s, i) => {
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
                <span
                  className={`text-xs font-medium ${
                    isCurrent ? 'text-slate-900' : isDone ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {i < STEPS.length - 1 && <span className={`h-px w-6 ${isDone ? 'bg-primary-300' : 'bg-slate-200'}`} />}
            </div>
          );
        })}
      </div>

      {apiError && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{apiError}</div>
      )}

      {step === 1 ? (
        <form onSubmit={goNext} className="space-y-4">
          <Input
            label={t('signUp.organizationName')}
            id="organization_name"
            name="organization_name"
            placeholder={t('signUp.organizationNamePlaceholder')}
            value={form.organization_name}
            onChange={handleChange}
            error={errors.organization_name}
            required
          />
          <Input
            label={t('fields.fullName')}
            id="name"
            name="name"
            placeholder={t('signUp.fullNamePlaceholder')}
            value={form.name}
            onChange={handleChange}
            error={errors.name}
            required
          />
          <div>
            <Input
              label={t('fields.email')}
              id="email"
              name="email"
              type="email"
              placeholder={t('fields.emailPlaceholder')}
              value={form.email}
              onChange={handleChange}
              error={errors.email}
              required
            />
            {isTakenError(errors.email) && <ExistingAccountHint />}
          </div>
          <Input
            label={t('fields.password')}
            id="password"
            name="password"
            type="password"
            placeholder={t('signUp.passwordPlaceholder')}
            value={form.password}
            onChange={handleChange}
            error={errors.password}
            required
          />
          <Input
            label={t('fields.confirmPassword')}
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            placeholder={t('signUp.confirmPasswordPlaceholder')}
            value={form.confirmPassword}
            onChange={handleChange}
            error={errors.confirmPassword}
            required
          />

          <div className="border-t border-slate-100 pt-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t('signUp.aboutYou')}
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label={t('signUp.designationLabel')} id="designation" name="designation" placeholder={t('signUp.designationPlaceholder')}
                value={form.designation} onChange={handleChange} />
              <Input label={t('signUp.phoneLabel')} id="phone" name="phone" type="tel" placeholder={t('signUp.phonePlaceholder')}
                value={form.phone} onChange={handleChange} error={errors.phone} required />
            </div>
            {isTakenError(errors.phone) && <ExistingAccountHint />}
          </div>

          <Button type="submit" className="w-full" disabled={isChecking}>
            {isChecking ? t('signUp.checking') : tc('actions.next')}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-slate-500">
            {t('signUp.step2Intro')}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t('signUp.companyEmail')} id="company_email" name="company_email" type="email" placeholder={t('signUp.companyEmailPlaceholder')}
              value={form.company_email} onChange={handleChange} />
            <Input label={t('signUp.companyPhone')} id="company_phone" name="company_phone" type="tel" placeholder={t('signUp.phonePlaceholder')}
              value={form.company_phone} onChange={handleChange} error={errors.company_phone} />
            <Input label={t('signUp.companyWebsite')} id="company_website" name="company_website" placeholder={t('signUp.companyWebsitePlaceholder')}
              value={form.company_website} onChange={handleChange} />
            <Select label={t('signUp.industry')} id="company_industry" name="company_industry"
              options={industryOptions} value={form.company_industry} onChange={handleChange}
              error={errors.company_industry} required searchable creatable
              placeholder={t('signUp.industryPlaceholder')} />
            <Select label={t('signUp.companySize')} id="company_size" name="company_size"
              options={sizeOptions} value={form.company_size} onChange={handleChange}
              placeholder={t('signUp.companySizePlaceholder')} />
            <Select label={t('signUp.timezone')} id="timezone" name="timezone"
              options={timezoneOptions} value={form.timezone} onChange={handleChange}
              searchable placeholder={t('signUp.timezonePlaceholder')} className="sm:col-span-2" />
          </div>
          <Textarea
            label={t('signUp.companyAddress')}
            id="company_address"
            name="company_address"
            rows={2}
            required
            placeholder={t('signUp.companyAddressPlaceholder')}
            value={form.company_address}
            onChange={handleChange}
            error={errors.company_address}
          />

          <div className="flex items-center gap-3">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setStep(1)} disabled={isSubmitting}>
              {tc('actions.back')}
            </Button>
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {isSubmitting ? tc('actions.loading') : t('signUp.submit')}
            </Button>
          </div>
        </form>
      )}

      <div className="mt-4 text-center text-sm text-slate-500 space-y-2">
        <p>
          {t('signUp.alreadyHaveAccount')}{' '}
          <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('signIn.title')}
          </Link>
        </p>
      </div>
    </Card>
  );
}
