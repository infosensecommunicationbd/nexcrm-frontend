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

const ticketService = {
  getAll: async (params = {}) => {
    const response = await api.get('/tickets', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/tickets/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/tickets', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/tickets/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/tickets/${id}`);
    return response.data;
  },

  // --- Threaded replies (staff side) ---------------------------------------
  // Staff see all replies and may post internal (staff-only) or client_visible
  // replies. Mirrors TicketReplyController index/store/downloadAttachment.
  getReplies: async (id, params = {}) => {
    const response = await api.get(`/tickets/${id}/replies`, { params });
    return response.data;
  },
  addReply: async (id, formData) => {
    const response = await api.post(`/tickets/${id}/replies`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  downloadReplyAttachment: async (ticketId, replyId, attachmentId, filename) => {
    await downloadBlob(`/tickets/${ticketId}/replies/${replyId}/attachments/${attachmentId}/download`, filename);
  },

  // --- Activity timeline (read-only history) -------------------------------
  // created | status_changed | assigned | due_date_changed | reply_added
  getActivities: async (id, params = {}) => {
    const response = await api.get(`/tickets/${id}/activities`, { params });
    return response.data;
  },
};

export default ticketService;
