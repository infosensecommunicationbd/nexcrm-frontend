import api from './api';

// Per-rep monthly sales quotas (leaderboard attainment targets).
// All methods return response.data (the {success,message,data} envelope).
const salesQuotaService = {
  // List quotas, optionally for a single month. Accepts { period: 'YYYY-MM' }.
  getAll: async (params = {}) => (await api.get('/sales/quotas', { params })).data,
  // Upsert one rep's quota for a month. { user_id, period, target_amount }.
  save: async (data) => (await api.post('/sales/quotas', data)).data,
  remove: async (id) => (await api.delete(`/sales/quotas/${id}`)).data,
};

export default salesQuotaService;
