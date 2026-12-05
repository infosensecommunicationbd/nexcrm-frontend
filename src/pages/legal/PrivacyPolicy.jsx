import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { LABELS } from '../../constants/labels';

function Section({ title, children }) {
  return (
    <>
      <h3 className="mt-6 mb-2 text-base font-semibold text-slate-900">{title}</h3>
      {children}
    </>
  );
}

function Bullets({ items }) {
  return (
    <ul className="mb-3 list-disc space-y-1 ps-6">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export default function PrivacyPolicy() {
  const { t } = useTranslation('legal');
  usePageTitle(t('privacyTitle'));

  // Browser-tab title (usePageTitle only feeds the in-app header); restored
  // on unmount like the Contact page does.
  useEffect(() => {
    const previous = document.title;
    document.title = `${t('privacyTitle')} — ${LABELS.APP_NAME}`;
    return () => { document.title = previous; };
  }, [t]);

  const list = (key) => t(key, { returnObjects: true });
  const supportEmail = (
    <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="mx-1 text-primary-600 hover:underline">{LABELS.SUPPORT_EMAIL}</a>
  );

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">{t('privacyTitle')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('lastUpdated')}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700">
        <p className="mb-4">{t('privacy.intro1')}</p>
        <p className="mb-4">{t('privacy.intro2')}</p>

        <Section title={t('privacy.s1.title')}>
          <p className="mb-2"><span className="font-medium text-slate-800">{t('privacy.s1.youProvideLabel')}</span></p>
          <Bullets items={list('privacy.s1.youProvideItems')} />
          <p className="mb-2"><span className="font-medium text-slate-800">{t('privacy.s1.autoLabel')}</span></p>
          <Bullets items={list('privacy.s1.autoItems')} />
          <p>{t('privacy.s1.thirdParties')}</p>
        </Section>

        <Section title={t('privacy.s2.title')}>
          <ul className="list-disc space-y-1 ps-6">
            {list('privacy.s2.items').map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>

        <Section title={t('privacy.s3.title')}>
          <p>{t('privacy.s3.body')}</p>
        </Section>

        <Section title={t('privacy.s4.title')}>
          <p className="mb-2">{t('privacy.s4.lead')}</p>
          <ul className="list-disc space-y-1 ps-6">
            {list('privacy.s4.items').map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>

        <Section title={t('privacy.s5.title')}>
          <p>{t('privacy.s5.body')}</p>
        </Section>

        <Section title={t('privacy.s6.title')}>
          <p>{t('privacy.s6.body')}</p>
        </Section>

        <Section title={t('privacy.s7.title')}>
          <p>{t('privacy.s7.body')}</p>
        </Section>

        <Section title={t('privacy.s8.title')}>
          <p>{t('privacy.s8.body')}</p>
        </Section>

        <Section title={t('privacy.s9.title')}>
          <p className="mb-2">{t('privacy.s9.lead')}</p>
          <Bullets items={list('privacy.s9.items')} />
          <p>
            {t('privacy.s9.bodyBeforeEmail')}
            {supportEmail}
            {t('privacy.s9.bodyAfterEmail')}
          </p>
        </Section>

        <Section title={t('privacy.s10.title')}>
          <p>{t('privacy.s10.body')}</p>
        </Section>

        <Section title={t('privacy.s11.title')}>
          <p>{t('privacy.s11.body')}</p>
        </Section>

        <Section title={t('privacy.s12.title')}>
          <p className="mb-3">{t('privacy.s12.intro')}</p>
          <p className="mb-2"><span className="font-medium text-slate-800">{t('privacy.s12.handlesLabel')}</span></p>
          <Bullets items={list('privacy.s12.handlesItems')} />
          <p className="mb-2"><span className="font-medium text-slate-800">{t('privacy.s12.behavesLabel')}</span></p>
          <Bullets items={list('privacy.s12.behavesItems')} />
          <p className="mb-3">{t('privacy.s12.closing')}</p>
        </Section>

        <Section title={t('privacy.s13.title')}>
          <p>{t('privacy.s13.body')}</p>
        </Section>

        <Section title={t('privacy.s14.title')}>
          <p>
            {t('privacy.s14.bodyBeforeEmail')}
            {supportEmail}
            {t('privacy.s14.bodyAfterEmail')}
          </p>
        </Section>
      </div>
    </div>
  );
}
