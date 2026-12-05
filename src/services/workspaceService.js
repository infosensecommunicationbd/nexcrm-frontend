import api from './api';

const workspaceService = {
  get: async () => {
    const response = await api.get('/workspace');
    return response.data;
  },
  update: async (data) => {
    const response = await api.put('/workspace', data);
    return response.data;
  },
  uploadLogo: async (file) => {
    const formData = new FormData();
    formData.append('logo', file);
    const response = await api.post('/workspace/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteLogo: async () => {
    const response = await api.delete('/workspace/logo');
    return response.data;
  },
  setupProgress: async () => {
    const response = await api.get('/workspace/setup-progress');
    return response.data;
  },
};

export default workspaceService;
