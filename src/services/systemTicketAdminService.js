import api from './api';

/**
 * Platform-admin side of the System Support channel (super-admin only).
 *
 * Maps to the role:super-admin routes in routes/api.php:
 *   GET   /super-admin/system-tickets               -> getAll  (paginated)
 *   GET   /super-admin/system-tickets/{id}          -> getById
 *   PATCH /super-admin/system-tickets/{id}          -> update  { status?, assigned_to? }
 *   GET   /super-admin/system-tickets/{id}/replies  -> getReplies
 *   POST  /super-admin/system-tickets/{id}/replies  -> addReply { body, visibility }
 *
 * Responses use ApiResponseService { success, message, data }; list endpoints
 * return data: { items, pagination }. The submitter is exposed as `requester`,
 * replies as `author` + `body`.
 */
const systemTicketAdminService = {
  getAll: async (params = {}) => {
    const response = await api.get('/super-admin/system-tickets', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/super-admin/system-tickets/${id}`);
    return response.data;
  },
  getReplies: async (id, params = {}) => {
    const response = await api.get(`/super-admin/system-tickets/${id}/replies`, { params });
    return response.data;
  },
  // visibility: 'shared' (customer-visible, the default — the backend would
  // otherwise silently default an omitted value to 'internal') or 'internal'.
  addReply: async (id, body, visibility = 'shared') => {
    const response = await api.post(`/super-admin/system-tickets/${id}/replies`, { body, visibility });
    return response.data;
  },
  update: async (id, payload) => {
    const response = await api.patch(`/super-admin/system-tickets/${id}`, payload);
    return response.data;
  },
};

export default systemTicketAdminService;
