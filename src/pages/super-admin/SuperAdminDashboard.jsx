import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader, LoadingState } from '../../components';
import Tooltip from '../../components/ui/Tooltip';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import superAdminService from '../../services/superAdminService';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { ROUTES } from '../../constants/routes';

function StatCard({ label, value, sub, color, icon }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>{icon}</span>
      </div>
      <p className="text-2xl font-bold text-gray-900">{value ?? '--'}</p>
      {sub && <p className="mt-1 text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

// Compact KPI tile (denser than StatCard) for the platform analytics row.
// Pass `to` to make the tile a drill-through link to its management page.
function KpiTile({ label, value, accent = 'text-gray-900', to }) {
  const body = (
    <>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`mt-1 truncate text-lg font-bold tabular-nums ${accent}`}>{value ?? '--'}</p>
    </>
  );
  if (to) {
    return (
      <Link to={to} className="block rounded-lg border border-gray-200 bg-white p-3 transition-colors hover:border-primary-300 hover:shadow-sm">
        {body}
      </Link>
    );
  }
  return <div className="rounded-lg border border-gray-200 bg-white p-3">{body}</div>;
}

function StatusBadge({ active }) {
  const { t } = useTranslation('admin');
  return active ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 border border-green-200">
      <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
      {t('shared.active')}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
      {t('shared.disabled')}
    </span>
  );
}

// Lightweight CSS bar sparkline for the 30-day signups trend. No chart deps.
function SignupsSparkline({ signups }) {
  const { t } = useTranslation('admin');
  if (!signups || signups.length === 0) {
    return <p className="text-sm text-gray-400">{t('dashboard.noSignups')}</p>;
  }
  const max = Math.max(1, ...signups.map((s) => s.count || 0));
  const total = signups.reduce((sum, s) => sum + (s.count || 0), 0);
  return (
    <div>
      <p className="mb-2 text-xs text-gray-400">{t('dashboard.signupsTotal', { count: total })}</p>
      <div className="flex h-24 items-end gap-0.5">
        {signups.map((s) => {
          const h = s.count > 0 ? Math.max(6, Math.round((s.count / max) * 100)) : 2;
          return (
            <div
              key={s.date}
              className="flex-1 rounded-t bg-primary-500/80 transition-colors hover:bg-primary-600"
              style={{ height: `${h}%` }}
              title={`${formatDate(s.date)}: ${t('dashboard.signupCount', { count: s.count })}`}
            />
          );
        })}
      </div>
    </div>
  );
}

// Plan distribution: name + count + proportional bar.
function PlanDistribution({ distribution }) {
  const { t } = useTranslation('admin');
  if (!distribution || distribution.length === 0) {
    return <p className="text-sm text-gray-400">{t('dashboard.noPlanAssignments')}</p>;
  }
  const max = Math.max(1, ...distribution.map((d) => d.count || 0));
  return (
    <ul className="space-y-2.5">
      {distribution.map((d) => (
        <li key={d.plan_id ?? d.name}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-gray-700">{d.name || t('shared.noPlan')}</span>
            <span className="tabular-nums text-gray-500">{d.count}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-gray-100">
            <div className="h-1.5 rounded-full bg-purple-500" style={{ width: `${Math.round(((d.count || 0) / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function SuperAdminDashboard() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [analyticsError, setAnalyticsError] = useState(null);

  const fetchAll = () => {
    setLoading(true);
    setError(null);
    setAnalyticsError(null);
    Promise.all([
      superAdminService.getDashboard().then((res) => setData(res.data)).catch((err) => { setError(err.message || t('dashboard.loadError')); }),
      // Analytics is supplementary — a failure here must not blank the dashboard,
      // but it must be visible (not silently rendered as empty charts).
      superAdminService.getAnalytics().then((res) => setAnalytics(res.data)).catch((err) => { setAnalyticsError(err.message || t('dashboard.analyticsError')); }),
    ]).finally(() => setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchAll(); }, []);

  const analyticsErrorBlock = analyticsError ? (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      <span>{analyticsError}</span>
      <button type="button" onClick={fetchAll} className="font-medium underline">{tc('actions.retry')}</button>
    </div>
  ) : null;

  const stats = data?.stats;

  const fmtMoney = (v) => (v == null ? '--' : formatCurrency(Number(v)));
  const activeDisabledSub = (active, disabled) => t('dashboard.activeDisabledSub', { active, disabled });

  return (
    <div className="space-y-6">
      {/* Title-only PageHeader sets the browser-tab title; the visible greeting
          renders once below (PageHeader would otherwise show both). */}
      <PageHeader title={t('dashboard.pageTitle')} />
      <div>
        <h2 className="text-2xl font-bold text-gray-900">
          {t('dashboard.welcome', { name: user?.name || t('dashboard.systemAdminName') })}
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {t('dashboard.subtitle')}
        </p>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={fetchAll} className="font-medium underline">{tc('actions.retry')}</button>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          label={t('dashboard.totalOrganizations')}
          value={loading ? '…' : stats?.total_organizations}
          sub={stats ? activeDisabledSub(stats.active_organizations, stats.disabled_organizations) : null}
          color="bg-primary-50 text-primary-600"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />
            </svg>
          }
        />
        <StatCard
          label={t('dashboard.totalUsers')}
          value={loading ? '…' : stats?.total_users}
          sub={stats ? activeDisabledSub(stats.active_users, stats.disabled_users) : null}
          color="bg-green-50 text-green-600"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
            </svg>
          }
        />
      </div>

      {/* Platform analytics KPIs */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-gray-900">{t('dashboard.platformAnalytics')}</h3>
        {analyticsErrorBlock || (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
            <KpiTile label={t('dashboard.mrr')} value={analytics ? t('dashboard.mrrValue', { amount: fmtMoney(analytics.mrr) }) : (loading ? '…' : '--')} accent="text-emerald-600" to={ROUTES.PLANS} />
            <KpiTile label={t('dashboard.arr')} value={analytics ? fmtMoney(analytics.arr) : (loading ? '…' : '--')} accent="text-emerald-600" to={ROUTES.PLANS} />
            <KpiTile label={t('dashboard.payingOrgs')} value={loading && !analytics ? '…' : analytics?.paying_organizations} to={ROUTES.SUPER_ADMIN_ORGANIZATIONS} />
            <KpiTile label={t('dashboard.trialingOrgs')} value={loading && !analytics ? '…' : analytics?.trialing_organizations} accent="text-primary-600" to={ROUTES.SUPER_ADMIN_ORGANIZATIONS} />
            <KpiTile label={t('dashboard.openTickets')} value={loading && !analytics ? '…' : analytics?.open_tickets} accent="text-amber-600" to={ROUTES.SUPER_ADMIN_SYSTEM_TICKETS} />
            <KpiTile label={t('dashboard.feedback')} value={loading && !analytics ? '…' : analytics?.feedback_total} to={ROUTES.SUPER_ADMIN_FEEDBACK} />
            <KpiTile label={t('dashboard.newInquiries')} value={loading && !analytics ? '…' : analytics?.contact_inquiries_new} accent="text-primary-600" to={ROUTES.SUPER_ADMIN_CONTACT_INQUIRIES} />
          </div>
        )}
      </div>

      {/* Signups + plan distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">{t('dashboard.signupsTitle')}</h3>
          {loading && !analytics ? (
            <LoadingState message={t('shared.loading')} className="py-8" spinnerClassName="h-6 w-6" />
          ) : analyticsError ? (
            analyticsErrorBlock
          ) : (
            <SignupsSparkline signups={analytics?.signups} />
          )}
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">{t('dashboard.planDistribution')}</h3>
          {loading && !analytics ? (
            <LoadingState message={t('shared.loading')} className="py-8" spinnerClassName="h-6 w-6" />
          ) : analyticsError ? (
            analyticsErrorBlock
          ) : (
            <PlanDistribution distribution={analytics?.plan_distribution} />
          )}
        </div>
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: t('dashboard.manageOrganizations'), desc: t('dashboard.manageOrganizationsDesc'), path: ROUTES.SUPER_ADMIN_ORGANIZATIONS, color: 'text-primary-600' },
          { label: t('dashboard.manageUsers'), desc: t('dashboard.manageUsersDesc'), path: ROUTES.SUPER_ADMIN_USERS, color: 'text-green-600' },
          { label: t('dashboard.managePlans'), desc: t('dashboard.managePlansDesc'), path: ROUTES.PLANS, color: 'text-purple-600' },
        ].map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-primary-300 hover:shadow-md transition-all group"
          >
            <p className={`text-sm font-semibold ${item.color} group-hover:underline`}>{item.label}</p>
            <p className="mt-1 text-xs text-gray-400">{item.desc}</p>
          </Link>
        ))}
      </div>

      {/* Recent organizations */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">{t('dashboard.recentOrganizations')}</h3>
          <Tooltip title={t('dashboard.viewAllTooltipTitle')} description={t('dashboard.viewAllTooltipDesc')}>
            <span className="inline-flex">
              <Link to={ROUTES.SUPER_ADMIN_ORGANIZATIONS} className="text-xs text-primary-600 hover:underline">
                {t('dashboard.viewAll')}
              </Link>
            </span>
          </Tooltip>
        </div>
        {loading ? (
          <LoadingState message={t('shared.loading')} className="py-12" spinnerClassName="h-8 w-8" />
        ) : error ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">{t('dashboard.orgsLoadFailed')}</div>
        ) : (data?.recent_organizations?.length ?? 0) === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">{t('dashboard.noOrganizations')}</div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-5 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.name')}</th>
                <th className="px-5 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.owner')}</th>
                <th className="px-5 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.status')}</th>
                <th className="px-5 py-3 text-start text-xs font-medium uppercase tracking-wider text-slate-500">{t('shared.created')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recent_organizations.map((org) => (
                <tr
                  key={org.id}
                  onClick={() => navigate(`/super-admin/organizations/${org.id}`)}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td className="px-5 py-3">
                    <div>
                      <p className="text-sm font-medium text-primary-600 hover:underline">{org.name}</p>
                      <p className="text-xs text-slate-400">{org.slug}</p>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    {org.owner ? (
                      <div>
                        <p className="text-sm text-slate-600">{org.owner.name}</p>
                        {org.owner.email && <p className="text-xs text-slate-400">{org.owner.email}</p>}
                      </div>
                    ) : (
                      <span className="text-sm text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3"><StatusBadge active={org.is_active} /></td>
                  <td className="px-5 py-3 text-sm text-slate-500">
                    {formatDate(org.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
