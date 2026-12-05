import api from './api';

const dashboardService = {
  getSummary: async () => {
    const response = await api.get('/dashboard/summary');
    return response.data;
  },

  getAdvanced: async (params = {}) => {
    const response = await api.get('/dashboard/advanced', { params });
    return response.data;
  },

  // CRM Overview page payload (kpis, stage breakdowns, due tasks, follow-ups, recent records).
  crm: async (params = {}) => {
    const response = await api.get('/dashboard/crm', { params });
    return response.data;
  },

  checkIn: async (payload = {}) => {
    const response = await api.post('/dashboard/check-in', payload);
    return response.data;
  },

  checkOut: async (payload = {}) => {
    const response = await api.post('/dashboard/check-out', payload);
    return response.data;
  },
};

export default dashboardService;
