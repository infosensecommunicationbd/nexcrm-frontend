import api from './api';

const automationService = {
  getAll: async (params = {}) => {
    const response = await api.get('/automations', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/automations/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/automations', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/automations/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/automations/${id}`);
    return response.data;
  },
  duplicate: async (id) => {
    const response = await api.post(`/automations/${id}/duplicate`);
    return response.data;
  },
  activate: async (id) => {
    const response = await api.post(`/automations/${id}/activate`);
    return response.data;
  },
  pause: async (id) => {
    const response = await api.post(`/automations/${id}/pause`);
    return response.data;
  },
  deactivate: async (id) => {
    const response = await api.post(`/automations/${id}/deactivate`);
    return response.data;
  },
  testRun: async (id) => {
    const response = await api.post(`/automations/${id}/test-run`);
    return response.data;
  },
  getLogs: async (id, params = {}) => {
    const response = await api.get(`/automations/${id}/logs`, { params });
    return response.data;
  },
  getAllLogs: async (params = {}) => {
    const response = await api.get('/automation-logs', { params });
    return response.data;
  },
  getTemplates: async (params = {}) => {
    const response = await api.get('/automation-templates', { params });
    return response.data;
  },
  // The builder catalog (triggers/actions/operators/fields/recipients) — the
  // backend single source of truth so the UI can never offer a dead trigger.
  getCatalog: async () => {
    const response = await api.get('/automation-catalog');
    return response.data;
  },
  // Workflow enrollment management.
  getEnrollments: async (enrollableType, enrollableId) => {
    const response = await api.get('/workflow-enrollments', {
      params: { enrollable_type: enrollableType, enrollable_id: enrollableId },
    });
    return response.data;
  },
  enroll: async (automationId, body) => {
    const response = await api.post(`/automations/${automationId}/enroll`, body);
    return response.data;
  },
  unenroll: async (automationId, body) => {
    const response = await api.post(`/automations/${automationId}/unenroll`, body);
    return response.data;
  },
  getEnrollmentStats: async (automationId) => {
    const response = await api.get(`/automations/${automationId}/enrollment-stats`);
    return response.data;
  },
  // Records currently enrolled in THIS workflow (powers the detail "Enrollments" tab).
  getAutomationEnrollments: async (automationId, params = {}) => {
    const response = await api.get(`/automations/${automationId}/enrollments`, { params });
    return response.data;
  },
};

export default automationService;
