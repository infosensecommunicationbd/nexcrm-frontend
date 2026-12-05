import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { LABELS } from '../../constants/labels';
import { ROUTES } from '../../constants/routes';
import { Reveal, SectionHeading, CtaLink, LandingIcon } from './landingUi';

const ICONS = {
  building:
    'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  check: 'M5 13l4 4L19 7',
};
const AUDIENCE_ICONS = [ICONS.building, ICONS.user];

/**
 * Public reseller-program page (/partners). All copy lives in the
 * `partners` i18n namespace (page.*). Honest by construction: no partner
 * counts, no testimonials, no income promises — commission is described as
 * 20% of collected subscription revenue, and dashboard figures are called
 * out as estimates until billing is live. Applications go through the
 * existing contact form with the partnership topic pre-selected.
 */
export default function PartnersPage() {
  const { t } = useTranslation('partners');
  usePageTitle(t('page.docTitle'));

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('page.docTitle')} — ${LABELS.APP_NAME}`;
    return () => { document.title = previous; };
  }, [t]);

  const audiences = t('page.audiences', { returnObjects: true });
  const steps = t('page.steps', { returnObjects: true });
  const partnerFeatures = t('page.tierPartnerFeatures', { returnObjects: true });
  const whiteLabelFeatures = t('page.tierWhiteLabelFeatures', { returnObjects: true });
  const applyTo = `${ROUTES.PUBLIC_SUPPORT}?topic=partnership`;

  return (
    <div className="w-full">
      {/* ── Hero ── */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">{t('page.eyebrow')}</p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">{t('page.title')}</h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">{t('page.subtitle')}</p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <CtaLink to={applyTo}>{t('page.ctaApply')}</CtaLink>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Who it is for ── */}
      <section className="border-t border-slate-100 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow={t('page.eyebrow')} title={t('page.whoTitle')} subtitle={t('page.whoIntro')} />
          <div className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-2">
            {audiences.map((audience, i) => (
              <Reveal key={audience.title} delay={i * 0.08} className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <LandingIcon d={AUDIENCE_ICONS[i] || ICONS.user} className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{audience.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{audience.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="border-t border-slate-100 bg-slate-50 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow={t('page.eyebrow')} title={t('page.howTitle')} />
          <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <Reveal key={step.title} delay={i * 0.08} className="rounded-2xl border border-slate-200 bg-white p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-600 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Tiers ── */}
      <section className="border-t border-slate-100 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow={t('page.eyebrow')} title={t('page.tiersTitle')} subtitle={t('page.tiersIntro')} />
          <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
            <Reveal className="flex flex-col rounded-2xl border border-slate-200 bg-white p-7">
              <h3 className="text-lg font-semibold text-slate-900">{t('page.tierPartnerName')}</h3>
              <p className="mt-3">
                <span className="text-3xl font-bold text-slate-900">{t('page.tierPartnerPrice')}</span>
                <span className="ms-2 text-sm text-slate-500">{t('page.tierPartnerPriceNote')}</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {partnerFeatures.map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-sm leading-relaxed text-slate-600">
                    <span className="mt-0.5 text-primary-600"><LandingIcon d={ICONS.check} className="h-4 w-4" /></span>
                    {feature}
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.08} className="flex flex-col rounded-2xl border-2 border-primary-600 bg-white p-7">
              <h3 className="text-lg font-semibold text-slate-900">{t('page.tierWhiteLabelName')}</h3>
              <p className="mt-3">
                <span className="text-3xl font-bold text-slate-900">{t('page.tierWhiteLabelPrice')}</span>
                <span className="ms-2 text-sm text-slate-500">{t('page.tierWhiteLabelPriceNote')}</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {whiteLabelFeatures.map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-sm leading-relaxed text-slate-600">
                    <span className="mt-0.5 text-primary-600"><LandingIcon d={ICONS.check} className="h-4 w-4" /></span>
                    {feature}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
          <Reveal className="mx-auto mt-10 max-w-4xl rounded-2xl bg-slate-50 p-6">
            <p className="text-sm leading-relaxed text-slate-600">{t('page.honestyNote')}</p>
          </Reveal>
        </div>
      </section>

      {/* ── Apply ── */}
      <section className="border-t border-slate-100 bg-slate-50 py-16">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6">
          <SectionHeading eyebrow={t('page.eyebrow')} title={t('page.ctaTitle')} subtitle={t('page.ctaBody')} />
          <div className="mt-8 flex flex-col items-center gap-3">
            <CtaLink to={applyTo}>{t('page.ctaApply')}</CtaLink>
            <p className="text-sm text-slate-500">
              {t('page.ctaEmailLabel')}{' '}
              <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="font-medium text-primary-600 hover:underline">
                {LABELS.SUPPORT_EMAIL}
              </a>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
