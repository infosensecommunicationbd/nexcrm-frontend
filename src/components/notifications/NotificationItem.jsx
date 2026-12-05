import { formatDistanceToNow } from '../../utils/formatters';
import { useTranslation } from 'react-i18next';
import { CATEGORY_META, SEVERITY_META } from './notificationMeta';

/**
 * NotificationItem — single row used in both the dropdown and the full page.
 *
 * Props:
 * - notification: the notification object from the API
 * - onClick: main click (dropdown → navigate; page → mark read)
 * - onMarkRead: optional explicit mark-read button
 * - onDelete: optional delete button
 * - compact: denser styling for the dropdown
 */
export default function NotificationItem({
  notification,
  onClick,
  onMarkRead,
  onDelete,
  compact = false,
}) {
  const { t } = useTranslation('support');
  const category = CATEGORY_META[notification.category] || CATEGORY_META.system;
  const severity = SEVERITY_META[notification.severity] || SEVERITY_META.info;
  const unread = !notification.is_read;

  const handleAction = (e, fn) => {
    e.stopPropagation();
    fn?.();
  };

  return (
    <li
      onClick={onClick}
      className={`group flex cursor-pointer items-start gap-3 ${
        compact ? 'px-4 py-3' : 'px-4 py-4'
      } transition-colors hover:bg-slate-50 ${unread ? 'bg-primary-50/30' : ''}`}
    >
      {/* Category icon */}
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${category.bg} ${category.text}`}
        aria-hidden="true"
      >
        {category.icon}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className={`truncate text-[13px] leading-tight ${unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>
            {notification.title}
          </p>
          {unread && (
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-500" aria-label={t('notifications.unreadLabel')} />
          )}
        </div>
        {notification.body && (
          <p className={`mt-0.5 line-clamp-2 text-[12px] leading-snug text-slate-500`}>
            {notification.body}
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-2 text-[10px] font-medium">
          <span className={`rounded-full px-1.5 py-0.5 uppercase tracking-wide ${category.badgeBg} ${category.badgeText}`}>
            {category.label}
          </span>
          <span className={`rounded-full px-1.5 py-0.5 ${severity.bg} ${severity.text}`}>
            {severity.label}
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-400">{formatDistanceToNow(notification.created_at)}</span>
        </div>

        {/* Row actions (page mode) */}
        {!compact && (onMarkRead || onDelete) && (
          <div className="mt-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
            {onMarkRead && unread && (
              <button
                type="button"
                onClick={(e) => handleAction(e, onMarkRead)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-primary-300 hover:text-primary-600"
              >
                {t('notifications.markAsRead')}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={(e) => handleAction(e, onDelete)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:border-red-300 hover:bg-red-50"
              >
                {t('notifications.remove')}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
