import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import BrandLogo from '../../components/ui/BrandLogo';
import { Card } from '../../components';
import TwoFactorEnrollmentFlow from '../../components/twofactor/TwoFactorEnrollmentFlow';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';

/** Where a user lands once they're cleared to enter the app. */
function homeForRole(user) {
  const slug = user?.role?.slug || user?.role || '';
  if (slug === 'super-admin') return ROUTES.SUPER_ADMIN_DASHBOARD;
  if (slug === 'client') return ROUTES.CLIENT_DASHBOARD;
  return ROUTES.DASHBOARD;
}

/**
 * Mandatory two-factor enrollment gate.
 *
 * Shown full-screen (no app chrome) when the user's organization requires 2FA
 * and the user hasn't enrolled yet (`must_setup_2fa`). ProtectedRoute pins every
 * other route here until enrollment completes. The only ways out are: finish
 * setup, or sign out.
 *
 * The "needs setup?" decision is captured ONCE at mount so that refreshing the
 * user after a successful enrollment (which flips `must_setup_2fa` to false)
 * doesn't yank the user off the page before our own redirect runs.
 */
export default function TwoFactorSetup() {
  const { t } = useTranslation('auth');
  const { user, checkAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [needsSetup] = useState(() => Boolean(user?.must_setup_2fa));
  const [signingOut, setSigningOut] = useState(false);

  const home = homeForRole(user);

  // Already enrolled / org doesn't require it / manual visit → bounce home.
  if (!needsSetup) {
    return <Navigate to={home} replace />;
  }

  const handleComplete = async () => {
    await checkAuth(); // must_setup_2fa is now false → ProtectedRoute lets them in
    navigate(home, { replace: true });
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await logout();
    navigate(ROUTES.SIGN_IN, { replace: true });
  };

  const orgName = user?.organization?.name || t('setup.yourOrganization');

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
              <svg className="h-7 w-7 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
              </svg>
            </div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 0h10.5a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H6.75a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5Z" />
              </svg>
              {t('setup.requiredBadge')}
            </span>
            <h1 className="text-xl font-semibold text-slate-900">{t('setup.title')}</h1>
            <p className="mt-1.5 text-sm text-slate-500">
              {t('setup.subtitle', { orgName })}
            </p>
          </div>

          <TwoFactorEnrollmentFlow onComplete={handleComplete} />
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
          <p className="mt-2 text-slate-400">
            {t('setup.cantSetup')}
          </p>
        </div>
      </div>
    </div>
  );
}
