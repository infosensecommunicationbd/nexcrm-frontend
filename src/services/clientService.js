import api from './api';

const clientService = {
  getAll: async (params = {}) => {
    const response = await api.get('/clients', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/clients/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/clients', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/clients/${id}`, data);
    return response.data;
  },
  toggleDisable: async (id) => {
    const response = await api.post(`/clients/${id}/toggle-disable`);
    return response.data;
  },
  resetPassword: async (id, password) => {
    const response = await api.post(`/clients/${id}/reset-password`, { password });
    return response.data;
  },
  resendInvite: async (id) => {
    const response = await api.post(`/clients/${id}/resend-invite`);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/clients/${id}`);
    return response.data;
  },
  assignProject: async (projectId, payload) => {
    const response = await api.post(`/projects/${projectId}/clients`, payload);
    return response.data;
  },
};

export default clientService;
