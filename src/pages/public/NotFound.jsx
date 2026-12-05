import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import { CtaLink } from '../landing/landingUi';

/**
 * Public 404 for unknown URLs, shown to logged-out visitors inside the
 * public chrome (see the catch-all route in AppRoutes). Signed-in users
 * never see this — the catch-all sends them to their role's home instead,
 * so a stray or legacy in-app link never looks like a sign-out.
 */
export default function NotFound() {
  const { t } = useTranslation('landing');
  // Browser-tab title, restored on unmount like the other public pages.
  useEffect(() => {
    const previous = document.title;
    document.title = `${t('notFound.docTitle')} — ${LABELS.APP_NAME}`;
    return () => { document.title = previous; };
  }, [t]);

  return (
    <div className="mx-auto w-full max-w-xl py-10 text-center">
      <p className="text-6xl font-bold tracking-tight text-primary-600">404</p>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">{t('notFound.title')}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        {t('notFound.body')}
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <CtaLink to={ROUTES.HOME}>{t('notFound.backHome')}</CtaLink>
        <CtaLink to={ROUTES.SIGN_IN} variant="secondary">{LABELS.SIGN_IN}</CtaLink>
      </div>
      <p className="mt-8 text-sm text-slate-500">
        {t('notFound.needHelp')}{' '}
        <Link to={ROUTES.PUBLIC_SUPPORT} className="font-medium text-primary-600 hover:underline">
          {t('notFound.contactUs')}
        </Link>
      </p>
    </div>
  );
}
