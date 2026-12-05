import api from './api';

const notificationService = {
  async list(params = {}) {
    const response = await api.get('/notifications', { params });
    return response.data;
  },
  async unreadCount() {
    const response = await api.get('/notifications/unread-count');
    return response.data;
  },
  async markRead(id) {
    const response = await api.post(`/notifications/${id}/read`);
    return response.data;
  },
  async markAllRead() {
    const response = await api.post('/notifications/mark-all-read');
    return response.data;
  },
  async remove(id) {
    const response = await api.delete(`/notifications/${id}`);
    return response.data;
  },
  async clear(params = {}) {
    const response = await api.delete('/notifications/clear', { params });
    return response.data;
  },
  // Web-push device registration (shares the backend push subscription store with
  // the Calendar settings; exposed here so the Notifications tab can enable push).
  async subscribePush(subscription) {
    const response = await api.post('/calendar/push/subscribe', subscription);
    return response.data;
  },
  async unsubscribePush(endpoint) {
    const response = await api.post('/calendar/push/unsubscribe', { endpoint });
    return response.data;
  },
};

export default notificationService;
