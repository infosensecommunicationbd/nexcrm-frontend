/**
 * i18n setup (phase 1) — six locales: en, es, fr, zh (Simplified), hi, ar.
 *
 * English is the source of truth; locale resources live in
 * src/locales/{lng}/{namespace}.json and are bundled statically so the app
 * works offline and there is no async loading flash. Namespaces:
 *   common    — shared actions, pagination, empty/error states, confirms
 *   landing   — public marketing site
 *   auth      — sign-in / sign-up / password pages
 *   nav       — app shell: sidebar navigation, top header, account menu
 *   dashboard — the Dashboard page
 *
 * The chosen language persists in localStorage (key `nexcrm-language`) and,
 * for signed-in users, is mirrored to the profile's ui_preferences via
 * PATCH /settings/ui-preferences (key `language`) — see LanguageSwitcher.
 * First visit: browser language wins, falling back to English.
 *
 * Arabic is RTL: switching sets <html lang> and <html dir> so the shell
 * mirrors. Components should prefer Tailwind logical properties
 * (ms-/me-/ps-/pe-/start-/end-/text-start) over physical ones.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enAdmin from '../locales/en/admin.json';
import enAi from '../locales/en/ai.json';
import enAuth from '../locales/en/auth.json';
import enAutomations from '../locales/en/automations.json';
import enBilling from '../locales/en/billing.json';
import enAgency from '../locales/en/agency.json';
import enCalendar from '../locales/en/calendar.json';
import enCommon from '../locales/en/common.json';
import enCrm from '../locales/en/crm.json';
import enDashboard from '../locales/en/dashboard.json';
import enEnums from '../locales/en/enums.json';
import enFinance from '../locales/en/finance.json';
import enFeedback from '../locales/en/feedback.json';
import enApiAccess from '../locales/en/apiAccess.json';
import enGuardian from '../locales/en/guardian.json';
import enHr from '../locales/en/hr.json';
import enHrTime from '../locales/en/hrTime.json';
import enLabels from '../locales/en/labels.json';
import enLanding from '../locales/en/landing.json';
import enLegal from '../locales/en/legal.json';
import enMarketing from '../locales/en/marketing.json';
import enNav from '../locales/en/nav.json';
import enPartners from '../locales/en/partners.json';
import enPortal from '../locales/en/portal.json';
import enProducts from '../locales/en/products.json';
import enPwa from '../locales/en/pwa.json';
import enProjects from '../locales/en/projects.json';
import enRecords from '../locales/en/records.json';
import enSales from '../locales/en/sales.json';
import enSettings from '../locales/en/settings.json';
import enSupport from '../locales/en/support.json';
import enViews from '../locales/en/views.json';

import esAdmin from '../locales/es/admin.json';
import esAi from '../locales/es/ai.json';
import esAuth from '../locales/es/auth.json';
import esAutomations from '../locales/es/automations.json';
import esBilling from '../locales/es/billing.json';
import esAgency from '../locales/es/agency.json';
import esCalendar from '../locales/es/calendar.json';
import esCommon from '../locales/es/common.json';
import esCrm from '../locales/es/crm.json';
import esDashboard from '../locales/es/dashboard.json';
import esEnums from '../locales/es/enums.json';
import esFinance from '../locales/es/finance.json';
import esFeedback from '../locales/es/feedback.json';
import esApiAccess from '../locales/es/apiAccess.json';
import esGuardian from '../locales/es/guardian.json';
import esHr from '../locales/es/hr.json';
import esHrTime from '../locales/es/hrTime.json';
import esLabels from '../locales/es/labels.json';
import esLanding from '../locales/es/landing.json';
import esLegal from '../locales/es/legal.json';
import esMarketing from '../locales/es/marketing.json';
import esNav from '../locales/es/nav.json';
import esPartners from '../locales/es/partners.json';
import esPortal from '../locales/es/portal.json';
import esProducts from '../locales/es/products.json';
import esPwa from '../locales/es/pwa.json';
import esProjects from '../locales/es/projects.json';
import esRecords from '../locales/es/records.json';
import esSales from '../locales/es/sales.json';
import esSettings from '../locales/es/settings.json';
import esSupport from '../locales/es/support.json';
import esViews from '../locales/es/views.json';

import frAdmin from '../locales/fr/admin.json';
import frAi from '../locales/fr/ai.json';
import frAuth from '../locales/fr/auth.json';
import frAutomations from '../locales/fr/automations.json';
import frBilling from '../locales/fr/billing.json';
import frAgency from '../locales/fr/agency.json';
import frCalendar from '../locales/fr/calendar.json';
import frCommon from '../locales/fr/common.json';
import frCrm from '../locales/fr/crm.json';
import frDashboard from '../locales/fr/dashboard.json';
import frEnums from '../locales/fr/enums.json';
import frFinance from '../locales/fr/finance.json';
import frFeedback from '../locales/fr/feedback.json';
import frApiAccess from '../locales/fr/apiAccess.json';
import frGuardian from '../locales/fr/guardian.json';
import frHr from '../locales/fr/hr.json';
import frHrTime from '../locales/fr/hrTime.json';
import frLabels from '../locales/fr/labels.json';
import frLanding from '../locales/fr/landing.json';
import frLegal from '../locales/fr/legal.json';
import frMarketing from '../locales/fr/marketing.json';
import frNav from '../locales/fr/nav.json';
import frPartners from '../locales/fr/partners.json';
import frPortal from '../locales/fr/portal.json';
import frProducts from '../locales/fr/products.json';
import frPwa from '../locales/fr/pwa.json';
import frProjects from '../locales/fr/projects.json';
import frRecords from '../locales/fr/records.json';
import frSales from '../locales/fr/sales.json';
import frSettings from '../locales/fr/settings.json';
import frSupport from '../locales/fr/support.json';
import frViews from '../locales/fr/views.json';

import zhAdmin from '../locales/zh/admin.json';
import zhAi from '../locales/zh/ai.json';
import zhAuth from '../locales/zh/auth.json';
import zhAutomations from '../locales/zh/automations.json';
import zhBilling from '../locales/zh/billing.json';
import zhAgency from '../locales/zh/agency.json';
import zhCalendar from '../locales/zh/calendar.json';
import zhCommon from '../locales/zh/common.json';
import zhCrm from '../locales/zh/crm.json';
import zhDashboard from '../locales/zh/dashboard.json';
import zhEnums from '../locales/zh/enums.json';
import zhFinance from '../locales/zh/finance.json';
import zhFeedback from '../locales/zh/feedback.json';
import zhApiAccess from '../locales/zh/apiAccess.json';
import zhGuardian from '../locales/zh/guardian.json';
import zhHr from '../locales/zh/hr.json';
import zhHrTime from '../locales/zh/hrTime.json';
import zhLabels from '../locales/zh/labels.json';
import zhLanding from '../locales/zh/landing.json';
import zhLegal from '../locales/zh/legal.json';
import zhMarketing from '../locales/zh/marketing.json';
import zhNav from '../locales/zh/nav.json';
import zhPartners from '../locales/zh/partners.json';
import zhPortal from '../locales/zh/portal.json';
import zhProducts from '../locales/zh/products.json';
import zhPwa from '../locales/zh/pwa.json';
import zhProjects from '../locales/zh/projects.json';
import zhRecords from '../locales/zh/records.json';
import zhSales from '../locales/zh/sales.json';
import zhSettings from '../locales/zh/settings.json';
import zhSupport from '../locales/zh/support.json';
import zhViews from '../locales/zh/views.json';

import hiAdmin from '../locales/hi/admin.json';
import hiAi from '../locales/hi/ai.json';
import hiAuth from '../locales/hi/auth.json';
import hiAutomations from '../locales/hi/automations.json';
import hiBilling from '../locales/hi/billing.json';
import hiAgency from '../locales/hi/agency.json';
import hiCalendar from '../locales/hi/calendar.json';
import hiCommon from '../locales/hi/common.json';
import hiCrm from '../locales/hi/crm.json';
import hiDashboard from '../locales/hi/dashboard.json';
import hiEnums from '../locales/hi/enums.json';
import hiFinance from '../locales/hi/finance.json';
import hiFeedback from '../locales/hi/feedback.json';
import hiApiAccess from '../locales/hi/apiAccess.json';
import hiGuardian from '../locales/hi/guardian.json';
import hiHr from '../locales/hi/hr.json';
import hiHrTime from '../locales/hi/hrTime.json';
import hiLabels from '../locales/hi/labels.json';
import hiLanding from '../locales/hi/landing.json';
import hiLegal from '../locales/hi/legal.json';
import hiMarketing from '../locales/hi/marketing.json';
import hiNav from '../locales/hi/nav.json';
import hiPartners from '../locales/hi/partners.json';
import hiPortal from '../locales/hi/portal.json';
import hiProducts from '../locales/hi/products.json';
import hiPwa from '../locales/hi/pwa.json';
import hiProjects from '../locales/hi/projects.json';
import hiRecords from '../locales/hi/records.json';
import hiSales from '../locales/hi/sales.json';
import hiSettings from '../locales/hi/settings.json';
import hiSupport from '../locales/hi/support.json';
import hiViews from '../locales/hi/views.json';

import arAdmin from '../locales/ar/admin.json';
import arAi from '../locales/ar/ai.json';
import arAuth from '../locales/ar/auth.json';
import arAutomations from '../locales/ar/automations.json';
import arBilling from '../locales/ar/billing.json';
import arAgency from '../locales/ar/agency.json';
import arCalendar from '../locales/ar/calendar.json';
import arCommon from '../locales/ar/common.json';
import arCrm from '../locales/ar/crm.json';
import arDashboard from '../locales/ar/dashboard.json';
import arEnums from '../locales/ar/enums.json';
import arFinance from '../locales/ar/finance.json';
import arFeedback from '../locales/ar/feedback.json';
import arApiAccess from '../locales/ar/apiAccess.json';
import arGuardian from '../locales/ar/guardian.json';
import arHr from '../locales/ar/hr.json';
import arHrTime from '../locales/ar/hrTime.json';
import arLabels from '../locales/ar/labels.json';
import arLanding from '../locales/ar/landing.json';
import arLegal from '../locales/ar/legal.json';
import arMarketing from '../locales/ar/marketing.json';
import arNav from '../locales/ar/nav.json';
import arPartners from '../locales/ar/partners.json';
import arPortal from '../locales/ar/portal.json';
import arProducts from '../locales/ar/products.json';
import arPwa from '../locales/ar/pwa.json';
import arProjects from '../locales/ar/projects.json';
import arRecords from '../locales/ar/records.json';
import arSales from '../locales/ar/sales.json';
import arSettings from '../locales/ar/settings.json';
import arSupport from '../locales/ar/support.json';
import arViews from '../locales/ar/views.json';



export const SUPPORTED_LANGUAGES = ['en', 'es', 'fr', 'zh', 'hi', 'ar'];
export const RTL_LANGUAGES = ['ar'];
export const LANGUAGE_STORAGE_KEY = 'nexcrm-language';

/** Map any BCP-47 tag (e.g. "es-MX", "zh-CN", "pt-BR") to a supported locale. */
export function normalizeLanguage(tag) {
  if (!tag) return 'en';
  const base = String(tag).toLowerCase().split('-')[0];
  if (base === 'zh') return 'zh';
  return SUPPORTED_LANGUAGES.includes(base) ? base : 'en';
}

export function isRtlLanguage(lng) {
  return RTL_LANGUAGES.includes(normalizeLanguage(lng));
}

/** Keep <html lang/dir> in sync with the active language. */
export function applyDocumentDirection(lng) {
  const normalized = normalizeLanguage(lng);
  document.documentElement.lang = normalized === 'zh' ? 'zh-CN' : normalized;
  document.documentElement.dir = isRtlLanguage(normalized) ? 'rtl' : 'ltr';
}

const resources = {
  en: { admin: enAdmin, ai: enAi, auth: enAuth, automations: enAutomations, billing: enBilling, agency: enAgency, calendar: enCalendar, common: enCommon, crm: enCrm, dashboard: enDashboard, enums: enEnums, finance: enFinance, feedback: enFeedback,
        apiAccess: enApiAccess, guardian: enGuardian, hr: enHr, hrTime: enHrTime, labels: enLabels, landing: enLanding, legal: enLegal, marketing: enMarketing, nav: enNav, partners: enPartners, portal: enPortal, products: enProducts, pwa: enPwa, projects: enProjects, records: enRecords, sales: enSales, settings: enSettings, support: enSupport, views: enViews },
  es: { admin: esAdmin, ai: esAi, auth: esAuth, automations: esAutomations, billing: esBilling, agency: esAgency, calendar: esCalendar, common: esCommon, crm: esCrm, dashboard: esDashboard, enums: esEnums, finance: esFinance, feedback: esFeedback,
        apiAccess: esApiAccess, guardian: esGuardian, hr: esHr, hrTime: esHrTime, labels: esLabels, landing: esLanding, legal: esLegal, marketing: esMarketing, nav: esNav, partners: esPartners, portal: esPortal, products: esProducts, pwa: esPwa, projects: esProjects, records: esRecords, sales: esSales, settings: esSettings, support: esSupport, views: esViews },
  fr: { admin: frAdmin, ai: frAi, auth: frAuth, automations: frAutomations, billing: frBilling, agency: frAgency, calendar: frCalendar, common: frCommon, crm: frCrm, dashboard: frDashboard, enums: frEnums, finance: frFinance, feedback: frFeedback,
        apiAccess: frApiAccess, guardian: frGuardian, hr: frHr, hrTime: frHrTime, labels: frLabels, landing: frLanding, legal: frLegal, marketing: frMarketing, nav: frNav, partners: frPartners, portal: frPortal, products: frProducts, pwa: frPwa, projects: frProjects, records: frRecords, sales: frSales, settings: frSettings, support: frSupport, views: frViews },
  zh: { admin: zhAdmin, ai: zhAi, auth: zhAuth, automations: zhAutomations, billing: zhBilling, agency: zhAgency, calendar: zhCalendar, common: zhCommon, crm: zhCrm, dashboard: zhDashboard, enums: zhEnums, finance: zhFinance, feedback: zhFeedback,
        apiAccess: zhApiAccess, guardian: zhGuardian, hr: zhHr, hrTime: zhHrTime, labels: zhLabels, landing: zhLanding, legal: zhLegal, marketing: zhMarketing, nav: zhNav, partners: zhPartners, portal: zhPortal, products: zhProducts, pwa: zhPwa, projects: zhProjects, records: zhRecords, sales: zhSales, settings: zhSettings, support: zhSupport, views: zhViews },
  hi: { admin: hiAdmin, ai: hiAi, auth: hiAuth, automations: hiAutomations, billing: hiBilling, agency: hiAgency, calendar: hiCalendar, common: hiCommon, crm: hiCrm, dashboard: hiDashboard, enums: hiEnums, finance: hiFinance, feedback: hiFeedback,
        apiAccess: hiApiAccess, guardian: hiGuardian, hr: hiHr, hrTime: hiHrTime, labels: hiLabels, landing: hiLanding, legal: hiLegal, marketing: hiMarketing, nav: hiNav, partners: hiPartners, portal: hiPortal, products: hiProducts, pwa: hiPwa, projects: hiProjects, records: hiRecords, sales: hiSales, settings: hiSettings, support: hiSupport, views: hiViews },
  ar: { admin: arAdmin, ai: arAi, auth: arAuth, automations: arAutomations, billing: arBilling, agency: arAgency, calendar: arCalendar, common: arCommon, crm: arCrm, dashboard: arDashboard, enums: arEnums, finance: arFinance, feedback: arFeedback,
        apiAccess: arApiAccess, guardian: arGuardian, hr: arHr, hrTime: arHrTime, labels: arLabels, landing: arLanding, legal: arLegal, marketing: arMarketing, nav: arNav, partners: arPartners, portal: arPortal, products: arProducts, pwa: arPwa, projects: arProjects, records: arRecords, sales: arSales, settings: arSettings, support: arSupport, views: arViews },
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    ns: ['admin', 'ai', 'auth', 'automations', 'billing', 'calendar', 'common', 'crm', 'dashboard', 'enums', 'finance', 'hr', 'hrTime', 'labels', 'landing', 'legal', 'marketing', 'nav', 'portal', 'products', 'projects', 'records', 'sales', 'settings', 'support', 'views', 'pwa', 'feedback', 'apiAccess', 'partners', 'guardian'],
    defaultNS: 'common',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
      convertDetectedLanguage: (lng) => normalizeLanguage(lng),
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

applyDocumentDirection(i18n.language);
i18n.on('languageChanged', (lng) => applyDocumentDirection(lng));

export default i18n;
