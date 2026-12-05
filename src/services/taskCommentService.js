import api from './api';

// Task comment thread. Endpoints provided by the backend under /tasks/{taskId}/comments.
const taskCommentService = {
  getAll: async (taskId, params = {}) => (await api.get(`/tasks/${taskId}/comments`, { params })).data,
  create: async (taskId, data) => (await api.post(`/tasks/${taskId}/comments`, data)).data,
  update: async (taskId, commentId, data) => (await api.put(`/tasks/${taskId}/comments/${commentId}`, data)).data,
  delete: async (taskId, commentId) => (await api.delete(`/tasks/${taskId}/comments/${commentId}`)).data,
};

export default taskCommentService;
