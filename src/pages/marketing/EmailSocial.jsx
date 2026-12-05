import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RecordsView, Badge, Button, Modal, Select, Input, Textarea, LoadingState, ErrorState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import marketingService from '../../services/marketingService';
import useBulkRecordActions from '../../hooks/useBulkRecordActions';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import {
  SOCIAL_CHANNEL_OPTIONS,
  SOCIAL_POST_STATUS_OPTIONS, SOCIAL_POST_STATUS_BADGE_COLOR,
  withAllOption,
} from '../../constants/crmOptions';
import i18n from '../../i18n';

const labelClass = 'mb-1 block text-sm font-medium text-slate-700';
const CHANNELS = SOCIAL_CHANNEL_OPTIONS.map((o) => o.value);
const channelLabel = (c) => i18n.t(`marketing:enums.socialChannel.${c}`, { defaultValue: c });
const statusLabel = (s) => i18n.t(`marketing:enums.socialPostStatus.${s}`, { defaultValue: s });

const statusFilterOptions = withAllOption(SOCIAL_POST_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) })), i18n.t('marketing:social.allStatuses'));
const channelFilterOptions = withAllOption(SOCIAL_CHANNEL_OPTIONS.map((o) => ({ ...o, label: channelLabel(o.value) })), i18n.t('marketing:social.allChannels'));
const boardStages = SOCIAL_POST_STATUS_OPTIONS.map((o) => ({ ...o, label: statusLabel(o.value) }));

function AccountModal({ onClose, onSaved }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [form, setForm] = useState({ channel: 'facebook', name: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    setError(null);
    if (!form.name.trim()) return setError(t('social.accountNameRequired'));
    try {
      setSaving(true);
      await marketingService.createSocialAccount({ channel: form.channel, name: form.name.trim() });
      onSaved();
    } catch (err) { setError(getErrorMessage(err, { action: 'create', entity: 'the account' })); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('social.connectAccountTitle')} size="md"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('social.connecting') : t('social.connect')}</Button>
        </div>
      )}>
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <Select label={t('fields.channel')} options={SOCIAL_CHANNEL_OPTIONS.map((o) => ({ ...o, label: channelLabel(o.value) }))} value={form.channel} onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))} />
        <Input label={t('social.accountNameLabel')} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={t('social.accountNamePlaceholder')} />
      </div>
    </Modal>
  );
}

function AccountsManagerModal({ accounts, onClose, onConnect, onDisconnect }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  return (
    <Modal isOpen onClose={onClose} title={t('social.connectedAccountsTitle')} size="md"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.close')}</Button>
          <Button onClick={onConnect}>{t('social.connectAccountTitle')}</Button>
        </div>
      )}>
      {accounts.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">{t('social.noAccounts')}</p>
      ) : (
        <div className="space-y-2">
          {accounts.map((a) => (
            <div key={a.id} className="flex items-center justify-between border-b border-slate-100 py-2 last:border-0">
              <div className="min-w-0"><p className="truncate text-sm text-slate-800">{a.name}</p><p className="text-xs text-slate-400">{channelLabel(a.channel)}</p></div>
              <button onClick={() => onDisconnect(a)} className="text-xs font-medium text-red-600 hover:underline">{t('actions.disconnect')}</button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function PostModal({ initial, accounts, onClose, onSaved }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const isEdit = Boolean(initial.id);
  const [form, setForm] = useState({
    content: initial.content || '',
    channels: initial.channels || [],
    scheduled_at: initial.scheduled_at ? String(initial.scheduled_at).slice(0, 16) : '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const channelOptions = accounts.length ? [...new Set(accounts.map((a) => a.channel))] : CHANNELS;
  const toggle = (c) => setForm((f) => ({ ...f, channels: f.channels.includes(c) ? f.channels.filter((x) => x !== c) : [...f.channels, c] }));

  const submit = async () => {
    setError(null);
    if (!form.content.trim()) return setError(t('social.writeSomething'));
    try {
      setSaving(true);
      const payload = { content: form.content.trim(), channels: form.channels, scheduled_at: form.scheduled_at || null };
      if (isEdit) await marketingService.updatePost(initial.id, payload);
      else await marketingService.createPost(payload);
      onSaved();
    } catch (err) { setError(getErrorMessage(err, { action: 'save', entity: 'the post' })); }
    finally { setSaving(false); }
  };

  return (
    <Modal isOpen onClose={onClose} title={isEdit ? t('social.editPost') : t('social.composePostTitle')} size="md"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? tc('actions.saving') : isEdit ? tc('actions.save') : t('social.savePost')}</Button>
        </div>
      )}>
      <div className="space-y-4">
        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}
        <Textarea label={t('fields.content')} rows={4} value={form.content} onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))} />
        <div>
          <label className={labelClass}>{t('fields.channels')}</label>
          {!accounts.length ? (
            <p className="mb-2 text-xs text-slate-400">{t('social.noAccountsNote')}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {channelOptions.map((c) => (
              <button key={c} type="button" onClick={() => toggle(c)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${form.channels.includes(c) ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                {channelLabel(c)}
              </button>
            ))}
          </div>
        </div>
        <Input label={t('social.scheduleOptional')} type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm((f) => ({ ...f, scheduled_at: e.target.value }))} />
      </div>
    </Modal>
  );
}

export default function EmailSocial() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [accounts, setAccounts] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [accountModal, setAccountModal] = useState(false);
  const [accountsManager, setAccountsManager] = useState(false);
  const [postModal, setPostModal] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const [selectedRows, setSelectedRows] = useState([]);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', channel: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const [a, p] = await Promise.all([marketingService.socialAccounts(), marketingService.socialPosts()]);
      setAccounts(Array.isArray(a.data) ? a.data : []);
      setPosts(Array.isArray(p.data) ? p.data : []);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'Email & Social' })); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const disconnect = async (acc) => {
    const ok = await confirm({ title: t('social.disconnectConfirm.title'), message: t('social.disconnectConfirm.message', { name: acc.name }), confirmLabel: t('social.disconnectConfirm.confirm'), variant: 'danger', requireText: false });
    if (!ok) return;
    try { await marketingService.removeSocialAccount(acc.id); toast.success(t('toasts.accountDisconnected')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the account' })); }
  };
  const publish = async (post) => {
    const ok = await confirm({ title: t('social.publishConfirm.title'), message: t('social.publishConfirm.message'), confirmLabel: t('social.publishConfirm.confirm'), variant: 'danger', requireText: false });
    if (!ok) return;
    try { await marketingService.publishPost(post.id); toast.success(t('toasts.postPublished')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'update', entity: 'the post' })); }
  };
  const removePost = async (post) => {
    const ok = await confirm({ title: t('confirms.deletePost.title'), message: t('confirms.deletePost.message'), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.removePost(post.id); toast.success(t('toasts.postDeleted')); load(); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the post' })); }
  };

  const data = useMemo(() => {
    let rows = [...posts];
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((p) => {
        const channels = Array.isArray(p.channels) ? p.channels.join(' ') : '';
        return [p.content, p.status, channels].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
      });
    }
    if (filterValues.status) rows = rows.filter((p) => p.status === filterValues.status);
    if (filterValues.channel) rows = rows.filter((p) => Array.isArray(p.channels) && p.channels.includes(filterValues.channel));
    if (sortBy) {
      const ISO = /^\d{4}-\d{2}-\d{2}/;
      rows.sort((a, b) => {
        let av = a?.[sortBy];
        let bv = b?.[sortBy];
        if (Array.isArray(av)) av = av.join(', ');
        if (Array.isArray(bv)) bv = bv.join(', ');
        if (av == null) av = '';
        if (bv == null) bv = '';
        let cmp;
        if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else if ((typeof av === 'string' && ISO.test(av)) || (typeof bv === 'string' && ISO.test(bv))) {
          cmp = new Date(av).getTime() - new Date(bv).getTime();
          if (Number.isNaN(cmp)) cmp = String(av).localeCompare(String(bv));
        } else {
          cmp = String(av).localeCompare(String(bv));
        }
        return sortOrder === 'desc' ? -cmp : cmp;
      });
    }
    return rows;
  }, [posts, search, filterValues, sortBy, sortOrder]);

  const columns = [
    {
      key: 'content',
      label: t('fields.content'),
      render: (v) => <span className="block max-w-md whitespace-pre-wrap text-slate-700">{v}</span>,
    },
    {
      key: 'channels',
      label: t('fields.channels'),
      sortable: false,
      render: (v) => (
        Array.isArray(v) && v.length
          ? <span className="flex flex-wrap gap-1">{v.map((c) => <span key={c} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{channelLabel(c)}</span>)}</span>
          : '—'
      ),
    },
    { key: 'scheduled_at', label: t('fields.scheduled'), render: (v) => (v ? formatDate(v) : '—') },
    {
      key: 'status',
      label: t('fields.status'),
      render: (v) => <Badge color={SOCIAL_POST_STATUS_BADGE_COLOR[v] || 'gray'}>{statusLabel(v)}</Badge>,
    },
  ];

  const actions = [
    { label: t('actions.publish'), onClick: (row) => publish(row), hidden: (row) => row.status === 'published' },
    { label: tc('actions.edit'), onClick: (row) => setPostModal(row) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => removePost(row) },
  ];

  const filters = [
    { key: 'status', label: t('fields.status'), options: statusFilterOptions },
    { key: 'channel', label: t('fields.channel'), options: channelFilterOptions },
  ];

  const menuActions = [
    { label: t('social.connectAccountTitle'), onClick: () => setAccountModal(true) },
    { label: t('social.connectedAccountsWithCount', { count: accounts.length }), onClick: () => setAccountsManager(true) },
  ];

  const bulk = useBulkRecordActions({
    selectedRows,
    setSelectedRows,
    refetch: load,
    remove: (id) => marketingService.removePost(id),
    entityLabel: 'posts',
    confirm,
    toast,
  });
  const bulkActions = [{ label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete }];

  const metrics = [
    { label: t('social.posts'), value: posts.length },
    { label: t('social.drafts'), value: posts.filter((p) => p.status === 'draft').length },
    { label: t('enums.socialPostStatus.scheduled'), value: posts.filter((p) => p.status === 'scheduled').length },
    { label: t('social.published'), value: posts.filter((p) => p.status === 'published').length },
    { label: t('social.connectedAccountsTitle'), value: accounts.length },
  ];

  const boardConfig = {
    stages: boardStages,
    stageKey: 'status',
    cardTitle: (row) => row.content,
    cardSubtitle: (row) => (Array.isArray(row.channels) && row.channels.length ? row.channels.map(channelLabel).join(', ') : ''),
    badgeColors: SOCIAL_POST_STATUS_BADGE_COLOR,
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('social.moduleLabel')}
        storageKey="social-posts"
        primaryAction={{ label: t('social.composePost'), onClick: () => setPostModal({}) }}
        menuActions={menuActions}
        columns={columns}
        data={data}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={t('social.emptyMessage')}
        pagination={null}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('social.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        onRowClick={(row) => setPostModal(row)}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
        allowedViewTypes={['table', 'board']}
      />

      {accountModal ? <AccountModal onClose={() => setAccountModal(false)} onSaved={() => { setAccountModal(false); toast.success(t('toasts.accountConnected')); load(); }} /> : null}
      {accountsManager ? (
        <AccountsManagerModal
          accounts={accounts}
          onClose={() => setAccountsManager(false)}
          onConnect={() => { setAccountsManager(false); setAccountModal(true); }}
          onDisconnect={disconnect}
        />
      ) : null}
      {postModal ? <PostModal initial={postModal} accounts={accounts} onClose={() => setPostModal(null)} onSaved={() => { setPostModal(null); toast.success(t('toasts.postSaved')); load(); }} /> : null}
      <ConfirmDialogEl />
    </div>
  );
}
