import api from './api';

const salesService = {
  // Sales-focused dashboard payload. Accepts { from, to, months }.
  getDashboard: async (params = {}) => (await api.get('/dashboard/sales', { params })).data,
  // Aggregate sales reports. Accepts { from, to, months }.
  getReports: async (params = {}) => (await api.get('/sales/reports', { params })).data,
};

export default salesService;
