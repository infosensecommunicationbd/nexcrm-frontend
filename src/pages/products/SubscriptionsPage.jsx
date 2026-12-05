import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RecordsView, Badge } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import SubscriptionFormModal from '../../components/products/SubscriptionFormModal';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import subscriptionBillingService from '../../services/subscriptionBillingService';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { created, deleted, duplicated } from '../../constants/messages';
import {
  SUBSCRIPTION_STATUS_OPTIONS, SUBSCRIPTION_STATUS_BADGE_COLOR,
  BILLING_CYCLE_OPTIONS, withAllOption,
} from '../../constants/crmOptions';

const customerName = (sub) => sub.contact?.name || sub.company?.name || '';

export default function SubscriptionsPage() {
  const { t } = useTranslation('products');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const toast = useToast();
  const statusLabel = (v) => t(`status.subscriptionStatus.${v}`, { defaultValue: v });
  const cycleLabel = (v) => t(`status.billingCycle.${v}`, { defaultValue: v });
  const statusOptions = useMemo(() => SUBSCRIPTION_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const cycleOptions = useMemo(() => BILLING_CYCLE_OPTIONS.map((o) => ({ ...o, label: cycleLabel(o.value) })), [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const statusFilterOptions = useMemo(() => withAllOption(statusOptions, t('subscriptionsPage.allStatuses')), [statusOptions, t]);
  // `expired` is set by the billing scheduler (end_date passed) — never offered
  // as a manual choice, mirroring the quotes list's system-only statuses.
  const MANUAL_STATUS_OPTIONS = useMemo(() => statusOptions.filter((o) => o.value !== 'expired'), [statusOptions]);
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [showForm, setShowForm] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: () => load(),
    remove: (id) => subscriptionBillingService.remove(id),
    entityLabel: t('subscriptionsPage.entityLabel'),
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const load = async () => {
    try {
      setLoading(true); setError(null);
      const [res, s] = await Promise.all([subscriptionBillingService.list(), subscriptionBillingService.stats()]);
      setItems(Array.isArray(res.data) ? res.data : []);
      setStats(s.data || null);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'subscriptions' })); } finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const act = async (fn, sub, msg, action = 'update') => {
    try { await fn(sub.id); toast.success(msg); load(); } catch (err) { toast.error(getErrorMessage(err, { action, entity: 'the subscription' })); }
  };
  const generate = async (sub) => {
    try { const res = await subscriptionBillingService.generateInvoice(sub.id); toast.success(t('subscription.invoiceGenerated', { number: res.data?.invoice_number })); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the invoice' })); }
  };
  const duplicate = async (sub) => {
    try { const res = await subscriptionBillingService.duplicate(sub.id); toast.success(duplicated('Subscription')); navigate(`/products/subscriptions/${res.data.id}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'create', entity: 'the duplicate' })); }
  };
  const remove = async (sub) => {
    const ok = await confirm({ title: t('subscription.deleteTitle'), message: t('subscription.deleteMessage', { name: sub.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    act(subscriptionBillingService.remove, sub, deleted('Subscription'), 'delete');
  };

  // Shared confirm for any path that changes a subscription's status (kebab
  // actions + the inline Status cell). Resolves true when no confirm is needed.
  const confirmStatusChange = (sub, next) => {
    const target = customerName(sub)
      ? t('subscription.targetFor', { name: sub.name || t('subscription.thisSubscription'), customer: customerName(sub) })
      : t('subscription.targetNamed', { name: sub.name || t('subscription.thisSubscription') });
    if (next === 'cancelled') {
      return confirm({
        title: t('subscription.cancelTitle'),
        message: t('subscription.cancelMessage', { target }),
        confirmLabel: t('subscription.cancelConfirm'),
        cancelLabel: t('subscription.cancelLabel'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (next === 'paused') {
      return confirm({
        title: t('subscription.pauseTitle'),
        message: t('subscription.pauseMessage', { target }),
        confirmLabel: t('subscription.pauseConfirm'),
        variant: 'danger',
        requireText: false,
      });
    }
    if (next === 'active') {
      return confirm({
        title: t('subscription.resumeTitle'),
        message: t('subscription.resumeMessage', { target }),
        confirmLabel: t('subscription.resumeConfirm'),
        variant: 'info',
      });
    }
    return Promise.resolve(true);
  };
  const pauseSub = async (sub) => {
    if (!(await confirmStatusChange(sub, 'paused'))) return;
    act(subscriptionBillingService.pause, sub, t('subscription.pausedToast'));
  };
  const resumeSub = async (sub) => {
    if (!(await confirmStatusChange(sub, 'active'))) return;
    act(subscriptionBillingService.resume, sub, t('subscription.resumedToast'));
  };
  const cancelSub = async (sub) => {
    if (!(await confirmStatusChange(sub, 'cancelled'))) return;
    act(subscriptionBillingService.cancel, sub, t('subscription.cancelledToast'));
  };

  const data = useMemo(() => {
    const statusFilter = filterValues.status || '';
    const q = search.trim().toLowerCase();
    let rows = items.filter((sub) => {
      if (statusFilter && sub.status !== statusFilter) return false;
      if (!q) return true;
      return [sub.name, customerName(sub), sub.billing_cycle, sub.status].some((v) => String(v || '').toLowerCase().includes(q));
    });

    if (sortBy) {
      const dir = sortOrder === 'desc' ? -1 : 1;
      const valueFor = (sub) => {
        switch (sortBy) {
          case 'customer': return customerName(sub);
          case 'amount': return Number(sub.amount) || 0;
          case 'next_billing_date': return sub.next_billing_date ? new Date(sub.next_billing_date).getTime() : 0;
          default: return sub[sortBy];
        }
      };
      rows = [...rows].sort((a, b) => {
        const av = valueFor(a); const bv = valueFor(b);
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * dir;
      });
    }
    return rows;
  }, [items, search, filterValues, sortBy, sortOrder]);

  const s = stats || {};
  const metrics = useMemo(() => [
    { label: t('subscriptionsPage.mrr'), value: formatCurrency(s.mrr ?? 0) },
    { label: t('subscriptionsPage.arr'), value: formatCurrency(s.arr ?? 0) },
    { label: t('fields.active'), value: s.active ?? items.filter((sub) => sub.status === 'active').length },
    { label: t('subscriptionsPage.total'), value: s.total ?? items.length },
  ], [s.mrr, s.arr, s.active, s.total, items, t]);

  const handleCellSave = async (row, key, value) => {
    if (key === 'status' && value !== row.status) {
      const ok = await confirmStatusChange(row, value);
      if (!ok) return; // popover closes; the cell keeps its original value, no toast
    }
    const v = value;
    const prev = { [key]: row[key] };
    setItems((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: v } : r)));
    try { await subscriptionBillingService.update(row.id, { [key]: v }); }
    catch (err) { setItems((list) => list.map((r) => (r.id === row.id ? { ...r, ...prev } : r))); throw err; }
  };

  const columns = [
    {
      key: 'name',
      label: t('fields.subscription'),
      editable: true,
      editType: 'text',
      render: (value, sub) => (
        <div>
          <p className="font-medium text-slate-800">{value}</p>
          {sub.last_invoiced_at ? <p className="text-xs text-slate-400">{t('subscriptionsPage.lastBilled', { date: formatDateTime(sub.last_invoiced_at) })}</p> : null}
        </div>
      ),
    },
    { key: 'customer', label: t('fields.customer'), sortable: true, render: (_, sub) => customerName(sub) || '—' },
    { key: 'billing_cycle', label: t('fields.cycle'), editable: true, editType: 'select', editOptions: cycleOptions, render: (v) => cycleLabel(v) },
    { key: 'amount', label: t('fields.amount'), render: (v, sub) => formatCurrency(sub.amount, sub.currency) },
    { key: 'next_billing_date', label: t('fields.nextBill'), render: (v) => (v ? formatDate(v) : '—') },
    { key: 'status', label: t('fields.status'), editable: true, editType: 'select', editOptions: MANUAL_STATUS_OPTIONS, render: (v) => <Badge color={SUBSCRIPTION_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge> },
  ];

  const actions = [
    { label: t('actions.generateInvoice'), hidden: (sub) => sub.status !== 'active', onClick: (sub) => generate(sub) },
    { label: t('actions.pause'), hidden: (sub) => sub.status !== 'active', onClick: (sub) => pauseSub(sub) },
    { label: t('actions.resume'), hidden: (sub) => sub.status !== 'paused', onClick: (sub) => resumeSub(sub) },
    { label: tc('actions.cancel'), hidden: (sub) => !['active', 'paused'].includes(sub.status), onClick: (sub) => cancelSub(sub) },
    { label: t('actions.duplicate'), onClick: (sub) => duplicate(sub) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (sub) => remove(sub) },
  ];

  const filters = [{ key: 'status', label: t('fields.status'), options: statusFilterOptions }];

  const boardConfig = {
    stages: statusOptions,
    stageKey: 'status',
    cardTitle: (sub) => sub.name,
    cardSubtitle: (sub) => customerName(sub) || formatCurrency(sub.amount, sub.currency),
    badgeColors: SUBSCRIPTION_STATUS_BADGE_COLOR,
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('subscriptionsPage.title')}
        storageKey="subscriptions"
        primaryAction={{ label: t('subscriptionsPage.newSubscription'), onClick: () => setShowForm(true) }}
        importConfig={{ target: 'subscription', label: t('subscriptionsPage.title'), onImported: load }}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('subscriptionsPage.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('subscriptionsPage.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onCellSave={handleCellSave}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(sub) => navigate(`/products/subscriptions/${sub.id}`)}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {showForm ? (
        <SubscriptionFormModal
          onClose={() => setShowForm(false)}
          onSaved={(createdSub) => { setShowForm(false); toast.success(created('Subscription')); if (createdSub?.id) navigate(`/products/subscriptions/${createdSub.id}`); else load(); }}
        />
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
