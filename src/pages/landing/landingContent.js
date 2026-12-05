/**
 * Data for the public landing page. All human-readable copy now lives in the
 * `landing` i18n namespace (src/locales/{lng}/landing.json) and is read at
 * render time via useLandingContent(); this module keeps only the non-text
 * data (icon paths, screenshot keys, ids, classNames, layout values) in code
 * and merges the two by index/key, returning the same shapes the components
 * have always consumed (LANDING, SECTION_LINKS, MODULES, …).
 *
 * Every claim in the copy describes something that ships today. Don't add
 * customer counts, logos, testimonials or ratings unless they're real.
 */
import { useTranslation } from 'react-i18next';
import { ICON_PATHS } from '../../layouts/sidebar/icons';

// Extra outline glyphs the sidebar set doesn't have.
const LOCK = 'M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z';
const KEY = 'M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z';
const UPLOAD = 'M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5';
const LINK = 'M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244';

// Code-side (non-text) data, in the same order as the locale arrays.
const MODULE_ICONS = [
  ICON_PATHS.CRM,
  ICON_PATHS.DollarSign,
  ICON_PATHS.Megaphone,
  ICON_PATHS.Package,
  ICON_PATHS.FolderKanban,
  ICON_PATHS.Ticket,
  ICON_PATHS.CreditCard,
  ICON_PATHS.Users,
  ICON_PATHS.Zap,
  ICON_PATHS.Sparkles,
  ICON_PATHS.FileText,
  LOCK,
];

// The landing sections the top menu points at, in page order. `id` is the
// section element's id on LandingPage; the shared PublicHeader renders them as
// "#id" anchors on the landing page and "/#id" routes from other public pages.
const SECTION_IDS = ['product', 'features', 'how-it-works', 'pricing', 'faq'];
const SECTION_LABEL_KEYS = ['nav.product', 'nav.features', 'nav.howItWorks', 'nav.pricing', 'nav.faq'];

// Product tour — one real screenshot per area (see landingAssets.js).
const SHOWCASE_META = [
  { key: 'contacts', image: 'contacts' },
  { key: 'pipeline', image: 'pipeline' },
  { key: 'project', image: 'project' },
  { key: 'gantt', image: 'gantt' },
  { key: 'tickets', image: 'tickets' },
  { key: 'automation', image: 'automation' },
  { key: 'finance', image: 'finance' },
  { key: 'hr', image: 'hr' },
];

const HIGHLIGHT_ICONS = [ICON_PATHS.UserCheck, KEY, ICON_PATHS.ShieldCheck, UPLOAD, LINK, ICON_PATHS.Bell];

// Each step shows the real screen behind it. `focus` zooms the 1440×900
// capture onto the form (scale + transform-origin) so the thumbnail reads at
// card size instead of showing a tiny dialog in a sea of grey.
const STEP_META = [
  { image: 'signup', focus: { scale: 2.1, origin: '50% 30%' } },
  { image: 'import', focus: { scale: 1.9, origin: '50% 50%' } },
  { image: 'invite', focus: { scale: 1.7, origin: '50% 45%' } },
];

// Alternating image + copy rows — screens the product tour doesn't cover.
const SPOTLIGHT_META = [
  { key: 'reporting', image: 'reporting' },
  { key: 'calendar', image: 'calendar' },
  { key: 'quote', image: 'quote' },
  { key: 'portal', image: 'portal' },
];

// "Works on every screen" — the same workspace at phone width.
const PHONE_IMAGES = ['phoneContact', 'phoneDashboard', 'phoneProject'];

// Screens fanned behind the closing call to action (decorative).
const CTA_SHOT_KEYS = ['finance', 'gantt', 'contacts'];

// Floating accents beside the hero screenshot — real capabilities, described, not data.
const HERO_CARD_META = [
  { icon: ICON_PATHS.Zap, className: '-bottom-6 -left-4 hidden sm:block lg:-left-8' },
  { icon: ICON_PATHS.Bell, className: '-right-3 -top-5 hidden md:block lg:-right-6' },
];

// Product facts, not marketing numbers — counts of something real: the
// modules list, the backend's CustomFieldEntities registry (20 record types),
// ImportTemplates::TARGETS (22 importers) and RoleSeeder (6 roles).
const STAT_VALUES = [null, '20', '22', '6']; // null → module count, filled in below

export function useLandingContent() {
  const { t } = useTranslation('landing');
  const objects = (key) => t(key, { returnObjects: true }) || [];

  const LANDING = {
    DOC_TITLE: t('meta.docTitle'),
    NAV_PRODUCT: t('nav.product'),
    NAV_FEATURES: t('nav.features'),
    NAV_HOW: t('nav.howItWorks'),
    NAV_PRICING: t('nav.pricing'),
    NAV_FAQ: t('nav.faq'),
    MENU: t('meta.menu'),

    HERO_EYEBROW: t('hero.eyebrow'),
    HERO_TITLE: t('hero.title'),
    HERO_SUBTITLE: t('hero.subtitle'),
    HERO_PRIMARY: t('hero.primary'),
    HERO_SECONDARY: t('hero.secondary'),
    HERO_IMAGE_ALT: t('hero.imageAlt'),
    NO_CARD: t('hero.noCard'),

    STATS_LABEL: t('stats.label'),

    SHOWCASE_EYEBROW: t('showcase.eyebrow'),
    SHOWCASE_TITLE: t('showcase.title'),
    SHOWCASE_SUBTITLE: t('showcase.subtitle'),
    SHOWCASE_TABS_LABEL: t('showcase.tabsLabel'),

    FEATURES_EYEBROW: t('features.eyebrow'),
    FEATURES_TITLE: t('features.title'),
    FEATURES_SUBTITLE: (count) => t('features.subtitle', { count }),

    HIGHLIGHTS_EYEBROW: t('highlights.eyebrow'),
    HIGHLIGHTS_TITLE: t('highlights.title'),

    MARQUEE_LABEL: t('marquee.label'),

    SPOTLIGHT_EYEBROW: t('spotlights.eyebrow'),
    SPOTLIGHT_TITLE: t('spotlights.title'),
    SPOTLIGHT_SUBTITLE: t('spotlights.subtitle'),

    MOBILE_EYEBROW: t('mobile.eyebrow'),
    MOBILE_TITLE: t('mobile.title'),
    MOBILE_SUBTITLE: t('mobile.subtitle'),

    STEPS_EYEBROW: t('steps.eyebrow'),
    STEPS_TITLE: t('steps.title'),
    BACK_TO_TOP: t('meta.backToTop'),

    PRICING_EYEBROW: t('pricing.eyebrow'),
    PRICING_TITLE: t('pricing.title'),
    PRICING_SUBTITLE: t('pricing.subtitle'),
    PRICING_NOTE: t('pricing.note'),
    MOST_POPULAR: t('pricing.mostPopular'),
    FREE: t('pricing.free'),
    TRIAL_DAYS: (days) => t('pricing.trialDays', { days }),

    FAQ_EYEBROW: t('faq.eyebrow'),
    FAQ_TITLE: t('faq.title'),

    CTA_TITLE: t('cta.title'),
    CTA_SUBTITLE: t('cta.subtitle'),

    FOOTER_TAGLINE: t('footer.tagline'),
    FOOTER_PRODUCT: t('footer.product'),
    FOOTER_COMPANY: t('footer.company'),
    FOOTER_OPERATOR: t('footer.operatorLine'),
  };

  const SECTION_LINKS = SECTION_IDS.map((id, i) => ({ id, label: t(SECTION_LABEL_KEYS[i]) }));

  const MODULES = objects('features.modules').map((module, i) => ({
    icon: MODULE_ICONS[i],
    title: module.title,
    description: module.description,
  }));

  const STATS = objects('stats.items').map((item, i) => ({
    value: STAT_VALUES[i] ?? String(MODULES.length),
    label: item.label,
  }));

  const SHOWCASE = objects('showcase.items').map((item, i) => ({
    ...SHOWCASE_META[i],
    label: item.label,
    title: item.title,
    description: item.description,
    points: item.points,
    alt: item.alt,
  }));

  const HIGHLIGHTS = objects('highlights.items').map((item, i) => ({
    icon: HIGHLIGHT_ICONS[i],
    title: item.title,
    description: item.description,
  }));

  const STEPS = objects('steps.items').map((item, i) => ({
    ...STEP_META[i],
    title: item.title,
    description: item.description,
    alt: item.alt,
  }));

  const SPOTLIGHTS = objects('spotlights.items').map((item, i) => ({
    ...SPOTLIGHT_META[i],
    label: item.label,
    title: item.title,
    description: item.description,
    points: item.points,
    alt: item.alt,
  }));

  const MOBILE_POINTS = objects('mobile.points');

  const PHONES = objects('mobile.phones').map((phone, i) => ({
    image: PHONE_IMAGES[i],
    alt: phone.alt,
  }));

  const shotAlt = (key) => SHOWCASE.find((item) => item.key === key)?.alt || '';
  const CTA_SHOTS = CTA_SHOT_KEYS.map((key) => ({ image: key, alt: shotAlt(key) }));

  const FAQS = objects('faq.items');

  const HERO_CARDS = objects('hero.cards').map((card, i) => ({
    ...HERO_CARD_META[i],
    title: card.title,
    kind: card.kind,
  }));

  return {
    LANDING,
    SECTION_LINKS,
    MODULES,
    STATS,
    SHOWCASE,
    HIGHLIGHTS,
    STEPS,
    SPOTLIGHTS,
    MOBILE_POINTS,
    PHONES,
    CTA_SHOTS,
    FAQS,
    HERO_CARDS,
  };
}
