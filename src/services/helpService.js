import api from './api';

/**
 * Help Center articles.
 * Reads are available to any authenticated user (the API filters by audience
 * + publish state for the caller's role). Writes are super-admin only.
 * Pass { manage: 1 } as super-admin to retrieve all articles (incl. drafts).
 */
const helpService = {
  list: async (params = {}) => {
    const response = await api.get('/help-articles', { params });
    return response.data;
  },

  // Public Help Center — published "everyone"-audience articles for logged-out visitors.
  publicList: async (params = {}) => {
    const response = await api.get('/public/help-articles', { params });
    return response.data;
  },

  get: async (id) => {
    const response = await api.get(`/help-articles/${id}`);
    return response.data;
  },

  create: async (data) => {
    const response = await api.post('/help-articles', data);
    return response.data;
  },

  update: async (id, data) => {
    const response = await api.put(`/help-articles/${id}`, data);
    return response.data;
  },

  remove: async (id) => {
    const response = await api.delete(`/help-articles/${id}`);
    return response.data;
  },
};

export default helpService;
