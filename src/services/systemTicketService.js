import api from './api';

/**
 * Organization-side System Support channel (org admin -> platform admin).
 *
 * Maps to the role:organization routes in routes/api.php:
 *   GET   /system-tickets                       -> getAll
 *   POST  /system-tickets                       -> create
 *   GET   /system-tickets/{id}                  -> getById
 *   PATCH /system-tickets/{id}/status           -> updateStatus
 *   GET   /system-tickets/{id}/replies          -> getReplies
 *   POST  /system-tickets/{id}/replies          -> addReply
 *
 * The Bearer token is attached by the shared api.js interceptor. All list
 * endpoints return { data: { items, pagination } } via ApiResponseService.
 */
const systemTicketService = {
  getAll: async (params = {}) => {
    const response = await api.get('/system-tickets', { params });
    return response.data;
  },
  create: async (data) => {
    // Backend accepts subject (required), description, category, priority.
    const response = await api.post('/system-tickets', data);
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/system-tickets/${id}`);
    return response.data;
  },
  // Org may reopen (open) or close (closed) their own ticket.
  updateStatus: async (id, status) => {
    const response = await api.patch(`/system-tickets/${id}/status`, { status });
    return response.data;
  },
  getReplies: async (id, params = {}) => {
    const response = await api.get(`/system-tickets/${id}/replies`, { params });
    return response.data;
  },
  addReply: async (id, body) => {
    // Org replies are always 'shared' server-side; only body is accepted.
    const response = await api.post(`/system-tickets/${id}/replies`, { body });
    return response.data;
  },
};

export default systemTicketService;
