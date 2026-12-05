import api from './api';

export const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

// Expand a payload into FormData, turning `images` (File[]) and
// `removed_image_ids` (number[]) into the repeated `images[]` / `removed_image_ids[]`
// fields Laravel expects. Booleans become '1'/'0'; null/undefined are skipped.
export function toFormData(data) {
  const fd = new FormData();
  Object.entries(data).forEach(([key, value]) => {
    if (key === 'images' || key === 'removed_image_ids') return;
    if (value === undefined || value === null) return;
    fd.append(key, typeof value === 'boolean' ? (value ? '1' : '0') : value);
  });
  (data.images || []).forEach((file) => fd.append('images[]', file));
  (data.removed_image_ids || []).forEach((id) => fd.append('removed_image_ids[]', id));
  return fd;
}

// Only go multipart when there are actual files to upload or images to remove.
export function hasUploads(data) {
  return Boolean((data.images && data.images.length) || (data.removed_image_ids && data.removed_image_ids.length));
}

const announcementService = {
  list: async (params = {}) => (await api.get('/announcements', { params })).data,
  get: async (id) => (await api.get(`/announcements/${id}`)).data,
  active: async () => (await api.get('/announcements/active')).data,
  create: async (data) => {
    if (hasUploads(data)) {
      return (await api.post('/announcements', toFormData(data), MULTIPART)).data;
    }
    const { images, removed_image_ids, ...json } = data;
    return (await api.post('/announcements', json)).data;
  },
  update: async (id, data) => {
    if (hasUploads(data)) {
      const fd = toFormData(data);
      fd.append('_method', 'PUT'); // Laravel can't parse multipart PUT bodies — spoof the method.
      return (await api.post(`/announcements/${id}`, fd, MULTIPART)).data;
    }
    const { images, removed_image_ids, ...json } = data;
    return (await api.put(`/announcements/${id}`, json)).data;
  },
  // scope: 'day' (hide for today) | 'forever' (never show again)
  dismiss: async (id, scope = 'day') => (await api.post(`/announcements/${id}/dismiss`, { scope })).data,
  remove: async (id) => (await api.delete(`/announcements/${id}`)).data,
};

export default announcementService;
