import api from './api';

const driveService = {
  getStatus:       () => api.get('/drive/status'),
  getAuthorizeUrl: () => api.get('/drive/authorize'),
  disconnect:      () => api.post('/drive/disconnect'),
};

export default driveService;
