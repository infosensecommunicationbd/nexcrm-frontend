import api from './api';

/**
 * Thin client for the backend AI module. The interceptor in api.js already
 * unwraps errors into a thrown Error; the success envelope shape from the
 * backend is `{ success, message, data, errors }` so we always return `.data.data`.
 */

export const ENTITY_TYPES = ['contact', 'company', 'deal', 'lead', 'project', 'ticket', 'subdeal', 'hremployee', 'automation'];

/**
 * Generation calls run on the server's synchronous request thread and, with the
 * self-hosted CPU model on the VPS, a reply can take well over the 30 s axios
 * default. Match the backend's OLLAMA_TIMEOUT (240 s) so a slow-but-fine answer
 * is never thrown away as a timeout.
 */
const GENERATION_TIMEOUT_MS = 240_000;

export const aiHealth = () =>
  api.get('/ai/health').then((r) => r.data.data);

export const summarizeEntity = (entity, id) =>
  api.post(`/ai/summarize/${entity}/${id}`, null, { timeout: GENERATION_TIMEOUT_MS }).then((r) => r.data.data);

/**
 * Send a chat history. Server returns { message, proposed_action }.
 * `messages` is an array of { role: 'user'|'assistant', content: string }.
 */
export const chat = (messages) =>
  api.post('/ai/chat', { messages }, { timeout: GENERATION_TIMEOUT_MS }).then((r) => r.data.data);

/**
 * Ask the AI to draft an email from a short description. Optionally personalises
 * from a recipient record. Returns { subject, body } (body is simple HTML).
 * payload: { prompt, entity_type?, entity_id?, tone? }
 */
export const composeEmail = (payload) =>
  api.post('/ai/compose-email', payload, { timeout: GENERATION_TIMEOUT_MS }).then((r) => r.data.data);

/** Confirm + commit an AI-proposed tool call. Server re-validates the args. */
export const executeAction = (tool, args) =>
  api
    .post('/ai/actions/execute', { tool, arguments: args })
    .then((r) => r.data.data);

/**
 * Company AI knowledge base — free-text the company maintains so the assistant
 * can answer questions about it. Returns { content, updated_at }. Org-admin only.
 */
export const getAiKnowledge = () =>
  api.get('/ai/knowledge-base').then((r) => r.data.data);

export const saveAiKnowledge = (content) =>
  api.put('/ai/knowledge-base', { content }).then((r) => r.data.data);

/**
 * Ask the AI to draft the knowledge base from the org's website (set in
 * Company settings). Returns { content, source_url, pages_read }. The draft is
 * NOT saved — the caller fills the editor so the user can review before saving.
 * Throws with `err.data.errors.code === 'no_website'` when no website is set.
 */
export const generateAiKnowledge = () =>
  api.post('/ai/knowledge-base/generate', null, { timeout: GENERATION_TIMEOUT_MS }).then((r) => r.data.data);
