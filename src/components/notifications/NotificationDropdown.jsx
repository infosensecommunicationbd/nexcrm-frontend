import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FloatingPopover from '../ui/FloatingPopover';
import { Spinner } from '../ui/LoadingState';
import { ROUTES } from '../../constants/routes';
import notificationService from '../../services/notificationService';
import { useTranslation } from 'react-i18next';
import NotificationItem from './NotificationItem';

export default function NotificationDropdown({ open, anchorRef, onClose, onUnreadCountChange }) {
  const { t } = useTranslation('nav');
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await notificationService.list({ per_page: 8 });
      setItems(res.data?.items || []);
      if (typeof res.data?.unread_count === 'number') {
        onUnreadCountChange?.(res.data.unread_count);
      }
    } catch (err) {
      setError(err.message || t('notifications.failedToLoad'));
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    if (open) {
      load();
    }
  }, [open, load]);

  const handleItemClick = async (notif) => {
    try {
      if (!notif.is_read) {
        await notificationService.markRead(notif.id);
      }
    } catch {
      // Soft-fail: still navigate.
    }
    onClose?.();
    if (notif.action_url) {
      navigate(notif.action_url);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setBusy(true);
      await notificationService.markAllRead();
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleViewAll = () => {
    onClose?.();
    navigate(ROUTES.NOTIFICATIONS);
  };

  return (
    <FloatingPopover
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      placement="bottom-end"
      offset={8}
      className="w-[380px] focus:outline-none"
      group="header"
    >
      <div className="flex max-h-[calc(100vh-80px)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t('notifications.title')}</h3>
            <p className="text-[11px] text-slate-500">{t('notifications.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={busy || loading || items.every((i) => i.is_read)}
            className="rounded-md px-2 py-1 text-[11px] font-medium text-primary-600 transition-colors hover:bg-primary-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
          >
            {t('notifications.markAllRead')}
          </button>
        </div>

        {/* Body */}
        <div
          className="flex-1 overflow-y-auto"
        >
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-400"><Spinner className="h-4 w-4" /><span>{t('notifications.loading')}</span></div>
          ) : error ? (
            <div className="px-4 py-10 text-center text-xs text-red-500">{error}</div>
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((notif) => (
                <NotificationItem
                  key={notif.id}
                  notification={notif}
                  compact
                  onClick={() => handleItemClick(notif)}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 p-2">
          <button
            type="button"
            onClick={handleViewAll}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] font-medium text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700"
          >
            {t('notifications.viewAll')}
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </button>
        </div>
      </div>
    </FloatingPopover>
  );
}

function EmptyState() {
  const { t } = useTranslation('nav');
  return (
    <div className="px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-50">
        <svg className="h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
      </div>
      <p className="text-sm font-medium text-slate-700">{t('notifications.allCaughtUp')}</p>
      <p className="mt-1 text-xs text-slate-400">{t('notifications.noNew')}</p>
    </div>
  );
}
