import api from './api';

const reviewService = {
  list: async (params = {}) => {
    const response = await api.get('/hr/reviews', { params });
    return response.data;
  },
  byEmployee: async (params = {}) => {
    const response = await api.get('/hr/reviews/by-employee', { params });
    return response.data;
  },
  employeeProfile: async (employeeId) => {
    const response = await api.get(`/hr/reviews/employee/${employeeId}`);
    return response.data;
  },
  get: async (id) => {
    const response = await api.get(`/hr/reviews/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/hr/reviews', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/hr/reviews/${id}`, data);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/hr/reviews/${id}`);
    return response.data;
  },
  sendForReview: async (id) => {
    const response = await api.post(`/hr/reviews/${id}/send-for-review`);
    return response.data;
  },
  sendReminder: async (id) => {
    const response = await api.post(`/hr/reviews/${id}/send-reminder`);
    return response.data;
  },
};

export default reviewService;
