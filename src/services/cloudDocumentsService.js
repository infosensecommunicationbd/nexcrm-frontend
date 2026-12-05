import api from './api';

const cloudDocumentsService = {
  // params: { documentable_type, documentable_id } — omit both for standalone docs.
  list:   (params)  => api.get('/cloud-documents', { params }),
  create: (payload) => api.post('/cloud-documents', payload),
  remove: (id)      => api.delete(`/cloud-documents/${id}`),
  archive:   (id)   => api.put(`/cloud-documents/${id}`, { archived: true }),
  unarchive: (id)   => api.put(`/cloud-documents/${id}`, { archived: false }),
};

export default cloudDocumentsService;
