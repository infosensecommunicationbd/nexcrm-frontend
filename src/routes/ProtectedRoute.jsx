import { Navigate, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { ROUTES } from '../constants/routes';
import LoadingState from '../components/ui/LoadingState';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState />
      </div>
    );
  }

  if (!isAuthenticated) {
    const isSuperAdminRoute = location.pathname.startsWith('/super-admin');
    const isClientRoute = location.pathname.startsWith('/client') || location.pathname === '/client-dashboard';
    const redirectTo = isSuperAdminRoute
      ? ROUTES.ADMIN_LOGIN
      : isClientRoute
        ? ROUTES.CLIENT_LOGIN
        : ROUTES.SIGN_IN;
    return <Navigate to={redirectTo} replace />;
  }

  // Temporary password: a user an administrator reset with "require a new
  // password at next sign-in" is pinned to the /change-password gate (full
  // page, no app chrome) until they choose their own. It runs FIRST because the
  // API refuses every other call (403 password_change_required) while it is
  // pending — including the 2FA enrollment and onboarding endpoints below.
  if (user?.must_change_password) {
    return location.pathname === ROUTES.CHANGE_PASSWORD
      ? children
      : <Navigate to={ROUTES.CHANGE_PASSWORD} replace />;
  }

  // Org-mandated 2FA: a user whose organization requires 2FA but who hasn't
  // enrolled is pinned to the dedicated /setup-2fa gate (a focused full-page
  // enrollment screen, no app chrome) until they set it up. Exempting that path
  // is what stops an infinite redirect loop, since the gate is itself protected.
  if (user?.must_setup_2fa && location.pathname !== ROUTES.SETUP_2FA) {
    return <Navigate to={ROUTES.SETUP_2FA} replace />;
  }

  // First-run onboarding: a brand-new organization OWNER (needs_onboarding, set
  // server-side) is pinned to the /onboarding wizard until they finish or skip
  // it. Runs AFTER the 2FA gate so a mandatory enrollment always comes first;
  // clients never see it. Exempting the wizard path avoids a redirect loop.
  const roleSlug = user?.role?.slug || user?.role || '';
  if (user?.needs_onboarding && roleSlug !== 'client' && location.pathname !== ROUTES.ONBOARDING) {
    return <Navigate to={ROUTES.ONBOARDING} replace />;
  }

  return children;
}
