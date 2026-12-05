import api from './api';

const gmailService = {
  getStatus:      ()        => api.get('/gmail/status'),
  getAuthorizeUrl:()        => api.get('/gmail/authorize'),
  disconnect:     ()        => api.post('/gmail/disconnect'),
  send:           (payload) => api.post('/gmail/send', payload),
};

export default gmailService;
