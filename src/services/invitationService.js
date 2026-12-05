import api from './api';

// Public (pre-login) invitation endpoints used by the accept-invitation page.
const invitationService = {
  // Resolve a token → { type: 'employee' | 'project', email, name, organization }.
  lookup: async (token) => (await api.get('/invitations/lookup', { params: { token } })).data,
  // Accept an employee invitation (creates the login account, returns user + token).
  acceptEmployee: async (data) => (await api.post('/invitations/accept-employee', data)).data,
  // Accept a project/client invitation (existing flow).
  acceptProject: async (data) => (await api.post('/invitations/accept', data)).data,
  // Accept an employee invitation with an EXISTING, signed-in account: adds a
  // membership of the inviting organization and returns a token pinned to it.
  join: async (data) => (await api.post('/invitations/join', data)).data,
};

export default invitationService;
