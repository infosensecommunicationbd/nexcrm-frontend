import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import { ROUTES } from '../../constants/routes';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Textarea from '../../components/ui/Textarea';
import { RecordDetailShell, LoadingState, ErrorState } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import {
  TICKET_PRIORITY_BADGE_COLOR,
  TICKET_STATUS_BADGE_COLOR,
} from '../../constants/crmOptions';

const HEADER_ICON = 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 3v-3z';
import systemTicketService from '../../services/systemTicketService';

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

function Message({ mine, name, body, timestamp, avatarUrl }) {
  const { t } = useTranslation('support');
  return (
    <div className="flex items-start gap-3">
      <UserAvatar user={{ name: name || t('supportTicketDetails.support'), avatar_url: avatarUrl }} size={32} />
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-sm font-medium text-slate-800">{name}</span>
          <span className="text-[11px] text-slate-400">{formatTimestamp(timestamp)}</span>
        </div>
        <div
          className={`whitespace-pre-wrap rounded-xl border px-3.5 py-2.5 text-sm text-slate-700 ${
            mine ? 'border-primary-100 bg-primary-50/60' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {body}
        </div>
      </div>
    </div>
  );
}

export default function SupportTicketDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation('support');
  const toast = useToast();
  const statusLabel = (v) => (v && i18n.exists(`support:status.${v}`) ? t(`status.${v}`) : v);
  const priorityLabel = (v) => (v && i18n.exists(`support:priority.${v}`) ? t(`priority.${v}`) : v);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [replies, setReplies] = useState([]);
  const [repliesLoading, setRepliesLoading] = useState(true);

  const [replyBody, setReplyBody] = useState('');
  const [replyError, setReplyError] = useState(null);
  const [replySending, setReplySending] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  const loadReplies = useCallback(async () => {
    setRepliesLoading(true);
    try {
      // Page through the whole thread (the API caps per_page at 100).
      setReplies(await fetchAllPages((params) => systemTicketService.getReplies(id, params)));
    } catch {
      // The thread error surfaces via the reply form; keep the page usable.
      setReplies([]);
    } finally {
      setRepliesLoading(false);
    }
  }, [id]);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await systemTicketService.getById(id);
      setTicket(res?.data || null);
    } catch (err) {
      setError(err?.message || t('supportTicketDetails.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTicket();
    loadReplies();
  }, [loadTicket, loadReplies]);

  const sendReply = async (e) => {
    e.preventDefault();
    if (!replyBody.trim() || replySending) return;
    setReplySending(true);
    setReplyError(null);
    try {
      await systemTicketService.addReply(id, replyBody.trim());
      setReplyBody('');
      await loadReplies();
    } catch (err) {
      setReplyError(err?.message || t('supportTicketDetails.replyFailed'));
    } finally {
      setReplySending(false);
    }
  };

  const changeStatus = async (status) => {
    if (statusSaving) return;
    const closing = status === 'closed';
    const subject = ticket?.subject || t('supportTicketDetails.fallbackTicket');
    const ok = await confirm(
      closing
        ? {
            title: t('supportTicketDetails.closeConfirmTitle'),
            message: t('supportTicketDetails.closeConfirmMessage', { subject }),
            confirmLabel: t('supportTicketDetails.closeTicket'),
            variant: 'danger',
            requireText: false,
          }
        : {
            title: t('supportTicketDetails.reopenConfirmTitle'),
            message: t('supportTicketDetails.reopenConfirmMessage', { subject }),
            confirmLabel: t('supportTicketDetails.reopen'),
            variant: 'info',
          }
    );
    if (!ok) return;
    setStatusSaving(true);
    try {
      const res = await systemTicketService.updateStatus(id, status);
      setTicket(res?.data || ((t) => ({ ...t, status })));
      toast.success(t('supportTicketDetails.statusUpdated'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('entities.ticket'), fallback: t('supportTicketDetails.statusUpdateFailed') }));
    } finally {
      setStatusSaving(false);
    }
  };

  if (loading) return <LoadingState message={t('supportTicketDetails.loadingTicket')} />;
  if (error || !ticket) return <ErrorState message={error || t('supportTicketDetails.ticketNotFound')} onRetry={loadTicket} />;

  const isClosable = ['open', 'in_progress'].includes(ticket.status);
  const isReopenable = ['resolved', 'closed'].includes(ticket.status);

  const avatar = (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={HEADER_ICON} /></svg>
    </span>
  );
  const badges = (
    <>
      <Badge color={TICKET_STATUS_BADGE_COLOR[ticket.status] || 'gray'}>{statusLabel(ticket.status)}</Badge>
      <Badge color={TICKET_PRIORITY_BADGE_COLOR[ticket.priority] || 'gray'}>{priorityLabel(ticket.priority)}</Badge>
    </>
  );
  const actions = (
    <>
      {isClosable ? <Button variant="secondary" size="sm" disabled={statusSaving} onClick={() => changeStatus('closed')}>{statusSaving ? t('supportTicketDetails.saving') : t('supportTicketDetails.closeTicket')}</Button> : null}
      {isReopenable ? <Button variant="secondary" size="sm" disabled={statusSaving} onClick={() => changeStatus('open')}>{statusSaving ? t('supportTicketDetails.saving') : t('supportTicketDetails.reopen')}</Button> : null}
    </>
  );

  return (
    <>
    <RecordDetailShell
      pageTitle={ticket.subject}
      avatar={avatar}
      title={ticket.subject}
      badges={badges}
      subtitle={<span>{t('supportTicketDetails.opened', { date: formatTimestamp(ticket.created_at) })}</span>}
      onBack={() => navigate(ROUTES.SUPPORT_TICKETS)}
      backLabel={t('supportTicketDetails.backLabel')}
      actions={actions}
      tabs={[{ key: 'conversation', label: t('supportTicketDetails.conversation'), icon: HEADER_ICON }]}
      activeTab="conversation"
      onTabChange={() => {}}
    >
      <>
          {/* Conversation */}
          <Card className="!p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">{t('supportTicketDetails.conversation')}</h2>
            <div className="space-y-4">
              {/* Opening message = the original request */}
              {ticket.description ? (
                <Message mine name={user?.name || t('supportTicketDetails.you')} avatarUrl={user?.avatar_url} body={ticket.description} timestamp={ticket.created_at} />
              ) : null}

              {repliesLoading ? (
                <LoadingState message={t('supportTicketDetails.loadingConversation')} className="py-8" spinnerClassName="h-8 w-8" />
              ) : (
                replies.map((reply) => {
                  const mine = reply.author?.id && user?.id && reply.author.id === user.id;
                  return (
                    <Message
                      key={reply.id}
                      mine={mine}
                      name={mine ? (user?.name || t('supportTicketDetails.you')) : (reply.author?.name || t('supportTicketDetails.supportTeam'))}
                      avatarUrl={mine ? user?.avatar_url : reply.author?.avatar_url}
                      body={reply.body}
                      timestamp={reply.created_at}
                    />
                  );
                })
              )}

              {!repliesLoading && replies.length === 0 && !ticket.description ? (
                <p className="py-2 text-center text-xs text-slate-400">{t('supportTicketDetails.noMessages')}</p>
              ) : null}
            </div>

            {/* Reply composer */}
            <form onSubmit={sendReply} className="mt-5 border-t border-slate-100 pt-4">
              {replyError ? (
                <div className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{replyError}</div>
              ) : null}
              <Textarea
                id="support-reply"
                label={t('supportTicketDetails.addReply')}
                rows={3}
                placeholder={t('supportTicketDetails.replyPlaceholder')}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
              />
              <div className="mt-2">
                <Button type="submit" size="sm" disabled={replySending || !replyBody.trim()}>
                  {replySending ? t('supportTicketDetails.sending') : t('supportTicketDetails.sendReply')}
                </Button>
              </div>
            </form>
          </Card>
      </>
    </RecordDetailShell>
    <ConfirmDialogEl />
    </>
  );
}
