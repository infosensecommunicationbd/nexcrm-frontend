import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';
import UserAvatar from '../ui/UserAvatar';
import { formatDistanceToNow } from '../../utils/formatters';

/* Generic rich board card used by every record type that isn't a deal/contact.
   Works with zero extra config (title + subtitle + badge + created_at); the
   optional `rows` (info lines) and `meta` (footer text) enrich it per module. */

function IconButton({ title, children, onClick }) {
  const { t } = useTranslation('views');
  return (
    <Tooltip title={title}>
      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); onClick?.(); }}
        onMouseDown={(event) => event.stopPropagation()}
        className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-primary-600 hover:bg-primary-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
      >
        {children}
      </button>
    </Tooltip>
  );
}

const icons = {
  mail: 'M4 6h16v12H4z',
  mailFlap: 'm4 7 8 6 8-6',
  bell: 'M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0v1a3 3 0 0 1-6 0v-1m6 0H9',
  pencil: 'm16.862 4.487 1.688-1.688a1.875 1.875 0 1 1 2.652 2.652L8.96 17.693 5 19l1.307-3.96L16.862 4.487Z',
};

function Ico({ d, strokeWidth = 2 }) {
  const { t } = useTranslation('views');
  return (
    <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={strokeWidth}>
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

export default function RecordBoardCard({
  item,
  title,
  subtitle,
  badge,
  rows,
  meta,
  avatar,
  avatarUrl,
  pending = false,
  onOpen,
  onEdit,
  onEmail,
  onFollowUp,
}) {
  const { t } = useTranslation('views');
  const name = title || 'Untitled';
  // Show the record's own picture when it has one (company logo, product image, …);
  // otherwise UserAvatar falls back to coloured initials.
  const resolvedAvatar = avatarUrl
    || item?.logo_url || item?.avatar_url || item?.image_url || item?.photo_url || item?.primary_image_url || null;
  const infoRows = Array.isArray(rows) ? rows.filter(Boolean) : [];
  const footerText = meta != null && meta !== ''
    ? meta
    : (item?.created_at ? `Added ${formatDistanceToNow(item.created_at)}` : '');
  const hasActions = !!(onEdit || onEmail || onFollowUp);

  return (
    <div
      className={`group rounded-md border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-shadow duration-150 ease-out hover:shadow-[0_1px_3px_rgba(0,0,0,0.08)] ${
        pending ? 'opacity-60 ring-2 ring-primary-200' : ''
      }`}
    >
      <div className="flex items-start gap-2.5">
        {avatar || <UserAvatar user={{ name, avatar_url: resolvedAvatar }} size={32} />}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            title={name}
            onClick={(event) => { event.stopPropagation(); onOpen?.(); }}
            className="block w-full truncate text-start text-sm font-bold text-primary-700 hover:underline"
          >
            {name}
          </button>
          {subtitle ? <p className="mt-0.5 truncate text-xs text-slate-500">{subtitle}</p> : null}
        </div>
      </div>

      {badge ? <div className="mt-2.5">{badge}</div> : null}

      {infoRows.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          {infoRows.map((row, idx) => (
            row.onClick ? (
              <button
                key={idx}
                type="button"
                onClick={(event) => { event.stopPropagation(); row.onClick(); }}
                className="flex w-full items-center gap-1.5 text-start transition-colors hover:text-primary-700"
              >
                {row.icon ? <Ico d={row.icon} /> : null}
                <span className="truncate">{row.text}</span>
              </button>
            ) : (
              <div key={idx} className="flex items-center gap-1.5">
                {row.icon ? <Ico d={row.icon} /> : null}
                <span className="truncate">{row.text}</span>
              </div>
            )
          ))}
        </div>
      ) : null}

      {(footerText || hasActions) ? (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="truncate text-[11px] text-slate-400">{footerText}</span>
          {hasActions ? (
            <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
              {onEmail ? (
                <IconButton title={t('views:cards.sendEmail')} onClick={onEmail}>
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={icons.mail} />
                    <path strokeLinecap="round" strokeLinejoin="round" d={icons.mailFlap} />
                  </svg>
                </IconButton>
              ) : null}
              {onFollowUp ? <IconButton title="Add follow-up" onClick={onFollowUp}><Ico d={icons.bell} /></IconButton> : null}
              {onEdit ? <IconButton title={t('common:actions.edit')} onClick={onEdit}><Ico d={icons.pencil} /></IconButton> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
