import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';
import UserAvatar from '../ui/UserAvatar';
import PriorityIndicator from '../ui/PriorityIndicator';
import { formatCurrency } from '../../utils/formatters';

function formatBoardDate(value) {
  if (!value) return '--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
}

function closeDateTone(deal) {
  const value = deal.close_date || deal.expected_close_date;
  if (!value || ['won', 'lost'].includes(deal.stage)) return 'text-slate-500';
  const close = new Date(value);
  if (Number.isNaN(close.getTime())) return 'text-slate-500';
  const today = new Date();
  const closeDay = new Date(close.getFullYear(), close.getMonth(), close.getDate()).getTime();
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = Math.round((closeDay - todayDay) / 86400000);
  if (days < 0) return 'text-red-600';
  if (days <= 7) return 'text-amber-600';
  return 'text-slate-500';
}

function initials(name) {
  return String(name || '?')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function AgentAvatar({ user }) {
  const { t } = useTranslation('views');
  if (!user) {
    return (
      <span className="flex items-center gap-2 min-w-0">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-400">
          --
        </span>
        <span className="truncate text-xs text-slate-500">{t('projects:tasks.unassigned')}</span>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-2 min-w-0">
      <UserAvatar user={user} size={24} />
      <span className="truncate text-xs text-slate-600">{user.name}</span>
    </span>
  );
}

function IconButton({ title, children, onClick }) {
  const { t } = useTranslation('views');
  return (
    <Tooltip title={title}>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClick?.();
        }}
        onMouseDown={(event) => event.stopPropagation()}
        className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 opacity-100 transition-colors hover:border-primary-600 hover:bg-primary-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
      >
        {children}
      </button>
    </Tooltip>
  );
}

export default function DealBoardCard({
  deal,
  pending = false,
  title,
  onOpen,
  onPreview,
  onAddTask,
  onEmail,
  onEdit,
}) {
  const { t } = useTranslation('views');
  const closeDate = deal.close_date || deal.expected_close_date;
  const createdDate = deal.created_at;
  const priority = String(deal.priority || '').toLowerCase();

  return (
    <div
      className={`group rounded-md border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-shadow duration-150 ease-out hover:shadow-[0_1px_3px_rgba(0,0,0,0.08)] ${
        pending ? 'opacity-60 ring-2 ring-primary-200' : ''
      }`}
    >
      <button
        type="button"
        title={title}
        onClick={(event) => {
          event.stopPropagation();
          onOpen?.();
        }}
        className="block w-full truncate text-start text-[15px] font-bold text-primary-700 hover:underline"
      >
        {title}
      </button>

      <p className="mt-1 text-sm font-bold text-slate-900">{formatCurrency(deal.value || 0)}</p>

      <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <p className={`flex items-center gap-1.5 ${closeDateTone(deal)}`}>
          <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3M5 11h14M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
          </svg>
          <span>Close date: {formatBoardDate(closeDate)}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m5-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
          </svg>
          <span>Create date: {formatBoardDate(createdDate)}</span>
        </p>
      </div>

      {priority ? (
        <div className="mt-3">
          <PriorityIndicator priority={priority} />
        </div>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <AgentAvatar user={deal.assignee} />
        <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <IconButton title={t('views:cards.previewDeal')} onClick={onPreview}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 8h8M8 12h8M8 16h5" />
            </svg>
          </IconButton>
          <IconButton title={t('views:list.addTask')} onClick={onAddTask}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m7-7H5" />
            </svg>
          </IconButton>
          <IconButton title="Send Email" onClick={onEmail}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16v12H4z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="m4 7 8 6 8-6" />
            </svg>
          </IconButton>
          <IconButton title={t('views:cards.editDeal')} onClick={onEdit}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.688-1.688a1.875 1.875 0 1 1 2.652 2.652L8.96 17.693 5 19l1.307-3.96L16.862 4.487Z" />
            </svg>
          </IconButton>
        </div>
      </div>
    </div>
  );
}
