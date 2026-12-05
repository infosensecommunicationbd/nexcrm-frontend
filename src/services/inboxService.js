import api from './api';
import publicApi from './publicApi';

/** Shared Inbox: Guardian conversations + the org's public inbox form. */
const inboxService = {
  feed: async (params = {}) => (await api.get('/inbox', { params })).data,
  assignees: async () => (await api.get('/inbox/assignees')).data,
  settings: async () => (await api.get('/inbox/settings')).data,
  regenerate: async () => (await api.post('/inbox/settings/regenerate')).data,
  assign: async (data) => (await api.post('/inbox/assign', data)).data,

  getFormMessage: async (id) => (await api.get(`/inbox/messages/${id}`)).data,
  updateFormMessage: async (id, data) => (await api.patch(`/inbox/messages/${id}`, data)).data,
  replyFormMessage: async (id, body) => (await api.post(`/inbox/messages/${id}/reply`, { body })).data,

  getGuardian: async (id) => (await api.get(`/inbox/guardian/${id}`)).data,
  replyGuardian: async (id, body) => (await api.post(`/inbox/guardian/${id}/reply`, { body })).data,

  // Public (no auth)
  getPublicForm: async (token) => (await publicApi.get(`/inbox-form/${token}`)).data,
  submitPublicForm: async (token, data) => (await publicApi.post(`/inbox-form/${token}`, data)).data,
};

export default inboxService;
