import api from './api';

const taskSubtaskService = {
  getAll: async (taskId) => {
    const response = await api.get(`/tasks/${taskId}/subtasks`);
    return response.data;
  },
  // Flat, org-scoped list of every subtask (Projects "List" view → Subtasks tab).
  listAll: async (params = {}) => {
    const response = await api.get('/subtasks', { params });
    return response.data;
  },
  create: async (taskId, data) => {
    const response = await api.post(`/tasks/${taskId}/subtasks`, data);
    return response.data;
  },
  update: async (taskId, subtaskId, data) => {
    const response = await api.put(`/tasks/${taskId}/subtasks/${subtaskId}`, data);
    return response.data;
  },
  delete: async (taskId, subtaskId) => {
    const response = await api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`);
    return response.data;
  },
};

export default taskSubtaskService;
