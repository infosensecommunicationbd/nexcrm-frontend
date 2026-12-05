import api from './api';

const followUpService = {
  getAll: async (params = {}) => {
    const response = await api.get('/follow-ups', { params });
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/follow-ups', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/follow-ups/${id}`, data);
    return response.data;
  },
  complete: async (id) => {
    const response = await api.post(`/follow-ups/${id}/complete`, {});
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/follow-ups/${id}`);
    return response.data;
  },
};

export default followUpService;
