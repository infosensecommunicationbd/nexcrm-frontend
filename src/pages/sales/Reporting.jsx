import { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Button, StatRow, PeriodFilter, LoadingState, ErrorState } from '../../components';
import { AdvancedDashboardChart, BarChart, DonutChart, HorizontalBarList, FunnelChart } from '../../components/charts';
import { CHART_COLORS } from '../../components/charts/palette';
import { resolvePeriod } from '../../components/ui/PeriodFilter';
import salesService from '../../services/salesService';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency, capitalize } from '../../utils/formatters';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { exportRowsToCsv } from '../../utils/exportCsv';
import { ROUTES } from '../../constants/routes';
import { useTranslation } from 'react-i18next';
import { ICONS, funnelStages } from './salesChartConstants';
import useAuth from '../../hooks/useAuth';
import QuotaEditorModal from './QuotaEditorModal';
import SavedReportsMenu from './SavedReportsMenu';

// Persist the chosen report window so a bookmarked link (or a return visit)
// reopens the same range. The URL is the source of truth; localStorage is the
// fallback when no querystring is present.
const PERIOD_STORAGE_KEY = 'nexcrm_sales_report_period';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Build a {from,to,months,presetId} window from a loosely-typed source
// (URL params or a parsed localStorage blob), guarding every field so a stale
// or hand-edited value can never crash the page — fall back to the default.
function periodFromSource(src) {
  if (!src) return null;
  // A named preset (e.g. '90d') round-trips through resolvePeriod, which already
  // falls back to its default for an unknown id.
  if (src.presetId) return resolvePeriod(src.presetId);
  if (ISO_DATE.test(src.from || '') && ISO_DATE.test(src.to || '')) {
    const months = Number(src.months);
    return {
      from: src.from,
      to: src.to,
      months: Number.isFinite(months) && months > 0 ? Math.min(24, Math.round(months)) : 6,
      presetId: null,
    };
  }
  return null;
}

// Resolve the initial period from (1) the URL querystring, then (2) localStorage,
// then (3) the 90d default. Reads the live URL once at mount so a bookmark wins.
function readInitialPeriod() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = periodFromSource({
      presetId: params.get('period'),
      from: params.get('from'),
      to: params.get('to'),
      months: params.get('months'),
    });
    if (fromUrl) return fromUrl;
    const raw = window.localStorage.getItem(PERIOD_STORAGE_KEY);
    if (raw) {
      const fromStore = periodFromSource(JSON.parse(raw));
      if (fromStore) return fromStore;
    }
  } catch {
    // Ignore malformed URL/storage and fall through to the default.
  }
  return resolvePeriod('90d');
}

export default function Reporting() {
  const { t } = useTranslation('sales');
  const navigate = useNavigate();
  const { user } = useAuth();
  usePageTitle(t('reporting.title'));
  const [, setSearchParams] = useSearchParams();
  const [period, setPeriod] = useState(readInitialPeriod);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [quotaOpen, setQuotaOpen] = useState(false);

  // Only org owners/admins (and super-admins) can set quotas — matches the
  // backend write gate (role:super-admin,organization).
  const roleSlug = user?.role?.slug || user?.role || '';
  const canEditQuotas = ['organization', 'super-admin'].includes(roleSlug);

  const fetchData = async (p = period) => {
    try {
      setLoading(true);
      setError(null);
      const res = await salesService.getReports({ from: p.from, to: p.to, months: p.months });
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('reporting.entityName') }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(period); /* eslint-disable-next-line */ }, [period.from, period.to, period.months]);

  // Mirror the active window into the URL + localStorage so a bookmark / reload
  // reopens it. A preset persists as ?period=<id>; a custom range as ?from&to.
  useEffect(() => {
    const next = period.presetId
      ? { period: period.presetId }
      : { from: period.from, to: period.to, months: String(period.months) };
    setSearchParams(next, { replace: true });
    try {
      window.localStorage.setItem(PERIOD_STORAGE_KEY, JSON.stringify({
        from: period.from,
        to: period.to,
        months: period.months,
        presetId: period.presetId ?? null,
      }));
    } catch {
      // Storage unavailable (private mode / quota) — URL still carries the state.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period.from, period.to, period.months, period.presetId]);

  // Apply a saved report's window (validated again here so a malformed payload
  // can never set a broken range).
  const applyPeriod = (p) => {
    const resolved = periodFromSource(p);
    if (resolved) setPeriod(resolved);
  };

  const c = data?.conversion || {};
  const totals = data?.totals || {};
  const winRateApprox = !!c.win_rate_approximate;
  const winRate = c.win_rate == null ? '—' : `${winRateApprox ? '~' : ''}${Math.round(c.win_rate * 100)}%`;

  const wonSeries = useMemo(() => (data?.won_by_month || []).map((p) => ({ label: p.label, value: p.value })), [data]);

  const createdVsWon = useMemo(
    () => (data?.won_by_month || []).map((m) => ({ label: m.label, created: m.created || 0, won: m.count || 0 })),
    [data],
  );

  const ownerRows = useMemo(
    () => (data?.deals_by_owner || []).map((r) => {
      // When a quota exists for this rep in the period, show attainment
      // (won value ÷ quota) alongside the deal count.
      const hasQuota = r.quota != null && Number(r.quota) > 0;
      const pct = hasQuota ? Math.round((Number(r.attainment) || 0) * 100) : null;
      const attainmentText = hasQuota
        ? t('reporting.attainment', { pct, quota: formatCurrency(r.quota), won: formatCurrency(r.won_value || 0) })
        : null;
      const dealsText = t('dashboard.deals', { count: r.count });
      return {
        label: r.owner,
        value: Number(r.value) || 0,
        ownerId: r.owner_id ?? null,
        meta: attainmentText ? `${dealsText} · ${attainmentText}` : dealsText,
      };
    }),
    [data, t],
  );

  const sourceData = useMemo(
    // Carry the raw `source` key so a slice click can drill to /leads?source=<key>.
    () => Object.entries(data?.leads_by_source || {}).map(([source, value]) => ({ label: source, value, source })),
    [data],
  );

  const funnelRows = useMemo(() => funnelStages(data?.leads_by_stage), [data]);

  const winLossData = useMemo(
    () => [
      { label: t('reporting.won'), value: c.deals_won || 0, color: '#059669' },
      { label: t('reporting.lost'), value: c.deals_lost || 0, color: '#dc2626' },
    ],
    [c.deals_won, c.deals_lost, t],
  );

  const handleExport = () => {
    // Flatten the fetched aggregates into one tidy CSV (metric / dimension / count / value).
    const rows = [];
    (data?.deals_by_owner || []).forEach((r) => rows.push({ metric: t('reporting.dealsByOwner'), dimension: r.owner, count: r.count, value: r.value }));
    (data?.deals_by_stage || []).forEach((r) => rows.push({ metric: t('reporting.dealsByStage'), dimension: capitalize(r.stage), count: r.count, value: r.value }));
    (data?.won_by_month || []).forEach((m) => rows.push({ metric: t('reporting.wonByMonth'), dimension: m.label, count: m.count, value: m.value }));
    Object.entries(data?.leads_by_source || {}).forEach(([source, count]) => rows.push({ metric: t('reporting.leadsBySource'), dimension: source, count, value: '' }));
    const columns = [
      { key: 'metric', label: t('reporting.csvMetric') },
      { key: 'dimension', label: t('reporting.csvDimension') },
      { key: 'count', label: t('reporting.csvCount') },
      { key: 'value', label: t('reporting.csvValue') },
    ];
    exportRowsToCsv(rows, columns, 'sales-report');
  };

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => fetchData(period)} />;
  if (!data) return null;

  const stats = [
    { key: 'leads', label: t('reporting.leadsCreated'), value: c.leads_created || 0, icon: ICONS.users },
    { key: 'created', label: t('reporting.dealsCreated'), value: c.deals_created || 0, icon: ICONS.plus },
    { key: 'won', label: t('reporting.dealsWon'), value: c.deals_won || 0, icon: ICONS.won, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    { key: 'winrate', label: t('reporting.winRate'), value: winRate, subtitle: winRateApprox ? t('reporting.approx') : undefined, icon: ICONS.percent },
    { key: 'wonvalue', label: t('reporting.wonRevenue'), value: formatCurrency(totals.won_value || 0), icon: ICONS.dollar },
    // Pipeline is a point-in-time snapshot (current open deals), not period-filtered
    // like the other tiles — call that out so it isn't read as a range figure.
    { key: 'pipeline', label: t('reporting.openPipeline'), value: formatCurrency(totals.pipeline_value || 0), subtitle: t('reporting.openDealsSuffix', { count: totals.open_deals || 0 }), icon: ICONS.pipeline },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <PeriodFilter value={period} onChange={setPeriod} />
        <SavedReportsMenu currentPeriod={period} onApply={applyPeriod} />
        {canEditQuotas ? (
          <Button variant="secondary" onClick={() => setQuotaOpen(true)}>{t('reporting.setQuotas')}</Button>
        ) : null}
        <Button variant="secondary" onClick={handleExport}>{t('common:actions.export')}</Button>
      </div>

      <StatRow stats={stats} />

      {/* Created vs won + win/loss split */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BarChart
          className="lg:col-span-2"
          title={t('reporting.createdVsWon')}
          subtitle={t('reporting.monthlyCounts')}
          data={createdVsWon}
          series={[
            { key: 'created', label: t('reporting.created'), color: CHART_COLORS[0] },
            { key: 'won', label: t('reporting.won'), color: '#059669' },
          ]}
          formatValue={(v) => String(v)}
          emptyHint={t('reporting.noDealActivity')}
        />
        <DonutChart
          title={t('reporting.winLoss')}
          subtitle={t('reporting.decidedDealsInRange')}
          data={winLossData}
          centerLabel={t('reporting.decided')}
          formatValue={(v) => String(v)}
          emptyHint={t('reporting.noClosedDeals')}
        />
      </div>

      {/* Won revenue trend + deals by owner */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdvancedDashboardChart
          title={t('reporting.wonRevenueByMonth')}
          subtitle={t('reporting.closedWonDealValue')}
          series={wonSeries}
          color="primary"
          formatValue={(v) => formatCurrency(v)}
          emptyHint={t('reporting.noWonDealsYet')}
        />
        <HorizontalBarList
          title={t('reporting.dealsByOwner')}
          subtitle={t('reporting.dealsByOwnerSubtitle')}
          data={ownerRows}
          formatValue={(v) => formatCurrency(v)}
          emptyHint={t('reporting.noDealsInPeriod')}
          // Owner rows carry an id when assigned → drill to that rep's deals;
          // Unassigned rows (no id) fall back to the full deals list.
          onItemClick={(r) => navigate(r.ownerId ? `${ROUTES.DEALS}?assigned_to=${r.ownerId}` : ROUTES.DEALS)}
        />
      </div>

      {/* Leads by source + lead funnel (lead analytics live here only) */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DonutChart
          title={t('reporting.leadsBySource')}
          subtitle={t('reporting.leadsBySourceSubtitle')}
          data={sourceData}
          centerLabel={t('reporting.centerLeads')}
          emptyHint={t('reporting.noLeadsYet')}
          onItemClick={(s) => navigate(`${ROUTES.LEADS}?source=${encodeURIComponent(s.source)}`)}
        />
        <FunnelChart
          title={t('reporting.leadPipeline')}
          subtitle={t('reporting.leadsByStage')}
          stages={funnelRows}
          emptyHint={t('reporting.noLeadsYet')}
          onItemClick={(s) => navigate(`${ROUTES.LEADS}?stage=${encodeURIComponent(s.stage)}`)}
        />
      </div>

      {/* Meetings */}
      <div className="mt-4">
        <Card>
          <h3 className="mb-1 text-sm font-semibold text-slate-900">{t('reporting.meetings')}</h3>
          <p className="mb-4 text-xs text-slate-500">{t('reporting.meetingsBookedInRange')}</p>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-2xl font-bold text-slate-900">{data.meetings?.total || 0}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('reporting.totalMeetings')}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-2xl font-bold text-slate-900">{data.meetings?.self_booked || 0}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('reporting.selfBooked')}</p>
            </div>
          </div>
        </Card>
      </div>

      {canEditQuotas ? (
        <QuotaEditorModal
          isOpen={quotaOpen}
          onClose={() => setQuotaOpen(false)}
          period={data?.quota_period || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`}
          onSaved={() => fetchData(period)}
        />
      ) : null}
    </div>
  );
}
