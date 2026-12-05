import api from './api';
import publicApi from './publicApi';

const quoteService = {
  list: async (params = {}) => (await api.get('/quotes', { params })).data,
  get: async (id) => (await api.get(`/quotes/${id}`)).data,
  create: async (data) => (await api.post('/quotes', data)).data,
  update: async (id, data) => (await api.put(`/quotes/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/quotes/${id}`)).data,
  stats: async () => (await api.get('/quotes/stats')).data,
  duplicate: async (id) => (await api.post(`/quotes/${id}/duplicate`)).data,
  // Send via app SMTP (with PDF attach) or log a Gmail send: { to, cc, subject, message, attach_pdf, include_link, via }
  send: async (id, payload = {}) => (await api.post(`/quotes/${id}/send`, payload)).data,
  // Internal manual status change: { status, accepted_by_name? }
  mark: async (id, payload) => (await api.post(`/quotes/${id}/mark`, payload)).data,
  convert: async (id) => (await api.post(`/quotes/${id}/convert`)).data,

  // PDF: relative path (for Gmail attachment URL) + a blob fetch (download/print).
  pdfPath: (id) => `/quotes/${id}/pdf`,
  fetchPdfBlob: async (id) => (await api.get(`/quotes/${id}/pdf`, { responseType: 'blob' })).data,

  // Org-level quote defaults (terms / notes / validity / currency / tax)
  settings: async () => (await api.get('/quotes/settings')).data,
  updateSettings: async (data) => (await api.put('/quotes/settings', data)).data,

  // Public (no auth)
  getPublic: async (token) => (await publicApi.get(`/q/${token}`)).data,
  fetchPublicPdfBlob: async (token) => (await publicApi.get(`/q/${token}/pdf`, { responseType: 'blob' })).data,
  accept: async (token, data = {}) => (await publicApi.post(`/q/${token}/accept`, data)).data,
  decline: async (token, data = {}) => (await publicApi.post(`/q/${token}/decline`, data)).data,
  applyPublicCoupon: async (token, code) => (await publicApi.post(`/q/${token}/apply-coupon`, { code })).data,
  removePublicCoupon: async (token) => (await publicApi.delete(`/q/${token}/coupon`)).data,
};

export default quoteService;
