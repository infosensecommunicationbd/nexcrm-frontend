import api from './api';

const documentFolderService = {
  list: () => api.get('/document-folders'),
  // params: { archived?: 'hide' | 'only' | 'all' }
  rootContents: (params = {}) => api.get('/document-folders/contents', { params }),
  contents: (folderId, params = {}) => api.get(`/document-folders/${folderId}/contents`, { params }),
  // Every archived folder + document across the module (global, flat).
  archivedContents: () => api.get('/document-folders/archived'),
  create: (payload) => api.post('/document-folders', payload), // { name, parent_id? }
  update: (id, payload) => api.put(`/document-folders/${id}`, payload), // { name?, parent_id? }
  remove: (id) => api.delete(`/document-folders/${id}`),
  archive: (id) => api.put(`/document-folders/${id}`, { archived: true }),
  unarchive: (id) => api.put(`/document-folders/${id}`, { archived: false }),

  // Move a document into a folder (or null for root).
  moveSalesDocument: (id, folderId) => api.put(`/sales-documents/${id}`, { document_folder_id: folderId }),
  moveCloudDocument: (id, folderId) => api.put(`/cloud-documents/${id}`, { document_folder_id: folderId }),
};

export default documentFolderService;
