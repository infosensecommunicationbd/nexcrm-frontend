import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import BrandLogo from '../../components/ui/BrandLogo';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import planService from '../../services/planService';
import PublicHeader from './PublicHeader';
import HeroPreview from './HeroPreview';
import ProductShowcase from './ProductShowcase';
import PricingSection from './PricingSection';
import ModuleMarquee from './ModuleMarquee';
import FeatureSpotlights from './FeatureSpotlights';
import MobileShowcase from './MobileShowcase';
import StepsSection from './StepsSection';
import ClosingCta from './ClosingCta';
import { BackToTop, ScrollProgress } from './ScrollExtras';
import { Blob, CountUp, CtaLink, EASE, LandingIcon, Reveal, RevealGroup, RevealItem, SectionHeading } from './landingUi';
import { useLandingContent } from './landingContent';

const CHEVRON_DOWN = 'm19.5 8.25-7.5 7.5-7.5-7.5';
const ARROW_RIGHT = 'M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3';
// Applied to <html> while this page is mounted so hash navigation glides.
const SMOOTH_SCROLL_CLASS = 'scroll-smooth';
// Sticky header height + a little breathing room above a scrolled-to section.
const HEADER_OFFSET = 76;

const HERO_GROUP = { hidden: {}, show: { transition: { staggerChildren: 0.12, delayChildren: 0.05 } } };
const HERO_ITEM = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } };

function FooterLink({ href, to, children }) {
  const className = 'text-sm text-slate-500 transition-colors hover:text-primary-600';
  return to ? <Link to={to} className={className}>{children}</Link> : <a href={href} className={className}>{children}</a>;
}

function FaqItem({ faq, open, onToggle }) {
  return (
    <div className="px-6 py-5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 text-left text-base font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 rounded-md"
      >
        {faq.q}
        <LandingIcon d={CHEVRON_DOWN} className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="answer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="overflow-hidden"
          >
            <p className="pt-3 text-sm leading-relaxed text-slate-600">{faq.a}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/**
 * Public marketing home at "/" for logged-out visitors (signed-in users are
 * sent to their dashboard by the route). Standalone chrome — no app shell — so
 * it uses roomier marketing spacing, but only the navy primary-* palette.
 *
 * Real screenshots run the whole way down: the dashboard in the hero, the
 * product tour, the alternating spotlight rows, the phone frames, the step
 * thumbnails and the fanned screens beside the closing call to action.
 * Motion is framer-motion throughout; see landingUi.jsx for what the OS
 * "reduce motion" setting switches off (continuous and scroll-linked motion
 * only — reveals and smooth scrolling always run).
 */
export default function LandingPage() {
  const { FAQS, HIGHLIGHTS, LANDING, MODULES, SECTION_LINKS, STATS } = useLandingContent();
  const [plans, setPlans] = useState([]);
  const [openFaq, setOpenFaq] = useState(0);
  const { hash } = useLocation();
  const year = new Date().getFullYear();

  useEffect(() => {
    document.title = LANDING.DOC_TITLE;
    return () => { document.title = LABELS.APP_NAME; };
  }, [LANDING.DOC_TITLE]);

  useEffect(() => {
    document.documentElement.classList.add(SMOOTH_SCROLL_CLASS);
    return () => document.documentElement.classList.remove(SMOOTH_SCROLL_CLASS);
  }, []);

  // In-page links ("#product", "#pricing"…) glide to their section, stopping
  // just under the sticky header, and update the hash without a jump.
  useEffect(() => {
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = event.target.closest?.('a[href^="#"]');
      if (!anchor) return;
      const id = decodeURIComponent(anchor.getAttribute('href').slice(1));
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      event.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      window.history.replaceState(null, '', `#${id}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  // Arriving with a hash (e.g. "/#pricing" from another public page's menu):
  // scroll to that section once it exists — pricing only renders after the
  // plans request, so retry briefly instead of giving up on the first frame.
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : '';
    if (!id) return undefined;
    let attempts = 0;
    let timer;
    const tryScroll = () => {
      const target = document.getElementById(id);
      if (target) {
        const top = target.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        return;
      }
      if (attempts++ < 20) timer = setTimeout(tryScroll, 150);
    };
    tryScroll();
    return () => clearTimeout(timer);
  }, [hash]);

  // Real plans only. If the request fails the pricing section (and its nav
  // link) simply stays hidden — never placeholder prices.
  useEffect(() => {
    let alive = true;
    planService.getPricing()
      .then((res) => {
        if (alive) setPlans(Array.isArray(res?.data?.plans) ? res.data.plans : []);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // In-page anchors; the pricing link only exists while real plans are shown.
  const sectionLinks = SECTION_LINKS
    .filter((section) => section.id !== 'pricing' || plans.length > 0)
    .map((section) => ({ href: `#${section.id}`, label: section.label }));

  return (
    <div className="min-h-dvh bg-white text-slate-900">
      <ScrollProgress />

      {/* ── Header (shared with every other public page) ── */}
      <PublicHeader sectionLinks={sectionLinks} />

      <main>
        {/* ── Hero ── */}
        <section className="relative overflow-hidden bg-gradient-to-b from-primary-50 via-white to-white">
          <Blob className="-right-32 -top-32 h-96 w-96 bg-primary-100/70" dx={-30} dy={24} duration={18} />
          <Blob className="-left-40 top-40 h-80 w-80 bg-primary-50" dx={30} dy={-20} duration={22} />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12 lg:pb-24 lg:pt-20">
            <motion.div variants={HERO_GROUP} initial="hidden" animate="show" className="text-center lg:text-left">
              <motion.p variants={HERO_ITEM} className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white px-3 py-1 text-xs font-semibold text-primary-700 shadow-sm">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-400 opacity-75 motion-reduce:hidden" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-500" />
                </span>
                {LANDING.HERO_EYEBROW}
              </motion.p>
              <motion.h1 variants={HERO_ITEM} className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.4rem]">
                {LANDING.HERO_TITLE}
              </motion.h1>
              <motion.p variants={HERO_ITEM} className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-slate-600 lg:mx-0">
                {LANDING.HERO_SUBTITLE}
              </motion.p>
              <motion.div variants={HERO_ITEM} className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
                <CtaLink to={ROUTES.SIGN_UP} size="lg">
                  {LANDING.HERO_PRIMARY}
                  <LandingIcon d={ARROW_RIGHT} className="h-4 w-4" />
                </CtaLink>
                <CtaLink href="#product" size="lg" variant="secondary">{LANDING.HERO_SECONDARY}</CtaLink>
              </motion.div>
              <motion.p variants={HERO_ITEM} className="mt-4 text-sm text-slate-500">{LANDING.NO_CARD}</motion.p>
            </motion.div>
            <HeroPreview />
          </div>
        </section>

        {/* ── Product facts ── */}
        <section aria-label={LANDING.STATS_LABEL} className="border-y border-slate-200 bg-white">
          <RevealGroup className="mx-auto grid max-w-6xl grid-cols-2 px-4 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-slate-200">
            {STATS.map((stat) => (
              <RevealItem key={stat.label} className="px-4 py-8 text-center">
                <p className="text-3xl font-bold tracking-tight text-primary-600 sm:text-4xl">
                  <CountUp value={stat.value} />
                </p>
                <p className="mt-1 text-sm text-slate-600">{stat.label}</p>
              </RevealItem>
            ))}
          </RevealGroup>
        </section>

        {/* ── Module ticker ── */}
        <ModuleMarquee />

        {/* ── Product tour ── */}
        <ProductShowcase />

        {/* ── Modules ── */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading
              id="features-title"
              eyebrow={LANDING.FEATURES_EYEBROW}
              title={LANDING.FEATURES_TITLE}
              subtitle={LANDING.FEATURES_SUBTITLE(MODULES.length)}
            />
            <RevealGroup className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((module) => (
                <RevealItem key={module.title}>
                  {/* Hover lift lives on this inner div: the motion wrapper owns `transform`. */}
                  <div className="group h-full rounded-2xl border border-slate-200 bg-white p-6 transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-primary-200 hover:shadow-lg hover:shadow-primary-900/5 motion-reduce:transform-none">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700 transition-colors duration-300 group-hover:bg-primary-600 group-hover:text-white">
                      <LandingIcon d={module.icon} />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">{module.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{module.description}</p>
                  </div>
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </section>

        {/* ── A closer look (alternating screenshots) ── */}
        <FeatureSpotlights />

        {/* ── Highlights ── */}
        <section aria-labelledby="highlights-title" className="bg-slate-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading id="highlights-title" eyebrow={LANDING.HIGHLIGHTS_EYEBROW} title={LANDING.HIGHLIGHTS_TITLE} />
            <RevealGroup className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {HIGHLIGHTS.map((item) => (
                <RevealItem key={item.title} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white">
                    <LandingIcon d={item.icon} />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.description}</p>
                  </div>
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </section>

        {/* ── Phones ── */}
        <MobileShowcase />

        {/* ── How it works ── */}
        <StepsSection />

        {plans.length ? <PricingSection plans={plans} /> : null}

        {/* ── FAQ ── */}
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHeading id="faq-title" eyebrow={LANDING.FAQ_EYEBROW} title={LANDING.FAQ_TITLE} />
            <Reveal className="mx-auto mt-12 max-w-3xl divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {FAQS.map((faq, i) => (
                <FaqItem key={faq.q} faq={faq} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? -1 : i)} />
              ))}
            </Reveal>
          </div>
        </section>

        {/* ── Closing CTA ── */}
        <ClosingCta />
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandLogo variant="full" className="h-8 w-auto max-w-[10rem]" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-500">{LANDING.FOOTER_TAGLINE}</p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-500">{LANDING.FOOTER_OPERATOR}</p>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">{LANDING.FOOTER_PRODUCT}</h2>
            <ul className="mt-4 space-y-2.5">
              {sectionLinks.map((link) => (
                <li key={link.href}><FooterLink href={link.href}>{link.label}</FooterLink></li>
              ))}
              <li><FooterLink to={ROUTES.SIGN_UP}>{LABELS.SIGN_UP}</FooterLink></li>
              <li><FooterLink to={ROUTES.SIGN_IN}>{LABELS.SIGN_IN}</FooterLink></li>
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">{LANDING.FOOTER_COMPANY}</h2>
            <ul className="mt-4 space-y-2.5">
              <li><FooterLink to={ROUTES.PUBLIC_HELP_CENTER}>{LABELS.HELP_CENTER}</FooterLink></li>
              <li><FooterLink to={ROUTES.PARTNERS}>Partners</FooterLink></li>
              <li><FooterLink to={ROUTES.PUBLIC_SUPPORT}>{LABELS.CONTACT_SUPPORT}</FooterLink></li>
              <li><FooterLink to={ROUTES.PRIVACY_POLICY}>{LABELS.PRIVACY_POLICY}</FooterLink></li>
              <li><FooterLink to={ROUTES.TERMS_OF_SERVICE}>{LABELS.TERMS_OF_SERVICE}</FooterLink></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-400 sm:flex-row sm:px-6">
            <p>{`© ${year} ${LABELS.APP_NAME}`}</p>
            <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="hover:text-primary-600">{LABELS.SUPPORT_EMAIL}</a>
          </div>
        </div>
      </footer>

      <BackToTop />
    </div>
  );
}
