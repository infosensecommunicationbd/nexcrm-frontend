import api from './api';

/**
 * Public (unauthenticated) option lists for the signup + Company Settings
 * forms: super-admin-configurable Industry / Company Size defaults plus the
 * standard timezone list. Safe to call without a token.
 */
const signupOptionsService = {
  get: async () => {
    const response = await api.get('/signup-options');
    return response.data;
  },
};

export default signupOptionsService;
