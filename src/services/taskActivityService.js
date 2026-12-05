import api from './api';

// Read-only task activity timeline. Provided by the backend under /tasks/{taskId}/activities.
const taskActivityService = {
  getAll: async (taskId, params = {}) => (await api.get(`/tasks/${taskId}/activities`, { params })).data,
};

export default taskActivityService;
