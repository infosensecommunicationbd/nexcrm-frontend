import api from './api';

const incentiveService = {
  list: async (params = {}) => {
    const response = await api.get('/hr/incentives', { params });
    return response.data;
  },
  byEmployee: async (params = {}) => {
    const response = await api.get('/hr/incentives/by-employee', { params });
    return response.data;
  },
  employeeProfile: async (employeeId) => {
    const response = await api.get(`/hr/incentives/employee/${employeeId}`);
    return response.data;
  },
  invoice: async (employeeId, params = {}) => {
    const response = await api.get(`/hr/incentives/employee/${employeeId}/invoice`, { params });
    return response.data;
  },
  settings: async () => {
    const response = await api.get('/hr/incentives/settings');
    return response.data;
  },
  updateSettings: async (data) => {
    const response = await api.put('/hr/incentives/settings', data);
    return response.data;
  },
  get: async (id) => {
    const response = await api.get(`/hr/incentives/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/hr/incentives', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/hr/incentives/${id}`, data);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/hr/incentives/${id}`);
    return response.data;
  },
  submit: async (id) => {
    const response = await api.post(`/hr/incentives/${id}/submit`);
    return response.data;
  },
  approve: async (id) => {
    const response = await api.post(`/hr/incentives/${id}/approve`);
    return response.data;
  },
  reject: async (id, reason) => {
    const response = await api.post(`/hr/incentives/${id}/reject`, { reason });
    return response.data;
  },
  markPaid: async (id, paymentDate) => {
    const response = await api.post(`/hr/incentives/${id}/mark-paid`, {
      payment_date: paymentDate,
    });
    return response.data;
  },
};

export default incentiveService;
