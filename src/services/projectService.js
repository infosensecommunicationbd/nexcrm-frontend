import api from './api';

const projectService = {
  getAll: async (params = {}) => {
    const response = await api.get('/projects', { params });
    return response.data;
  },
  getById: async (id) => {
    const response = await api.get(`/projects/${id}`);
    return response.data;
  },
  create: async (data) => {
    const response = await api.post('/projects', data);
    return response.data;
  },
  update: async (id, data) => {
    const response = await api.put(`/projects/${id}`, data);
    return response.data;
  },
  delete: async (id) => {
    const response = await api.delete(`/projects/${id}`);
    return response.data;
  },
  // Copy a project (fields, team, milestones, tasks + subtasks) as a fresh Not Started project.
  duplicate: async (id) => {
    const response = await api.post(`/projects/${id}/duplicate`);
    return response.data;
  },

  // Project Updates
  getUpdates: async (projectId, params = {}) => {
    const response = await api.get(`/projects/${projectId}/updates`, { params });
    return response.data;
  },
  createUpdate: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/updates`, data);
    return response.data;
  },
  updateUpdate: async (projectId, updateId, data) => {
    const response = await api.put(`/projects/${projectId}/updates/${updateId}`, data);
    return response.data;
  },
  deleteUpdate: async (projectId, updateId) => {
    const response = await api.delete(`/projects/${projectId}/updates/${updateId}`);
    return response.data;
  },

  // Project Members (team)
  getMembers: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/members`);
    return response.data;
  },
  addMember: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/members`, data);
    return response.data;
  },
  updateMemberRole: async (projectId, userId, data) => {
    const response = await api.put(`/projects/${projectId}/members/${userId}`, data);
    return response.data;
  },
  removeMember: async (projectId, userId) => {
    const response = await api.delete(`/projects/${projectId}/members/${userId}`);
    return response.data;
  },

  // Project Clients
  getClients: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/clients`);
    return response.data;
  },
  assignClient: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/clients`, data);
    return response.data;
  },
  updateClientAccess: async (projectId, userId, data) => {
    const response = await api.put(`/projects/${projectId}/clients/${userId}`, data);
    return response.data;
  },
  revokeClient: async (projectId, userId) => {
    const response = await api.delete(`/projects/${projectId}/clients/${userId}`);
    return response.data;
  },

  // Project Invitations
  getInvitations: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/invitations`);
    return response.data;
  },
  sendInvitation: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/invitations`, data);
    return response.data;
  },
  acceptInvitation: async (data) => {
    const response = await api.post('/invitations/accept', data);
    return response.data;
  },

  // Project Comments
  getComments: async (projectId, params = {}) => {
    const response = await api.get(`/projects/${projectId}/comments`, { params });
    return response.data;
  },
  createComment: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/comments`, data);
    return response.data;
  },
  updateComment: async (projectId, commentId, data) => {
    const response = await api.put(`/projects/${projectId}/comments/${commentId}`, data);
    return response.data;
  },
  deleteComment: async (projectId, commentId) => {
    const response = await api.delete(`/projects/${projectId}/comments/${commentId}`);
    return response.data;
  },

  // Project files now flow through the unified Documents module
  // (RecordDocuments → documentsService). The legacy per-project file
  // endpoints were removed from the frontend in favour of one upload path.

  // Project Messages (Chat)
  getMessages: async (projectId, params = {}) => {
    const response = await api.get(`/projects/${projectId}/messages`, { params });
    return response.data;
  },
  sendMessage: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/messages`, data);
    return response.data;
  },
  deleteMessage: async (projectId, messageId) => {
    const response = await api.delete(`/projects/${projectId}/messages/${messageId}`);
    return response.data;
  },

  // Project Activities
  getActivities: async (projectId, params = {}) => {
    const response = await api.get(`/projects/${projectId}/activities`, { params });
    return response.data;
  },

  // Project Milestones
  getMilestones: async (projectId) => {
    const response = await api.get(`/projects/${projectId}/milestones`);
    return response.data;
  },
  createMilestone: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/milestones`, data);
    return response.data;
  },
  updateMilestone: async (projectId, milestoneId, data) => {
    const response = await api.put(`/projects/${projectId}/milestones/${milestoneId}`, data);
    return response.data;
  },
  deleteMilestone: async (projectId, milestoneId) => {
    const response = await api.delete(`/projects/${projectId}/milestones/${milestoneId}`);
    return response.data;
  },

  // Project Notes
  getNotes: async (projectId, params = {}) => {
    const response = await api.get(`/projects/${projectId}/notes`, { params });
    return response.data;
  },
  createNote: async (projectId, data) => {
    const response = await api.post(`/projects/${projectId}/notes`, data);
    return response.data;
  },
  updateNote: async (projectId, noteId, data) => {
    const response = await api.put(`/projects/${projectId}/notes/${noteId}`, data);
    return response.data;
  },
  deleteNote: async (projectId, noteId) => {
    const response = await api.delete(`/projects/${projectId}/notes/${noteId}`);
    return response.data;
  },
};

// Task subtask service
export const subtaskService = {
  getAll: async (taskId) => {
    const response = await api.get(`/tasks/${taskId}/subtasks`);
    return response.data;
  },
  create: async (taskId, data) => {
    const response = await api.post(`/tasks/${taskId}/subtasks`, data);
    return response.data;
  },
  update: async (taskId, subtaskId, data) => {
    const response = await api.put(`/tasks/${taskId}/subtasks/${subtaskId}`, data);
    return response.data;
  },
  delete: async (taskId, subtaskId) => {
    const response = await api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`);
    return response.data;
  },
};

export default projectService;
