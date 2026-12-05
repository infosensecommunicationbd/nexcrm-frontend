/**
 * Per-user, per-browser persistence for the AI assistant chat.
 *
 * Two independent limits, on purpose:
 *  - what the user SEES survives reloads (last AI_CHAT_MAX_STORED messages,
 *    dropped after AI_CHAT_IDLE_TTL_MS of inactivity);
 *  - what is SENT to the model each turn is a small trailing window
 *    (windowForWire) so token cost stays flat however long the thread gets, and
 *    the server's 30-message cap (AiChatRequest) is never hit.
 *
 * Stored shape: { v: 1, updatedAt: epochMs, messages: [{ role, content, proposedAction?, resolved? }] }
 * under key `nexcrm_ai_chat_<userId>`. Cleared on logout (clearAllAiChats).
 */

const PREFIX = 'nexcrm_ai_chat_';
const VERSION = 1;

export const AI_CHAT_MAX_STORED = 40;
export const AI_CHAT_IDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const AI_CHAT_WIRE_MAX_MESSAGES = 12;
export const AI_CHAT_WIRE_MAX_CHARS = 12000;

export const EXPIRED_PROPOSAL_TEXT = 'This suggestion has expired. Ask again and I will propose it fresh.';

export function aiChatKey(userId) {
  return userId ? `${PREFIX}${userId}` : null;
}

function isStorable(m) {
  return m && (m.role === 'user' || m.role === 'assistant') && !m.loading && !m.error && typeof m.content === 'string';
}

/** A message restored from storage: a still-pending proposal card must never execute again. */
function rehydrate(m) {
  const out = { role: m.role, content: m.content || '' };
  if (m.resolved) out.resolved = true;
  if (m.proposedAction && !m.resolved) {
    out.content = [m.content, EXPIRED_PROPOSAL_TEXT].filter(Boolean).join('\n\n');
    out.resolved = true;
    out.expiredProposal = true;
  }
  return out;
}

export function loadAiChat(userId) {
  const key = aiChatKey(userId);
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== VERSION || !Array.isArray(parsed.messages)) return [];
    if (Date.now() - Number(parsed.updatedAt || 0) > AI_CHAT_IDLE_TTL_MS) {
      window.localStorage.removeItem(key);
      return [];
    }
    return parsed.messages.filter(isStorable).map(rehydrate);
  } catch {
    return [];
  }
}

export function saveAiChat(userId, messages) {
  const key = aiChatKey(userId);
  if (!key) return;
  try {
    const kept = (messages || [])
      .filter(isStorable)
      .slice(-AI_CHAT_MAX_STORED)
      .map((m) => {
        const out = { role: m.role, content: m.content };
        if (m.proposedAction) out.proposedAction = m.proposedAction;
        if (m.resolved) out.resolved = true;
        return out;
      });
    if (kept.length === 0) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify({ v: VERSION, updatedAt: Date.now(), messages: kept }));
  } catch {
    /* quota / private mode — the chat just won't persist */
  }
}

export function clearAiChat(userId) {
  const key = aiChatKey(userId);
  if (!key) return;
  try { window.localStorage.removeItem(key); } catch { /* ignore */ }
}

/** Logout: drop every user's chat on this device (shared-machine safety). */
export function clearAllAiChats() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch { /* ignore */ }
}

/**
 * Trailing window of `{role, content}` turns to send to the model. Always keeps
 * the final (user) turn; trims oldest-first by count, then by total characters.
 */
export function windowForWire(wire) {
  let out = (wire || []).slice(-AI_CHAT_WIRE_MAX_MESSAGES);
  let total = out.reduce((n, m) => n + (m.content?.length || 0), 0);
  while (out.length > 1 && total > AI_CHAT_WIRE_MAX_CHARS) {
    total -= out[0].content?.length || 0;
    out = out.slice(1);
  }
  return out;
}
