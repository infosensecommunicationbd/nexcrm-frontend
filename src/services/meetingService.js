import api from './api';

const meetingService = {
  list: async (params = {}) => (await api.get('/meetings', { params })).data,
  get: async (id) => (await api.get(`/meetings/${id}`)).data,
  create: async (data) => (await api.post('/meetings', data)).data,
  update: async (id, data) => (await api.put(`/meetings/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/meetings/${id}`)).data,
  // Dashboard Meetings widget: { recent, upcoming, pinned }
  widget: async () => (await api.get('/meetings/widget')).data,
  pin: async (id) => (await api.post(`/meetings/${id}/pin`)).data,
  unpin: async (id) => (await api.delete(`/meetings/${id}/pin`)).data,
};

export default meetingService;
