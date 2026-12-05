import api from './api';

const emailTemplatesService = {
  list: async (params = {}) => (await api.get('/email-templates', { params })).data,
  get: async (id) => (await api.get(`/email-templates/${id}`)).data,
  create: async (data) => (await api.post('/email-templates', data)).data,
  update: async (id, data) => (await api.put(`/email-templates/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/email-templates/${id}`)).data,
  duplicate: async (id) => (await api.post(`/email-templates/${id}/duplicate`)).data,
  // Render the template's merge tags for a recipient → { subject, body }.
  apply: async (id, payload) => (await api.post(`/email-templates/${id}/apply`, payload)).data,
};

export default emailTemplatesService;
