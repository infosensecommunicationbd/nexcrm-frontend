import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Badge, Button, StatRow, PeriodFilter, LoadingState, ErrorState } from '../../components';
import { AdvancedDashboardChart, HorizontalBarList } from '../../components/charts';
import { resolvePeriod } from '../../components/ui/PeriodFilter';
import salesService from '../../services/salesService';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency, formatDistanceToNow, capitalize } from '../../utils/formatters';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import { ICONS } from './salesChartConstants';

// Activity subject types (class_basename) → their detail route. Used to make
// "Recent activity" rows clickable to the underlying record.
const ACTIVITY_ROUTES = {
  Deal: ROUTES.DEAL_DETAILS,
  Lead: ROUTES.LEAD_DETAILS,
  Contact: ROUTES.CONTACT_DETAILS,
  Company: ROUTES.COMPANY_DETAILS,
  Project: ROUTES.PROJECT_DETAILS,
  Task: ROUTES.TASK_DETAILS,
  Ticket: ROUTES.TICKET_DETAILS,
};

export default function SalesDashboard() {
  const { t } = useTranslation('sales');
  const navigate = useNavigate();
  usePageTitle(t('dashboard.title'));
  const [period, setPeriod] = useState(() => resolvePeriod('30d'));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async (p = period) => {
    try {
      setLoading(true);
      setError(null);
      const res = await salesService.getDashboard({ from: p.from, to: p.to, months: p.months });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('dashboard.entityName') }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(period); /* eslint-disable-next-line */ }, [period.from, period.to, period.months]);

  const kpis = data?.kpis || {};
  // When the org has no deals.lost_date column the backend flags win rate / lost
  // count as approximate (updated_at fallback). Signal that rather than implying exactness.
  const winRateApprox = !!kpis.lost_count_approximate;
  const winRate = kpis.win_rate == null ? '—' : `${winRateApprox ? '~' : ''}${Math.round(kpis.win_rate * 100)}%`;

  const revenueSeries = useMemo(
    () => (data?.won_revenue_series || []).map((p) => ({ label: p.label, value: p.value })),
    [data],
  );

  const pipelineStageRows = useMemo(() => {
    const valueMap = data?.pipeline_by_stage?.value || {};
    const countMap = data?.pipeline_by_stage?.count || {};
    // Carry the raw `stage` key so a row click can drill to /deals?stage=<key>.
    return Object.entries(valueMap).map(([stage, value]) => ({
      stage,
      label: capitalize(stage),
      value: Number(value) || 0,
      meta: t('dashboard.deals', { count: countMap[stage] || 0 }),
    }));
  }, [data]);

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => fetchData(period)} />;
  if (!data) return null;

  const stats = [
    { key: 'pipeline', label: t('dashboard.openPipeline'), value: formatCurrency(kpis.pipeline_value || 0), subtitle: t('dashboard.openDeals', { count: kpis.open_deals || 0 }), icon: ICONS.pipeline, onClick: () => navigate(ROUTES.DEALS) },
    { key: 'won', label: t('dashboard.wonPeriod'), value: formatCurrency(kpis.won_value || 0), subtitle: t('dashboard.wonCount', { count: kpis.won_count || 0 }), icon: ICONS.won, bg: 'bg-emerald-50', iconColor: 'text-emerald-600', onClick: () => navigate(`${ROUTES.DEALS}?stage=won`) },
    { key: 'winrate', label: t('dashboard.winRate'), value: winRate, subtitle: winRateApprox ? t('dashboard.lostApprox', { count: kpis.lost_count || 0 }) : t('dashboard.lostCount', { count: kpis.lost_count || 0 }), icon: ICONS.percent },
    { key: 'avg', label: t('dashboard.avgDealSize'), value: formatCurrency(kpis.avg_deal_size || 0), icon: ICONS.dollar },
    { key: 'created', label: t('dashboard.dealsCreated'), value: kpis.deals_created || 0, subtitle: t('dashboard.thisPeriod'), icon: ICONS.plus, onClick: () => navigate(ROUTES.DEALS) },
    { key: 'meetings', label: t('dashboard.meetingsBooked'), value: kpis.meetings_booked || 0, subtitle: t('dashboard.thisPeriod'), icon: ICONS.calendar, onClick: () => navigate(ROUTES.MEETINGS) },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <PeriodFilter value={period} onChange={setPeriod} />
        <Button variant="secondary" onClick={() => navigate(ROUTES.DEALS)}>{t('dashboard.viewDeals')}</Button>
      </div>

      <StatRow stats={stats} />

      {/* Won revenue trend + open pipeline by stage (operational view) */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AdvancedDashboardChart
            title={t('dashboard.wonRevenue')}
            subtitle={t('dashboard.wonRevenueSubtitle')}
            series={revenueSeries}
            color="emerald"
            formatValue={(v) => formatCurrency(v)}
            emptyHint={t('dashboard.noWonDealsInRange')}
          />
        </div>
        <HorizontalBarList
          title={t('dashboard.openPipelineByStage')}
          subtitle={t('dashboard.openPipelineSubtitle')}
          data={pipelineStageRows}
          formatValue={(v) => formatCurrency(v)}
          emptyHint={t('dashboard.noOpenPipeline')}
          onItemClick={(r) => navigate(`${ROUTES.DEALS}?stage=${encodeURIComponent(r.stage)}`)}
        />
      </div>

      {/* Top open deals + recently created deals */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('dashboard.topOpenDeals')}</h3>
          {(data.top_deals || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t('dashboard.noOpenDeals')}</p>
          ) : (
            <div className="space-y-1">
              {data.top_deals.map((d) => (
                <button
                  key={d.id}
                  onClick={() => navigate(ROUTES.DEAL_DETAILS.replace(':id', d.id))}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border-b border-slate-100 px-2 py-2 text-left last:border-0 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{d.title}</p>
                    <p className="truncate text-xs text-slate-400">{d.company || t('dashboard.noCompany')} · {d.assigned_to || t('dashboard.unassigned')}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-slate-900">{formatCurrency(d.value)}</span>
                    <Badge color="gray">{capitalize(d.stage)}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('dashboard.recentlyCreatedDeals')}</h3>
          {(data.recent_deals || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t('dashboard.noDealsCreated')}</p>
          ) : (
            <div className="space-y-1">
              {data.recent_deals.map((d) => (
                <button
                  key={d.id}
                  onClick={() => navigate(ROUTES.DEAL_DETAILS.replace(':id', d.id))}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border-b border-slate-100 px-2 py-2 text-left last:border-0 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{d.title}</p>
                    <p className="truncate text-xs text-slate-400">{d.company || t('dashboard.noCompany')} · {d.assigned_to || t('dashboard.unassigned')}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-slate-900">{formatCurrency(d.value)}</span>
                    <Badge color="gray">{capitalize(d.stage)}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent activity (current user) */}
      <div className="mt-4">
        <Card>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('dashboard.recentActivity')}</h3>
          {(data.activities || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t('dashboard.noRecentActivity')}</p>
          ) : (
            <ul className="space-y-1">
              {data.activities.slice(0, 8).map((a) => {
                const route = a.subject_type && a.subject_id ? ACTIVITY_ROUTES[a.subject_type] : null;
                const inner = (
                  <>
                    <span className="truncate text-slate-600">{a.description || a.action}</span>
                    <span className="shrink-0 text-xs text-slate-400">{formatDistanceToNow(a.created_at)}</span>
                  </>
                );
                return (
                  <li key={a.id} className="border-b border-slate-100 last:border-0">
                    {route ? (
                      <button
                        type="button"
                        onClick={() => navigate(route.replace(':id', a.subject_id))}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        {inner}
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-3 py-2 text-sm">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
