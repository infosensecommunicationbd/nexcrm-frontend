import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RecordsView, Badge } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import CampaignFormModal from '../../components/marketing/CampaignFormModal';
import marketingService from '../../services/marketingService';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import {
  CAMPAIGN_TYPE_OPTIONS,
  CAMPAIGN_STATUS_OPTIONS, CAMPAIGN_STATUS_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';

const pct = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;
function compare(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const an = typeof a === 'number' ? a : (typeof a === 'string' && a.trim() !== '' && !Number.isNaN(Number(a)) ? Number(a) : null);
  const bn = typeof b === 'number' ? b : (typeof b === 'string' && b.trim() !== '' && !Number.isNaN(Number(b)) ? Number(b) : null);
  if (an != null && bn != null) return an - bn;
  if (typeof a === 'string' && typeof b === 'string' && ISO_DATE.test(a) && ISO_DATE.test(b)) return new Date(a).getTime() - new Date(b).getTime();
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
}

export default function Campaigns() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const [selectedRows, setSelectedRows] = useState([]);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ type: '', status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const typeLabel = (v) => t(`enums.campaignType.${v}`, { defaultValue: v });
  const statusLabel = (v) => t(`enums.campaignStatus.${v}`, { defaultValue: v });
  const typeFilterOptions = withAllOption(CAMPAIGN_TYPE_OPTIONS.map((o) => ({ ...o, label: typeLabel(o.value) })), t('campaigns.allTypes'));
  const statusFilterOptions = withAllOption(CAMPAIGN_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })), t('campaigns.allStatuses'));

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await marketingService.list();
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'campaigns' }));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (c, status, msg) => {
    const prompt = ['active', 'paused', 'completed'].includes(status)
      ? {
          title: t(`campaignStatusConfirm.${status}.title`, { name: c.name }),
          message: t(`campaignStatusConfirm.${status}.message`, { name: c.name }),
          confirmLabel: t(`campaignStatusConfirm.${status}.confirm`, { name: c.name }),
          variant: status === 'paused' ? 'danger' : 'info',
          ...(status === 'paused' ? { requireText: false } : {}),
        }
      : null;
    if (prompt) {
      const ok = await confirm(prompt);
      if (!ok) return;
    }
    try { await marketingService.update(c.id, { status }); toast.success(msg); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the campaign' })); }
  };
  const duplicate = async (c) => {
    try { const res = await marketingService.duplicate(c.id); toast.success(t('toasts.campaignDuplicated')); navigate(`/marketing/campaigns/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };
  const remove = async (c) => {
    const ok = await confirm({ title: t('confirms.deleteCampaign.title'), message: t('confirms.deleteCampaign.message', { name: c.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.remove(c.id); toast.success(t('toasts.campaignDeleted')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the campaign' })); }
  };

  const data = useMemo(() => {
    let rows = [...items];
    const term = search.trim().toLowerCase();
    if (term) rows = rows.filter((c) => [c.name, c.description, c.type, c.status].some((v) => String(v || '').toLowerCase().includes(term)));
    if (filterValues.type) rows = rows.filter((c) => c.type === filterValues.type);
    if (filterValues.status) rows = rows.filter((c) => c.status === filterValues.status);
    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      rows.sort((a, b) => compare(a[sortBy], b[sortBy]) * dir);
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const columns = [
    { key: 'name', label: t('fields.name') },
    { key: 'type', label: t('fields.type'), render: (v) => typeLabel(v) },
    { key: 'status', label: t('fields.status'), render: (v) => <Badge color={CAMPAIGN_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge> },
    { key: 'start_date', label: t('fields.start'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'end_date', label: t('fields.end'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'budget', label: t('fields.budget'), render: (v) => (v != null ? formatCurrency(v) : '—') },
    { key: 'actual_cost', label: t('fields.spend'), render: (v) => formatCurrency(v) },
    { key: 'impressions', label: t('fields.impressions'), render: (v) => Number(v ?? 0).toLocaleString() },
    { key: 'clicks', label: t('fields.clicks'), render: (v) => Number(v ?? 0).toLocaleString() },
    { key: 'ctr', label: 'CTR', render: (v) => pct(v) },
    { key: 'conversions', label: t('fields.conversions'), render: (v) => Number(v ?? 0).toLocaleString() },
    { key: 'revenue', label: t('fields.revenue'), render: (v) => formatCurrency(v) },
    { key: 'roi', label: 'ROI', render: (v) => pct(v) },
  ];

  const actions = [
    { label: tc('actions.view'), onClick: (row) => navigate(`/marketing/campaigns/${row.id}`) },
    { label: tc('actions.edit'), onClick: (row) => setEditTarget(row) },
    { label: t('actions.activate'), hidden: (row) => !['draft', 'scheduled', 'paused'].includes(row.status), onClick: (row) => setStatus(row, 'active', t('toasts.campaignActivated')) },
    { label: t('actions.pause'), hidden: (row) => row.status !== 'active', onClick: (row) => setStatus(row, 'paused', t('toasts.campaignPaused')) },
    { label: t('actions.markComplete'), hidden: (row) => !['active', 'paused', 'scheduled'].includes(row.status), onClick: (row) => setStatus(row, 'completed', t('toasts.campaignCompleted')) },
    { label: t('actions.duplicate'), onClick: (row) => duplicate(row) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => remove(row) },
  ];

  const filters = [
    { key: 'type', label: t('fields.type'), options: typeFilterOptions },
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: load,
    remove: (id) => marketingService.remove(id),
    entityLabel: 'campaigns',
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const metrics = useMemo(() => {
    const totalBudget = data.reduce((sum, c) => sum + (Number(c.budget) || 0), 0);
    const totalSpend = data.reduce((sum, c) => sum + (Number(c.actual_cost) || 0), 0);
    const totalConversions = data.reduce((sum, c) => sum + (Number(c.conversions) || 0), 0);
    const totalRevenue = data.reduce((sum, c) => sum + (Number(c.revenue) || 0), 0);
    const roi = totalSpend > 0 ? `${Math.round(((totalRevenue - totalSpend) / totalSpend) * 100)}%` : '—';
    return [
      { label: t('campaigns.moduleLabel'), value: data.length },
      { label: t('campaigns.totalBudget'), value: formatCurrency(totalBudget) },
      { label: t('campaigns.totalSpend'), value: formatCurrency(totalSpend) },
      { label: t('fields.conversions'), value: totalConversions },
      { label: t('fields.revenue'), value: formatCurrency(totalRevenue) },
      { label: 'ROI', value: roi },
    ];
  }, [data, t]);

  const boardConfig = {
    stages: CAMPAIGN_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })),
    stageKey: 'status',
    cardTitle: (row) => row.name,
    cardSubtitle: (row) => `${typeLabel(row.type)}${row.start_date ? ` · ${formatDate(row.start_date)}` : ''}`,
    badgeColors: CAMPAIGN_STATUS_BADGE_COLOR,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('campaigns.moduleLabel')}
        storageKey="marketing-campaigns"
        primaryAction={{ label: t('campaigns.create'), onClick: () => setShowForm(true) }}
        columns={columns}
        availableFields={columns.map((c) => ({ key: c.key, label: c.label }))}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('campaigns.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('campaigns.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => navigate(`/marketing/campaigns/${row.id}`)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {(showForm || editTarget) ? (
        <CampaignFormModal
          campaign={editTarget}
          onClose={() => { setShowForm(false); setEditTarget(null); }}
          onSaved={(c, isEdit) => {
            setShowForm(false);
            setEditTarget(null);
            if (isEdit) { toast.success(t('toasts.campaignUpdated')); load(); }
            else { toast.success(t('toasts.campaignCreated')); if (c?.id) navigate(`/marketing/campaigns/${c.id}`); else load(); }
          }}
        />
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
