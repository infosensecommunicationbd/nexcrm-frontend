import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import BrandLogo from '../../components/ui/BrandLogo';
import { Button, Card, LoadingState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import onboardingService from '../../services/onboardingService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import StepAboutYou from './StepAboutYou';
import StepGoals from './StepGoals';
import StepInviteTeam, { MAX_INVITES } from './StepInviteTeam';
import StepImportContacts from './StepImportContacts';
import { useTranslation } from 'react-i18next';
import { STEPS, WIZARD, looksLikeEmail } from './wizardShared';

// Step progress survives a reload (sessionStorage = this tab only, cleared on finish).
const STORAGE_KEY = 'nexcrm_onboarding_wizard';

const EMPTY_FORM = {
  role: '',
  team_size: '',
  industry: '',
  current_crm: '',
  goals: [],
  invites: Array.from({ length: MAX_INVITES }, () => ''),
};

function readSaved() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSaved(state) {
  try { window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

function clearSaved() {
  try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
}

function homeForRole(user) {
  const slug = user?.role?.slug || user?.role || '';
  if (slug === 'super-admin') return ROUTES.SUPER_ADMIN_DASHBOARD;
  if (slug === 'client') return ROUTES.CLIENT_DASHBOARD;
  return ROUTES.DASHBOARD;
}

const STEP_COPY = {
  1: { title: WIZARD.TITLE_ABOUT, subtitle: WIZARD.SUB_ABOUT },
  2: { title: WIZARD.TITLE_GOALS, subtitle: WIZARD.SUB_GOALS },
  3: { title: WIZARD.TITLE_INVITE, subtitle: WIZARD.SUB_INVITE },
  4: { title: WIZARD.TITLE_CONTACTS, subtitle: WIZARD.SUB_CONTACTS },
};

function StepIndicator({ step }) {
  return (
    <div className="mb-5 flex items-center justify-center gap-3">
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
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  s.n
                )}
              </span>
              <span className={`hidden text-xs font-medium sm:inline ${isCurrent ? 'text-slate-900' : isDone ? 'text-slate-500' : 'text-slate-400'}`}>
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 ? <span className={`h-px w-6 ${isDone ? 'bg-primary-300' : 'bg-slate-200'}`} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * First-run onboarding wizard (organization owner only).
 *
 * Full-page, no app chrome — same shell as TwoFactorSetup / SignUp. ProtectedRoute
 * pins a `needs_onboarding` owner here; finishing OR skipping POSTs /onboarding,
 * which stamps the user, then we refresh the auth user so the gate lets them
 * through to the dashboard (where the existing first-run tour takes over).
 *
 * The "needs onboarding?" decision is captured ONCE at mount so refreshing the
 * user after save doesn't yank the page away before our own redirect runs.
 */
export default function OnboardingWizard() {
  const { t } = useTranslation('portal');
  const { user, checkAuth } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [needsOnboarding] = useState(() => Boolean(user?.needs_onboarding));
  const home = homeForRole(user);

  const saved = useMemo(readSaved, []);
  const [step, setStep] = useState(() => {
    const n = Number(saved?.step);
    return n >= 1 && n <= STEPS.length ? n : 1;
  });
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(saved?.form || {}),
    goals: Array.isArray(saved?.form?.goals) ? saved.form.goals : [],
    invites: Array.isArray(saved?.form?.invites) && saved.form.invites.length === MAX_INVITES
      ? saved.form.invites
      : EMPTY_FORM.invites,
  }));
  const [options, setOptions] = useState({ roles: [], team_sizes: [], industries: [], goals: [] });
  // Company details the signup form already captured (Industry is required
  // there, Company Size optional). The wizard skips those questions so nothing
  // is asked twice — decided from the org, not the form, which is prefilled.
  const [known, setKnown] = useState({ industry: false, size: false });
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [inviteErrors, setInviteErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sentSummary, setSentSummary] = useState(saved?.sentSummary || '');
  const [importedCount, setImportedCount] = useState(Number(saved?.importedCount) || 0);
  const [finishing, setFinishing] = useState(false);
  const [skipping, setSkipping] = useState(false);

  // Options + org prefill (industry / size) — saved answers win over org columns.
  // A prefilled-but-hidden value is still sent on save, which is a no-op server-side.
  useEffect(() => {
    let alive = true;
    onboardingService.get()
      .then((res) => {
        if (!alive) return;
        const d = res?.data || {};
        setKnown({
          industry: Boolean(d.organization?.industry),
          size: Boolean(d.organization?.size),
        });
        setOptions({
          roles: d.options?.roles || [],
          team_sizes: d.options?.team_sizes || [],
          industries: d.options?.industries || [],
          goals: d.options?.goals || [],
        });
        setForm((current) => ({
          ...current,
          industry: current.industry || d.answers?.industry || d.organization?.industry || '',
          team_size: current.team_size || d.answers?.team_size || d.organization?.size || '',
          role: current.role || d.answers?.role || '',
          goals: current.goals.length ? current.goals : (Array.isArray(d.answers?.goals) ? d.answers.goals : []),
        }));
      })
      .catch((err) => { if (alive) setErrors({ general: getErrorMessage(err, { action: 'load', entity: 'onboarding' }) }); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  // Persist progress so a reload resumes on the same step.
  useEffect(() => {
    writeSaved({ step, form, sentSummary, importedCount });
  }, [step, form, sentSummary, importedCount]);

  const setField = useCallback((name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current));
  }, []);

  const toggleGoal = useCallback((key) => {
    setForm((current) => ({
      ...current,
      goals: current.goals.includes(key) ? current.goals.filter((g) => g !== key) : [...current.goals, key],
    }));
    setErrors((current) => (current.goals ? { ...current, goals: undefined } : current));
  }, []);

  const setInvite = useCallback((idx, value) => {
    setForm((current) => {
      const invites = [...current.invites];
      invites[idx] = value;
      return { ...current, invites };
    });
    setInviteErrors((current) => (current[idx] ? { ...current, [idx]: undefined } : current));
  }, []);

  if (!needsOnboarding) {
    return <Navigate to={home} replace />;
  }

  const answersPayload = () => ({
    role: form.role || undefined,
    team_size: form.team_size || undefined,
    industry: form.industry || undefined,
    goals: form.goals,
    current_crm: form.current_crm || undefined,
  });

  const validateStep = () => {
    const next = {};
    if (step === 1) {
      if (!form.role) next.role = t('onboarding.roleRequired');
      if (!known.size && !form.team_size) next.team_size = t('onboarding.teamSizeRequired');
    }
    if (step === 2 && form.goals.length === 0) {
      next.goals = t('onboarding.goalsRequired');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(STEPS.length, s + 1));
  };

  const goBack = () => {
    setErrors({});
    setStep((s) => Math.max(1, s - 1));
  };

  // Shared tail for finish + skip: refresh the user (needs_onboarding → false),
  // drop the resume state, and land on the dashboard.
  const complete = async (message) => {
    clearSaved();
    await checkAuth();
    if (message) toast.success(message);
    navigate(home, { replace: true });
  };

  const finish = async () => {
    setFinishing(true);
    setErrors({});
    try {
      await onboardingService.save(answersPayload());
      await complete(WIZARD.ALL_SET);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors({ general: getErrorMessage(err, { action: 'save', entity: 'onboarding' }), ...fieldErrors });
      // A server-side field error belongs to step 1 or 2 — jump back so it is visible.
      if (fieldErrors.role || fieldErrors.team_size || fieldErrors.industry) setStep(1);
      else if (fieldErrors.goals) setStep(2);
      setFinishing(false);
    }
  };

  const skip = async () => {
    setSkipping(true);
    setErrors({});
    try {
      await onboardingService.skip(answersPayload());
      await complete(WIZARD.ALL_SET);
    } catch (err) {
      setErrors({ general: getErrorMessage(err, { action: 'skip', entity: 'onboarding' }) });
      setSkipping(false);
    }
  };

  const sendInvites = async () => {
    const rows = form.invites.map((v) => String(v || '').trim());
    const nextErrors = {};
    rows.forEach((v, idx) => { if (v && !looksLikeEmail(v)) nextErrors[idx] = t('onboarding.validEmail'); });
    setInviteErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const emails = Array.from(new Set(rows.filter(Boolean).map((v) => v.toLowerCase())));
    if (!emails.length) return;

    setSending(true);
    try {
      const res = await onboardingService.invite(emails);
      const d = res?.data || {};
      const parts = [];
      if (d.sent) parts.push(t('onboarding.inviteSent', { count: d.sent }));
      if (d.skipped_existing_users) parts.push(t('onboarding.alreadyHasAccount', { count: d.skipped_existing_users }));
      if (d.skipped_already_invited) parts.push(t('onboarding.alreadyInvited', { count: d.skipped_already_invited }));
      const summary = parts.length ? parts.join(' · ') : (res?.message || t('onboarding.invitesProcessed'));
      setSentSummary(summary);
      toast.success(res?.message || summary);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      // Server keys are emails.N — map them back to the matching input row.
      const mapped = {};
      Object.entries(fieldErrors).forEach(([key, msg]) => {
        const m = /^emails\.(\d+)$/.exec(key);
        if (m) {
          const email = emails[Number(m[1])];
          const idx = rows.findIndex((r) => r.toLowerCase() === email);
          if (idx >= 0) mapped[idx] = msg;
        }
      });
      setInviteErrors(mapped);
      toast.error(getErrorMessage(err, { action: 'send', entity: 'invitations' }));
    } finally {
      setSending(false);
    }
  };

  const copy = STEP_COPY[step] || STEP_COPY[1];
  const busy = finishing || skipping || sending;
  const isLast = step === STEPS.length;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-start overflow-y-auto bg-slate-50 px-4 py-8 sm:justify-center sm:py-10">
      <div className="mb-6 text-center">
        <BrandLogo variant="full" className="mx-auto h-12 w-auto max-w-[16rem]" />
        <p className="mt-1 text-sm text-slate-500">
          {t('onboarding.welcome', { name: user?.name ? t('onboarding.welcomeName', { name: user.name.split(' ')[0] }) : '', workspace: user?.organization?.name || t('onboarding.yourWorkspace') })}
        </p>
      </div>

      <div className="w-full max-w-xl">
        <Card className="p-5">
          <StepIndicator step={step} />

          <div className="mb-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary-600">{WIZARD.STEP_OF(step, STEPS.length)}</p>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">{copy.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{copy.subtitle}</p>
          </div>

          {errors.general ? <p className="mb-3 text-sm text-red-600">{errors.general}</p> : null}

          {loading ? (
            <div className="py-8"><LoadingState /></div>
          ) : (
            <>
              {step === 1 ? (
                <StepAboutYou
                  form={form}
                  errors={errors}
                  options={options}
                  onChange={setField}
                  askTeamSize={!known.size}
                  askIndustry={!known.industry}
                />
              ) : null}
              {step === 2 ? <StepGoals goals={options.goals} selected={form.goals} error={errors.goals} onToggle={toggleGoal} /> : null}
              {step === 3 ? (
                <StepInviteTeam
                  emails={form.invites}
                  errors={inviteErrors}
                  sending={sending}
                  sentSummary={sentSummary}
                  onChange={setInvite}
                  onSend={sendInvites}
                />
              ) : null}
              {step === 4 ? (
                <StepImportContacts
                  finishing={finishing}
                  importedCount={importedCount}
                  onImported={(result) => {
                    const n = Number(result?.created) || 0;
                    setImportedCount((c) => c + n);
                  }}
                  onFinish={finish}
                />
              ) : null}
            </>
          )}

          <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={skip}
              disabled={busy}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 disabled:opacity-60"
            >
              {skipping ? WIZARD.FINISHING : WIZARD.SKIP}
            </button>
            <div className="flex items-center gap-2">
              {step > 1 ? (
                <Button variant="secondary" size="sm" onClick={goBack} disabled={busy}>
                  {WIZARD.BACK}
                </Button>
              ) : null}
              {isLast ? (
                <Button size="sm" onClick={finish} disabled={busy || loading}>
                  {finishing ? WIZARD.FINISHING : WIZARD.FINISH}
                </Button>
              ) : (
                <Button size="sm" onClick={goNext} disabled={busy || loading}>
                  {WIZARD.CONTINUE}
                </Button>
              )}
            </div>
          </div>
        </Card>

        <p className="mt-4 text-center text-xs text-slate-400">
          {t('onboarding.signedInAs', { email: user?.email })}
        </p>
      </div>
    </div>
  );
}
