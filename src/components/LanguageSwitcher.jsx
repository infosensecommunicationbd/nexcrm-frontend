/**
 * Language switcher — used in the public header, the app top bar and the
 * auth layout. Changing the language:
 *   1. switches i18next (which also flips <html dir> for Arabic),
 *   2. persists to localStorage via the i18next detector cache,
 *   3. for signed-in users, mirrors the choice to the profile's
 *      ui_preferences (`language` key) so it follows them across devices.
 * On mount, a signed-in user with no local choice gets their saved profile
 * language applied.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getToken } from '../utils/token';
import { getUiPreferences, updateUiPreference } from '../services/uiPreferencesService';
import { LANGUAGE_STORAGE_KEY, normalizeLanguage } from '../i18n';

const OPTIONS = [
  { code: 'en', labelKey: 'language.english' },
  { code: 'es', labelKey: 'language.spanish' },
  { code: 'fr', labelKey: 'language.french' },
  { code: 'zh', labelKey: 'language.chinese' },
  { code: 'hi', labelKey: 'language.hindi' },
  { code: 'ar', labelKey: 'language.arabic' },
];

const GlobeIcon = (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582M15.686 3.496A8.959 8.959 0 0 1 21.75 9c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418" />
  </svg>
);

export default function LanguageSwitcher({ className = '', align = 'end' }) {
  const { t, i18n } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = normalizeLanguage(i18n.language);

  // Signed-in user with no explicit local choice: honour the profile pref.
  useEffect(() => {
    let cancelled = false;
    try {
      if (localStorage.getItem(LANGUAGE_STORAGE_KEY)) return undefined;
    } catch { /* storage unavailable */ }
    if (!getToken()) return undefined;
    getUiPreferences().then((prefs) => {
      const saved = prefs && normalizeLanguage(prefs.language);
      if (!cancelled && saved && prefs.language && saved !== normalizeLanguage(i18n.language)) {
        i18n.changeLanguage(saved);
      }
    });
    return () => { cancelled = true; };
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  const choose = (code) => {
    setOpen(false);
    if (code === current) return;
    i18n.changeLanguage(code);
    if (getToken()) updateUiPreference('language', code);
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('language.label')}
        title={t('language.label')}
        className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        {GlobeIcon}
        <span className="hidden md:inline">{t(OPTIONS.find((o) => o.code === current)?.labelKey || 'language.english')}</span>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={t('language.label')}
          className={`absolute z-50 mt-2 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900 ${align === 'end' ? 'end-0' : 'start-0'}`}
        >
          {OPTIONS.map((option) => (
            <button
              key={option.code}
              type="button"
              role="option"
              aria-selected={option.code === current}
              onClick={() => choose(option.code)}
              className={`flex w-full items-center justify-between px-3 py-2 text-start text-sm transition hover:bg-slate-100 dark:hover:bg-slate-800 ${option.code === current ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              <span>{t(option.labelKey)}</span>
              {option.code === current && (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
