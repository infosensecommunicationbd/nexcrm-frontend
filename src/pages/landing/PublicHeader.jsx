/**
 * Sticky top bar shared by the landing page and every other public page
 * (PublicLayout: Privacy, Terms, Contact Us, Help Center), so the menu never
 * disappears when a visitor leaves the home page.
 *
 * `sectionLinks` are the landing-section links for the current page: plain
 * "#id" anchors on the landing page itself (LandingPage's click handler glides
 * to the section) and "/#id" router links from any other page (LandingPage
 * scrolls to the hash on arrival). Help Center, Contact Us, Sign In and
 * Get Started are appended here. Mobile gets the same links in a drop-down.
 */
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import BrandLogo from '../../components/ui/BrandLogo';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import { CtaLink, EASE, LandingIcon } from './landingUi';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import { useLandingContent } from './landingContent';
import { useTranslation } from 'react-i18next';

const MENU_ICON = 'M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5';
const CLOSE_ICON = 'M6 18 18 6M6 6l12 12';

const navLinkClass = 'text-sm font-medium text-slate-600 transition-colors hover:text-primary-600';
const mobileLinkClass = 'block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50';

/** The landing-section links as "/#id" routes, for pages other than the landing. */
export function useSectionLinksFromElsewhere() {
  const { SECTION_LINKS } = useLandingContent();
  return SECTION_LINKS.map((section) => ({ to: `/#${section.id}`, label: section.label }));
}

function NavItem({ link, className, onClick }) {
  return link.href ? (
    <a href={link.href} className={className} onClick={onClick}>{link.label}</a>
  ) : (
    <Link to={link.to} className={className} onClick={onClick}>{link.label}</Link>
  );
}

export default function PublicHeader({ sectionLinks = [] }) {
  const { LANDING } = useLandingContent();
  const { t } = useTranslation('nav');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  // A little shadow under the sticky header once the page has scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The mobile menu closes whenever the route changes.
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  const links = [
    ...sectionLinks,
    { to: ROUTES.PARTNERS, label: t('publicHeader.partners') },
    { to: ROUTES.PUBLIC_HELP_CENTER, label: t('publicHeader.helpCenter') },
    { to: ROUTES.PUBLIC_SUPPORT, label: t('publicHeader.contactSupport') },
  ];
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={`sticky top-0 z-30 border-b bg-white/90 backdrop-blur transition-shadow duration-300 ${scrolled ? 'border-slate-200 shadow-sm' : 'border-slate-200/80'}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to={ROUTES.HOME} aria-label={`${LABELS.APP_NAME} home`} className="flex shrink-0 items-center">
          <BrandLogo variant="full" className="h-8 w-auto max-w-[10rem]" />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <NavItem key={link.href || link.to} link={link} className={navLinkClass} />
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher />
          <Link
            to={ROUTES.SIGN_IN}
            className="hidden h-10 items-center rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary-600 sm:inline-flex"
          >
            {t('publicHeader.signIn')}
          </Link>
          <CtaLink to={ROUTES.SIGN_UP}>{t('publicHeader.getStarted')}</CtaLink>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="public-mobile-menu"
            aria-label={LANDING.MENU}
            className="ml-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
          >
            <LandingIcon d={menuOpen ? CLOSE_ICON : MENU_ICON} className="h-6 w-6" />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {menuOpen ? (
          <motion.nav
            key="mobile-menu"
            id="public-mobile-menu"
            aria-label="Mobile"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden border-t border-slate-200 bg-white md:hidden"
          >
            <div className="px-4 pb-4 pt-2">
              {links.map((link) => (
                <NavItem key={link.href || link.to} link={link} className={mobileLinkClass} onClick={closeMenu} />
              ))}
              <Link to={ROUTES.SIGN_IN} onClick={closeMenu} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-primary-600 hover:bg-slate-50">
                {t('publicHeader.signIn')}
              </Link>
            </div>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
