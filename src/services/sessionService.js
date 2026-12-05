import api from './api';

/**
 * Active sessions — the user's Sanctum personal access tokens. Backs
 * Settings → Active Sessions (list / revoke one / sign out everywhere else).
 */
const sessionService = {
  list: async () => (await api.get('/settings/sessions')).data,
  revoke: async (id) => (await api.delete(`/settings/sessions/${id}`)).data,
  revokeOthers: async () => (await api.post('/settings/sessions/revoke-others')).data,
};

export default sessionService;
