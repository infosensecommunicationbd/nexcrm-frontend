import api from './api';

// Reusable canned (saved) replies for the ticket composer.
// { id, title, body, category, created_by, created_at }
const cannedReplyService = {
  getAll: async (params = {}) => {
    const response = await api.get('/canned-replies', { params });
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/canned-replies', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/canned-replies/${id}`, data);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/canned-replies/${id}`);
    return response.data;
  },
};

export default cannedReplyService;
