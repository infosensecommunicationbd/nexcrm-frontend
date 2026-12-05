import api from './api';

/** Agency multi-account: parent tools (Enterprise) + child-side link management. */
const agencyService = {
  // Parent side (plan-gated server-side)
  enable: async () => (await api.post('/agency/enable')).data,
  overview: async () => (await api.get('/agency/overview')).data,
  invites: async () => (await api.get('/agency/invites')).data,
  invite: async (email) => (await api.post('/agency/invites', { email })).data,
  revoke: async (linkId) => (await api.delete(`/agency/links/${linkId}`)).data,
  switchTo: async (organizationId) => (await api.post('/agency/switch', { organization_id: organizationId })).data,

  // Child side (never plan-gated)
  incoming: async () => (await api.get('/agency/incoming')).data,
  accept: async (token, organizationId) => (await api.post(`/agency/invites/${token}/accept`, { organization_id: organizationId })).data,
  decline: async (token) => (await api.post(`/agency/invites/${token}/decline`)).data,
  parents: async () => (await api.get('/agency/parents')).data,
  unlink: async (linkId) => (await api.delete(`/agency/links/${linkId}/unlink`)).data,
};

export default agencyService;
