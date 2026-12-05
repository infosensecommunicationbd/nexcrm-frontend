import api from './api';

// Unified Google connection — one consent for Gmail + Calendar + Drive.
const googleService = {
  getStatus:       () => api.get('/google/status'),
  getAuthorizeUrl: () => api.get('/google/authorize'),
  disconnect:      () => api.post('/google/disconnect'),
};

export default googleService;
