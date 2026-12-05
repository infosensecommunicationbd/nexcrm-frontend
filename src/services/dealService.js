import api from './api';

const dealService = {
  getAll: async (params = {}) => {
    const response = await api.get('/deals', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/deals/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/deals', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/deals/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/deals/${id}`);
    return response.data;
  },
  getPipelines: async () => {
    const response = await api.get('/deal-pipelines');
    return response.data;
  },
};

export default dealService;
