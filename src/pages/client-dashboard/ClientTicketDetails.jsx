/**
 * ClientTicketDetails — Client portal single ticket view.
 * Shows only client-safe information.
 */
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Badge, Button, Textarea, LoadingState, ErrorState, BackButton } from '../../components';
import { formatDate } from '../../utils/formatters';
import {
  TICKET_STATUS_LABELS,
  TICKET_STATUS_BADGE_COLOR,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_BADGE_COLOR,
} from '../../constants/crmOptions';
import useAuth from '../../hooks/useAuth';
import clientPortalService from '../../services/clientPortalService';
import UserAvatar from '../../components/ui/UserAvatar';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

export default function ClientTicketDetails() {
  const { t } = useTranslation('portal');
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [replies, setReplies] = useState([]);
  const [replyBody, setReplyBody] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [posting, setPosting] = useState(false);
  const [replyError, setReplyError] = useState('');

  const fetchTicket = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await clientPortalService.getTicketById(id);
      setTicket(response.data);
    } catch (err) {
      setError(err.status === 403 ? t('ticketDetails.noAccess') : getErrorMessage(err, { action: 'load', entity: 'this ticket' }));
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchReplies = useCallback(async () => {
    try {
      const response = await clientPortalService.getTicketReplies(id);
      setReplies(response.data?.items || []);
    } catch {
      // A reply-thread failure shouldn't blank the whole ticket view.
    }
  }, [id]);

  useEffect(() => { fetchTicket(); fetchReplies(); }, [fetchTicket, fetchReplies]);

  const handlePostReply = async (e) => {
    e?.preventDefault?.();
    if (!replyBody.trim()) return;
    try {
      setPosting(true);
      setReplyError('');
      await clientPortalService.postTicketReply(id, replyBody.trim(), replyFiles);
      setReplyBody('');
      setReplyFiles([]);
      fetchReplies();
    } catch (err) {
      setReplyError(getErrorMessage(err, { action: 'save', entity: 'your reply' }));
    } finally {
      setPosting(false);
    }
  };

  const handleDownloadAttachment = (replyId, attachment) => {
    clientPortalService.downloadReplyAttachment(id, replyId, attachment.id, attachment.original_name);
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchTicket} />;
  if (!ticket) return null;

  const isClosed = ['resolved', 'closed'].includes(ticket.status);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <BackButton onClick={() => navigate('/client/tickets')} label={t('ticketDetails.backToTickets')} />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-slate-900">{ticket.title}</h1>
          <div className="flex items-center gap-3 mt-1">
            <Badge color={TICKET_STATUS_BADGE_COLOR[ticket.status] || 'gray'}>{t(`enums.ticketStatus.${ticket.status}`, { defaultValue: TICKET_STATUS_LABELS[ticket.status] || ticket.status })}</Badge>
            <Badge color={TICKET_PRIORITY_BADGE_COLOR[ticket.priority] || 'gray'}>{t(`enums.ticketPriority.${ticket.priority}`, { defaultValue: TICKET_PRIORITY_LABELS[ticket.priority] || ticket.priority })}</Badge>
            <span className="text-xs text-slate-500">{t('ticketDetails.createdLabel', { date: formatDate(ticket.created_at) })}</span>
          </div>
        </div>
      </div>

      {/* Details */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">{t('common.description')}</h2>
        <div className="text-sm text-slate-600 whitespace-pre-wrap break-words">
          {ticket.description || t('ticketDetails.noDescription')}
        </div>
      </div>

      {/* Info grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <InfoCard label={t('common.status')} value={t(`enums.ticketStatus.${ticket.status}`, { defaultValue: TICKET_STATUS_LABELS[ticket.status] || ticket.status })} />
        <InfoCard label={t('common.priority')} value={t(`enums.ticketPriority.${ticket.priority}`, { defaultValue: TICKET_PRIORITY_LABELS[ticket.priority] || ticket.priority })} />
        <InfoCard label={t('common.createdBy')} value={ticket.creator_name || ticket.client_user_name || '—'} />
        <InfoCard label={t('common.project')} value={ticket.project_name || '—'} />
        <InfoCard label={t('common.assignedTo')} value={ticket.assignee?.name || t('common.unassigned')} />
        <InfoCard label={t('common.company')} value={ticket.company?.name || '—'} />
      </div>

      {/* Client update text */}
      {ticket.client_update && (
        <div className="bg-primary-50 border border-primary-100 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-primary-800 mb-2">{t('ticketDetails.latestUpdate')}</h3>
          <p className="text-sm text-primary-700 whitespace-pre-wrap break-words">{ticket.client_update}</p>
        </div>
      )}

      {/* Conversation */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-700 mb-4">{t('ticketDetails.conversation')}</h2>

        {replies.length === 0 ? (
          <p className="text-sm text-slate-400">{t('ticketDetails.noReplies')}</p>
        ) : (
          <div className="space-y-4">
            {replies.map((reply) => {
              const mine = user && reply.created_by === user.id;
              return (
                <div key={reply.id} className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
                  <UserAvatar
                    user={{ name: reply.author?.name || '?', avatar_url: reply.author?.avatar_url }}
                    size={36}
                    className="shrink-0"
                  />
                  <div className={`min-w-0 max-w-[80%] rounded-xl px-4 py-3 ${mine ? 'bg-primary-50 border border-primary-100' : 'bg-slate-50 border border-slate-100'}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-slate-700">{mine ? t('common.you') : (reply.author?.name || t('common.support'))}</span>
                      <span className="text-[11px] text-slate-400">{formatDate(reply.created_at)}</span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{reply.body}</p>
                    {reply.attachments?.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {reply.attachments.map((att) => (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => handleDownloadAttachment(reply.id, att)}
                            className="flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-700"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                            {att.original_name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handlePostReply} className="mt-5 border-t border-slate-100 pt-4">
          {replyError && (
            <div className="mb-3 p-3 rounded-lg bg-red-50 text-sm text-red-600">{replyError}</div>
          )}
          {isClosed && (
            <p className="mb-2 text-xs text-slate-400">{t('ticketDetails.closedNote', { status: (t(`enums.ticketStatus.${ticket.status}`, { defaultValue: TICKET_STATUS_LABELS[ticket.status] || ticket.status || '' })).toLowerCase() })}</p>
          )}
          <Textarea
            rows={3}
            placeholder={t('ticketDetails.replyPlaceholder')}
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
          />
          {replyFiles.length > 0 && (
            <ul className="mt-2 space-y-1">
              {replyFiles.map((file, idx) => (
                <li key={idx} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 text-xs text-slate-600">
                  <span className="truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => setReplyFiles(replyFiles.filter((_, i) => i !== idx))}
                    className="ml-2 text-slate-400 hover:text-red-500"
                  >
                    {t('ticketDetails.remove')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center justify-between">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              {t('ticketDetails.attach')}
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  setReplyFiles([...replyFiles, ...Array.from(e.target.files || [])].slice(0, 5));
                  e.target.value = '';
                }}
              />
            </label>
            <Button type="submit" disabled={posting || !replyBody.trim()}>
              {posting ? t('ticketDetails.sending') : t('ticketDetails.sendReply')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InfoCard({ label, value }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="text-xs font-medium text-slate-500 mb-1">{label}</div>
      <div className="text-sm font-semibold text-slate-900">{value}</div>
    </div>
  );
}
