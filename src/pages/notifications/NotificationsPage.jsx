import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useNavigate } from 'react-router-dom';
import { Button, Card, ErrorState, LoadingState, PageHeader } from '../../components';
import { NotificationItem, CATEGORY_META, CATEGORY_ORDER } from '../../components/notifications';
import notificationService from '../../services/notificationService';
import { useTranslation } from 'react-i18next';


export default function NotificationsPage() {
  const { t } = useTranslation('support');
  const navigate = useNavigate();
  const FILTER_TABS = [
    { key: 'all', label: t('notifications.all') },
    { key: 'unread', label: t('notifications.unread') },
    ...CATEGORY_ORDER.map((c) => ({ key: c, label: CATEGORY_META[c]?.label || c })),
  ];
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('all');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = { per_page: 20, page };
      if (activeTab === 'unread') {
        params.read = false;
      } else if (activeTab !== 'all') {
        params.category = activeTab;
      }

      const res = await notificationService.list(params);
      setItems(res.data?.items || []);
      setPagination(res.data?.pagination || { current_page: 1, last_page: 1, total: 0 });
      setUnreadCount(res.data?.unread_count ?? 0);
    } catch (err) {
      setError(err.message || t('notifications.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleTabChange = (key) => {
    setActiveTab(key);
    setPage(1);
  };

  const handleItemClick = async (notif) => {
    try {
      if (!notif.is_read) {
        await notificationService.markRead(notif.id);
      }
    } catch {
      // soft fail
    }
    if (notif.action_url) {
      navigate(notif.action_url);
    } else {
      fetchData();
    }
  };

  const handleMarkRead = async (notif) => {
    try {
      setBusy(true);
      await notificationService.markRead(notif.id);
      // On the Unread tab, marking the last item read empties this page —
      // step back so the user isn't stranded on an empty non-first page.
      if (activeTab === 'unread' && items.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await fetchData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (notif) => {
    const ok = await confirm({
      title: t('notifications.deleteTitle'),
      message: t('notifications.deleteMessage', { title: notif.title || t('notifications.fallbackNotification') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      setBusy(true);
      await notificationService.remove(notif.id);
      // Deleting the last item on a non-first page empties it — step back a
      // page (which re-fetches) instead of leaving the user on a blank page.
      if (items.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await fetchData();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setBusy(true);
      await notificationService.markAllRead();
      await fetchData();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    const scope =
      activeTab === 'all'
        ? {}
        : activeTab === 'unread'
          ? { unread_only: 1 }
          : { category: activeTab };
    const categoryLabel = CATEGORY_META[activeTab]?.label || activeTab;
    const ok = await confirm({
      title: t('notifications.clearTitle'),
      message: activeTab === 'all' ? t('notifications.clearMessageAll') : t('notifications.clearMessageCategory', { label: categoryLabel }),
      confirmLabel: t('notifications.clearLabel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setBusy(true);
      await notificationService.clear(scope);
      setPage(1);
      await fetchData();
    } finally {
      setBusy(false);
    }
  };

  const handleClearRead = async () => {
    const ok = await confirm({
      title: t('notifications.clearReadTitle'),
      message: t('notifications.clearReadMessage'),
      confirmLabel: t('notifications.clearLabel'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setBusy(true);
      await notificationService.clear({ read_only: 1 });
      setPage(1);
      await fetchData();
    } finally {
      setBusy(false);
    }
  };

  const tabCount = useMemo(() => {
    if (activeTab === 'all') return pagination.total;
    if (activeTab === 'unread') return unreadCount;
    return null;
  }, [activeTab, pagination.total, unreadCount]);

  return (
    <div>
      <ConfirmDialogEl />
      <PageHeader
        title={t('nav:header.notifications')}
        description={t('notifications.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleMarkAllRead}
              disabled={busy || unreadCount === 0}
            >
              {t('notifications.markAllRead')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleClearRead}
              disabled={busy}
            >
              {t('notifications.clearRead')}
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={handleClear}
              disabled={busy || pagination.total === 0}
            >
              {t('common:actions.clearAll')}
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleTabChange(tab.key)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === tab.key
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-600'
            }`}
          >
            {tab.label}
            {tab.key === activeTab && tabCount != null && (
              <span className="ms-1.5 rounded-full bg-white/20 px-1.5 py-px text-[10px] font-bold">
                {tabCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Body */}
      {loading && items.length === 0 ? (
        <LoadingState message={t('notifications.loading')} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : pagination.total === 0 ? (
        <Card>
          <div className="py-12 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-50">
              <svg className="h-7 w-7 text-slate-300" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-slate-800">{t('notifications.emptyTitle')}</p>
            <p className="mt-1 text-xs text-slate-500">
              {activeTab === 'unread'
                ? t('notifications.allCaughtUp')
                : activeTab === 'all'
                ? t('notifications.noNotificationsYet')
                : t('notifications.noCategoryNotifications', { label: CATEGORY_META[activeTab]?.label || activeTab })}
            </p>
          </div>
        </Card>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-slate-100">
            {items.map((notif) => (
              <NotificationItem
                key={notif.id}
                notification={notif}
                onClick={() => handleItemClick(notif)}
                onMarkRead={() => handleMarkRead(notif)}
                onDelete={() => handleDelete(notif)}
              />
            ))}
          </ul>
        </Card>
      )}

      {/* Pagination */}
      {pagination.last_page > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            {t('notifications.pageOf', { current: pagination.current_page, last: pagination.last_page, total: pagination.total })}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.current_page <= 1 || busy}
            >
              {t('common:actions.previous')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}
              disabled={pagination.current_page >= pagination.last_page || busy}
            >
              {t('common:actions.next')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
