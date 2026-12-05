import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Badge, Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import QuoteSettingsModal from '../../components/products/QuoteSettingsModal';
import SendQuoteEmailModal from '../../components/products/SendQuoteEmailModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import quoteService from '../../services/quoteService';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { deleted, duplicated, sent } from '../../constants/messages';
import { QUOTE_STATUS_OPTIONS, QUOTE_STATUS_BADGE_COLOR, withAllOption } from '../../constants/crmOptions';

const STATUSES = QUOTE_STATUS_OPTIONS.map((o) => o.value);
// Status is lifecycle-managed on the server: only these can be set by hand (via
// the mark endpoint). viewed/expired/converted are set by the system only, so
// they're never offered as a manual choice and are rejected gracefully below.
const MANUAL_STATUSES = ['draft', 'sent', 'accepted', 'declined'];
const customerName = (q) => q.contact?.name || q.company?.name || '';

export default function QuotesPage() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const toast = useToast();
  const statusLabel = (v) => t(`status.quoteStatus.${v}`, { defaultValue: v });
  const statusOptions = useMemo(() => QUOTE_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const MANUAL_STATUS_OPTIONS = useMemo(() => statusOptions.filter((o) => MANUAL_STATUSES.includes(o.value)), [statusOptions]);
  const statusFilterOptions = useMemo(() => withAllOption(statusOptions, t('quotesPage.allStatuses')), [statusOptions, t]);
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [showSettings, setShowSettings] = useState(false);
  const [sendQuote, setSendQuote] = useState(null);
  const [selectedRows, setSelectedRows] = useState([]);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => load(),
    remove: (id) => quoteService.remove(id),
    entityLabel: t('quotesPage.entityLabel'),
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const load = async () => {
    try {
      setLoading(true); setError(null);
      const [res, s] = await Promise.all([quoteService.list(), quoteService.stats()]);
      setItems(Array.isArray(res.data) ? res.data : []);
      setStats(s.data || null);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'quotes' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const remove = async (q) => {
    const ok = await confirm({ title: t('quoteDetail.deleteTitle'), message: t('quotesPage.deleteMessage', { title: q.title, number: q.quote_number }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await quoteService.remove(q.id); toast.success(deleted('Quote')); load(); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the quote' })); }
  };
  const duplicate = async (q) => {
    try { const res = await quoteService.duplicate(q.id); toast.success(duplicated('Quote')); navigate(`/products/quotations/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };

  const data = useMemo(() => {
    let rows = [...items];
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) =>
        [r.title, r.quote_number, customerName(r)].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
    }
    if (filterValues.status) rows = rows.filter((r) => r.status === filterValues.status);

    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      rows.sort((a, b) => {
        let av; let bv;
        if (sortBy === 'customer') { av = customerName(a); bv = customerName(b); }
        else { av = a?.[sortBy]; bv = b?.[sortBy]; }
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        const an = Number(av); const bn = Number(bv);
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') return (an - bn) * dir;
        const ad = Date.parse(av); const bd = Date.parse(bv);
        if (!Number.isNaN(ad) && !Number.isNaN(bd)) return (ad - bd) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const handleCellSave = async (row, key, value) => {
    const v = value;
    const prev = { [key]: row[key] };

    // Status has its own lifecycle rules (draft via update rejects other values;
    // sent/accepted/declined go through the mark endpoint). Route it there so a
    // list/board status change actually persists instead of failing with a 422,
    // and refuse the system-only statuses with a friendly message.
    if (key === 'status') {
      if (v === row.status) return;
      if (!MANUAL_STATUSES.includes(v)) {
        toast.info(t('quotesPage.statusAutoMessage'));
        return;
      }
      const quoteName = row.title || row.quote_number;
      const markConfirms = {
        accepted: { title: t('quotesPage.markAcceptedTitle'), message: t('quotesPage.markAcceptedMessage', { name: quoteName }), confirmLabel: t('quotesPage.markAcceptedConfirm'), variant: 'info' },
        declined: { title: t('quotesPage.markDeclinedTitle'), message: t('quotesPage.markDeclinedMessage', { name: quoteName }), confirmLabel: t('quotesPage.markDeclinedConfirm'), variant: 'danger', requireText: false },
        sent: { title: t('quotesPage.markSentTitle'), message: t('quotesPage.markSentMessage', { name: quoteName }), confirmLabel: t('quotesPage.markSentConfirm'), variant: 'info' },
        draft: { title: t('quotesPage.revertTitle'), message: t('quotesPage.revertMessage', { name: quoteName }), confirmLabel: t('quotesPage.revertConfirm'), variant: 'info' },
      };
      const okMark = await confirm(markConfirms[v]);
      if (!okMark) return;
      setItems((list) => list.map((r) => (r.id === row.id ? { ...r, status: v } : r)));
      try {
        const res = await quoteService.mark(row.id, { status: v });
        setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...(res.data || {}) } : r)));
      } catch (err) {
        setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r)));
        toast.error(getErrorMessage(err, { action: 'update', entity: 'the quote' }));
      }
      return;
    }

    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await quoteService.update(row.id, { [key]: v }); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    {
      key: 'title',
      label: t('fields.quote'),
      editable: true,
      editType: 'text',
      render: (_, q) => (
        <div>
          <p className="font-medium text-slate-800">{q.title}</p>
          <p className="text-xs text-slate-400">{q.quote_number}</p>
        </div>
      ),
    },
    { key: 'customer', label: t('fields.customer'), sortable: true, render: (_, q) => customerName(q) || '—' },
    { key: 'total', label: t('fields.total'), render: (v, q) => formatCurrency(q.total, q.currency) },
    { key: 'view_count', label: t('fields.views'), render: (v) => v ?? 0 },
    {
      key: 'status',
      label: t('fields.status'),
      editable: true,
      editType: 'select',
      editOptions: MANUAL_STATUS_OPTIONS,
      render: (v, q) => (
        <div className="flex items-center gap-1.5">
          <Badge color={QUOTE_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge>
          {q.is_expired && v !== 'expired' && <span className="text-[10px] font-semibold uppercase text-amber-600">{t('quotesPage.expiredBadge')}</span>}
        </div>
      ),
    },
    { key: 'valid_until', label: t('fields.validUntil'), render: (v) => (v ? formatDate(v) : '—') },
  ];

  const actions = [
    { label: t('actions.send'), onClick: (q) => setSendQuote(q) },
    { label: t('actions.duplicate'), onClick: (q) => duplicate(q) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (q) => remove(q) },
  ];

  const filters = [{ key: 'status', label: t('fields.status'), options: statusFilterOptions }];

  const s = stats || {};
  const metrics = [
    { label: t('quotesPage.totalQuotes'), value: s.total ?? items.length },
    { label: t('quotesPage.openValue'), value: formatCurrency(s.open_value ?? 0) },
    { label: t('quotesPage.acceptedValue'), value: formatCurrency(s.accepted_value ?? 0) },
    { label: t('quotesPage.acceptanceRate'), value: s.acceptance_rate == null ? '—' : `${s.acceptance_rate}%` },
  ];

  const boardConfig = {
    stages: statusOptions,
    stageKey: 'status',
    cardTitle: (q) => q.title,
    cardSubtitle: (q) => customerName(q) || q.quote_number,
    badgeColors: QUOTE_STATUS_BADGE_COLOR,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('quotesPage.title')}
        storageKey="quotes"
        primaryAction={{ label: t('quotesPage.createQuote'), onClick: () => navigate('/products/quotations/new') }}
        primaryActionLeading={<Button variant="secondary" size="sm" onClick={() => setShowSettings(true)}>{t('quoteSettings.title')}</Button>}
        importConfig={{ target: 'quotation', label: t('quotesPage.title'), onImported: load }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('quotesPage.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('quotesPage.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        metrics={metrics}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(q) => navigate(`/products/quotations/${q.id}`)}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {showSettings ? <QuoteSettingsModal onClose={() => setShowSettings(false)} onSaved={() => toast.success(t('quotesPage.settingsSaved'))} /> : null}
      <SendQuoteEmailModal
        open={!!sendQuote}
        quote={sendQuote}
        onClose={() => setSendQuote(null)}
        onSent={() => { setSendQuote(null); toast.success(sent('Quote')); load(); }}
      />
      <ConfirmDialogEl />
    </div>
  );
}
