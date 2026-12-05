import api from './api';
import publicApi from './publicApi';

const documentsService = {
  list: async (params = {}) => (await api.get('/sales-documents', { params })).data,
  upload: async (file, meta = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    if (meta.name) fd.append('name', meta.name);
    if (meta.description) fd.append('description', meta.description);
    if (meta.document_folder_id) fd.append('document_folder_id', meta.document_folder_id);
    // Attach to a CRM record so the file auto-files into its category sub-folder.
    if (meta.documentable_type) fd.append('documentable_type', meta.documentable_type);
    if (meta.documentable_id) fd.append('documentable_id', meta.documentable_id);
    if (meta.client_visible != null) fd.append('client_visible', meta.client_visible ? 1 : 0);
    const res = await api.post('/sales-documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    return res.data;
  },
  setClientVisible: async (id, visible) =>
    (await api.put(`/sales-documents/${id}`, { client_visible: visible })).data,
  archive: async (id) => (await api.put(`/sales-documents/${id}`, { archived: true })).data,
  unarchive: async (id) => (await api.put(`/sales-documents/${id}`, { archived: false })).data,
  remove: async (id) => (await api.delete(`/sales-documents/${id}`)).data,
  share: async (id) => (await api.post(`/sales-documents/${id}/share`)).data,
  unshare: async (id) => (await api.delete(`/sales-documents/${id}/share`)).data,
  downloadUrl: (id) => `${api.defaults.baseURL}/sales-documents/${id}/download`,

  // Public (no auth)
  getPublic: async (token) => (await publicApi.get(`/d/${token}`)).data,
};

export default documentsService;
