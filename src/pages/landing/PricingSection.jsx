import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import { PLAN_INTERVAL_LABELS } from '../../constants/plans';
import { CtaLink, RevealGroup, RevealItem, SectionHeading } from './landingUi';
import { useLandingContent } from './landingContent';

function CheckIcon() {
  return (
    <svg className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function PlanCard({ plan }) {
  const { LANDING } = useLandingContent();
  const isFree = plan.price === 0 || plan.price === null;
  const featured = Boolean(plan.is_featured);

  return (
    <div
      className={`relative flex w-full flex-col rounded-2xl border bg-white p-6 shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary-900/5 motion-reduce:transform-none ${
        featured ? 'border-primary-400 ring-2 ring-primary-100' : 'border-slate-200'
      }`}
    >
      {featured ? (
        <span className="absolute -top-3 left-6 rounded-full bg-primary-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          {LANDING.MOST_POPULAR}
        </span>
      ) : null}

      <h3 className="text-lg font-semibold text-slate-900">{plan.name}</h3>
      {plan.trial_days > 0 ? (
        <p className="mt-0.5 text-xs font-medium text-primary-600">{LANDING.TRIAL_DAYS(plan.trial_days)}</p>
      ) : null}

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="text-3xl font-bold text-slate-900">
          {isFree ? LANDING.FREE : `$${Number(plan.price).toFixed(0)}`}
        </span>
        {!isFree ? (
          <span className="text-xs text-slate-500">
            {PLAN_INTERVAL_LABELS[plan.billing_interval] ?? plan.billing_interval}
          </span>
        ) : null}
      </div>
      {plan.description ? <p className="mt-3 text-sm leading-relaxed text-slate-600">{plan.description}</p> : null}

      {plan.features?.length ? (
        <ul className="mt-5 space-y-2.5">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-sm text-slate-700">
              <CheckIcon />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Pushed to the bottom so cards of different heights line up. */}
      <div className="mt-auto pt-6">
        <CtaLink to={ROUTES.SIGN_UP} variant={featured ? 'primary' : 'secondary'} className="w-full">
          {LABELS.GET_STARTED}
        </CtaLink>
      </div>
    </div>
  );
}

/**
 * Pricing from the super-admin's active plans (GET /public/plans). The page
 * only renders this when plans came back — no placeholder prices, ever.
 */
export default function PricingSection({ plans }) {
  const { LANDING } = useLandingContent();
  const columns = plans.length >= 4 ? 'lg:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-20 bg-slate-50 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="pricing-title"
          eyebrow={LANDING.PRICING_EYEBROW}
          title={LANDING.PRICING_TITLE}
          subtitle={LANDING.PRICING_SUBTITLE}
        />
        <RevealGroup className={`mx-auto mt-14 grid gap-6 sm:grid-cols-2 ${columns} ${plans.length < 3 ? 'max-w-3xl' : ''}`}>
          {plans.map((plan) => (
            <RevealItem key={plan.id} className="flex">
              <PlanCard plan={plan} />
            </RevealItem>
          ))}
        </RevealGroup>
        <p className="mt-8 text-center text-sm text-slate-500">{LANDING.PRICING_NOTE}</p>
      </div>
    </section>
  );
}
