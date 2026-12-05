import api from './api';

const timeLogService = {
  list: async (params = {}) => {
    const response = await api.get('/time-logs', { params });
    return response.data;
  },
  active: async () => {
    const response = await api.get('/time-logs/active');
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/time-logs', data);
    return response.data;
  },
  start: async (data) => {
    const response = await api.post('/time-logs', {
      ...data,
      ended_at: null,
      duration_seconds: 0,
    });
    return response.data;
  },
  stop: async (id) => {
    const response = await api.post(`/time-logs/${id}/stop`);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/time-logs/${id}`, data);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/time-logs/${id}`);
    return response.data;
  },
  // Aggregated rollups (My Time hub + manager report). Access mirrors `list`.
  summary: async (params = {}) => {
    const response = await api.get('/time-logs/summary', { params });
    return response.data;
  },
  // Unbilled billable time for a project, grouped by member (manager/admin only).
  billablePreview: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/time-logs/billable-preview`);
    return response.data;
  },
  // Create a draft invoice from a project's billable time.
  generateInvoice: async (projectId, payload) => {
    const response = await api.post(`/projects/${projectId}/time-logs/invoice`, payload);
    return response.data;
  },
};

export default timeLogService;
