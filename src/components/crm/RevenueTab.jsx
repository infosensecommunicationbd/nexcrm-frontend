import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Badge, Card, Table, EmptyState, ErrorState, StatRow, RelatedRecordsCard, FieldRow } from '../../components';
import { BarChart } from '../charts';
import { useToast } from '../ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { formatCurrency, formatDate, todayInput } from '../../utils/formatters';
import { DEAL_STAGE_LABELS, DEAL_STAGE_BADGE_COLOR } from '../../constants/crmOptions';
import { INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS, outstandingColor } from '../../constants/financeColors';

// Tab-bar icon for the Revenue tab — exported so every detail page uses the same path.
export const REVENUE_ICON = 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z';

// SVG path strings for the stat tiles + section headers (same set the detail pages use).
const ICONS = {
  revenue: REVENUE_ICON,
  deals: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  won: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
  invoices: 'M9 14h6m-6-4h6m2 9l-3-2-3 2-3-2-3 2V5a2 2 0 012-2h10a2 2 0 012 2v14z',
  collected: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  outstanding: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  subscriptions: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  quotes: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
};

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Accept either the API envelope ({ success, message, data }) or the bare summary.
const unwrap = (res) => {
  if (res && typeof res === 'object' && res.data && typeof res.data === 'object' && !Array.isArray(res.data)) return res.data;
  return res && typeof res === 'object' ? res : {};
};

// Deal-linked invoices open the Finance invoice document; subscription-only
// invoices fall back to the subscription's Invoices tab. Anything else is not linkable.
const invoiceHref = (inv) => {
  if (inv?.deal_id && inv?.id) return `/finance/invoices/${inv.deal_id}/${inv.id}`;
  if (inv?.subscription_id) return `/products/subscriptions/${inv.subscription_id}`;
  return null;
};

const isOverdue = (inv, today) =>
  inv?.status === 'overdue'
  || (!!inv?.due_date && num(inv.balance) > 0 && String(inv.due_date).slice(0, 10) < today && !['paid', 'cancelled', 'draft'].includes(inv?.status));

function RevenueSkeleton() {
  const { t } = useTranslation('records');
  return (
    <div className="space-y-3" aria-busy="true" aria-label={t('revenue.loading')}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-sm">
            <div className="h-5 w-20 animate-pulse rounded bg-slate-200" />
            <div className="mt-1.5 h-3 w-14 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="h-56 animate-pulse rounded-xl border border-slate-200/90 bg-slate-50" />
          <div className="h-40 animate-pulse rounded-xl border border-slate-200/90 bg-slate-50" />
        </div>
        <div className="space-y-3">
          <div className="h-48 animate-pulse rounded-xl border border-slate-200/90 bg-slate-50" />
          <div className="h-24 animate-pulse rounded-xl border border-slate-200/90 bg-slate-50" />
        </div>
      </div>
    </div>
  );
}

/**
 * RevenueTab — the shared "Revenue" tab for CRM record detail pages (Contact,
 * Company, and Client via its linked contact). Renders the financial-summary
 * contract served by `GET /{contacts|companies}/{id}/financial-summary`:
 *
 *   { currency, deals{ total, open, won, lost, pipeline_value, won_value, lost_value, avg_won_value, win_rate },
 *     quotes{ total, open, open_value, accepted, accepted_value }, subscriptions{ active, mrr },
 *     invoices{ total, invoiced, paid, outstanding, overdue_amount, overdue_count }, lifetime_value,
 *     won_by_month[{ month, label, value, count }], recent_invoices[…], open_deals[…] }
 *
 * Props:
 *  - fetcher          () => Promise — resolves to the API envelope ({ data }) or the bare summary
 *  - currencyFallback string — used when the payload carries no `currency` (default 'USD')
 *  - emptyHint        string — honest empty-state copy when the record has no revenue at all
 *  - fetchKey         any (optional) — changing it re-runs the fetcher; pass the record id
 *
 * Every key is optional at runtime — a missing block renders as zero rather
 * than crashing the tab, so the page degrades gracefully while the backend ships.
 */
export default function RevenueTab({ fetcher, currencyFallback = 'USD', emptyHint, fetchKey }) {
  const { t } = useTranslation('records');
  const resolvedEmptyHint = emptyHint ?? t('revenue.noRevenueHint');
  const navigate = useNavigate();
  const toast = useToast();
  // Refs keep `load` stable even when the page passes an inline arrow fetcher /
  // a per-render toast object — otherwise the effect would refetch every render.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const requestId = useRef(0);

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetcherRef.current?.();
      if (id !== requestId.current) return; // stale: key changed or unmounted
      setSummary(unwrap(res));
    } catch (err) {
      if (id !== requestId.current) return;
      const msg = getErrorMessage(err, { action: 'load', entity: 'revenue' });
      setError(msg);
      toastRef.current?.error?.(msg);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, [load, fetchKey]);

  if (loading) return <RevenueSkeleton />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const s = summary || {};
  const deals = s.deals || {};
  const invoices = s.invoices || {};
  const subs = s.subscriptions || {};
  const quotes = s.quotes || {};
  const currency = s.currency || currencyFallback || 'USD';
  const money = (v) => formatCurrency(num(v), currency);
  const wonByMonth = Array.isArray(s.won_by_month) ? s.won_by_month : [];
  const openDeals = Array.isArray(s.open_deals) ? s.open_deals : [];
  const recentInvoices = Array.isArray(s.recent_invoices) ? s.recent_invoices : [];
  const today = todayInput();

  const hasAnything = num(deals.total) > 0 || num(invoices.total) > 0 || num(quotes.total) > 0 || num(subs.active) > 0
    || openDeals.length > 0 || recentInvoices.length > 0 || wonByMonth.some((m) => num(m.value) > 0);
  if (!hasAnything) {
    return (
      <Card className="!p-3">
        <EmptyState icon={ICONS.revenue} title={t('revenue.noRevenueYet')} description={resolvedEmptyHint} />
      </Card>
    );
  }

  const winRate = deals.win_rate == null ? null : Math.round(num(deals.win_rate));
  const invoiceTotal = Math.max(num(invoices.total), recentInvoices.length);
  const overdueCount = num(invoices.overdue_count);

  const tiles = [
    { key: 'won', label: t('revenue.wonRevenue'), value: money(deals.won_value), subtitle: `${t('revenue.wonCount', { count: num(deals.won) })}${winRate != null ? t('revenue.winRateSuffix', { rate: winRate }) : ''}`, icon: ICONS.won, bg: 'bg-amber-50', iconColor: 'text-amber-600' },
    { key: 'pipeline', label: t('revenue.pipeline'), value: money(deals.pipeline_value), subtitle: t('revenue.openCount', { count: num(deals.open) }), icon: ICONS.deals, bg: 'bg-primary-50', iconColor: 'text-primary-700' },
    { key: 'invoiced', label: t('revenue.invoiced'), value: money(invoices.invoiced), subtitle: t('revenue.invoices', { count: invoiceTotal }), icon: ICONS.invoices, bg: 'bg-orange-50', iconColor: 'text-orange-600' },
    { key: 'collected', label: t('revenue.collected'), value: money(invoices.paid ?? s.lifetime_value), subtitle: t('revenue.lifetimeValue'), icon: ICONS.collected, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
    {
      key: 'outstanding',
      label: t('revenue.outstanding'),
      value: money(invoices.outstanding),
      subtitle: overdueCount > 0
        ? <span className="font-medium text-rose-600">{t('revenue.overdueSummary', { count: overdueCount, amount: money(invoices.overdue_amount) })}</span>
        : t('revenue.nothingOverdue'),
      icon: ICONS.outstanding,
      bg: 'bg-rose-50',
      iconColor: 'text-rose-600',
    },
    { key: 'mrr', label: t('revenue.activeMrr'), value: money(subs.mrr), subtitle: t('revenue.activeCount', { count: num(subs.active) }), icon: ICONS.subscriptions, bg: 'bg-violet-50', iconColor: 'text-violet-600' },
  ];

  const invoiceColumns = [
    {
      key: 'invoice_number',
      label: t('revenue.invoiceNumber'),
      render: (v, row) => {
        const href = invoiceHref(row);
        const text = v || `#${row.id}`;
        return href
          ? <button type="button" onClick={(e) => { e.stopPropagation(); navigate(href); }} className="font-medium text-primary-600 hover:underline">{text}</button>
          : <span className="font-medium text-slate-800">{text}</span>;
      },
    },
    { key: 'invoice_date', label: t('revenue.date'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'due_date', label: t('revenue.due'), render: (v, row) => (v ? <span className={isOverdue(row, today) ? 'font-medium text-rose-600' : ''}>{formatDate(v)}</span> : '—') },
    { key: 'amount', label: t('revenue.amount'), render: (v) => money(v) },
    { key: 'paid', label: t('revenue.paid'), render: (v) => money(v) },
    { key: 'balance', label: t('revenue.balance'), render: (v) => <span className={`font-medium ${outstandingColor(num(v))}`}>{money(v)}</span> },
    { key: 'status', label: t('revenue.status'), render: (v) => <Badge color={INVOICE_STATUS_COLORS[v] || 'gray'}>{INVOICE_STATUS_LABELS[v] || v || '—'}</Badge> },
  ];

  return (
    <div className="space-y-3">
      <StatRow stats={tiles} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-3 lg:col-span-2">
          <BarChart
            title={t('revenue.wonRevenue')}
            subtitle={t('revenue.last12Months')}
            data={wonByMonth.map((m) => ({ label: m.label || m.month || '', value: num(m.value) }))}
            series={[{ key: 'value', label: t('revenue.wonRevenue') }]}
            formatValue={(v) => formatCurrency(v, currency)}
            emptyHint={t('revenue.noWonDeals')}
            height={200}
          />

          <Card className="!p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('revenue.recentInvoices')}</h3>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600">{invoiceTotal}</span>
              </div>
              {recentInvoices.length > 0 && (
                <span className="text-[11px] text-slate-400">{t('revenue.newestOf', { shown: recentInvoices.length, total: invoiceTotal })}</span>
              )}
            </div>
            {recentInvoices.length > 0 ? (
              <Table
                columns={invoiceColumns}
                data={recentInvoices}
                onRowClick={(row) => { const href = invoiceHref(row); if (href) navigate(href); }}
              />
            ) : (
              <p className="py-2 text-xs text-slate-400">{t('revenue.noInvoicesYet')}</p>
            )}
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-3">
          <RelatedRecordsCard
            title={t('revenue.openDeals')} count={num(deals.open)} icon={ICONS.deals}
            items={openDeals}
            onItemClick={(d) => navigate(`/deals/${d.id}`)}
            emptyText={t('revenue.noOpenDeals')}
            renderItem={(d) => (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-800">{d.title}</p>
                  <span className="shrink-0 text-xs font-medium text-slate-700">{money(d.value)}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  <Badge color={DEAL_STAGE_BADGE_COLOR[d.stage] || 'gray'}>{DEAL_STAGE_LABELS[d.stage] || d.stage || '—'}</Badge>
                  {d.expected_close_date && <span>{t('revenue.closeDate', { date: formatDate(d.expected_close_date) })}</span>}
                  {d.assigned_to?.name && <span>· {d.assigned_to.name}</span>}
                </div>
              </div>
            )}
          />

          <Card className="!p-3">
            <div className="mb-2 flex items-center gap-1.5">
              <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d={ICONS.quotes} />
              </svg>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('revenue.quotes')}</h3>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600">{num(quotes.total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <FieldRow label={t('revenue.open')} value={`${num(quotes.open)} · ${money(quotes.open_value)}`} />
              <FieldRow label={t('revenue.accepted')} value={`${num(quotes.accepted)} · ${money(quotes.accepted_value)}`} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
