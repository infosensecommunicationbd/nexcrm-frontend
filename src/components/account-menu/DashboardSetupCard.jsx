import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import workspaceService from '../../services/workspaceService';
import { getUiPreferences, updateUiPreference } from '../../services/uiPreferencesService';
import { Button } from '../index';
import { SetupChecklistModal, StepIcon, orderGettingStarted } from './AccountSetupProgress';

// Persistence: prefer server-side ui-preferences; fall back to localStorage if
// the prefs call ever fails so a dismissal is never lost.
const PREF_KEY = 'dashboard_setup_card_dismissed';
const LS_KEY = 'nexcrm_setup_card_dismissed';

function lsDismissed() {
  try { return window.localStorage.getItem(LS_KEY) === '1'; } catch { return false; }
}

function CloseIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function RocketIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.59 14.37a6 6 0 0 1-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 0 0 6.16-12.12A14.98 14.98 0 0 0 9.63 8.41m5.96 5.96-5.96-5.96m-2.58 5.84a6 6 0 0 0-7.38 5.84h4.8m2.58-5.84a14.98 14.98 0 0 0-5.84 7.38m5.84-7.38L9.63 8.41" />
    </svg>
  );
}

/**
 * Dashboard "Complete your setup" card.
 *
 * Prominent, dismissible onboarding nudge shown ONLY to internal (non-client)
 * users while their setup is incomplete (`progress < 100`). Reuses the existing
 * setup-progress endpoint + <SetupChecklistModal> so each step navigates the same
 * way the account-menu widget does. Dismissal persists via ui-preferences
 * (localStorage fallback) so it never reappears once closed.
 */
export default function DashboardSetupCard() {
  const { t } = useTranslation('nav');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(true); // hide until we know it's safe to show
  const [checklistData, setChecklistData] = useState(null);

  // Resolve the persisted "dismissed" flag (server prefs first, then localStorage).
  useEffect(() => {
    let alive = true;
    getUiPreferences()
      .then((prefs) => {
        if (!alive) return;
        setDismissed(!!prefs?.[PREF_KEY] || lsDismissed());
      })
      .catch(() => { if (alive) setDismissed(lsDismissed()); });
    return () => { alive = false; };
  }, []);

  // Fetch setup progress.
  useEffect(() => {
    let alive = true;
    workspaceService.setupProgress()
      .then((res) => { if (alive && res?.data) setData(res.data); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);

  // The plan is tailored by the onboarding answers (data.focus = the goals picked
  // plus the one the role implies): only the RECOMMENDED Getting Started steps
  // count, together with the user's own account steps — so the progress bar,
  // the step count and the next steps all change with what was chosen, and an
  // org with no marketing ambitions is never nagged about a campaign.
  const focus = data?.focus || [];
  const recommended = (data?.getting_started || []).filter((s) => s.recommended);
  const total = recommended.length + (data?.total || 0);
  const done = recommended.filter((s) => s.done).length + (data?.completed || 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const remaining = Math.max(0, total - done);
  const nextSteps = orderGettingStarted(recommended).filter((s) => !s.done).slice(0, 3);
  const complete = loaded && remaining === 0;
  // The card is on screen only when loaded, not dismissed, and setup is incomplete.
  const visible = loaded && !!data && !dismissed && !complete;

  const dismiss = () => {
    setDismissed(true);
    // Best-effort persistence; the localStorage write is a guaranteed fallback.
    try { window.localStorage.setItem(LS_KEY, '1'); } catch { /* ignore */ }
    updateUiPreference(PREF_KEY, true).catch(() => {});
  };

  if (!visible) return null;

  return (
    <>
      <div
        data-tour="setup-card"
        className="relative overflow-hidden rounded-xl border border-primary-200 bg-gradient-to-br from-primary-50 to-white p-4"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('account.dashboardCard.dismiss')}
          className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/70 hover:text-slate-600"
        >
          <CloseIcon />
        </button>

        <div className="flex flex-col gap-3 pr-8 sm:flex-row sm:items-center sm:gap-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-600">
            <RocketIcon />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">{focus.length ? t('account.dashboardCard.planTitle') : t('account.setup.title')}</p>
            {focus.length ? (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{t('account.dashboardCard.tailoredTo')}</span>
                {focus.map((f) => (
                  <span key={f.key} className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-700">
                    {f.label}
                  </span>
                ))}
                <span>· {t('account.dashboardCard.stepsLeft', { count: remaining })}</span>
              </div>
            ) : (
              <p className="mt-0.5 text-xs text-slate-500">
                {t('account.dashboardCard.stepsLeftFull', { count: remaining })}
              </p>
            )}

            <div className="mt-2 flex items-center gap-2">
              <div
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 flex-1 overflow-hidden rounded-full bg-primary-100"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600 transition-all duration-700 ease-out"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-primary-600">{pct}%</span>
            </div>
          </div>

          <div className="shrink-0">
            <Button size="sm" onClick={() => setChecklistData(data)}>
              {t('account.dashboardCard.continueSetup')}
            </Button>
          </div>
        </div>

        {/* The next recommended steps, one click away. */}
        {nextSteps.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {nextSteps.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => navigate(step.href)}
                className="group flex items-center gap-2.5 rounded-lg border border-primary-100 bg-white px-3 py-2 text-left transition-colors hover:border-primary-300 hover:bg-primary-50/50"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <StepIcon id={step.id} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-900">{step.label}</span>
                  <span className="block truncate text-[11px] text-slate-500">{step.description}</span>
                </span>
                <svg className="h-4 w-4 shrink-0 text-primary-400 transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Reuse the account-menu checklist modal so each step navigates identically. */}
      <SetupChecklistModal
        data={checklistData}
        onClose={() => setChecklistData(null)}
        onNavigate={(href) => { setChecklistData(null); navigate(href); }}
      />
    </>
  );
}
