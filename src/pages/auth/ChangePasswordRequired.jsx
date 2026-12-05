import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BrandLogo from '../../components/ui/BrandLogo';
import { Button, Card, Input } from '../../components';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import { completeRequiredPasswordChange } from '../../services/authService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

/** Where a user lands once they're cleared to enter the app. */
function homeForRole(user) {
  const slug = user?.role?.slug || user?.role || '';
  if (slug === 'super-admin') return ROUTES.SUPER_ADMIN_DASHBOARD;
  if (slug === 'client') return ROUTES.CLIENT_DASHBOARD;
  return ROUTES.DASHBOARD;
}

/**
 * Mandatory "set a new password" gate.
 *
 * Shown full-screen (no app chrome) when the user signed in with a temporary
 * password an administrator set for them (`must_change_password`).
 * ProtectedRoute pins every other route here, and the API refuses everything
 * else with 403 `password_change_required`, so the only ways out are: choose a
 * new password, or sign out.
 *
 * The "needs a change?" decision is captured ONCE at mount so that refreshing
 * the user after a successful change (which flips the flag to false) doesn't
 * yank the user off the page before our own redirect runs.
 */
export default function ChangePasswordRequired() {
  const { t } = useTranslation('auth');
  const { user, checkAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [needsChange] = useState(() => Boolean(user?.must_change_password));
  const [form, setForm] = useState({ password: '', password_confirmation: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const home = homeForRole(user);

  // Nothing pending / manual visit → bounce home.
  if (!needsChange) {
    return <Navigate to={home} replace />;
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '', general: '' }));
  };

  const validate = () => {
    const next = {};
    if (form.password.length < 8) next.password = t('resetPassword.validation.passwordMin');
    else if (!/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password)) next.password = t('resetPassword.validation.passwordCase');
    else if (!/[0-9]/.test(form.password)) next.password = t('resetPassword.validation.passwordNumber');
    if (form.password !== form.password_confirmation) {
      next.password_confirmation = t('resetPassword.validation.passwordsMismatch');
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const validationErrors = validate();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }
    setSaving(true);
    try {
      await completeRequiredPasswordChange(form);
      await checkAuth(); // must_change_password is now false → ProtectedRoute lets them in
      navigate(home, { replace: true });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setErrors({
        ...fieldErrors,
        // A field-level message already says what is wrong; keep the banner for
        // everything else (network, throttle, server).
        general: Object.keys(fieldErrors).length ? '' : getErrorMessage(err, { action: 'update', entity: 'your password' }),
      });
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
    navigate(ROUTES.SIGN_IN, { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-start overflow-y-auto bg-slate-50 px-4 py-8 sm:justify-center sm:py-10">
      <div className="mb-8 text-center">
        <BrandLogo variant="full" className="mx-auto h-12 w-auto max-w-[16rem]" />
        <p className="mt-1 text-sm text-slate-500">{t('layout.caption')}</p>
      </div>

      <div className="w-full max-w-md">
        <Card>
          <div className="mb-5 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-50">
              <svg className="h-7 w-7 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
              </svg>
            </div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 0h10.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H6.75a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5Z" />
              </svg>
              {t('setup.requiredBadge')}
            </span>
            <h1 className="text-xl font-semibold text-slate-900">{t('changePassword.title')}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{t('changePassword.subtitle')}</p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {errors.general && (
              <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {errors.general}
              </p>
            )}
            <div className="space-y-3">
              <Input
                id="new-password"
                name="password"
                type="password"
                label={t('changePassword.newPassword')}
                placeholder={t('resetPassword.newPasswordPlaceholder')}
                autoComplete="new-password"
                autoFocus
                value={form.password}
                onChange={handleChange}
                error={errors.password}
                required
              />
              <Input
                id="new-password-confirmation"
                name="password_confirmation"
                type="password"
                label={t('changePassword.confirmPassword')}
                placeholder={t('resetPassword.confirmPasswordPlaceholder')}
                autoComplete="new-password"
                value={form.password_confirmation}
                onChange={handleChange}
                error={errors.password_confirmation}
                required
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">{t('changePassword.hint')}</p>
            <Button type="submit" className="mt-5 w-full" disabled={saving}>
              {saving ? t('changePassword.saving') : t('changePassword.submit')}
            </Button>
          </form>
        </Card>

        <div className="mt-6 text-center text-xs text-slate-500">
          <p>
            {t('setup.signedInAs')} <span className="font-medium text-slate-700">{user?.email}</span>
            <span className="px-1.5 text-slate-300">·</span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="font-semibold text-primary-600 hover:text-primary-700 disabled:opacity-60"
            >
              {signingOut ? t('setup.signingOut') : t('setup.signOut')}
            </button>
          </p>
          <p className="mt-2 text-slate-400">{t('changePassword.help')}</p>
        </div>
      </div>
    </div>
  );
}
