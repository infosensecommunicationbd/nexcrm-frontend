import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatRow, PeriodFilter, PageHeader, LoadingState, ErrorState } from '../../components';
import { BarChart, DonutChart, HorizontalBarList } from '../../components/charts';
import { resolvePeriod } from '../../components/ui/PeriodFilter';
import marketingService from '../../services/marketingService';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';

const ICONS = {
  megaphone: 'M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 110-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 01-1.44-4.282m3.102.069a18.03 18.03 0 01-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 018.835 2.535M10.34 6.66a23.847 23.847 0 008.835-2.535m0 0A23.74 23.74 0 0018.795 3m.38 1.125a23.91 23.91 0 011.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 001.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 010 3.46',
  bolt: 'M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z',
  dollar: 'M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  percent: 'M9 14l6-6M9.5 9.5h.01M14.5 14.5h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

export default function MarketingAnalytics() {
  const { t: tr } = useTranslation('marketing');
  const [period, setPeriod] = useState(() => resolvePeriod('90d'));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async (p = period) => {
    try {
      setLoading(true);
      setError(null);
      const res = await marketingService.getAnalytics({ months: p.months });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'marketing analytics' }));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { fetchData(period); /* eslint-disable-next-line */ }, [period.months]);

  const t = data?.totals || {};
  const byMonth = useMemo(
    () => (data?.by_month || []).map((m) => ({ label: m.label, spend: Number(m.spend) || 0, revenue: Number(m.revenue) || 0 })),
    [data],
  );
  const revenueByType = useMemo(
    () => (data?.by_type || []).map((r) => ({ label: tr(`enums.campaignType.${r.type}`, { defaultValue: r.type }), value: Number(r.revenue) || 0 })),
    [data],
  );
  const topCampaigns = useMemo(
    () => (data?.top_campaigns || []).map((c) => ({ id: c.id, label: c.name, value: Number(c.revenue) || 0, meta: tr('analytics.conversionsShort', { count: c.conversions }) })),
    [data],
  );

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => fetchData(period)} />;
  if (!data) return null;

  const ctr = t.ctr == null ? '—' : `${(t.ctr * 100).toFixed(2)}%`;
  const roi = t.roi == null ? '—' : `${Math.round(t.roi * 100)}%`;

  const stats = [
    { key: 'campaigns', label: tr('analytics.campaigns'), value: t.campaigns || 0, icon: ICONS.megaphone },
    { key: 'active', label: tr('analytics.active'), value: t.active || 0, icon: ICONS.bolt, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'spend', label: tr('analytics.totalSpend'), value: formatCurrency(t.total_spend || 0), icon: ICONS.dollar, bg: 'bg-amber-50', iconColor: 'text-amber-600' },
    { key: 'revenue', label: tr('fields.revenue'), value: formatCurrency(t.total_revenue || 0), icon: ICONS.dollar, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'ctr', label: 'CTR', value: ctr, icon: ICONS.percent, bg: 'bg-primary-50', iconColor: 'text-primary-600' },
    { key: 'roi', label: 'ROI', value: roi, icon: ICONS.percent, bg: 'bg-violet-50', iconColor: 'text-violet-600' },
  ];

  return (
    <div>
      <PageHeader title={tr('analytics.title')} actions={<PeriodFilter value={period} onChange={setPeriod} />} />

      <StatRow stats={stats} />

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <BarChart
          className="lg:col-span-2"
          title={tr('analytics.spendVsRevenue')}
          subtitle={tr('analytics.byMonth')}
          data={byMonth}
          series={[
            { key: 'spend', label: tr('analytics.spendSeries'), color: '#f59e0b' },
            { key: 'revenue', label: tr('fields.revenue'), color: '#059669' },
          ]}
          formatValue={(v) => formatCurrency(v)}
          emptyHint={tr('analytics.noSpendRevenue')}
        />
        <DonutChart
          title={tr('analytics.revenueByType')}
          subtitle={tr('analytics.revenueByTypeSubtitle')}
          data={revenueByType}
          formatValue={(v) => formatCurrency(v)}
          centerLabel={tr('analytics.revenueCenter')}
          emptyHint={tr('analytics.noCampaignRevenue')}
        />
      </div>

      <div className="mt-6">
        <HorizontalBarList
          title={tr('analytics.topCampaigns')}
          subtitle={tr('analytics.topCampaignsSubtitle')}
          data={topCampaigns}
          formatValue={(v) => formatCurrency(v)}
          emptyHint={tr('analytics.noCampaigns')}
        />
      </div>
    </div>
  );
}
