import api from './api';
import { MULTIPART, toFormData, hasUploads } from './announcementService';

// Super-admin CRUD for platform-wide system announcements. Same shape as
// announcementService (so it drops into the shared AnnouncementList page), but
// hits /super-admin/announcements. No active()/dismiss() — those are the login
// pop-up's job and live on announcementService (which now returns system ones too).
const systemAnnouncementService = {
  list: async (params = {}) => (await api.get('/super-admin/announcements', { params })).data,
  get: async (id) => (await api.get(`/super-admin/announcements/${id}`)).data,
  create: async (data) => {
    if (hasUploads(data)) {
      return (await api.post('/super-admin/announcements', toFormData(data), MULTIPART)).data;
    }
    const { images, removed_image_ids, ...json } = data;
    return (await api.post('/super-admin/announcements', json)).data;
  },
  update: async (id, data) => {
    if (hasUploads(data)) {
      const fd = toFormData(data);
      fd.append('_method', 'PUT'); // Laravel can't parse multipart PUT bodies — spoof the method.
      return (await api.post(`/super-admin/announcements/${id}`, fd, MULTIPART)).data;
    }
    const { images, removed_image_ids, ...json } = data;
    return (await api.put(`/super-admin/announcements/${id}`, json)).data;
  },
  remove: async (id) => (await api.delete(`/super-admin/announcements/${id}`)).data,
};

export default systemAnnouncementService;
