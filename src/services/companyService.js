import api from './api';

const companyService = {
  getAll: async (params = {}) => {
    const response = await api.get('/companies', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/companies/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/companies', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/companies/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/companies/${id}`);
    return response.data;
  },
  archive: async (id) => {
    const response = await api.post(`/companies/${id}/archive`);
    return response.data;
  },
  unarchive: async (id) => {
    const response = await api.post(`/companies/${id}/unarchive`);
    return response.data;
  },
  merge: async (id, mergeId) => {
    const response = await api.post(`/companies/${id}/merge`, { merge_id: mergeId });
    return response.data;
  },

  // Revenue rollup for the detail page's Revenue tab (deals/quotes/subscriptions/
  // invoices/lifetime value + 12-month won series). Returns the API envelope.
  financialSummary: async (id) => {
    const response = await api.get(`/companies/${id}/financial-summary`);
    return response.data;
  },

  // Company logo (upload replaces any existing; returns { logo_url })
  uploadLogo: async (companyId, file) => {
    const formData = new FormData();
    formData.append('logo', file);
    const response = await api.post(`/companies/${companyId}/logo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteLogo: async (companyId) => {
    const response = await api.delete(`/companies/${companyId}/logo`);
    return response.data;
  },

  // Company attachments
  listFiles: async (companyId) => {
    const response = await api.get(`/companies/${companyId}/files`);
    return response.data;
  },
  uploadFile: async (companyId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/companies/${companyId}/files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteFile: async (companyId, fileId) => {
    const response = await api.delete(`/companies/${companyId}/files/${fileId}`);
    return response.data;
  },
  downloadFileUrl: (companyId, fileId) =>
    `${api.defaults.baseURL}/companies/${companyId}/files/${fileId}/download`,
};

export default companyService;
