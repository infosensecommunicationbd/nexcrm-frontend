import { Link, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BrandLogo from '../components/ui/BrandLogo';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { ROUTES } from '../constants/routes';
import { LABELS } from '../constants/labels';

/**
 * Centred shell for the logged-out auth pages: logo (+ an optional caption
 * under it), the page card, and the legal links. Shared by the auth routes
 * (via AuthLayout) and the standalone client-portal login.
 */
export function AuthShell({ caption, children }) {
  const { t } = useTranslation('auth');
  return (
    <div className="relative min-h-dvh overflow-y-auto bg-slate-50 flex flex-col items-center justify-start px-4 py-8 sm:justify-center sm:py-10">
      <div className="absolute end-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="mb-6 text-center sm:mb-8">
        <Link to={ROUTES.HOME} aria-label={t('layout.homeAriaLabel', { appName: LABELS.APP_NAME })} className="inline-block">
          <BrandLogo variant="full" className="mx-auto h-12 w-auto max-w-[16rem]" />
        </Link>
        {/* Block wrapper: the caption always sits on its own line under the logo,
            whatever display the caption element itself uses. */}
        {caption ? <div>{caption}</div> : null}
      </div>
      <div className="w-full max-w-md">{children}</div>
      <nav className="mt-8 flex items-center gap-4 text-xs text-slate-400">
        <Link to={ROUTES.PRIVACY_POLICY} className="font-medium hover:text-primary-600">{t('layout.privacy')}</Link>
        <span className="h-3 w-px bg-slate-200" />
        <Link to={ROUTES.TERMS_OF_SERVICE} className="font-medium hover:text-primary-600">{t('layout.terms')}</Link>
        <span className="h-3 w-px bg-slate-200" />
        <Link to={ROUTES.PUBLIC_SUPPORT} className="font-medium hover:text-primary-600">{t('layout.contact')}</Link>
      </nav>
    </div>
  );
}

export default function AuthLayout() {
  const { t } = useTranslation('auth');
  return (
    <AuthShell caption={<p className="mt-1 text-sm text-slate-500">{t('layout.caption')}</p>}>
      <Outlet />
    </AuthShell>
  );
}
