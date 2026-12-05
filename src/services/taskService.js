import api from './api';

const taskService = {
  getAll: async (params = {}) => {
    const response = await api.get('/tasks', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/tasks/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/tasks', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/tasks/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/tasks/${id}`);
    return response.data;
  },
  reorder: async (ids) => {
    const response = await api.post('/tasks/reorder', { ids });
    return response.data;
  },
  bulkDelete: async (ids) => {
    const response = await api.post('/tasks/bulk-delete', { ids });
    return response.data;
  },
  // Finish-to-start dependencies. `taskId` is the successor (blocked task),
  // `depends_on_task_id` the predecessor (blocker).
  addDependency: async (taskId, { depends_on_task_id, type } = {}) => {
    const response = await api.post(`/tasks/${taskId}/dependencies`, { depends_on_task_id, type });
    return response.data;
  },
  removeDependency: async (taskId, dependencyId) => {
    const response = await api.delete(`/tasks/${taskId}/dependencies/${dependencyId}`);
    return response.data;
  },
};

export default taskService;
