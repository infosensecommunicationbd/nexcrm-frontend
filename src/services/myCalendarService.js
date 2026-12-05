import api from './api';

/**
 * Unified "My Calendar" feed.
 *
 * Hits the single backend aggregation endpoint which merges every
 * date-bearing source (tasks, follow-ups, deals, projects, invoices,
 * sub-deals, vendor costs, leaves, shifts, holidays, birthdays) into a
 * flat list scoped to the current user's visibility.
 *
 * @param {Object} params
 * @param {string} params.from   ISO date (YYYY-MM-DD)
 * @param {string} params.to     ISO date (YYYY-MM-DD)
 * @param {string[]} [params.types]  optional subset of event types to fetch
 */
const myCalendarService = {
  async getEvents({ from, to, types } = {}) {
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    if (Array.isArray(types) && types.length > 0) {
      params.types = types.join(',');
    }
    const response = await api.get('/my-calendar', { params });
    return response.data;
  },

  // ---- Calendar Settings ----
  async getSettings() {
    const response = await api.get('/calendar/settings');
    return response.data;
  },
  async updateSettings(payload) {
    const response = await api.put('/calendar/settings', payload);
    return response.data;
  },

  // ---- Push subscriptions ----
  async subscribePush(subscription) {
    const response = await api.post('/calendar/push/subscribe', subscription);
    return response.data;
  },
  async unsubscribePush(endpoint) {
    const response = await api.post('/calendar/push/unsubscribe', { endpoint });
    return response.data;
  },

  // ---- Google Calendar ----
  async googleAuthorize() {
    const response = await api.get('/calendar/google/authorize');
    return response.data;
  },
  async googleDisconnect() {
    const response = await api.post('/calendar/google/disconnect');
    return response.data;
  },
  async googleUpdateSync(payload) {
    const response = await api.put('/calendar/google/sync', payload);
    return response.data;
  },
};

export default myCalendarService;
