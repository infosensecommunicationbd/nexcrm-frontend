import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import { permissionKeyForPath } from '../../config/navigation';

const actions = [
  {
    labelKey: 'quickActions.addContact',
    route: ROUTES.CONTACTS,
    icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
    descriptionKey: 'quickActions.addContactDescription',
    color: 'text-primary-600',
    bg: 'bg-primary-50',
    hoverBorder: 'hover:border-primary-200',
  },
  {
    labelKey: 'quickActions.addLead',
    route: ROUTES.LEADS,
    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
    descriptionKey: 'quickActions.addLeadDescription',
    color: 'text-amber-600',
    bg: 'bg-amber-50',
    hoverBorder: 'hover:border-amber-200',
  },
  {
    labelKey: 'quickActions.addDeal',
    route: ROUTES.DEALS,
    icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    descriptionKey: 'quickActions.addDealDescription',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    hoverBorder: 'hover:border-emerald-200',
  },
  {
    labelKey: 'quickActions.addProject',
    route: ROUTES.PROJECTS,
    icon: 'M12 6v6m0 0v6m0-6h6m-6 0H6',
    descriptionKey: 'quickActions.addProjectDescription',
    color: 'text-violet-600',
    bg: 'bg-violet-50',
    hoverBorder: 'hover:border-violet-200',
  },
  {
    labelKey: 'quickActions.addTicket',
    route: ROUTES.TICKETS,
    icon: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z',
    descriptionKey: 'quickActions.addTicketDescription',
    color: 'text-rose-600',
    bg: 'bg-rose-50',
    hoverBorder: 'hover:border-rose-200',
  },
];

export default function DashboardQuickActions() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const { t } = useTranslation('dashboard');

  // Only show shortcuts for records the role is allowed to create.
  const visibleActions = actions.filter((action) => can(permissionKeyForPath(action.route), 'create'));
  if (visibleActions.length === 0) return null;

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-4">{t('quickActions.title')}</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {visibleActions.map((action) => (
          <button
            key={action.route}
            onClick={() => navigate(action.route + '?action=create')}
            className={`group flex flex-col items-center gap-2.5 rounded-xl border border-slate-200/80 p-4 hover:shadow-sm ${action.hoverBorder} transition-all duration-200`}
          >
            <div className={`w-10 h-10 rounded-lg ${action.bg} flex items-center justify-center group-hover:scale-105 transition-transform duration-200`}>
              <svg className={`w-5 h-5 ${action.color}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d={action.icon} />
              </svg>
            </div>
            <span className="text-xs font-medium text-slate-700 text-center leading-tight">{t(action.labelKey)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
