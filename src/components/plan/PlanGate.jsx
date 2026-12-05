import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Button from '../ui/Button';
import usePlanAccess from '../../hooks/usePlanAccess';
import { planModuleForPath } from '../../config/navigation/planModules';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';

/** Settings → Subscription, where an org admin picks a plan. */
export const SUBSCRIPTION_PATH = `${ROUTES.SETTINGS}?tab=subscription`;
const DISMISS_KEY = 'nexcrm_trial_banner_dismissed_on';

function LockIcon() {
  return (
    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
      <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Full-page upgrade panel for a module the organization's plan doesn't include. */
export function PlanLockedPage({ module }) {
  const { t } = useTranslation('billing');
  const { label, status, planName, isOrgAdmin } = usePlanAccess();
  const name = label(module);
  const ended = status === 'expired';

  return (
    <div className="flex flex-1 items-center justify-center py-12" data-plan-locked={module}>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <LockIcon />
        <h2 className="mt-4 text-lg font-semibold text-slate-900">
          {name} {t('gate.lockedTitle')}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {ended
            ? t('gate.trialEndedMessage', { name })
            : t('gate.notIncludedMessage', { name, plan: planName || t('gate.currentPlan') })}{' '}
          {isOrgAdmin ? t('gate.upgradeHintAdmin') : t('gate.upgradeHintMember')}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {isOrgAdmin && (
            <Link to={SUBSCRIPTION_PATH}>
              <Button>{t('gate.viewPlans')}</Button>
            </Link>
          )}
          <Link to={ROUTES.DASHBOARD}>
            <Button variant="secondary">{t('gate.backToDashboard')}</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Wraps the routed page: when the current path belongs to a module the plan
 * doesn't include, the upgrade panel renders instead of the page (deep links
 * and bookmarks included). Everything else passes straight through.
 */
export default function PlanGate({ children }) {
  const { pathname } = useLocation();
  const { allows } = usePlanAccess();
  const module = planModuleForPath(pathname);
  if (module && !allows(module)) return <PlanLockedPage module={module} />;
  return children;
}

function readDismissedOn() {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

/**
 * The strip under the top bar: a daily-dismissable countdown while the trial
 * runs (full access until it ends), and a persistent notice once it has ended
 * and the organization is on the free tier.
 */
export function TrialBanner() {
  const { t } = useTranslation('billing');
  const { gated, status, trialDaysLeft, isOrgAdmin, modules, maxUsers, label } = usePlanAccess();
  const [dismissedOn, setDismissedOn] = useState(readDismissedOn);
  const today = new Date().toISOString().slice(0, 10);

  if (!gated) return null;

  if (status === 'trial') {
    if (dismissedOn === today) return null;
    const days = trialDaysLeft ?? 0;
    const dismiss = () => {
      try {
        localStorage.setItem(DISMISS_KEY, today);
      } catch {
        /* storage blocked — the strip simply stays */
      }
      setDismissedOn(today);
    };
    return (
      <div data-trial-banner="trial" className="flex items-center justify-between gap-3 border-b border-primary-100 bg-primary-50 px-4 py-1.5 text-xs text-primary-800">
        <span>
          <span className="font-semibold">{t('gate.trialPrefix')}</span>{' '}
          {days === 0 ? t('gate.trialLastDay') : t('gate.daysLeft', { count: days })}{' '}
          {isOrgAdmin ? t('gate.trialAdminHint') : t('gate.trialMemberHint')}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {isOrgAdmin && (
            <Link to={SUBSCRIPTION_PATH} className="font-semibold underline-offset-2 hover:underline">
              {t('gate.viewPlans')}
            </Link>
          )}
          <button type="button" onClick={dismiss} className="text-primary-400 hover:text-primary-700" aria-label={t('gate.dismissForToday')}>
            ×
          </button>
        </span>
      </div>
    );
  }

  if (status === 'expired') {
    const included = modules.map(label).join(', ') || t('gate.defaultIncluded');
    const seats = maxUsers ? t('gate.seatsSuffix', { count: maxUsers }) : '';
    return (
      <div data-trial-banner="expired" className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900">
        <span>
          <span className="font-semibold">{t('gate.trialEnded')}</span>{' '}
          {t('gate.freePlanNow', { included, seats })}{' '}
          {isOrgAdmin ? t('gate.upgradeHintAdmin') : t('gate.upgradeHintMember')}
        </span>
        {isOrgAdmin && (
          <Link to={SUBSCRIPTION_PATH} className="shrink-0 font-semibold underline-offset-2 hover:underline">
            {t('gate.upgrade')}
          </Link>
        )}
      </div>
    );
  }

  return null;
}
