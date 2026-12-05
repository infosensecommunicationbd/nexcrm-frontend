import api from './api';

/**
 * Backend-backed saved views. Each view is tied to a user + resource
 * (contacts, companies, leads, deals, tickets, ...).
 *
 * View shape returned from the API:
 * {
 *   id, resource, name, view_type,
 *   filters: { search, filter_values, advanced_filters },
 *   sort: { sort_by, sort_order },
 *   is_default, sort_order, created_at, updated_at
 * }
 */
const savedViewService = {
  async list(resource) {
    const response = await api.get('/saved-views', { params: { resource } });
    return response.data;
  },

  async create(payload) {
    const response = await api.post('/saved-views', payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await api.put(`/saved-views/${id}`, payload);
    return response.data;
  },

  async remove(id) {
    const response = await api.delete(`/saved-views/${id}`);
    return response.data;
  },

  async setDefault(id) {
    const response = await api.post(`/saved-views/${id}/set-default`);
    return response.data;
  },

  // Teammates the current user can share a view with (everyone else in the org).
  async shareableUsers() {
    const response = await api.get('/saved-views/shareable-users');
    return response.data;
  },

  // Owner-only: set a view's visibility + the recipients it's shared with.
  // payload: { visibility: 'private'|'organization'|'specific', shared_user_ids: number[] }
  async share(id, payload) {
    const response = await api.post(`/saved-views/${id}/share`, payload);
    return response.data;
  },
};

export default savedViewService;
