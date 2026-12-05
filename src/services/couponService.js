import api from './api';

const couponService = {
  list: async (params = {}) => (await api.get('/coupons', { params })).data,
  get: async (id) => (await api.get(`/coupons/${id}`)).data,
  create: async (data) => (await api.post('/coupons', data)).data,
  update: async (id, data) => (await api.put(`/coupons/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/coupons/${id}`)).data,
  stats: async () => (await api.get('/coupons/stats')).data,
  // Validate a code against a subtotal (+ the cart's product ids, for product-scoped coupons).
  validate: async (code, params = {}) => (await api.post('/coupons/validate', { code, ...params })).data,
};

export default couponService;
