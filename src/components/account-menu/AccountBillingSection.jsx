import { useTranslation } from 'react-i18next';
import { ROLES } from '../../constants/roles';
import { ROUTES } from '../../constants/routes';
import AccountMenuItem from './AccountMenuItem';

const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ORGANIZATION];

function CreditCardIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
    </svg>
  );
}

function SectionHeader({ children, className = '' }) {
  return (
    <p className={`mb-0.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${className}`}>
      {children}
    </p>
  );
}

export default function AccountBillingSection({ userRole, onNavigate, onGiveFeedback }) {
  const { t } = useTranslation('nav');
  const isAdmin = ADMIN_ROLES.includes(userRole);

  return (
    <div className="px-2 py-1">
      {isAdmin && (
        <>
          <SectionHeader>{t('account.accountSection')}</SectionHeader>
          <AccountMenuItem
            icon={<CreditCardIcon />}
            label={t('account.planAndBilling')}
            onClick={() => onNavigate('/settings?tab=subscription')}
          />
        </>
      )}

      <SectionHeader className={isAdmin ? 'mt-2' : ''}>{t('account.resources')}</SectionHeader>
      <AccountMenuItem
        icon={<BookIcon />}
        label={t('account.helpCenter')}
        onClick={() => onNavigate(ROUTES.HELP_CENTER)}
      />
      <AccountMenuItem
        icon={<QuestionIcon />}
        label={t('account.contactSupport')}
        onClick={() => onNavigate(ROUTES.SUPPORT)}
      />
      <AccountMenuItem
        icon={<ChatBubbleIcon />}
        label={t('account.giveFeedback')}
        onClick={() => onGiveFeedback?.()}
      />
    </div>
  );
}
