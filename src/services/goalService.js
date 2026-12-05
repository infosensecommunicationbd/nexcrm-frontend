import api from './api';

const goalService = {
  list: async (params = {}) => {
    const response = await api.get('/hr/goals', { params });
    return response.data;
  },
  get: async (id) => {
    const response = await api.get(`/hr/goals/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/hr/goals', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/hr/goals/${id}`, data);
    return response.data;
  },
  remove: async (id) => {
    const response = await api.delete(`/hr/goals/${id}`);
    return response.data;
  },
  approve: async (id) => {
    const response = await api.post(`/hr/goals/${id}/approve`);
    return response.data;
  },
  reject: async (id, reason) => {
    const response = await api.post(`/hr/goals/${id}/reject`, { reason });
    return response.data;
  },
  archive: async (id) => {
    const response = await api.post(`/hr/goals/${id}/archive`);
    return response.data;
  },
  restore: async (id) => {
    const response = await api.post(`/hr/goals/${id}/restore`);
    return response.data;
  },
  import: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/hr/goals/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  dashboard: async () => {
    const response = await api.get('/hr/goals-dashboard');
    return response.data;
  },
  reports: async (params = {}) => {
    const response = await api.get('/hr/goals-reports', { params });
    return response.data;
  },

  // Key Results
  keyResultsList: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/key-results`);
    return response.data;
  },
  keyResultsCreate: async (goalId, data) => {
    const response = await api.post(`/hr/goals/${goalId}/key-results`, data);
    return response.data;
  },
  keyResultsUpdate: async (goalId, krId, data) => {
    const response = await api.put(`/hr/goals/${goalId}/key-results/${krId}`, data);
    return response.data;
  },
  keyResultsRemove: async (goalId, krId) => {
    const response = await api.delete(`/hr/goals/${goalId}/key-results/${krId}`);
    return response.data;
  },

  // Assessments
  assessmentsList: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/assessments`);
    return response.data;
  },
  assessmentsCreate: async (goalId, data) => {
    const response = await api.post(`/hr/goals/${goalId}/assessments`, data);
    return response.data;
  },

  // Comments
  commentsList: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/comments`);
    return response.data;
  },
  commentsCreate: async (goalId, comment) => {
    const response = await api.post(`/hr/goals/${goalId}/comments`, { comment });
    return response.data;
  },
  commentsRemove: async (goalId, commentId) => {
    const response = await api.delete(`/hr/goals/${goalId}/comments/${commentId}`);
    return response.data;
  },

  // Checklist milestones
  milestonesList: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/milestones`);
    return response.data;
  },
  milestonesCreate: async (goalId, data) => {
    const response = await api.post(`/hr/goals/${goalId}/milestones`, data);
    return response.data;
  },
  milestonesUpdate: async (goalId, milestoneId, data) => {
    const response = await api.put(`/hr/goals/${goalId}/milestones/${milestoneId}`, data);
    return response.data;
  },
  milestonesRemove: async (goalId, milestoneId) => {
    const response = await api.delete(`/hr/goals/${goalId}/milestones/${milestoneId}`);
    return response.data;
  },
  milestonesToggle: async (goalId, direction = 'advance') => {
    const response = await api.post(`/hr/goals/${goalId}/milestones/toggle`, { direction });
    return response.data;
  },

  // Activity history
  activities: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/activities`);
    return response.data;
  },

  // Per-goal reviews
  reviewsList: async (goalId) => {
    const response = await api.get(`/hr/goals/${goalId}/reviews`);
    return response.data;
  },
  reviewsCreate: async (goalId, data) => {
    const response = await api.post(`/hr/goals/${goalId}/reviews`, data);
    return response.data;
  },
  reviewsUpdate: async (goalId, reviewId, data) => {
    const response = await api.put(`/hr/goals/${goalId}/reviews/${reviewId}`, data);
    return response.data;
  },
  reviewsRemove: async (goalId, reviewId) => {
    const response = await api.delete(`/hr/goals/${goalId}/reviews/${reviewId}`);
    return response.data;
  },
};

export default goalService;
