import api from './api';

/**
 * Product feedback (any signed-in user -> platform).
 *   POST /feedback              -> submit    { rating, category, details, context }
 *   GET  /super-admin/feedback  -> adminList (paginated)   [super-admin only]
 *
 * All responses use ApiResponseService { success, message, data }; list
 * endpoints return data: { items, pagination }.
 */
const feedbackService = {
  submit: async (payload) => {
    const response = await api.post('/feedback', payload);
    return response.data;
  },
  adminList: async (params = {}) => {
    const response = await api.get('/super-admin/feedback', { params });
    return response.data;
  },
};

export default feedbackService;
