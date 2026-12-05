import api from './api';

const eventService = {
  list: async (params = {}) => (await api.get('/events', { params })).data,
  get: async (id) => (await api.get(`/events/${id}`)).data,
  create: async (data) => (await api.post('/events', data)).data,
  update: async (id, data) => (await api.put(`/events/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/events/${id}`)).data,
  announce: async (id) => (await api.post(`/events/${id}/announce`)).data,
};

export default eventService;
