import api from './api';

const contactService = {
  getAll: async (params = {}) => {
    const response = await api.get('/contacts', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/contacts/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/contacts', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/contacts/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/contacts/${id}`);
    return response.data;
  },
  reassignOwner: async (id, ownerId) => {
    const response = await api.post(`/contacts/${id}/reassign-owner`, { owner_id: ownerId });
    return response.data;
  },
  archive: async (id) => {
    const response = await api.post(`/contacts/${id}/archive`);
    return response.data;
  },
  unarchive: async (id) => {
    const response = await api.post(`/contacts/${id}/unarchive`);
    return response.data;
  },
  merge: async (id, mergeId) => {
    const response = await api.post(`/contacts/${id}/merge`, { merge_id: mergeId });
    return response.data;
  },

  // Log a phone call against the contact (persists to the Activities timeline)
  logCall: async (id, payload) => {
    const response = await api.post(`/contacts/${id}/log-call`, payload);
    return response.data;
  },

  // Add a note (appended to the contact's notes + logged on the Activities timeline)
  addNote: async (id, body) => {
    const response = await api.post(`/contacts/${id}/notes`, { body });
    return response.data;
  },

  // Contact photo / avatar (persisted on the public disk, returns the updated contact)
  uploadAvatar: async (contactId, file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    const response = await api.post(`/contacts/${contactId}/avatar`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteAvatar: async (contactId) => {
    const response = await api.delete(`/contacts/${contactId}/avatar`);
    return response.data;
  },

  // Contact attachments
  listFiles: async (contactId) => {
    const response = await api.get(`/contacts/${contactId}/files`);
    return response.data;
  },
  uploadFile: async (contactId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/contacts/${contactId}/files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteFile: async (contactId, fileId) => {
    const response = await api.delete(`/contacts/${contactId}/files/${fileId}`);
    return response.data;
  },
  downloadFileUrl: (contactId, fileId) =>
    `${api.defaults.baseURL}/contacts/${contactId}/files/${fileId}/download`,

  // Revenue rollup for the detail page's Revenue tab (deals/quotes/subscriptions/
  // invoices/lifetime value + 12-month won series). Returns the API envelope.
  financialSummary: async (id) => {
    const response = await api.get(`/contacts/${id}/financial-summary`);
    return response.data;
  },

  // Invoices associated with this contact (read-only)
  listInvoices: async (id) => {
    const response = await api.get(`/contacts/${id}/invoices`);
    return response.data.data;
  },

  // Related contacts (contact-to-contact relationships)
  listRelated: async (id) => {
    const response = await api.get(`/contacts/${id}/related-contacts`);
    return response.data.data;
  },
  addRelated: async (id, relatedContactId, label) => {
    const payload = { related_contact_id: relatedContactId };
    if (label) payload.label = label;
    const response = await api.post(`/contacts/${id}/related-contacts`, payload);
    return response.data.data;
  },
  removeRelated: async (id, relatedContactId) => {
    const response = await api.delete(`/contacts/${id}/related-contacts/${relatedContactId}`);
    return response.data;
  },
};

export default contactService;
