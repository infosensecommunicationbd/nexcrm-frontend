import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useSearchParams } from 'react-router-dom';
import planService from '../../services/planService';
import LoadingState from '../../components/ui/LoadingState';
import { Badge, Button, Card, ErrorState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { PLAN_INTERVAL_LABELS } from '../../constants/plans';
import useAuth from '../../hooks/useAuth';

const STATUS_COLORS = { active: 'green', trial: 'blue', trial_expired: 'red', free: 'gray', no_org: 'gray' };

function CheckIcon() {
  return (
    <svg className="h-4 w-4 text-primary-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

/** "CRM, Sales Hub, …" (or "every module") for a plan's entitlements. */
function moduleNames(keys, catalog) {
  const byKey = Object.fromEntries(catalog.map((m) => [m.key, m.label]));
  if (catalog.length && keys.length === catalog.length) return i18n.t('settings:subscription.everyModule');
  return keys.length ? keys.map((k) => byKey[k] || k).join(', ') : i18n.t('settings:subscription.none');
}

function PlanCard({ plan, isCurrent, billingEnabled, canPurchase = true, onSelect, checkingOut, catalog = [] }) {
  const { t } = useTranslation('settings');
  const isFree = plan.price === 0 || plan.price === null;
  const price = isFree ? t('subscription.free') : `$${Number(plan.price).toFixed(0)}`;
  const cycle = PLAN_INTERVAL_LABELS[plan.billing_interval] ?? plan.billing_interval;

  // A purchasable plan: not the current one, not free, online billing is on,
  // and the caller may actually start checkout (org owners/admins only — the
  // backend 403s members, so don't show them an active buy button).
  const canBuy = billingEnabled && canPurchase && !isCurrent && !isFree;

  return (
    <Card className={`relative flex flex-col p-5 shadow-sm transition-all ${
      isCurrent
        ? 'border-primary-400 ring-2 ring-primary-100'
        : plan.is_featured
        ? 'border-primary-200 ring-1 ring-primary-100'
        : 'border-slate-200'
    }`}>
      {plan.is_featured && !isCurrent && (
        <span className="absolute -top-3 start-5 rounded-full bg-primary-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          {t('subscription.mostPopular')}
        </span>
      )}
      {isCurrent && (
        <span className="absolute -top-3 start-5 rounded-full bg-primary-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          {t('subscription.currentPlanBadge')}
        </span>
      )}

      <h3 className="text-base font-semibold text-slate-900">{plan.name}</h3>
      {plan.trial_days > 0 && (
        <p className="text-xs text-primary-600 font-medium mt-0.5">{t('subscription.freeTrialDays', { count: plan.trial_days })}</p>
      )}
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold text-slate-900">{price}</span>
        {!isFree && <span className="text-xs text-slate-500">{cycle}</span>}
      </div>
      {plan.description && (
        <p className="mt-2 text-xs text-slate-500 leading-relaxed">{plan.description}</p>
      )}
      {plan.features?.length > 0 && (
        <ul className="mt-4 space-y-2">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-xs text-slate-700">
              <CheckIcon />
              {f}
            </li>
          ))}
        </ul>
      )}
      {Array.isArray(plan.entitlements?.modules) && (
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          <span className="font-medium text-slate-600">{t('subscription.modules')}</span> {moduleNames(plan.entitlements.modules, catalog)}
          {' · '}
          {plan.entitlements.max_users ? t('subscription.upToUsers', { count: plan.entitlements.max_users }) : t('subscription.unlimitedUsers')}
        </p>
      )}

      {/* Action — pushed to the bottom so cards of differing height align. */}
      <div className="mt-5 pt-1">
        {isCurrent ? (
          <Button variant="secondary" disabled className="w-full">
            {t('subscription.yourCurrentPlan')}
          </Button>
        ) : isFree ? (
          <Button variant="secondary" disabled className="w-full">
            {plan.trial_days > 0 ? t('subscription.freeTrial') : t('subscription.freePlan')}
          </Button>
        ) : canBuy ? (
          <Button
            variant="primary"
            onClick={() => onSelect(plan)}
            disabled={checkingOut}
            className="w-full"
          >
            {checkingOut ? t('subscription.redirecting') : t('subscription.choosePlan', { name: plan.name })}
          </Button>
        ) : (
          // Billing disabled on the server (no payment provider configured).
          // An org owner/admin IS the admin — telling them to "contact admin"
          // is a dead end, so name the actual blocker for them; regular
          // members still get pointed at their admin.
          <Button
            variant="secondary"
            disabled
            title={t('subscription.billingDisabledTitle')}
            className="w-full"
          >
            {canPurchase ? t('subscription.billingNotEnabled') : t('subscription.contactAdmin')}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function SubscriptionTab() {
  const { t } = useTranslation('settings');
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { user } = useAuth();
  // Checkout is org-admin only (backend middleware role:super-admin,organization,
  // and it 422s without an organization). Members and the org-less platform
  // super-admin get the disabled "Contact admin" state instead of a dead button.
  const roleSlug = user?.role?.slug || user?.role || '';
  const canPurchase = (roleSlug === 'organization' || roleSlug === 'super-admin') && !!user?.organization_id;
  const [subscription, setSubscription] = useState(null);
  const [allPlans, setAllPlans] = useState([]);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  // Inline-only: the blocking full-page load failure. Checkout-return + checkout
  // errors go through the global toast.
  const [error, setError] = useState(null);
  const [checkoutPlanId, setCheckoutPlanId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return Promise.all([planService.getCurrentSubscription(), planService.getPublic()])
      .then(([subRes, plansRes]) => {
        setSubscription(subRes.data);
        // plans() now returns { plans, billing_enabled }; tolerate the old
        // bare-array shape too in case of a stale backend.
        const payload = plansRes.data;
        const plans = Array.isArray(payload) ? payload : payload?.plans ?? [];
        const enabled = Array.isArray(payload)
          ? subRes.data?.billing_enabled ?? false
          : payload?.billing_enabled ?? false;
        setAllPlans(plans);
        setBillingEnabled(enabled);
      })
      .catch((err) => setError(err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Handle the return from Stripe Checkout (?checkout=success|cancel).
  useEffect(() => {
    const checkout = searchParams.get('checkout');
    if (!checkout) return;

    if (checkout === 'success') {
      toast.success(t('subscription.paymentSuccess'));
      // The webhook updates the plan asynchronously; refetch after a short beat.
      setLoading(true);
      setTimeout(() => load(), 1500);
    } else if (checkout === 'cancel') {
      toast.info(t('subscription.checkoutCancelled'));
    }

    // Strip the checkout params so a refresh doesn't replay the message.
    const next = new URLSearchParams(searchParams);
    next.delete('checkout');
    next.delete('session_id');
    setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelect = async (plan) => {
    setCheckoutPlanId(plan.id);
    try {
      const res = await planService.checkout(plan.id);
      const url = res?.data?.checkout_url;
      if (url) {
        window.location.href = url; // hand off to Stripe's hosted Checkout
      } else {
        toast.error(t('subscription.checkoutFailed'));
        setCheckoutPlanId(null);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('subscription.checkoutFailedShort') }));
      setCheckoutPlanId(null);
    }
  };

  if (loading) {
    return (
      <LoadingState message={t('subscription.loading')} className="py-12" spinnerClassName="h-8 w-8" />
    );
  }

  if (error) {
    return <ErrorState message={getErrorMessage(error)} onRetry={load} />;
  }

  const currentPlan = subscription?.plan;
  const status = subscription?.status ?? 'free';
  const statusMeta = { color: STATUS_COLORS[status] ?? 'gray', label: t(`subscription.status.${STATUS_COLORS[status] ? status : 'free'}`) };
  const trialEndsAt = subscription?.trial_ends_at;
  const subscribedAt = subscription?.subscribed_at;
  // Modules + seats in force right now (trial = everything; then the plan's own).
  const access = subscription?.access || null;
  const catalog = subscription?.module_catalog || [];

  const daysLeft = trialEndsAt
    ? Math.max(0, Math.ceil((new Date(trialEndsAt) - new Date()) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <div className="space-y-6">
      {/* Current subscription banner */}
      <Card className="p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">{t('subscription.currentPlan')}</p>
            <p className="text-2xl font-bold text-slate-900">{currentPlan?.name ?? t('subscription.noPlan')}</p>
            {currentPlan?.price !== undefined && currentPlan?.price !== null && (
              <p className="mt-1 text-sm text-slate-500">
                {currentPlan.price === 0 ? t('subscription.free') : `$${Number(currentPlan.price).toFixed(0)} ${PLAN_INTERVAL_LABELS[currentPlan.billing_interval] ?? ''}`}
              </p>
            )}
            {status === 'trial' && daysLeft !== null && (
              <p className="mt-2 text-sm font-medium text-primary-600">
                {t('subscription.trialEnds', { count: daysLeft, date: new Date(trialEndsAt).toLocaleDateString() })}
              </p>
            )}
            {status === 'trial_expired' && (
              <p className="mt-2 text-sm font-medium text-red-600">
                {t('subscription.trialExpiredMessage')}
              </p>
            )}
            {status === 'active' && subscribedAt && (
              <p className="mt-2 text-xs text-slate-400">
                {t('subscription.subscribedSince', { date: new Date(subscribedAt).toLocaleDateString() })}
              </p>
            )}
          </div>
          <Badge color={statusMeta.color}>{statusMeta.label}</Badge>
        </div>

        {currentPlan?.features?.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-3">{t('subscription.includedFeatures')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {currentPlan.features.map((f) => (
                <div key={f} className="flex items-start gap-2 text-xs text-slate-700">
                  <CheckIcon />
                  {f}
                </div>
              ))}
            </div>
          </div>
        )}

        {access && (
          <div className="mt-4 pt-4 border-t border-slate-100" data-plan-access={access.status}>
            <p className="text-xs font-medium text-slate-500 mb-2">
              {access.status === 'trial' ? t('subscription.includedTrial') : t('subscription.includedNow')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {catalog.map((m) => {
                const on = (access.modules || []).includes(m.key);
                return (
                  <span
                    key={m.key}
                    title={m.description}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${on ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-400 line-through'}`}
                  >
                    {m.label}
                  </span>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {access.max_users
                ? t('subscription.seatsInUse', { users: access.users, max: access.max_users })
                : t('subscription.unlimitedSeats', { users: access.users })}
            </p>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs text-slate-400">
            {billingEnabled && canPurchase
              ? t('subscription.upgradeHint')
              : billingEnabled
              ? t('subscription.adminHandlesChanges')
              : t('subscription.billingDisabledMessage')}
          </p>
        </div>
      </Card>

      {/* All available plans */}
      {allPlans.length > 0 && (
        <div>
          <h3 className="text-base font-semibold text-slate-900 mb-4">{t('subscription.availablePlans')}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {allPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                isCurrent={currentPlan?.id === plan.id}
                billingEnabled={billingEnabled}
                canPurchase={canPurchase}
                onSelect={handleSelect}
                checkingOut={checkoutPlanId === plan.id}
                catalog={catalog}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
