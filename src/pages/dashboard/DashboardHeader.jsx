import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';

const quickAddItems = [
  { labelKey: 'quickActions.addContact', route: ROUTES.CONTACTS, icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { labelKey: 'quickActions.addLead', route: ROUTES.LEADS, icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
  { labelKey: 'quickActions.addDeal', route: ROUTES.DEALS, icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { labelKey: 'quickActions.addProject', route: ROUTES.PROJECTS, icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z' },
  { labelKey: 'quickActions.addTicket', route: ROUTES.TICKETS, icon: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z' },
];

export default function DashboardHeader({ userName }) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation('dashboard');
  const today = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  return (
    <div className="mb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {userName ? t('header.greeting', { name: userName }) : t('title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{today}</p>
        </div>
        <div className="flex items-center gap-2">
          {quickAddItems.map((item) => (
            <button
              key={item.route}
              onClick={() => navigate(item.route + '?action=create')}
              title={t(item.labelKey)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-primary-600 hover:border-primary-300 hover:shadow-sm transition-all duration-150"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
