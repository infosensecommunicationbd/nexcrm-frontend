import { useTranslation } from 'react-i18next';
import Tooltip from '../ui/Tooltip';
import UserAvatar from '../ui/UserAvatar';
import { useAssistant } from '../../contexts/AssistantContext';
import { formatDistanceToNow } from '../../utils/formatters';
import { formatPhoneDisplay } from '../../utils/phoneFormat';

/* Small hover action button — stops propagation so it never triggers the card's
   drag/click. Mirrors the pattern used by DealBoardCard. */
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
  building: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01',
  mail: 'M4 6h16v12H4z',
  mailFlap: 'm4 7 8 6 8-6',
  phone: 'M3 5a2 2 0 0 1 2-2h2.5a1 1 0 0 1 .95.68l1 3a1 1 0 0 1-.27 1.06l-1.4 1.27a12 12 0 0 0 5.2 5.2l1.27-1.4a1 1 0 0 1 1.06-.27l3 1a1 1 0 0 1 .68.95V19a2 2 0 0 1-2 2A16 16 0 0 1 3 5Z',
  bell: 'M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0v1a3 3 0 0 1-6 0v-1m6 0H9',
  sparkle: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z',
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

export default function ContactBoardCard({
  contact,
  title,
  pending = false,
  onOpen,
  onEmail,
  onFollowUp,
  onEdit,
  onCompanyClick,
}) {
  const { t } = useTranslation('views');
  const { summarizeAndOpen } = useAssistant();
  const name = title || `${contact.first_name || ''} ${contact.last_name || ''}`.trim() || 'Unnamed contact';
  const company = contact.company;
  const stop = (event) => event.stopPropagation();

  return (
    <div
      className={`group rounded-md border border-slate-200 bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-shadow duration-150 ease-out hover:shadow-[0_1px_3px_rgba(0,0,0,0.08)] ${
        pending ? 'opacity-60 ring-2 ring-primary-200' : ''
      }`}
    >
      <div className="flex items-start gap-2.5">
        <UserAvatar user={{ name }} size={32} />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            title={name}
            onClick={(event) => { event.stopPropagation(); onOpen?.(); }}
            className="block w-full truncate text-start text-sm font-bold text-primary-700 hover:underline"
          >
            {name}
          </button>
          {contact.position ? <p className="mt-0.5 truncate text-xs text-slate-500">{contact.position}</p> : null}
        </div>
      </div>

      {(company?.name || contact.email || contact.phone) ? (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          {company?.name ? (
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); onCompanyClick?.(company); }}
              className="flex w-full items-center gap-1.5 text-start transition-colors hover:text-primary-700"
            >
              <Ico d={icons.building} />
              <span className="truncate">{company.name}</span>
            </button>
          ) : null}
          {contact.email ? (
            <a href={`mailto:${contact.email}`} onClick={stop} className="flex items-center gap-1.5 transition-colors hover:text-primary-700">
              <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d={icons.mail} />
                <path strokeLinecap="round" strokeLinejoin="round" d={icons.mailFlap} />
              </svg>
              <span className="truncate">{contact.email}</span>
            </a>
          ) : null}
          {contact.phone ? (
            <a href={`tel:${contact.phone}`} onClick={stop} className="flex items-center gap-1.5 transition-colors hover:text-primary-700">
              <Ico d={icons.phone} />
              <span className="truncate">{formatPhoneDisplay(contact.phone, { country: contact.country })}</span>
            </a>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <span className="truncate text-[11px] text-slate-400">
          {contact.created_at ? `Added ${formatDistanceToNow(contact.created_at)}` : ''}
        </span>
        <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <IconButton title={t('views:cards.sendEmail')} onClick={onEmail}>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d={icons.mail} />
              <path strokeLinecap="round" strokeLinejoin="round" d={icons.mailFlap} />
            </svg>
          </IconButton>
          <IconButton title="Add follow-up" onClick={onFollowUp}><Ico d={icons.bell} /></IconButton>
          <IconButton title={t('views:cards.summarizeWithAi')} onClick={() => summarizeAndOpen('contact', contact.id)}>
            <Ico d={icons.sparkle} strokeWidth={1.75} />
          </IconButton>
          <IconButton title={t('views:cards.editContact')} onClick={onEdit}><Ico d={icons.pencil} /></IconButton>
        </div>
      </div>
    </div>
  );
}
