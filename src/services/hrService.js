import api from './api';
import { downloadFileWithAuth } from '../utils/downloadFile';
import { downloadLeaveFile } from '../utils/leaveAttachment';

const hrService = {
  // Departments
  getDepartments: async (params = {}) => {
    const response = await api.get('/hr/departments', { params });
    return response.data;
  },
  getDepartment: async (id) => {
    const response = await api.get(`/hr/departments/${id}`);
    return response.data;
  },
  createDepartment: async (data) => {
    const response = await api.post('/hr/departments', data);
    return response.data;
  },
  updateDepartment: async (id, data) => {
    const response = await api.put(`/hr/departments/${id}`, data);
    return response.data;
  },
  deleteDepartment: async (id) => {
    const response = await api.delete(`/hr/departments/${id}`);
    return response.data;
  },

  // Designations
  getDesignations: async (params = {}) => {
    const response = await api.get('/hr/designations', { params });
    return response.data;
  },
  getDesignation: async (id) => {
    const response = await api.get(`/hr/designations/${id}`);
    return response.data;
  },
  createDesignation: async (data) => {
    const response = await api.post('/hr/designations', data);
    return response.data;
  },
  updateDesignation: async (id, data) => {
    const response = await api.put(`/hr/designations/${id}`, data);
    return response.data;
  },
  deleteDesignation: async (id) => {
    const response = await api.delete(`/hr/designations/${id}`);
    return response.data;
  },

  // Managed-vs-custom mode for the three default lists (departments,
  // designations, leave_types). When Managed, system rows are locked and
  // live-synced from the super-admin's platform defaults.
  getDefaultsMode: async () => {
    const response = await api.get('/hr/defaults-mode');
    return response.data;
  },
  // type: 'departments' | 'designations' | 'leave-types'
  customizeDefaults: async (type) => {
    const response = await api.post(`/hr/defaults-mode/${type}/customize`);
    return response.data;
  },
  resetDefaults: async (type) => {
    const response = await api.post(`/hr/defaults-mode/${type}/reset`);
    return response.data;
  },

  // HR Employees
  getEmployees: async (params = {}) => {
    const response = await api.get('/hr/employees', { params });
    return response.data;
  },
  getEmployee: async (id) => {
    const response = await api.get(`/hr/employees/${id}`);
    return response.data;
  },
  createEmployee: async (data) => {
    const response = await api.post('/hr/employees', data);
    return response.data;
  },
  updateEmployee: async (id, data) => {
    const response = await api.put(`/hr/employees/${id}`, data);
    return response.data;
  },
  deleteEmployee: async (id) => {
    const response = await api.delete(`/hr/employees/${id}`);
    return response.data;
  },
  getNextEmployeeId: async () => {
    const response = await api.get('/hr/employees-next-id');
    return response.data;
  },
  getPrefixSettings: async () => {
    const response = await api.get('/hr/settings/prefix');
    return response.data;
  },
  savePrefixSettings: async (data) => {
    const response = await api.put('/hr/settings/prefix', data);
    return response.data;
  },
  getAssignableRoles: async () => {
    const response = await api.get('/hr/employees-assignable-roles');
    return response.data;
  },
  updateEmployeeUserRole: async (id, role) => {
    // `role` is the Role & Permission matrix slug (from getAssignableRoles).
    const response = await api.post(`/hr/employees/${id}/user-role`, { role });
    return response.data;
  },
  uploadEmployeePhoto: async (id, file) => {
    const formData = new FormData();
    formData.append('photo', file);
    const response = await api.post(`/hr/employees/${id}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  sendEmployeePasswordReset: async (id) => {
    const response = await api.post(`/hr/employees/${id}/send-password-reset`);
    return response.data;
  },
  importEmployees: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post('/hr/employees/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  // Bulk holiday import — one source per call: a CSV file, a Google Sheet link,
  // or pasted rows. Returns { imported, skipped, errors }.
  importHolidays: async ({ file, sheetUrl, content } = {}) => {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post('/hr/holidays/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    }
    const response = await api.post('/hr/holidays/import', { sheet_url: sheetUrl, content });
    return response.data;
  },

  // Employee detail page — sub-resources and aggregates
  getEmployeeQuickStats: async (id) => {
    const response = await api.get(`/hr/employees/${id}/quick-stats`);
    return response.data;
  },
  getEmployeeProjects: async (id) => {
    const response = await api.get(`/hr/employees/${id}/projects`);
    return response.data;
  },
  getEmployeeAttendance: async (id, params = {}) => {
    const response = await api.get(`/hr/employees/${id}/attendance`, { params });
    return response.data;
  },
  getEmployeeLeaves: async (id, params = {}) => {
    const response = await api.get(`/hr/employees/${id}/leaves`, { params });
    return response.data;
  },
  getEmployeeTasks: async (id, params = {}) => {
    const response = await api.get(`/hr/employees/${id}/tasks`, { params });
    return response.data;
  },

  // Emergency Contacts
  getEmergencyContacts: async (id) => {
    const response = await api.get(`/hr/employees/${id}/emergency-contacts`);
    return response.data;
  },
  createEmergencyContact: async (id, data) => {
    const response = await api.post(`/hr/employees/${id}/emergency-contacts`, data);
    return response.data;
  },
  updateEmergencyContact: async (id, contactId, data) => {
    const response = await api.put(`/hr/employees/${id}/emergency-contacts/${contactId}`, data);
    return response.data;
  },
  deleteEmergencyContact: async (id, contactId) => {
    const response = await api.delete(`/hr/employees/${id}/emergency-contacts/${contactId}`);
    return response.data;
  },

  // Documents
  getEmployeeDocuments: async (id) => {
    const response = await api.get(`/hr/employees/${id}/documents`);
    return response.data;
  },
  uploadEmployeeDocument: async (id, { name, category, notes, expiryDate, file }) => {
    const formData = new FormData();
    formData.append('name', name);
    if (category) formData.append('category', category);
    if (notes) formData.append('notes', notes);
    if (expiryDate) formData.append('expiry_date', expiryDate);
    formData.append('file', file);
    const response = await api.post(`/hr/employees/${id}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteEmployeeDocument: async (id, documentId) => {
    const response = await api.delete(`/hr/employees/${id}/documents/${documentId}`);
    return response.data;
  },
  // HR documents live on a private disk; stream them through the authenticated
  // download endpoint (a plain <a href> would 401 / leak nothing publicly).
  downloadEmployeeDocument: (id, documentId, filename) =>
    downloadFileWithAuth(`/hr/employees/${id}/documents/${documentId}/download`, filename),

  // Employee ID Card — POST generates + saves to Documents; GET streams a fresh preview PDF.
  // Employee ID card program (HR): current model, issue, history, revoke, org settings, PDF formats
  getIdCardCurrent: async (id) => {
    const response = await api.get(`/hr/employees/${id}/id-card/current`);
    return response.data;
  },
  issueIdCard: async (id, payload = {}) => {
    const response = await api.post(`/hr/employees/${id}/id-card`, payload);
    return response.data;
  },
  getIdCardHistory: async (id) => {
    const response = await api.get(`/hr/employees/${id}/id-card/history`);
    return response.data;
  },
  revokeIdCard: async (id, cardId, payload = {}) => {
    const response = await api.post(`/hr/employees/${id}/id-card/${cardId}/revoke`, payload);
    return response.data;
  },
  getIdCardSettings: async () => {
    const response = await api.get('/hr/id-card/settings');
    return response.data;
  },
  updateIdCardSettings: async (data) => {
    const response = await api.put('/hr/id-card/settings', data);
    return response.data;
  },
  // format: card (exact CR80) | pvc (with bleed, for card printers) | sheet (US Letter, crop marks)
  downloadEmployeeIdCardPdf: (id, filename, format = 'card') =>
    downloadFileWithAuth(`/hr/employees/${id}/id-card?format=${encodeURIComponent(format)}`, filename),

  // Appointment Letter (dual e-signature → finalized PDF in Documents)
  getAppointmentLetter: async (id) => {
    const response = await api.get(`/hr/employees/${id}/appointment-letter`);
    return response.data;
  },
  generateAppointmentLetter: async (id, force = false) => {
    const response = await api.post(`/hr/employees/${id}/appointment-letter`, { force });
    return response.data;
  },
  signAppointmentLetter: async (id, letterId, payload) => {
    const response = await api.post(`/hr/employees/${id}/appointment-letter/${letterId}/sign`, payload);
    return response.data;
  },
  updateAppointmentLetter: async (id, letterId, payload) => {
    const response = await api.put(`/hr/employees/${id}/appointment-letter/${letterId}`, payload);
    return response.data;
  },
  requestAppointmentLetterSignature: async (id, letterId) => {
    const response = await api.post(`/hr/employees/${id}/appointment-letter/${letterId}/request-signature`);
    return response.data;
  },
  voidAppointmentLetter: async (id, letterId) => {
    const response = await api.post(`/hr/employees/${id}/appointment-letter/${letterId}/void`);
    return response.data;
  },
  downloadAppointmentLetter: (id, letterId, filename) =>
    downloadFileWithAuth(`/hr/employees/${id}/appointment-letter/${letterId}/download`, filename),

  // My Appointment Letter (employee self-service: sign remotely after HR's request)
  getMyAppointmentLetter: async () => {
    const response = await api.get('/hr/my-appointment-letter');
    return response.data;
  },
  signMyAppointmentLetter: async (letterId, payload) => {
    const response = await api.post(`/hr/my-appointment-letter/${letterId}/sign`, payload);
    return response.data;
  },
  downloadMyAppointmentLetter: (letterId, filename) =>
    downloadFileWithAuth(`/hr/my-appointment-letter/${letterId}/download`, filename),

  // My Documents (employee self-service: own ID card front+back PDF + HR-filed documents)
  getMyDocuments: async () => {
    const response = await api.get('/hr/my-documents');
    return response.data;
  },
  downloadMyDocument: (documentId, filename) =>
    downloadFileWithAuth(`/hr/my-documents/${documentId}/download`, filename),
  downloadMyIdCardPdf: (filename, format = 'card') =>
    downloadFileWithAuth(`/hr/my-id-card?format=${encodeURIComponent(format)}`, filename),

  // Leave Quota Defaults (org-wide policy + bulk apply)
  getLeaveQuotaDefaults: async () => {
    const response = await api.get('/hr/settings/leave-quota-defaults');
    return response.data;
  },
  saveLeaveQuotaDefaults: async (data) => {
    const response = await api.put('/hr/settings/leave-quota-defaults', data);
    return response.data;
  },
  applyLeaveQuotaDefaults: async (data) => {
    const response = await api.post('/hr/leave-quota-defaults/apply', data);
    return response.data;
  },

  // Leave Quotas
  getEmployeeLeaveQuotas: async (id, year) => {
    const params = year ? { year } : {};
    const response = await api.get(`/hr/employees/${id}/leave-quotas`, { params });
    return response.data;
  },
  saveEmployeeLeaveQuota: async (id, data) => {
    const response = await api.post(`/hr/employees/${id}/leave-quotas`, data);
    return response.data;
  },
  updateEmployeeLeaveQuota: async (id, quotaId, data) => {
    const response = await api.put(`/hr/employees/${id}/leave-quotas/${quotaId}`, data);
    return response.data;
  },
  deleteEmployeeLeaveQuota: async (id, quotaId) => {
    const response = await api.delete(`/hr/employees/${id}/leave-quotas/${quotaId}`);
    return response.data;
  },

  // Timesheets
  getEmployeeTimesheets: async (id, params = {}) => {
    const response = await api.get(`/hr/employees/${id}/timesheets`, { params });
    return response.data;
  },
  createEmployeeTimesheet: async (id, data) => {
    const response = await api.post(`/hr/employees/${id}/timesheets`, data);
    return response.data;
  },
  updateEmployeeTimesheet: async (id, timesheetId, data) => {
    const response = await api.put(`/hr/employees/${id}/timesheets/${timesheetId}`, data);
    return response.data;
  },
  deleteEmployeeTimesheet: async (id, timesheetId) => {
    const response = await api.delete(`/hr/employees/${id}/timesheets/${timesheetId}`);
    return response.data;
  },

  // Increments & Promotions
  getEmployeeIncrements: async (id) => {
    const response = await api.get(`/hr/employees/${id}/increments`);
    return response.data;
  },
  createEmployeeIncrement: async (id, data) => {
    const response = await api.post(`/hr/employees/${id}/increments`, data);
    return response.data;
  },
  updateEmployeeIncrement: async (id, incrementId, data) => {
    const response = await api.put(`/hr/employees/${id}/increments/${incrementId}`, data);
    return response.data;
  },
  deleteEmployeeIncrement: async (id, incrementId) => {
    const response = await api.delete(`/hr/employees/${id}/increments/${incrementId}`);
    return response.data;
  },

  // Invitations
  getInvitations: async (params = {}) => {
    const response = await api.get('/hr/invitations', { params });
    return response.data;
  },
  sendInvitation: async (data) => {
    const response = await api.post('/hr/invitations', data);
    return response.data;
  },
  generateInviteLink: async (payload = {}) => {
    const response = await api.post('/hr/invitations/generate-link', payload);
    return response.data;
  },
  revokeInvitation: async (id) => {
    const response = await api.delete(`/hr/invitations/${id}`);
    return response.data;
  },
  // Fresh link + 7-day expiry; re-sends the email for an email invite.
  resendInvitation: async (id) => {
    const response = await api.post(`/hr/invitations/${id}/resend`);
    return response.data;
  },

  // Leave Types (configurable master list)
  getLeaveTypes: async (params = {}) => {
    const response = await api.get('/hr/leave-types', { params });
    return response.data;
  },
  createLeaveType: async (data) => {
    const response = await api.post('/hr/leave-types', data);
    return response.data;
  },
  updateLeaveType: async (id, data) => {
    const response = await api.put(`/hr/leave-types/${id}`, data);
    return response.data;
  },
  deleteLeaveType: async (id) => {
    const response = await api.delete(`/hr/leave-types/${id}`);
    return response.data;
  },

  // Leave Requests
  getLeaveRequests: async (params = {}) => {
    const response = await api.get('/hr/leave-requests', { params });
    return response.data;
  },
  getLeaveRequest: async (id) => {
    const response = await api.get(`/hr/leave-requests/${id}`);
    return response.data;
  },
  createLeaveRequest: async (data) => {
    // If an attachment File is present, send as multipart so the backend
    // can persist the file in the same round-trip.
    if (data?.attachment instanceof File) {
      const formData = new FormData();
      Object.entries(data).forEach(([key, value]) => {
        if (value === null || value === undefined) return;
        formData.append(key, value);
      });
      const response = await api.post('/hr/leave-requests', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    }
    const response = await api.post('/hr/leave-requests', data);
    return response.data;
  },
  updateLeaveRequest: async (id, data) => {
    const response = await api.put(`/hr/leave-requests/${id}`, data);
    return response.data;
  },
  deleteLeaveRequest: async (id) => {
    const response = await api.delete(`/hr/leave-requests/${id}`);
    return response.data;
  },
  // `{ force: true }` approves despite a balance / overlap warning (HR override).
  approveLeaveRequest: async (id, opts = {}) => {
    const response = await api.post(`/hr/leave-requests/${id}/approve`, opts?.force ? { force: true } : undefined);
    return response.data;
  },
  rejectLeaveRequest: async (id) => {
    const response = await api.post(`/hr/leave-requests/${id}/reject`);
    return response.data;
  },
  uploadLeaveAttachment: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/hr/leave-requests/${id}/attachment`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  // Private-disk attachment — must use the authenticated download helper (a
  // plain <a href> to the API 401s without the Sanctum bearer token).
  downloadLeaveAttachment: (id, filename = 'leave-attachment') =>
    downloadLeaveFile(`/hr/leave-requests/${id}/attachment`, filename),

  // My Leave — employee self-service (own balance + requests). Applications are
  // always pending; `dates` carries hand-picked "Specific Days".
  getMyLeaves: async (params = {}) => {
    const response = await api.get('/hr/my-leaves', { params });
    return response.data;
  },
  applyMyLeave: async (data) => {
    const response = await api.post('/hr/my-leaves', data);
    return response.data;
  },
  cancelMyLeave: async (id) => {
    const response = await api.post(`/hr/my-leaves/${id}/cancel`);
    return response.data;
  },
  uploadMyLeaveAttachment: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/hr/my-leaves/${id}/attachment`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  downloadMyLeaveAttachment: (id, filename = 'leave-attachment') =>
    downloadLeaveFile(`/hr/my-leaves/${id}/attachment`, filename),

  // Shift Roster
  getShiftRoster: async (params = {}) => {
    const response = await api.get('/hr/shift-roster', { params });
    return response.data;
  },
  assignShift: async (data) => {
    const response = await api.post('/hr/shift-roster', data);
    return response.data;
  },
  bulkAssignShifts: async (data) => {
    const response = await api.post('/hr/shift-roster/bulk', data);
    return response.data;
  },
  deleteShift: async (id) => {
    const response = await api.delete(`/hr/shift-roster/${id}`);
    return response.data;
  },

  // Attendance
  getAttendance: async (params = {}) => {
    const response = await api.get('/hr/attendance', { params });
    return response.data;
  },
  getAttendanceSettings: async () => {
    const response = await api.get('/hr/attendance/settings');
    return response.data;
  },
  updateAttendanceSettings: async (data) => {
    const response = await api.put('/hr/attendance/settings', data);
    return response.data;
  },
  markAttendance: async (data) => {
    const response = await api.post('/hr/attendance', data);
    return response.data;
  },
  bulkMarkAttendance: async (data) => {
    const response = await api.post('/hr/attendance/bulk', data);
    return response.data;
  },
  importAttendance: async (records) => {
    const response = await api.post('/hr/attendance/import', { records });
    return response.data;
  },

  // Holidays
  getHolidays: async (params = {}) => {
    const response = await api.get('/hr/holidays', { params });
    return response.data;
  },
  getHoliday: async (id) => {
    const response = await api.get(`/hr/holidays/${id}`);
    return response.data;
  },
  createHoliday: async (data) => {
    const response = await api.post('/hr/holidays', data);
    return response.data;
  },
  updateHoliday: async (id, data) => {
    const response = await api.put(`/hr/holidays/${id}`, data);
    return response.data;
  },
  deleteHoliday: async (id) => {
    const response = await api.delete(`/hr/holidays/${id}`);
    return response.data;
  },
  // Countries supported by the public-holidays source (for the auto-import picker).
  // Passes the caller's browser timezone so the backend can suggest a default
  // country for orgs that haven't set their own location/timezone yet.
  getHolidayCountries: async () => {
    let tz;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = undefined; }
    const response = await api.get('/hr/holidays/countries', { params: tz ? { tz } : {} });
    return response.data;
  },
  // Preview a country's public holidays (not saved) so the user can choose/edit which to import.
  previewPublicHolidays: async ({ country_code, year }) => {
    const response = await api.post('/hr/holidays/public-preview', { country_code, year });
    return response.data;
  },
  // Auto-import public holidays (idempotent). Accepts an optional customized
  // `holidays` array + `scope`/`department_id` applied to all created rows.
  autoImportHolidays: async (payload) => {
    const response = await api.post('/hr/holidays/auto-import', payload);
    return response.data;
  },
};

export default hrService;
