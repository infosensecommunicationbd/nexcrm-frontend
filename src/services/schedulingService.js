import api from './api';
import publicApi from './publicApi';

const schedulingService = {
  // ── Authenticated: scheduling-page management ──
  list: async () => (await api.get('/scheduling-pages')).data,
  get: async (id) => (await api.get(`/scheduling-pages/${id}`)).data,
  create: async (data) => (await api.post('/scheduling-pages', data)).data,
  update: async (id, data) => (await api.put(`/scheduling-pages/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/scheduling-pages/${id}`)).data,

  // ── Public: self-booking (no auth) ──
  getPublicPage: async (slug) => (await publicApi.get(`/book/${slug}`)).data,
  getSlots: async (slug, params = {}) => (await publicApi.get(`/book/${slug}/slots`, { params })).data,
  book: async (slug, data) => (await publicApi.post(`/book/${slug}`, data)).data,
};

export default schedulingService;
