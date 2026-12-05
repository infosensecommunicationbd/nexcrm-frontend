import api from './api';

const leadService = {
  getAll: async (params = {}) => {
    const response = await api.get('/leads', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/leads/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/leads', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/leads/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/leads/${id}`);
    return response.data;
  },
  convert: async (id, data) => {
    const response = await api.post(`/leads/${id}/convert`, data);
    return response.data;
  },
  getNotes: async (id, params = {}) => {
    const response = await api.get(`/leads/${id}/notes`, { params });
    return response.data;
  },
  createNote: async (id, data) => {
    const response = await api.post(`/leads/${id}/notes`, data);
    return response.data;
  },
  updateNote: async (leadId, noteId, data) => {
    const response = await api.put(`/leads/${leadId}/notes/${noteId}`, data);
    return response.data;
  },
  deleteNote: async (leadId, noteId) => {
    const response = await api.delete(`/leads/${leadId}/notes/${noteId}`);
    return response.data;
  },
  exportNotes: async (id) => {
    const response = await api.get(`/leads/${id}/notes`, { params: { export: 1 }, responseType: 'blob' });
    return response.data;
  },
};

export default leadService;
