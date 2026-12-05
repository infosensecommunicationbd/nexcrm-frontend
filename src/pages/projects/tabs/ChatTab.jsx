import { useTranslation } from 'react-i18next';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Badge, Button, Select, Textarea, LoadingState, EmptyState, ErrorState } from '../../../components';
import UserAvatar from '../../../components/ui/UserAvatar';
import Tooltip from '../../../components/ui/Tooltip';
import { useToast } from '../../../components/ui/Toast';
import useAuth from '../../../hooks/useAuth';
import { LABELS } from '../../../constants/labels';
import { PROJECT_UPDATE_VISIBILITY_OPTIONS } from '../../../constants/crmOptions';
import projectService from '../../../services/projectService';
import { getErrorMessage } from '../../../utils/apiError';

const CHAT_ICON = 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z';
const PAGE_SIZE = 100;      // the API returns the LATEST page, oldest → newest
const NEAR_BOTTOM_PX = 200; // within this of the end counts as "reading the latest"
const POLL_MS = 10000;

const ChatTab = ({ projectId }) => {
  const { t } = useTranslation('projects');
  const toast = useToast();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [visibility, setVisibility] = useState('internal');
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const textareaRef = useRef(null);
  const pollRef = useRef(null);
  const nearBottomRef = useRef(true);           // tracked on scroll; a fresh tab opens at the bottom
  const lastMessageIdRef = useRef(undefined);   // undefined = nothing painted yet

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  const fetchMessages = useCallback(async (showLoading = false) => {
    if (showLoading) { setLoading(true); setError(null); }
    try {
      const res = await projectService.getMessages(projectId, { per_page: PAGE_SIZE });
      const items = res.data?.items || res.data || [];
      const list = Array.isArray(items) ? items : [];
      setMessages(list);
      setTotal(res.data?.pagination?.total ?? list.length);
    } catch (err) {
      // The background poll stays quiet; only the first load surfaces an error.
      if (showLoading) setError(getErrorMessage(err, { action: 'load', entity: 'messages' }));
    } finally { if (showLoading) setLoading(false); }
  }, [projectId]);

  useEffect(() => {
    lastMessageIdRef.current = undefined;
    fetchMessages(true);
    pollRef.current = setInterval(() => fetchMessages(false), POLL_MS);
    return () => clearInterval(pollRef.current);
  }, [fetchMessages]);

  // Auto-scroll only when a NEW last message arrived AND the reader is near the
  // bottom (or the message is their own). The poll replaces the array every 10 s,
  // so scrolling on every change yanked anyone reading history back down.
  useEffect(() => {
    if (loading) return;
    const last = messages[messages.length - 1];
    const lastId = last?.id ?? null;
    if (lastId === lastMessageIdRef.current) return;
    const firstPaint = lastMessageIdRef.current === undefined;
    lastMessageIdRef.current = lastId;
    if (!last) return;
    const isOwn = user?.id != null && (last.author?.id === user.id || last.created_by === user.id);
    if (firstPaint) scrollToBottom('auto');
    else if (nearBottomRef.current || isOwn) scrollToBottom();
  }, [messages, loading, user?.id, scrollToBottom]);

  const handleSend = async () => {
    const body = input.trim();
    if (!body || sending) return;
    setSending(true);
    setInput('');
    try {
      await projectService.sendMessage(projectId, { body, visibility });
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      await fetchMessages(false);
    } catch (err) {
      setInput(body);
      // 'send' isn't one of apiError's verbs, so build the house-style line here.
      toast.error(`${t('projects:toasts.couldNotSendMessage')} ${getErrorMessage(err)}`);
    } finally { setSending(false); }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const distance = scrollHeight - scrollTop - clientHeight;
    nearBottomRef.current = distance <= NEAR_BOTTOM_PX;
    setShowScrollBtn(distance > NEAR_BOTTOM_PX);
  };

  const groupMessagesByDate = (msgs) => {
    const groups = {};
    msgs.forEach((msg) => {
      const date = msg.created_at ? new Date(msg.created_at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) : 'Unknown';
      if (!groups[date]) groups[date] = [];
      groups[date].push(msg);
    });
    return groups;
  };

  const grouped = groupMessagesByDate(messages);

  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-lg overflow-hidden" style={{ height: 'min(calc(100vh - 18rem), 700px)', minHeight: '400px' }}>
      {/* Chat Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d={CHAT_ICON} />
          </svg>
          <h3 className="text-sm font-semibold text-slate-700">{t('projects:chat.title')}</h3>
          <span className="text-xs text-slate-400">{total} {total === 1 ? 'message' : 'messages'}</span>
        </div>
        <div className="flex items-center gap-2">
          <Select
            id="chat-visibility"
            options={PROJECT_UPDATE_VISIBILITY_OPTIONS}
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            className="w-40"
          />
        </div>
      </div>

      {/* Messages Area */}
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="h-full overflow-y-auto px-4 py-3 space-y-0" onScroll={handleScroll}>
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <LoadingState message={t('projects:loading.messages')} className="py-12" spinnerClassName="h-8 w-8" />
            </div>
          ) : error ? (
            <ErrorState message={error} onRetry={() => fetchMessages(true)} />
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <EmptyState
                icon={CHAT_ICON}
                title={t('projects:chat.noMessagesLong')}
                description={t('projects:chat.startConversation')}
              />
            </div>
          ) : (
            Object.entries(grouped).map(([date, msgs]) => (
              <div key={date}>
                <div className="flex items-center gap-3 my-3">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">{date}</span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
                {msgs.map((msg, i) => {
                  const prevMsg = i > 0 ? msgs[i - 1] : null;
                  const showAuthor = !prevMsg || prevMsg.author?.id !== msg.author?.id;
                  return (
                    <div key={msg.id} className={`flex gap-2.5 ${showAuthor ? 'mt-3' : 'mt-0.5'}`}>
                      {showAuthor ? (
                        <UserAvatar user={msg.author} size={32} className="mt-0.5" />
                      ) : (
                        <div className="w-8 flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        {showAuthor && (
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-semibold text-slate-800">{msg.author?.name || 'Unknown'}</span>
                            <span className="text-[10px] text-slate-400">
                              {msg.created_at ? new Date(msg.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
                            </span>
                            {msg.visibility === 'client_visible' && <Badge color="green">{t('projects:fields.client')}</Badge>}
                          </div>
                        )}
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{msg.body}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>
        {showScrollBtn && (
          <Tooltip title={t('projects:chat.scrollToBottom')} description={t('projects:chat.jumpToLatest')}>
            <Button
              size="sm"
              onClick={() => scrollToBottom()}
              aria-label={t('projects:chat.scrollToBottom')}
              className="absolute bottom-3 end-3 z-10 !h-8 !w-8 !rounded-full !px-0 shadow-lg"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </Button>
          </Tooltip>
        )}
      </div>

      {/* Input Area */}
      <div className="border-t border-slate-200 p-3 bg-white flex-shrink-0">
        <div className="flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            id="chat-message"
            className="flex-1"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onInput={(e) => { e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`; }}
            placeholder={t('projects:chat.typeMessage')}
            rows={1}
            style={{ resize: 'none', minHeight: '42px', maxHeight: '120px' }}
          />
          <Tooltip title={t('projects:chat.sendMessage')} description={t('projects:chat.sendToChat')}>
            <span className="inline-flex flex-shrink-0">
              <Button
                onClick={handleSend}
                disabled={!input.trim() || sending}
                aria-label={t('projects:chat.sendMessage')}
                className="flex-shrink-0 !px-2.5"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </Button>
            </span>
          </Tooltip>
        </div>
        {visibility === 'client_visible' && (
          <p className="text-[10px] text-green-600 mt-1.5 px-1">{t('projects:chat.messagesVisibleToClients')}</p>
        )}
      </div>
    </div>
  );
};

export default ChatTab;
