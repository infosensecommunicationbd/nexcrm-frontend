import { useEffect, useState } from 'react';
import { Button, Input, Modal } from '../index';
import { useTranslation } from 'react-i18next';

/**
 * Assign (or remove) a subscription plan for an organization. Shared by the
 * super-admin Organizations list and the per-organization detail page.
 *
 * Props:
 *  - org        // the organization to assign to (also drives open/closed); null = closed
 *  - plans      // [{ id, name, price, billing_interval, trial_days, is_featured, features[] }]
 *  - onConfirm  // (org, planId|null, trialDaysOverride|null) => Promise
 *  - onCancel   // () => void
 */
export default function AssignPlanModal({ org, plans, onConfirm, onCancel }) {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [selectedPlanId, setSelectedPlanId] = useState(org?.plan?.id ?? '');
  const [trialDaysOverride, setTrialDaysOverride] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedPlanId(org?.plan?.id ?? '');
    setTrialDaysOverride('');
  }, [org]);

  const selectedPlan = plans.find((p) => String(p.id) === String(selectedPlanId)) ?? null;
  const effectiveTrialDays =
    trialDaysOverride !== '' ? parseInt(trialDaysOverride, 10) || 0 : selectedPlan?.trial_days ?? 0;

  const trialEndDate = (() => {
    if (!selectedPlan || effectiveTrialDays <= 0) return null;
    const d = new Date();
    d.setDate(d.getDate() + effectiveTrialDays);
    return d;
  })();

  const fmt = (d) =>
    d?.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  const handleSave = async () => {
    setSaving(true);
    const override = trialDaysOverride !== '' ? parseInt(trialDaysOverride, 10) : null;
    await onConfirm(org, selectedPlanId || null, override);
    setSaving(false);
  };

  return (
    <Modal
      isOpen={!!org}
      onClose={onCancel}
      title={t('assignPlan.title')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? t('shared.saving') : t('assignPlan.assignButton')}
          </Button>
        </>
      }
    >
      {!org ? null : (
        <>
        <p className="text-xs text-slate-500 mb-5">
          {t('assignPlan.intro', { name: org.name })}
        </p>

        {/* Plan radio list */}
        <div className="space-y-3 mb-4">
          <label className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${!selectedPlanId ? 'border-primary-400 bg-primary-50' : 'border-slate-200 hover:border-slate-300'}`}>
            <input
              type="radio"
              name="plan"
              value=""
              checked={!selectedPlanId}
              onChange={() => { setSelectedPlanId(''); setTrialDaysOverride(''); }}
              className="accent-primary-600"
            />
            <div>
              <p className="text-sm font-medium text-slate-700">{t('shared.noPlan')}</p>
              <p className="text-xs text-slate-400">{t('assignPlan.removePlanAssignment')}</p>
            </div>
          </label>

          {plans.map((plan) => (
            <label
              key={plan.id}
              className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${String(selectedPlanId) === String(plan.id) ? 'border-primary-400 bg-primary-50' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <input
                type="radio"
                name="plan"
                value={plan.id}
                checked={String(selectedPlanId) === String(plan.id)}
                onChange={() => { setSelectedPlanId(plan.id); setTrialDaysOverride(''); }}
                className="accent-primary-600"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-slate-900">{plan.name}</p>
                  {plan.is_featured && (
                    <span className="rounded-full bg-purple-100 text-purple-700 border border-purple-200 px-1.5 py-0.5 text-[10px] font-semibold">{t('assignPlan.popular')}</span>
                  )}
                  {plan.trial_days > 0 && (
                    <span className="rounded-full bg-primary-100 text-primary-700 border border-primary-200 px-1.5 py-0.5 text-[10px] font-semibold">{t('assignPlan.trialBadge', { days: plan.trial_days })}</span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  {plan.price === 0 ? t('assignPlan.free') : t('assignPlan.priceLabel', { price: Number(plan.price).toFixed(0), interval: plan.billing_interval })}
                </p>
                {plan.features?.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {plan.features.slice(0, 4).map((f, i) => (
                      <li key={`${f}-${i}`} className="text-[11px] text-slate-500 flex items-center gap-1">
                        <span className="text-emerald-500">✓</span> {f}
                      </li>
                    ))}
                    {plan.features.length > 4 && (
                      <li className="text-[11px] text-slate-400">{t('assignPlan.moreFeatures', { count: plan.features.length - 4 })}</li>
                    )}
                  </ul>
                )}
              </div>
            </label>
          ))}
        </div>

        {/* Trial date summary — shown only when selected plan has trial_days > 0 */}
        {selectedPlan && selectedPlan.trial_days > 0 && (
          <div className="rounded-lg border border-primary-100 bg-primary-50 px-3 py-3 mb-4 space-y-3">
            <div className="text-xs text-primary-800">
              <div className="flex items-center gap-1.5 mb-0.5">
                <svg className="h-3.5 w-3.5 text-primary-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
                </svg>
                <span className="font-semibold">{t('assignPlan.trialStarts')}</span> {fmt(new Date())}
              </div>
              <div className="flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5 text-primary-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
                <span className="font-semibold">{t('assignPlan.trialEnds')}</span>{' '}
                {trialEndDate ? fmt(trialEndDate) : '—'}
                <span className="text-primary-600 font-medium">{t('assignPlan.trialDaysLabel', { count: effectiveTrialDays })}</span>
              </div>
            </div>

            {/* Override input */}
            <div>
              <label className="block text-[11px] font-semibold text-primary-700 mb-1 uppercase tracking-wide">
                {t('assignPlan.overrideLabel')}
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="trial-days-override"
                  type="number"
                  min="0"
                  max="365"
                  className="w-24"
                  value={trialDaysOverride}
                  onChange={(e) => setTrialDaysOverride(e.target.value)}
                  placeholder={String(selectedPlan.trial_days)}
                />
                <span className="text-xs text-primary-500">
                  {t('assignPlan.overrideHint', { days: selectedPlan.trial_days })}
                </span>
              </div>
            </div>
          </div>
        )}
        </>
      )}
    </Modal>
  );
}
