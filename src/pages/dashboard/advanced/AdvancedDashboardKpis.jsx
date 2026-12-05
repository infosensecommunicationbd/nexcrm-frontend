import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import { formatNumberIntl } from '../dashboardFormat';

// `bg`/`text` tint the icon badge; `header` colors the card's title label.
const COLORS = {
  primary: { bg: 'bg-primary-50', text: 'text-primary-600', header: 'text-primary-700' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', header: 'text-emerald-700' },
  violet: { bg: 'bg-violet-50', text: 'text-violet-600', header: 'text-violet-700' },
  fuchsia: { bg: 'bg-fuchsia-50', text: 'text-fuchsia-600', header: 'text-fuchsia-700' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600', header: 'text-amber-700' },
  rose: { bg: 'bg-rose-50', text: 'text-rose-600', header: 'text-rose-700' },
  teal: { bg: 'bg-teal-50', text: 'text-teal-600', header: 'text-teal-700' },
  slate: { bg: 'bg-slate-100', text: 'text-slate-600', header: 'text-slate-700' },
};

export function KpiCard({ label, value, hint, icon, color = 'primary', route }) {
  const navigate = useNavigate();
  const tone = COLORS[color] || COLORS.primary;
  const clickable = Boolean(route);

  return (
    <button
      type="button"
      onClick={() => clickable && navigate(route)}
      disabled={!clickable}
      className={`group flex h-full w-full flex-col rounded-xl border border-slate-200/80 bg-white p-4 text-left transition-all duration-200 ${
        clickable ? 'hover:border-primary-200 hover:shadow-md' : 'cursor-default'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`text-[11px] font-semibold uppercase tracking-wide line-clamp-2 ${tone.header}`}>
          {label}
        </p>
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone.bg}`}>
          <svg className={`h-4 w-4 ${tone.text}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
          </svg>
        </div>
      </div>
      <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 group-hover:text-primary-700">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </button>
  );
}

/**
 * Compact KPI strip — the most actionable daily-ops metrics.
 * Financial KPIs live on the Finance tab; attendance lives on the HR Portal tab.
 *   Operations: Total Projects | Pending Tasks
 */
export default function AdvancedDashboardKpis({ kpis }) {
  const { t } = useTranslation('dashboard');
  const k = kpis || {};

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <KpiCard
        label={t('kpis.totalProjects')}
        value={formatNumberIntl(k.total_projects ?? 0)}
        icon="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
        color="violet"
        route={ROUTES.PROJECTS}
      />
      <KpiCard
        label={t('kpis.pendingTasks')}
        value={formatNumberIntl(k.pending_tasks ?? 0)}
        hint={k.tasks_due_today ? t('kpis.tasksDueToday', { count: k.tasks_due_today }) : undefined}
        icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
        color="amber"
        route={ROUTES.TASKS}
      />
    </div>
  );
}
