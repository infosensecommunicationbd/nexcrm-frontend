import api from './api';
import publicApi from './publicApi';
import { downloadFileWithAuth } from '../utils/downloadFile';

const marketingService = {
  // ── Campaigns ──
  list: async (params = {}) => (await api.get('/marketing-campaigns', { params })).data,
  get: async (id) => (await api.get(`/marketing-campaigns/${id}`)).data,
  create: async (data) => (await api.post('/marketing-campaigns', data)).data,
  update: async (id, data) => (await api.put(`/marketing-campaigns/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/marketing-campaigns/${id}`)).data,
  duplicate: async (id) => (await api.post(`/marketing-campaigns/${id}/duplicate`)).data,
  // Email send: queue an email campaign to contacts, list recipients, send a test.
  sendCampaign: async (id, data) => (await api.post(`/marketing-campaigns/${id}/send`, data)).data,
  sendAudience: async (id, data) => (await api.post(`/marketing-campaigns/${id}/send-audience`, data)).data,
  audiencePreview: async (params = {}) => (await api.get('/marketing-campaigns/audience-preview', { params })).data,
  campaignRecipients: async (id) => (await api.get(`/marketing-campaigns/${id}/recipients`)).data,
  sendTestEmail: async (id) => (await api.post(`/marketing-campaigns/${id}/test-email`)).data,
  getAnalytics: async (params = {}) => (await api.get('/marketing/analytics', { params })).data,

  // ── Email & Social: accounts ──
  socialAccounts: async () => (await api.get('/social-accounts')).data,
  createSocialAccount: async (data) => (await api.post('/social-accounts', data)).data,
  removeSocialAccount: async (id) => (await api.delete(`/social-accounts/${id}`)).data,

  // ── Email & Social: posts ──
  socialPosts: async () => (await api.get('/social-posts')).data,
  createPost: async (data) => (await api.post('/social-posts', data)).data,
  updatePost: async (id, data) => (await api.put(`/social-posts/${id}`, data)).data,
  removePost: async (id) => (await api.delete(`/social-posts/${id}`)).data,
  publishPost: async (id) => (await api.post(`/social-posts/${id}/publish`)).data,

  // ── Ads ──
  ads: async (params = {}) => (await api.get('/ad-campaigns', { params })).data,
  getAd: async (id) => (await api.get(`/ad-campaigns/${id}`)).data,
  createAd: async (data) => (await api.post('/ad-campaigns', data)).data,
  updateAd: async (id, data) => (await api.put(`/ad-campaigns/${id}`, data)).data,
  removeAd: async (id) => (await api.delete(`/ad-campaigns/${id}`)).data,

  // ── Forms ──
  forms: async () => (await api.get('/marketing-forms')).data,
  getForm: async (id) => (await api.get(`/marketing-forms/${id}`)).data,
  createForm: async (data) => (await api.post('/marketing-forms', data)).data,
  updateForm: async (id, data) => (await api.put(`/marketing-forms/${id}`, data)).data,
  removeForm: async (id) => (await api.delete(`/marketing-forms/${id}`)).data,
  formSubmissions: async (id) => (await api.get(`/marketing-forms/${id}/submissions`)).data,
  // AI form drafting: describe an idea, get a sanitized form spec to load into
  // the builder. mode 'full' = whole form; 'fields' = just fields to append.
  aiGenerateForm: async (prompt, mode = 'full') => (await api.post('/marketing-forms/ai-generate', { prompt, mode })).data,

  // ── Brand identity ──
  getBrand: async () => (await api.get('/marketing/brand')).data,
  updateBrand: async (data) => (await api.put('/marketing/brand', data)).data,
  uploadBrandAsset: async (file, name) => {
    const fd = new FormData();
    fd.append('file', file);
    if (name) fd.append('name', name);
    return (await api.post('/marketing/brand/assets', fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
  },
  removeBrandAsset: async (id) => (await api.delete(`/marketing/brand/assets/${id}`)).data,
  // Brand-asset download is behind auth:sanctum — a plain <a href> would 401 (no
  // Bearer header). Fetch it as a blob through the authed axios client instead.
  downloadBrandAsset: (id, filename) => downloadFileWithAuth(`/marketing/brand/assets/${id}/download`, filename),

  // ── Public marketing forms (no auth) ──
  getPublicForm: async (slug) => (await publicApi.get(`/f/${slug}`)).data,
  submitForm: async (slug, data) => (await publicApi.post(`/f/${slug}`, { data })).data,
};

export default marketingService;
