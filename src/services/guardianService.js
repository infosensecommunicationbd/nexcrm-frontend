import api from './api';

/**
 * Thin client for the NexCRM Guardian API. The Guardian answers only from
 * published Help Center articles + live plan facts; without an AI provider
 * key on the server it runs in guide mode (article matches). Either way the
 * endpoints return the same envelope: { success, message, data, errors }.
 */

export const guardianStatus = () =>
  api.get('/guardian/status').then((r) => r.data.data);

/** payload: { question, conversation_id?, locale? } */
export const guardianAsk = (payload) =>
  api.post('/guardian/ask', payload, { timeout: 120_000 }).then((r) => r.data.data);

export const guardianEscalate = (conversationId) =>
  api.post('/guardian/escalate', { conversation_id: conversationId }).then((r) => r.data.data);

/** Admin review list (org admins: own org only). params: { unanswered?, escalated?, page?, per_page? } */
export const guardianConversations = (params = {}) =>
  api.get('/guardian/conversations', { params }).then((r) => r.data.data);

export const guardianConversation = (id) =>
  api.get(`/guardian/conversations/${id}`).then((r) => r.data.data);
