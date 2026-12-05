import api from './api';

/**
 * "Todo app" (todo-goal) integration. nexCRM connects to the user's personal
 * Todo account via OAuth (PKCE) and syncs projects/tasks. The connection-level
 * endpoints live here; per-record "Share with Todo" toggles are added in the
 * sync phase.
 */
const todoGoalService = {
  getStatus:       ()        => api.get('/todo-goal/status'),
  getAuthorizeUrl: ()        => api.get('/todo-goal/authorize'),
  disconnect:      ()        => api.post('/todo-goal/disconnect'),
  getStatuses:     ()        => api.get('/todo-goal/statuses'),
  updateSettings:  (payload) => api.put('/todo-goal/settings', payload),
  resyncAll:       ()        => api.post('/todo-goal/resync'),

  // Per-record opt-in (backend added in the push phase).
  shareProject:   (id, params)   => api.post(`/projects/${id}/todo-goal-sync`, null, { params }),
  unshareProject: (id, params)   => api.delete(`/projects/${id}/todo-goal-sync`, { params }),
  shareTask:      (id, params)   => api.post(`/tasks/${id}/todo-goal-sync`, null, { params }),
  unshareTask:    (id, params)   => api.delete(`/tasks/${id}/todo-goal-sync`, { params }),
};

export default todoGoalService;
