import api from './api';

const sequencesService = {
  list: async (params = {}) => (await api.get('/sequences', { params })).data,
  get: async (id) => (await api.get(`/sequences/${id}`)).data,
  create: async (data) => (await api.post('/sequences', data)).data,
  update: async (id, data) => (await api.put(`/sequences/${id}`, data)).data,
  remove: async (id) => (await api.delete(`/sequences/${id}`)).data,
  activate: async (id) => (await api.post(`/sequences/${id}/activate`)).data,
  pause: async (id) => (await api.post(`/sequences/${id}/pause`)).data,
  duplicate: async (id) => (await api.post(`/sequences/${id}/duplicate`)).data,
  stats: async (id) => (await api.get(`/sequences/${id}/stats`)).data,

  // Steps
  addStep: async (id, data) => (await api.post(`/sequences/${id}/steps`, data)).data,
  updateStep: async (id, stepId, data) => (await api.put(`/sequences/${id}/steps/${stepId}`, data)).data,
  removeStep: async (id, stepId) => (await api.delete(`/sequences/${id}/steps/${stepId}`)).data,
  reorderSteps: async (id, order) => (await api.post(`/sequences/${id}/steps/reorder`, { order })).data,

  // Enrollments
  enrollments: async (id) => (await api.get(`/sequences/${id}/enrollments`)).data,
  enroll: async (id, contactIds) => (await api.post(`/sequences/${id}/enroll`, { contact_ids: contactIds })).data,
  unenroll: async (id, enrollmentId) => (await api.delete(`/sequences/${id}/enrollments/${enrollmentId}`)).data,
  pauseEnrollment: async (id, enrollmentId) => (await api.post(`/sequences/${id}/enrollments/${enrollmentId}/pause`)).data,
  resumeEnrollment: async (id, enrollmentId) => (await api.post(`/sequences/${id}/enrollments/${enrollmentId}/resume`)).data,
  markReplied: async (id, enrollmentId) => (await api.post(`/sequences/${id}/enrollments/${enrollmentId}/mark-replied`)).data,
};

export default sequencesService;
