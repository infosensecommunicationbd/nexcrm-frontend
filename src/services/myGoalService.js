import api from './api';

/**
 * Employee self-service goals API (/hr/my-goals/*).
 * Only returns goals assigned to the caller's linked HR employee.
 */
const myGoalService = {
  list: async (params = {}) => {
    const response = await api.get('/hr/my-goals', { params });
    return response.data;
  },
  get: async (id) => {
    const response = await api.get(`/hr/my-goals/${id}`);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/hr/my-goals/${id}`, data);
    return response.data;
  },
  keyResultsList: async (goalId) => {
    const response = await api.get(`/hr/my-goals/${goalId}/key-results`);
    return response.data;
  },
  keyResultsUpdate: async (goalId, krId, data) => {
    const response = await api.put(`/hr/my-goals/${goalId}/key-results/${krId}`, data);
    return response.data;
  },
  milestonesList: async (goalId) => {
    const response = await api.get(`/hr/my-goals/${goalId}/milestones`);
    return response.data;
  },
  milestonesUpdate: async (goalId, milestoneId, data) => {
    const response = await api.put(`/hr/my-goals/${goalId}/milestones/${milestoneId}`, data);
    return response.data;
  },
  assessmentsList: async (goalId) => {
    const response = await api.get(`/hr/my-goals/${goalId}/assessments`);
    return response.data;
  },
  assessmentsCreate: async (goalId, data) => {
    const response = await api.post(`/hr/my-goals/${goalId}/assessments`, data);
    return response.data;
  },
  commentsList: async (goalId) => {
    const response = await api.get(`/hr/my-goals/${goalId}/comments`);
    return response.data;
  },
  commentsCreate: async (goalId, comment) => {
    const response = await api.post(`/hr/my-goals/${goalId}/comments`, { comment });
    return response.data;
  },
  activities: async (goalId) => {
    const response = await api.get(`/hr/my-goals/${goalId}/activities`);
    return response.data;
  },
};

export default myGoalService;
