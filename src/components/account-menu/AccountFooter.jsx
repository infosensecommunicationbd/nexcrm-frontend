import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';

export default function AccountFooter({ onSignOut, onClose }) {
  const { t } = useTranslation('nav');
  return (
    <div className="border-t border-slate-100 px-2 py-1.5">
      <button
        type="button"
        onClick={onSignOut}
        className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-red-600 transition-all duration-150 hover:bg-red-50 active:scale-[0.99]"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 transition-colors group-hover:bg-red-100">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
          </svg>
        </span>
        {t('account.signOut')}
      </button>

      <div className="mt-0.5 flex items-center justify-center gap-4 border-t border-slate-50 px-3 pt-2 pb-0.5">
        <Link
          to={ROUTES.PRIVACY_POLICY}
          onClick={onClose}
          className="text-[11px] font-medium text-slate-400 transition-colors hover:text-primary-600"
        >
          {t('account.privacyPolicy')}
        </Link>
        <span className="h-3 w-px bg-slate-200" />
        <Link
          to={ROUTES.TERMS_OF_SERVICE}
          onClick={onClose}
          className="text-[11px] font-medium text-slate-400 transition-colors hover:text-primary-600"
        >
          {t('account.terms')}
        </Link>
        <span className="h-3 w-px bg-slate-200" />
        <Link
          to={ROUTES.PUBLIC_SUPPORT}
          onClick={onClose}
          className="text-[11px] font-medium text-slate-400 transition-colors hover:text-primary-600"
        >
          {t('account.contactSupport')}
        </Link>
      </div>
    </div>
  );
}
