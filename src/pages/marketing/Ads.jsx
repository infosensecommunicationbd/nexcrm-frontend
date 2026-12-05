import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RecordsView, Badge } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import AdFormModal from '../../components/marketing/AdFormModal';
import marketingService from '../../services/marketingService';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { formatCurrency } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import {
  AD_PLATFORM_OPTIONS,
  AD_STATUS_OPTIONS, AD_STATUS_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';
import i18n from '../../i18n';

const pct = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);
const ctrOf = (a) => (Number(a.impressions) > 0 ? Number(a.clicks) / Number(a.impressions) : null);
const statusConfirm = (name, status) => ({
  active: { title: i18n.t('marketing:adStatusConfirm.active.title'), message: i18n.t('marketing:adStatusConfirm.active.message', { name }), confirmLabel: i18n.t('marketing:adStatusConfirm.active.confirm'), variant: 'info' },
  paused: { title: i18n.t('marketing:adStatusConfirm.paused.title'), message: i18n.t('marketing:adStatusConfirm.paused.message', { name }), confirmLabel: i18n.t('marketing:adStatusConfirm.paused.confirm'), variant: 'danger', requireText: false },
  completed: { title: i18n.t('marketing:adStatusConfirm.completed.title'), message: i18n.t('marketing:adStatusConfirm.completed.message', { name }), confirmLabel: i18n.t('marketing:adStatusConfirm.completed.confirm'), variant: 'info' },
}[status]);

export default function Ads() {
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
  const [filterValues, setFilterValues] = useState({ platform: '', status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const platformLabel = (v) => t(`enums.adPlatform.${v}`, { defaultValue: v });
  const statusLabel = (v) => t(`enums.adStatus.${v}`, { defaultValue: v });
  const platformFilterOptions = withAllOption(AD_PLATFORM_OPTIONS.map((o) => ({ ...o, label: platformLabel(o.value) })), t('ads.allPlatforms'));
  const statusFilterOptions = withAllOption(AD_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })), t('campaigns.allStatuses'));

  const load = async () => {
    try { setLoading(true); setError(null); const res = await marketingService.ads(); setItems(Array.isArray(res.data) ? res.data : []); }
    catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'ad campaigns' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (a, status, msg) => {
    const cfg = statusConfirm(a.name, status);
    if (cfg) { const ok = await confirm(cfg); if (!ok) return; }
    try { await marketingService.updateAd(a.id, { status }); toast.success(msg); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the ad campaign' })); }
  };
  const remove = async (a) => {
    const ok = await confirm({ title: t('confirms.deleteAdCampaign.title'), message: t('confirms.deleteAdCampaign.message', { name: a.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.removeAd(a.id); toast.success(t('toasts.adCampaignDeleted')); load(); } catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the ad campaign' })); }
  };

  const data = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = items.filter((a) => {
      if (q && !`${a.name || ''} ${a.platform || ''} ${a.objective || ''}`.toLowerCase().includes(q)) return false;
      if (filterValues.platform && a.platform !== filterValues.platform) return false;
      if (filterValues.status && a.status !== filterValues.status) return false;
      return true;
    });
    if (sortBy) {
      const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;
      rows = [...rows].sort((a, b) => {
        const av = sortBy === 'ctr' ? ctrOf(a) : a?.[sortBy];
        const bv = sortBy === 'ctr' ? ctrOf(b) : b?.[sortBy];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        let cmp;
        if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
        else if (typeof av === 'string' && typeof bv === 'string' && ISO_DATE.test(av) && ISO_DATE.test(bv)) cmp = new Date(av).getTime() - new Date(bv).getTime();
        else if (!Number.isNaN(Number(av)) && !Number.isNaN(Number(bv)) && av !== '' && bv !== '') cmp = Number(av) - Number(bv);
        else cmp = String(av).localeCompare(String(bv));
        return sortOrder === 'desc' ? -cmp : cmp;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  // Metric cards reflect the currently filtered/searched rows (matches Campaigns).
  const totals = useMemo(() => {
    const spend = data.reduce((s, a) => s + Number(a.spend || 0), 0);
    const clicks = data.reduce((s, a) => s + Number(a.clicks || 0), 0);
    const conversions = data.reduce((s, a) => s + Number(a.conversions || 0), 0);
    return { spend, clicks, conversions, cpc: clicks > 0 ? spend / clicks : null };
  }, [data]);

  const metrics = useMemo(() => ([
    { label: t('ads.totalSpend'), value: formatCurrency(totals.spend) },
    { label: t('fields.clicks'), value: totals.clicks },
    { label: t('fields.conversions'), value: totals.conversions },
    { label: t('ads.avgCpc'), value: totals.cpc == null ? '—' : formatCurrency(totals.cpc) },
  ]), [totals, t]);

  const columns = [
    { key: 'name', label: t('fields.name'), sortable: true },
    { key: 'platform', label: t('fields.platform'), sortable: true, render: (v) => platformLabel(v) },
    { key: 'status', label: t('fields.status'), sortable: true, render: (v) => <Badge color={AD_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge> },
    { key: 'objective', label: t('fields.objective'), sortable: false, render: (v) => v || '—' },
    { key: 'spend', label: t('fields.spend'), sortable: true, render: (v) => formatCurrency(v) },
    { key: 'clicks', label: t('fields.clicks'), sortable: true, render: (v) => Number(v ?? 0).toLocaleString() },
    { key: 'ctr', label: 'CTR', sortable: true, render: (_, a) => pct(ctrOf(a)) },
    { key: 'conversions', label: t('fields.conversions'), sortable: true, render: (v) => Number(v ?? 0).toLocaleString() },
    { key: 'cpc', label: 'CPC', sortable: true, render: (v) => (v == null ? '—' : formatCurrency(v)) },
  ];

  const actions = [
    { label: tc('actions.view'), onClick: (a) => navigate(`/marketing/ads/${a.id}`) },
    { label: tc('actions.edit'), onClick: (a) => setEditTarget(a) },
    { label: t('actions.activate'), hidden: (a) => !['draft', 'paused'].includes(a.status), onClick: (a) => setStatus(a, 'active', t('toasts.adCampaignActivated')) },
    { label: t('actions.pause'), hidden: (a) => a.status !== 'active', onClick: (a) => setStatus(a, 'paused', t('toasts.adCampaignPaused')) },
    { label: t('actions.markComplete'), hidden: (a) => a.status === 'completed', onClick: (a) => setStatus(a, 'completed', t('toasts.adCampaignCompleted')) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (a) => remove(a) },
  ];

  const filters = [
    { key: 'platform', label: t('fields.platform'), options: platformFilterOptions },
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: load,
    remove: (id) => marketingService.removeAd(id),
    entityLabel: 'campaigns',
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const boardConfig = {
    stages: AD_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })),
    stageKey: 'status',
    cardTitle: (a) => a.name,
    cardSubtitle: (a) => `${platformLabel(a.platform)}${a.objective ? ` · ${a.objective}` : ''}`,
    badgeColors: AD_STATUS_BADGE_COLOR,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('ads.moduleLabel')}
        storageKey="ad-campaigns"
        primaryAction={{ label: t('ads.create'), onClick: () => setShowForm(true) }}
        columns={columns}
        availableFields={columns.map((c) => ({ key: c.key, label: c.label }))}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('ads.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('ads.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(a) => navigate(`/marketing/ads/${a.id}`)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {(showForm || editTarget) ? (
        <AdFormModal
          ad={editTarget}
          onClose={() => { setShowForm(false); setEditTarget(null); }}
          onSaved={(c, isEdit) => {
            setShowForm(false);
            setEditTarget(null);
            if (isEdit) { toast.success(t('toasts.adCampaignUpdated')); load(); }
            else { toast.success(t('toasts.adCampaignCreated')); if (c?.id) navigate(`/marketing/ads/${c.id}`); else load(); }
          }}
        />
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
