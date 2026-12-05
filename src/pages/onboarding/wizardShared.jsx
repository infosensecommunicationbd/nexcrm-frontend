/**
 * Shared bits for the onboarding wizard steps: copy, the goal catalogue with
 * icons, and a couple of tiny presentational helpers. Kept local to the
 * onboarding folder — the wizard is a one-time full-page flow with no app chrome.
 */

import i18n from '../../i18n';

// Wizard copy lives in the `portal` locale namespace (onboarding.*). Getters
// (not plain values) so every read resolves in the *current* language.
const w = (key, opts) => i18n.t(`portal:onboarding.${key}`, opts);
export const WIZARD = {
  get TITLE_ABOUT() { return w('titleAbout'); },
  get SUB_ABOUT() { return w('subAbout'); },
  get TITLE_GOALS() { return w('titleGoals'); },
  get SUB_GOALS() { return w('subGoals'); },
  get TITLE_INVITE() { return w('titleInvite'); },
  get SUB_INVITE() { return w('subInvite'); },
  get TITLE_CONTACTS() { return w('titleContacts'); },
  get SUB_CONTACTS() { return w('subContacts'); },
  get ROLE() { return w('role'); },
  get TEAM_SIZE() { return w('teamSize'); },
  get INDUSTRY() { return w('industry'); },
  get CURRENT_CRM() { return w('currentCrm'); },
  get CURRENT_CRM_PLACEHOLDER() { return w('currentCrmPlaceholder'); },
  get BACK() { return i18n.t('common:actions.back'); },
  get CONTINUE() { return i18n.t('common:actions.continue'); },
  get SKIP() { return w('skip'); },
  get SEND_INVITES() { return w('sendInvites'); },
  get SENDING() { return w('sending'); },
  get FINISH() { return w('finish'); },
  get FINISHING() { return w('finishing'); },
  get IMPORT_TITLE() { return w('importTitle'); },
  get IMPORT_DESC() { return w('importDesc'); },
  get IMPORT_ACTION() { return w('importAction'); },
  get MANUAL_TITLE() { return w('manualTitle'); },
  get MANUAL_DESC() { return w('manualDesc'); },
  get MANUAL_ACTION() { return w('manualAction'); },
  get ALL_SET() { return w('allSet'); },
  STEP_OF: (n, total) => w('stepOf', { step: n, total }),
};

export const STEPS = [
  { n: 1, get label() { return w('stepAbout'); } },
  { n: 2, get label() { return w('stepGoals'); } },
  { n: 3, get label() { return w('stepInvite'); } },
  { n: 4, get label() { return w('stepContacts'); } },
];

/* ── Inline icons (the app has no icon dependency) ── */
export function Glyph({ d, className = 'h-5 w-5', strokeWidth = 1.7 }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={strokeWidth} stroke="currentColor" aria-hidden="true">
      {Array.isArray(d) ? d.map((p) => <path key={p} strokeLinecap="round" strokeLinejoin="round" d={p} />)
        : <path strokeLinecap="round" strokeLinejoin="round" d={d} />}
    </svg>
  );
}

const ICONS = {
  sales: 'M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941',
  projects: 'M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 0 1 0 3.75H5.625a1.875 1.875 0 0 1 0-3.75Z',
  support: 'M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z',
  marketing: 'M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 1 1 0-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 0 1-1.44-4.282m3.102.069a18.03 18.03 0 0 1-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 0 1 8.835 2.535M10.34 6.66a23.847 23.847 0 0 0 8.835-2.535m0 0A23.74 23.74 0 0 0 18.795 3m.38 1.125a23.91 23.91 0 0 1 1.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 0 0 1.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 0 1 0 3.46',
  hr: 'M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z',
};

// Descriptions per goal key (labels come from the API so they can't drift).
const GOAL_DESC_KEYS = {
  sales: 'goalSales',
  projects: 'goalProjects',
  support: 'goalSupport',
  marketing: 'goalMarketing',
  hr: 'goalHr',
};

export function goalIcon(key) {
  return ICONS[key] || ICONS.sales;
}

export function goalDescription(key) {
  return GOAL_DESC_KEYS[key] ? w(GOAL_DESC_KEYS[key]) : '';
}

/** Loose client-side email check — the server re-validates. */
export function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}
