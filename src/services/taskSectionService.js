import api from './api';

const taskSectionService = {
  getAll: async () => {
    const response = await api.get('/task-sections');
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/task-sections', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/task-sections/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/task-sections/${id}`);
    return response.data;
  },
  reorder: async (ids) => {
    const response = await api.post('/task-sections/reorder', { ids });
    return response.data;
  },
};

export default taskSectionService;
