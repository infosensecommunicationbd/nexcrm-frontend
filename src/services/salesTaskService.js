import api from './api';

/**
 * Sales Tasks / Today queue — the current rep's do-next list (pending/overdue
 * follow-ups + today's meetings). Backed by GET /sales/tasks.
 */
const salesTaskService = {
  getTasks: async () => {
    const response = await api.get('/sales/tasks');
    return response.data;
  },
};

export default salesTaskService;
