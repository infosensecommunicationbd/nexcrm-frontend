import api from './api';

/**
 * First-run onboarding wizard (organization owner).
 *  - get():     gate state, saved answers, org prefill, and option lists
 *  - save():    { role, team_size, industry, goals[], current_crm?, skipped? }
 *               → fresh user (needs_onboarding flips to false)
 *  - invite():  { emails: [] } → { sent, skipped_existing_users, skipped_already_invited, ... }
 */
const onboardingService = {
  get: async () => (await api.get('/onboarding')).data,
  save: async (data) => (await api.post('/onboarding', data)).data,
  skip: async (partial = {}) => (await api.post('/onboarding', { ...partial, skipped: true })).data,
  invite: async (emails) => (await api.post('/onboarding/invite', { emails })).data,
};

export default onboardingService;
