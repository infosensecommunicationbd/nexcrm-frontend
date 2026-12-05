import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ROUTES } from '../constants/routes';
import { useTranslation } from 'react-i18next';
import PublicHeader, { useSectionLinksFromElsewhere } from '../pages/landing/PublicHeader';

/**
 * Lightweight chrome for PUBLIC (logged-out) pages: Privacy, Terms, Contact,
 * and the public Help Center. The same sticky top menu as the landing page
 * (its section links point back to "/#section") + a legal footer, no app sidebar.
 */
export default function PublicLayout({ children }) {
  const { t } = useTranslation('landing');
  const sectionLinks = useSectionLinksFromElsewhere();
  const year = new Date().getFullYear();
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader sectionLinks={sectionLinks} />

      {/* Content — flex-1 so a fill-height page (public Help Center) can expand.
          Keyed by path so each public page eases in. */}
      <motion.main
        key={pathname}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 sm:px-6"
      >
        {/* Normally the routed page via <Outlet />; the catch-all 404 route
            passes its page as children instead (it lives outside the
            layout-route tree so it can keep its auth-aware behavior). */}
        {children ?? <Outlet />}
      </motion.main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <div>
            <p>{`© ${year} NexCRM`}</p>
            <p className="mt-0.5">{t('footer.operatorLine')}</p>
          </div>
          <nav className="flex items-center gap-4">
            <Link to={ROUTES.PRIVACY_POLICY} className="font-medium hover:text-primary-600">{t('footer.privacyPolicy')}</Link>
            <span className="h-3 w-px bg-slate-200" />
            <Link to={ROUTES.TERMS_OF_SERVICE} className="font-medium hover:text-primary-600">{t('footer.terms')}</Link>
            <span className="h-3 w-px bg-slate-200" />
            <Link to={ROUTES.PARTNERS} className="font-medium hover:text-primary-600">{t('footer.partners')}</Link>
            <span className="h-3 w-px bg-slate-200" />
            <Link to={ROUTES.PUBLIC_SUPPORT} className="font-medium hover:text-primary-600">{t('footer.contact')}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
