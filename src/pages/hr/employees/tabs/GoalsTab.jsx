import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import goalService from '../../../../services/goalService';
import { ROUTES } from '../../../../constants/routes';
import Badge from '../../../../components/ui/Badge';
import LoadingState from '../../../../components/ui/LoadingState';
import { GOAL_STATUS_BADGE_COLOR } from '../../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const METRIC_KEYS = { percentage: 'goalsTab.manualPercent', checklist: 'goalsTab.checklist', yes_no: 'goalsTab.yesNo', key_results: 'goalsTab.keyResults', linked: 'goalsTab.linkedWork' };

export default function GoalsTab({ employee }) {
  const { t } = useTranslation('hr');
  const [goals, setGoals] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!employee?.id) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await goalService.list({ employee_id: employee.id, per_page: 100 });
        if (cancelled) return;
        const items = res.data?.items || [];
        setGoals(items);
        if (items.length > 0) {
          const assessLists = await Promise.all(
            items.slice(0, 25).map((g) =>
              goalService.assessmentsList(g.id).catch(() => ({ data: [] })),
            ),
          );
          if (cancelled) return;
          setAssessments(assessLists.flatMap((r) => r.data || []));
        } else {
          setAssessments([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [employee?.id]);

  const active = goals.filter((g) => !['Completed', 'Cancelled', 'Not met'].includes(g.status));
  const completedThisYear = goals.filter((g) => {
    if (g.status !== 'Completed') return false;
    if (!g.updated_at) return false;
    return new Date(g.updated_at).getFullYear() === new Date().getFullYear();
  }).length;
  const ratings = assessments.map((a) => a.rating).filter((r) => r > 0);
  const avgRating = ratings.length ? (ratings.reduce((s, n) => s + n, 0) / ratings.length).toFixed(1) : '—';
  const overall = goals.length
    ? Math.round(goals.reduce((s, g) => s + (g.progress || 0), 0) / goals.length)
    : 0;
  const linkedCount = goals.filter((g) => g.metric_type === 'linked').length;
  const incentiveSum = goals.reduce((s, g) => s + (Number(g.incentive_amount) || 0), 0);

  if (loading) return <LoadingState message={t('goalsTab.loading')} className="py-8" spinnerClassName="h-8 w-8" />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('goalsTab.activeGoals')} value={active.length} />
        <Stat label={t('goalsTab.completedThisYear')} value={completedThisYear} />
        <Stat label={t('goalsTab.overallProgress')} value={`${overall}%`} />
        <Stat label={t('goalsTab.avgRating')} value={avgRating} suffix={ratings.length ? '★' : ''} />
      </div>

      {(linkedCount > 0 || incentiveSum > 0) && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {linkedCount > 0 && (
            <span className="rounded-full bg-primary-50 px-2.5 py-1 font-medium text-primary-700">
              {t('goalsTab.linkedToProjects', { count: linkedCount })}
            </span>
          )}
          {incentiveSum > 0 && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
              {t('goalsTab.incentivesConfigured')}
            </span>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h4 className="text-sm font-semibold text-slate-900">{t('goalsTab.activeGoals')}</h4>
          <Link
            to={`${ROUTES.HR_GOALS}?employee_id=${employee.id}`}
            className="text-xs font-medium text-primary-600 hover:underline"
          >
            {t('goalsTab.manageInGoals')}
          </Link>
        </div>
        {active.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm text-slate-500">{t('goalsTab.noActiveGoals')}</p>
            <Link
              to={`${ROUTES.HR_GOALS}?action=create&employee_id=${employee.id}`}
              className="mt-2 inline-block text-xs font-medium text-primary-600 hover:underline"
            >
              {t('goalsTab.addGoal')}
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {active.slice(0, 8).map((g) => (
              <li key={g.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900">{g.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="uppercase tracking-wide">{g.category || t('goalsTab.goal')}</span>
                      <span>·</span>
                      <span>{g.type}</span>
                      <span>·</span>
                      <span>{t('goalsTab.dueLabel', { date: g.due_date || '—' })}</span>
                      {g.metric_type ? (
                        <>
                          <span>·</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                            {METRIC_KEYS[g.metric_type] ? t(METRIC_KEYS[g.metric_type]) : g.metric_type}
                          </span>
                        </>
                      ) : null}
                      {g.project?.name ? (
                        <>
                          <span>·</span>
                          <span className="truncate text-primary-600" title={g.project.name}>{g.project.name}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <Badge color={GOAL_STATUS_BADGE_COLOR[g.status] || 'gray'}>{g.status}</Badge>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-primary-600"
                      style={{ width: `${Math.max(0, Math.min(100, g.progress || 0))}%` }}
                    />
                  </div>
                  <span className="w-10 text-end text-xs font-medium text-slate-700">{g.progress || 0}%</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, suffix }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-bold text-slate-900">
        {value}
        {suffix ? <span className="ml-1 text-amber-400">{suffix}</span> : null}
      </div>
    </div>
  );
}
