import api from './api';

/**
 * Call logs — lightweight call logging with dispositions attached to
 * contacts / deals / companies. Backed by the /call-logs apiResource.
 */
const callLogService = {
  getAll: async (params = {}) => {
    const response = await api.get('/call-logs', { params });
    return response.data;
  },
  get: async (id) => {
    const response = await api.get(`/call-logs/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/call-logs', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/call-logs/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/call-logs/${id}`);
    return response.data;
  },
};

export default callLogService;
