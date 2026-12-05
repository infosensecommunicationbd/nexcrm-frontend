import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { LABELS } from '../../constants/labels';

const SECTIONS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7'];

export default function TermsOfService() {
  const { t } = useTranslation('legal');
  usePageTitle(t('termsTitle'));

  // Browser-tab title (usePageTitle only feeds the in-app header); restored
  // on unmount like the Contact page does.
  useEffect(() => {
    const previous = document.title;
    document.title = `${t('termsTitle')} — ${LABELS.APP_NAME}`;
    return () => { document.title = previous; };
  }, [t]);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">{t('termsTitle')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('lastUpdated')}</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-700">
        <p className="mb-4">{t('terms.intro1')}</p>
        <p className="mb-4">{t('terms.intro2')}</p>
        {SECTIONS.map((s) => (
          <div key={s}>
            <h3 className="mt-5 mb-2 text-base font-semibold text-slate-900">{t(`terms.${s}.title`)}</h3>
            <p>{t(`terms.${s}.body`)}</p>
          </div>
        ))}
        <h3 className="mt-5 mb-2 text-base font-semibold text-slate-900">{t('terms.contact.title')}</h3>
        <p>
          {t('terms.contact.bodyBeforeEmail')}{' '}
          <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className="text-primary-600 hover:underline">{LABELS.SUPPORT_EMAIL}</a>
          {t('terms.contact.bodyAfterEmail')}
        </p>
      </div>
    </div>
  );
}
