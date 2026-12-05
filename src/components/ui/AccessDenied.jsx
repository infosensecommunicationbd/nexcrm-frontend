import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Card from './Card';
import { ROUTES } from '../../constants/routes';

/**
 * Friendly "no access" screen shown when a user's role/permissions don't allow
 * the current page.
 */
export default function AccessDenied({ message }) {
  const { t } = useTranslation('common');
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="max-w-md text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50">
          <svg className="h-7 w-7 text-amber-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 0h10.5a2.25 2.25 0 0 1 2.25 2.25v6a2.25 2.25 0 0 1-2.25 2.25H6.75a2.25 2.25 0 0 1-2.25-2.25v-6a2.25 2.25 0 0 1 2.25-2.25Z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-slate-900">{t('states.accessDenied')}</h2>
        <p className="mt-2 text-sm text-slate-500">
          {message || t('states.accessDeniedMessageLong')}
        </p>
        <Link
          to={ROUTES.DASHBOARD}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700"
        >
          {t('states.backToDashboard')}
        </Link>
      </Card>
    </div>
  );
}
