import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Input, Badge, Card, PageHeader, LoadingState, ErrorState, DataTable } from '../../components';
import { formatCurrency } from '../../utils/formatters';
import financeService from '../../services/financeService';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { DEAL_LIFECYCLE_BADGE_COLOR } from '../../constants/crmOptions';
import { outstandingColor } from '../../constants/financeColors';
import { getErrorMessage } from '../../utils/apiError';
import Tooltip from '../../components/ui/Tooltip';

const TotalRow = ({ label, value, color, bold }) => (
  <div className={`flex justify-between items-center py-1 ${bold ? 'border-t border-slate-300 mt-1 pt-2' : ''}`}>
    <span className={`text-sm ${bold ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>{label}</span>
    <span className={`text-sm font-semibold ${color || 'text-slate-800'}`}>{formatCurrency(value || 0)}</span>
  </div>
);

export default function FinanceSummary() {
  const { t } = useTranslation('finance');
  const lifecycleLabel = (v) => (v ? t(`dealLifecycle.${v}`, { defaultValue: v }) : v);
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchData = useCallback(async () => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true); setError(null);
      const params = {};
      if (debouncedSearch) params.search = debouncedSearch;
      const res = await financeService.getSummary(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setData(res.data);
    } catch (err) { if (myReq !== reqIdRef.current) return; setError(getErrorMessage(err, { action: 'load', entity: t('entities.financialReport') })); } finally { if (myReq === reqIdRef.current) setLoading(false); }
  }, [debouncedSearch]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleExport = () => {
    const deals = data?.deals || [];
    const totals = data?.totals || {};
    const escape = (value) => {
      if (value === null || value === undefined) return '""';
      return `"${String(value).replace(/"/g, '""')}"`;
    };
    const row = (cells) => cells.map(escape).join(',');

    const lines = [];
    // NOTE: this CSV is a client-generated export document; its strings use the
    // active UI language (the recipient's language arguably should govern instead).
    lines.push(row([t('summary.aggregateTotals')]));
    lines.push(row([t('summary.csvSection'), t('summary.csvMetric'), t('summary.csvAmount')]));
    lines.push(row([t('summary.clientSide'), t('summary.totalPoAmount'), totals.total_po_amount ?? 0]));
    lines.push(row([t('summary.clientSide'), t('summary.totalInvoiced'), totals.total_invoiced ?? 0]));
    lines.push(row([t('summary.clientSide'), t('summary.clientPaid'), totals.total_client_paid ?? 0]));
    lines.push(row([t('summary.clientSide'), t('summary.outstandingReceivable'), totals.outstanding_receivable ?? 0]));
    lines.push(row([t('summary.vendorSide'), t('summary.totalVendorCost'), totals.total_vendor_cost ?? 0]));
    lines.push(row([t('summary.vendorSide'), t('summary.vendorPaid'), totals.total_vendor_paid ?? 0]));
    lines.push(row([t('summary.vendorSide'), t('summary.outstandingVendor'), totals.outstanding_vendor ?? 0]));
    lines.push(row([t('summary.profitability'), t('summary.grossMargin'), totals.gross_margin ?? 0]));
    lines.push('');
    lines.push(row([t('summary.dealByDeal')]));
    lines.push(row([t('fields.deal'), t('fields.company'), t('fields.status'), t('summary.poValue'), t('fields.vendorCost'), t('fields.invoiced'), t('summary.clientPaid'), t('summary.receivable'), t('summary.margin'), t('summary.marginPct')]));
    deals.forEach((d) => {
      lines.push(row([
        d.title,
        d.company || '',
        lifecycleLabel(d.lifecycle_status),
        d.total_po_amount ?? 0,
        d.total_vendor_cost ?? 0,
        d.total_invoiced ?? 0,
        d.total_client_paid ?? 0,
        d.outstanding_receivable ?? 0,
        d.gross_margin ?? 0,
        d.margin_pct ?? '',
      ]));
    });
    lines.push(row([
      t('summary.totals'), '', '',
      totals.total_po_amount ?? 0,
      totals.total_vendor_cost ?? 0,
      totals.total_invoiced ?? 0,
      totals.total_client_paid ?? 0,
      totals.outstanding_receivable ?? 0,
      totals.gross_margin ?? 0,
      '',
    ]));

    const csv = lines.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const deals = useMemo(() => data?.deals || [], [data]);
  const totals = data?.totals || {};

  // Client-side sort — the full filtered set is already loaded, so sorting is
  // instant and needs no extra request.
  const sortedDeals = useMemo(() => {
    if (!sortBy) return deals;
    const arr = [...deals];
    arr.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return sortOrder === 'asc' ? av - bv : bv - av;
      return sortOrder === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
    return arr;
  }, [deals, sortBy, sortOrder]);

  if (loading) return <><PageHeader title={t('module.summary')} /><LoadingState /></>;
  if (error) return <><PageHeader title={t('module.summary')} /><ErrorState message={error} onRetry={fetchData} /></>;

  const columns = [
    { key: 'title', label: t('fields.deal'), render: (v, d) => <Tooltip title={t('summary.openDeal')} description={t('summary.openDealDescription')}><button className="text-primary-600 hover:underline font-medium" onClick={(e) => { e.stopPropagation(); navigate(`/deals/${d.id}`); }}>{v}</button></Tooltip> },
    { key: 'company', label: t('fields.company'), render: (v) => v || '—' },
    { key: 'lifecycle_status', label: t('fields.status'), render: (v) => <Badge color={DEAL_LIFECYCLE_BADGE_COLOR[v]}>{lifecycleLabel(v)}</Badge> },
    { key: 'total_po_amount', label: t('summary.poValue'), render: (v) => formatCurrency(v) },
    { key: 'total_vendor_cost', label: t('fields.vendorCost'), render: (v) => formatCurrency(v) },
    { key: 'total_invoiced', label: t('fields.invoiced'), render: (v) => formatCurrency(v) },
    { key: 'total_client_paid', label: t('summary.clientPaid'), render: (v) => formatCurrency(v) },
    { key: 'outstanding_receivable', label: t('summary.receivable'), render: (v) => formatCurrency(v) },
    { key: 'gross_margin', label: t('summary.margin'), render: (v) => <span className={(v ?? 0) >= 0 ? 'text-green-600' : 'text-red-600'}>{formatCurrency(v)}</span> },
    { key: 'margin_pct', label: t('summary.marginPct'), render: (v) => (v == null ? <span className="text-slate-400">—</span> : <span className={v >= 0 ? 'text-green-600' : 'text-red-600'}>{v}%</span>) },
  ];

  return (
    <div>
      <PageHeader title={t('module.summary')} />

      <div className="flex gap-2 mt-4 mb-4 items-center">
        <Input placeholder={t('summary.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <Tooltip title={t('summary.exportCsvTitle')} description={t('summary.exportCsvDescription')}>
          <span className="inline-flex ms-auto">
            <Button variant="secondary" onClick={handleExport} disabled={!data || deals.length === 0}>
              {t('actions.exportCsv')}
            </Button>
          </span>
        </Tooltip>
      </div>

      {/* Totals Card */}
      <Card>
        <h3 className="text-lg font-semibold text-slate-800 mb-3">{t('summary.aggregateTotals')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">{t('summary.clientSide')}</p>
            <TotalRow label={t('summary.totalPoAmount')} value={totals.total_po_amount} />
            <TotalRow label={t('summary.totalInvoiced')} value={totals.total_invoiced} />
            <TotalRow label={t('summary.clientPaid')} value={totals.total_client_paid} />
            <TotalRow label={t('summary.outstandingReceivable')} value={totals.outstanding_receivable} color={outstandingColor(totals.outstanding_receivable)} bold />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">{t('summary.vendorSide')}</p>
            <TotalRow label={t('summary.totalVendorCost')} value={totals.total_vendor_cost} />
            <TotalRow label={t('summary.vendorPaid')} value={totals.total_vendor_paid} />
            <TotalRow label={t('summary.outstandingVendor')} value={totals.outstanding_vendor} color={outstandingColor(totals.outstanding_vendor)} bold />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">{t('summary.profitability')}</p>
            <TotalRow label={t('summary.totalInvoiced')} value={totals.total_invoiced} />
            <TotalRow label={t('summary.totalVendorCost')} value={totals.total_vendor_cost} />
            <TotalRow label={t('summary.grossMargin')} value={totals.gross_margin} color={(totals.gross_margin ?? 0) >= 0 ? 'text-green-600' : 'text-red-600'} bold />
          </div>
        </div>
      </Card>

      {/* Deal-by-Deal Summary */}
      <div className="mt-4">
        <h3 className="text-lg font-semibold text-slate-800 mb-3">{t('summary.dealByDeal')}</h3>
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={sortedDeals}
            emptyMessage={t('summary.empty')}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
            hideToolbar
          />
        </div>
        {deals.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-end gap-x-6 gap-y-1 rounded-lg bg-slate-50 px-4 py-2 text-sm">
            <span className="font-semibold text-slate-700">{t('summary.totals')}</span>
            <span className="text-slate-500">{t('summary.footerPo')} <span className="font-semibold text-slate-800">{formatCurrency(totals.total_po_amount)}</span></span>
            <span className="text-slate-500">{t('summary.footerVendor')} <span className="font-semibold text-slate-800">{formatCurrency(totals.total_vendor_cost)}</span></span>
            <span className="text-slate-500">{t('summary.footerInvoiced')} <span className="font-semibold text-slate-800">{formatCurrency(totals.total_invoiced)}</span></span>
            <span className="text-slate-500">{t('summary.footerPaid')} <span className="font-semibold text-slate-800">{formatCurrency(totals.total_client_paid)}</span></span>
            <span className="text-slate-500">{t('summary.footerReceivable')} <span className="font-semibold text-slate-800">{formatCurrency(totals.outstanding_receivable)}</span></span>
            <span className="text-slate-500">{t('summary.footerMargin')} <span className={`font-semibold ${(totals.gross_margin ?? 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(totals.gross_margin)}</span></span>
          </div>
        )}
      </div>
    </div>
  );
}
