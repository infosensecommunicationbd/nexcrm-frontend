import api from './api';

// Fetch a protected file as a blob and trigger a browser download. Needed
// because the API uses Bearer-token auth, so a plain <a href> wouldn't send it.
async function downloadBlob(url, filename) {
  const response = await api.get(url, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename || 'download';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}

const clientPortalService = {
  getDashboard: async () => {
    const response = await api.get('/client/dashboard');
    return response.data;
  },
  getTickets: async (params = {}) => {
    const response = await api.get('/client/tickets', { params });
    return response.data;
  },
  getTicketById: async (id) => {
    const response = await api.get(`/client/tickets/${id}`);
    return response.data;
  },
  createTicket: async (data) => {
    const response = await api.post('/client/tickets', data);
    return response.data;
  },
  getTicketReplies: async (id, params = {}) => {
    const response = await api.get(`/client/tickets/${id}/replies`, { params });
    return response.data;
  },
  postTicketReply: async (id, body, files = []) => {
    if (files && files.length) {
      const formData = new FormData();
      formData.append('body', body);
      files.forEach((file) => formData.append('attachments[]', file));
      const response = await api.post(`/client/tickets/${id}/replies`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    }
    const response = await api.post(`/client/tickets/${id}/replies`, { body });
    return response.data;
  },
  downloadReplyAttachment: async (ticketId, replyId, attachmentId, filename) => {
    await downloadBlob(`/client/tickets/${ticketId}/replies/${replyId}/attachments/${attachmentId}/download`, filename);
  },
  getProjects: async (params = {}) => {
    const response = await api.get('/client/projects', { params });
    return response.data;
  },
  getProjectById: async (id) => {
    const response = await api.get(`/client/projects/${id}`);
    return response.data;
  },
  createProjectTask: async (projectId, payload) => {
    const response = await api.post(`/client/projects/${projectId}/tasks`, payload);
    return response.data;
  },
  getProjectFiles: async (projectId) => {
    const response = await api.get(`/client/projects/${projectId}/files`);
    return response.data;
  },
  uploadProjectFile: async (projectId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/client/projects/${projectId}/files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  downloadProjectFile: async (projectId, fileId, filename) => {
    await downloadBlob(`/client/projects/${projectId}/files/${fileId}/download`, filename);
  },
  getProjectMessages: async (projectId) => {
    const response = await api.get(`/client/projects/${projectId}/messages`);
    return response.data;
  },
  postProjectMessage: async (projectId, body) => {
    const response = await api.post(`/client/projects/${projectId}/messages`, { body });
    return response.data;
  },
  getProjectComments: async (projectId, params = {}) => {
    const response = await api.get(`/client/projects/${projectId}/comments`, { params });
    return response.data;
  },
  postProjectComment: async (projectId, payload) => {
    const response = await api.post(`/client/projects/${projectId}/comments`, payload);
    return response.data;
  },

  // Shared documents (folders + files) visible to the client.
  getDocuments: async () => {
    const response = await api.get('/client/documents');
    return response.data;
  },
  getDocumentFolderContents: async (folderId) => {
    const response = await api.get(`/client/documents/folders/${folderId}/contents`);
    return response.data;
  },
  downloadSharedDocument: async (salesDocId, filename) => {
    await downloadBlob(`/client/documents/sales/${salesDocId}/download`, filename);
  },
};

export default clientPortalService;
