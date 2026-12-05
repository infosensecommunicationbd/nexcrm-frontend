import { useState, useRef, useEffect } from 'react';
import { chat as aiChat } from '../../services/aiService';
import AiActionConfirm from '../ai/AiActionConfirm';
import KebabMenu from './KebabMenu';
import { useConfirm } from './ConfirmDialog';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import { loadAiChat, saveAiChat, clearAiChat, windowForWire } from '../../utils/aiChatStorage';

const TEXTAREA_MAX_HEIGHT = 160; // ~8 lines before the textarea internally scrolls

// Short replies that mean "do it" / "don't" while a proposal card is waiting.
const AFFIRMATIVE_RE = /^(y|yes|yes please|yeah|yep|yup|ya|ok|okay|k|sure|go|go ahead|do it|proceed|confirm|confirmed|approve|approved|create it|add it|save it|make it|please do|sounds good|fine|correct|right|that's right|yes do it|go for it)[.!?\s]*$/i;
const NEGATIVE_RE = /^(n|no|nope|nah|cancel|stop|don't|dont|do not|never mind|nevermind|abort|discard|no thanks|not now)[.!?\s]*$/i;

// Describe a pending/answered proposal to the model so the conversation keeps
// its context (the API only accepts plain role/content turns).
const describeProposal = (m) => {
  const pa = m.proposedAction;
  if (!pa) return m.content;
  const args = Object.entries(pa.arguments || {})
    .filter(([, v]) => v !== null && v !== '' && v !== undefined)
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(', ');
  return `${m.content || ''}\n[Proposed ${pa.tool} with ${args || 'no fields'}. Waiting for the user to confirm on the card.]`.trim();
};

export default function AiAssistant({ isOpen, onClose, seedMessages = null }) {
  const { t } = useTranslation('ai');
  const { t: tc } = useTranslation('common');
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const { user } = useAuth();
  const userId = user?.id;
  const [confirm, ConfirmDialogEl] = useConfirm();

  // Restore this user's conversation from this browser once we know who they
  // are; a pending proposal card comes back as an expired note (never re-runs).
  const hydratedForRef = useRef(null);
  useEffect(() => {
    if (!userId || hydratedForRef.current === userId) return;
    hydratedForRef.current = userId;
    setMessages(loadAiChat(userId));
  }, [userId]);

  // Persist (debounced) after every change, but never before the restore ran,
  // or the initial empty state would wipe the saved thread.
  useEffect(() => {
    if (!userId || hydratedForRef.current !== userId) return undefined;
    const t = setTimeout(() => saveAiChat(userId, messages), 300);
    return () => clearTimeout(t);
  }, [messages, userId]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
      document.body.style.overflow = 'hidden';
      if (Array.isArray(seedMessages)) {
        setMessages(seedMessages);
      }
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen, seedMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Auto-grow the input as the user types, shrink back when cleared.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
  }, [message]);

  if (!isOpen) return null;

  // Send the conversation so far and append the assistant's reply (or an error bubble).
  // `history` must already end with the user turn we want answered.
  const requestReply = async (history) => {
    setIsTyping(true);
    // Strip non-API fields before sending. The server only accepts role + content.
    // Only a trailing window goes to the model: the on-screen thread can be
    // long, but token cost per turn stays flat and the server's 30-message cap
    // is never reached.
    const wireMessages = windowForWire(history
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.loading && !m.error)
      .map((m) => ({ role: m.role, content: m.proposedAction ? describeProposal(m) : m.content }))
      .filter((m) => m.content));

    try {
      const data = await aiChat(wireMessages);
      const reply = { role: 'assistant', content: data?.message || '…' };
      if (data?.proposed_action) {
        reply.proposedAction = data.proposed_action;
      }
      setMessages((prev) => [...prev, reply]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          // apiError puts the server body on e.data; fall back to e.message.
          content: `⚠️ ${e?.data?.message || e?.message || t('assistant.unreachable')}`,
          error: true,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleSend = () => {
    const text = message.trim();
    if (!text || isTyping) return;

    // A bare "yes" / "no" while a proposal card is still waiting acts on that
    // card instead of round-tripping to the model (which would only re-propose).
    const pendingIdx = messages.findLastIndex((m) => m.proposedAction && !m.resolved);
    if (pendingIdx !== -1 && (AFFIRMATIVE_RE.test(text) || NEGATIVE_RE.test(text))) {
      const confirm = AFFIRMATIVE_RE.test(text);
      setMessages((prev) => {
        const next = [...prev, { role: 'user', content: text }];
        const target = next[pendingIdx];
        next[pendingIdx] = {
          ...target,
          confirmSignal: (target.confirmSignal || 0) + (confirm ? 1 : 0),
          cancelSignal: (target.cancelSignal || 0) + (confirm ? 0 : 1),
        };
        return next;
      });
      setMessage('');
      return;
    }

    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setMessage('');
    requestReply(next);
  };

  // Drop the trailing error bubble and re-ask with the same conversation.
  const retry = () => {
    if (isTyping) return;
    const base = messages.filter((m) => !m.error);
    setMessages(base);
    requestReply(base);
  };

  const handleCopy = (text) => {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text);
  };

  const handleClear = async () => {
    if (isTyping) return;
    const ok = await confirm({
      title: t('assistant.clearTitle'),
      message: t('assistant.clearMessage'),
      confirmLabel: t('assistant.clearConfirm'),
      variant: 'danger',
      // Not a record deletion — no typed-DELETE gate.
      requireText: false,
    });
    if (!ok) return;
    setMessages([]);
    clearAiChat(userId);
    setMessage('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const resolveProposedAction = (idx, outcome) => {
    setMessages((prev) => {
      const next = [...prev];
      const target = next[idx];
      if (!target) return prev;
      if (outcome?.ok) {
        next[idx] = { ...target, proposedAction: null, resolved: true, content: outcome.result?.message || target.content };
      } else if (outcome?.cancelled) {
        next[idx] = { ...target, proposedAction: null, resolved: true, content: t('assistant.actionCancelled') };
      } else {
        // Keep the card so the user can fix/retry; the error shows inside it.
        next[idx] = { ...target, resolved: false, content: target.content };
      }
      return next;
    });
  };

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40" onClick={onClose} />

      {/* Panel */}
      <div className="fixed end-0 top-0 bottom-0 w-96 bg-white border-s border-slate-200 shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-100">
              <svg className="h-4 w-4 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-slate-900">{t('assistant.title')}</span>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <KebabMenu
                align="end"
                items={[
                  { label: t('assistant.clearConversation'), danger: true, onClick: handleClear },
                ]}
              />
            )}
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Messages area */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 mb-4">
                <svg className="h-8 w-8 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-primary-700">NexCRM</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('assistant.subtitle')}</p>
              <p className="text-sm text-slate-500 mt-4 max-w-[16rem]">
                {t('assistant.welcome')}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg, idx) => {
                if (msg.proposedAction) {
                  return (
                    <div key={idx} className="space-y-2">
                      {msg.content && (
                        <div className="flex justify-start">
                          <div className="w-full rounded-2xl px-4 py-2.5 text-sm bg-slate-100 text-slate-800 whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                        </div>
                      )}
                      <AiActionConfirm
                        tool={msg.proposedAction.tool}
                        args={msg.proposedAction.arguments}
                        confirmSignal={msg.confirmSignal || 0}
                        cancelSignal={msg.cancelSignal || 0}
                        onResolved={(outcome) => resolveProposedAction(idx, outcome)}
                      />
                    </div>
                  );
                }

                const baseClasses = msg.role === 'user'
                  ? 'bg-primary-600 text-white'
                  : msg.error
                    ? 'bg-red-50 text-red-800 border border-red-200'
                    : msg.loading
                      ? 'bg-slate-100 text-slate-500 italic'
                      : 'bg-slate-100 text-slate-800';

                // User bubbles stay narrower so right-aligned chat reads tight;
                // assistant replies fill the panel so long summaries don't waste
                // half the width on whitespace.
                const widthClasses = msg.role === 'user' ? 'max-w-[85%]' : 'w-full';

                return (
                  <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`${widthClasses} rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words ${baseClasses}`}>
                      {msg.content}
                    </div>
                    {msg.role === 'assistant' && !msg.loading && (
                      <div className="mt-1 flex items-center gap-3 px-1">
                        {msg.error ? (
                          <button type="button" onClick={retry} disabled={isTyping} className="text-xs font-medium text-primary-600 hover:underline disabled:opacity-50">{tc('actions.retry')}</button>
                        ) : (
                          <button type="button" onClick={() => handleCopy(msg.content)} className="text-xs text-slate-400 hover:text-slate-600">{tc('actions.copy')}</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-slate-100 rounded-2xl px-4 py-3">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input area */}
        <div className="border-t border-slate-200 px-4 py-3">
          <div className="rounded-xl border border-slate-200 bg-white focus-within:border-primary-300 focus-within:ring-2 focus-within:ring-primary-100">
            <textarea
              ref={inputRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('assistant.placeholder')}
              rows={1}
              disabled={isTyping}
              style={{ maxHeight: TEXTAREA_MAX_HEIGHT }}
              className="w-full resize-none border-0 bg-transparent px-3 pt-2.5 pb-1 text-sm text-slate-800 placeholder-slate-400 focus:outline-none disabled:opacity-60 overflow-y-auto"
            />
            <div className="flex items-center justify-end px-3 pb-2">
              <button
                onClick={handleSend}
                disabled={!message.trim() || isTyping}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-600 text-white disabled:opacity-40 hover:bg-primary-700 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19V5m0 0l-7 7m7-7l7 7" />
                </svg>
              </button>
            </div>
          </div>

        </div>
      </div>
      <ConfirmDialogEl />
    </>
  );
}
