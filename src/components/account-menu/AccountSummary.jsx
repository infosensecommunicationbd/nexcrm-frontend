import { useTranslation } from 'react-i18next';
import UserAvatar from '../ui/UserAvatar';

export default function AccountSummary({ user, onProfileClick }) {
  const { t } = useTranslation('nav');
  const userName = user?.name || user?.email || t('header.user');
  const userEmail = user?.email || '';
  const userRole = (user?.role?.slug || user?.role || '').replace(/-/g, ' ');

  return (
    <div className="px-4 pb-2 pt-3">
      <div className="flex items-start gap-3">
        <UserAvatar user={{ name: user?.name, avatar_url: user?.avatar_url }} size={44} className="ring-2 ring-primary-100" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="truncate text-[14px] font-semibold leading-tight text-slate-900">
            {userName}
          </p>
          <p className="mt-0.5 truncate text-[12px] leading-tight text-slate-500">
            {userEmail}
          </p>
          {user?.organization?.name && (
            <p className="mt-0.5 truncate text-[12px] font-medium leading-tight text-slate-700">
              {user.organization.name}
            </p>
          )}
          {userRole && (
            <span className="mt-1.5 inline-flex items-center rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-semibold capitalize tracking-wide text-primary-700">
              {userRole}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onProfileClick}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-all duration-150 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700 active:scale-[0.98]"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
        </svg>
        {t('account.profileSettings')}
      </button>
    </div>
  );
}
