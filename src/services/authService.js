import api from './api';

export async function login(email, password, trustedDeviceToken = null) {
  const payload = { email, password };
  if (trustedDeviceToken) payload.trusted_device_token = trustedDeviceToken;
  const response = await api.post('/auth/login', payload);
  return response.data;
}

export async function twoFactorChallenge({ two_factor_token, code, remember_device = false }) {
  const response = await api.post('/auth/two-factor-challenge', {
    two_factor_token,
    code,
    remember_device,
  });
  return response.data;
}

export async function sendTwoFactorEmailCode({ two_factor_token }) {
  const response = await api.post('/auth/two-factor-email-code', { two_factor_token });
  return response.data;
}

export async function register(data) {
  const response = await api.post('/auth/register', data);
  return response.data;
}

/**
 * Sign-up step-1 pre-check: 422s (field errors on `email` / `phone`) when either
 * already belongs to an account. /auth/register re-validates both on submit.
 */
export async function checkRegistration({ email, phone }) {
  const response = await api.post('/auth/register/check', { email, phone });
  return response.data;
}

export async function logout() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function forgotPassword(email) {
  const response = await api.post('/auth/forgot-password', { email });
  return response.data;
}

export async function verifyEmail(email, code) {
  const response = await api.post('/auth/verify-email', { email, code });
  return response.data;
}

export async function resendVerificationCode(email) {
  const response = await api.post('/auth/resend-verification-code', { email });
  return response.data;
}

export async function resetPassword({ email, code, password, password_confirmation }) {
  const response = await api.post('/auth/reset-password', {
    email,
    code,
    password,
    password_confirmation,
  });
  return response.data;
}

/**
 * Signed in with a temporary password (set by a super-admin): choose a new one.
 * Until this succeeds the API answers 403 `password_change_required` on
 * everything else. Returns the fresh user.
 */
export async function completeRequiredPasswordChange({ password, password_confirmation }) {
  const response = await api.post('/auth/required-password-change', { password, password_confirmation });
  return response.data;
}

export async function getProfile() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function getPermissions() {
  const response = await api.get('/auth/permissions');
  return response.data;
}

// One login, many organizations (QuickBooks-style "switch company").
// Both switch and create return { user, token, organization }: the token is a
// NEW session pinned to the target organization (the old one is revoked).
export async function getOrganizations() {
  const response = await api.get('/auth/organizations');
  return response.data;
}

export async function switchOrganization(organizationId) {
  const response = await api.post('/auth/switch-organization', { organization_id: organizationId });
  return response.data;
}

export async function createOrganization(data) {
  const response = await api.post('/auth/organizations', data);
  return response.data;
}

// Leave an organization you belong to but don't own. When it was the one this
// session is in, the response carries a new token inside another of your orgs.
export async function leaveOrganization(organizationId) {
  const response = await api.post(`/auth/organizations/${organizationId}/leave`);
  return response.data;
}

/** Admin action: reset/remove another user's 2FA (super-admin or org admin). */
export async function resetUserTwoFactor(userId) {
  const response = await api.post(`/two-factor/users/${userId}/reset`);
  return response.data;
}

/* ── Two-factor authentication (Settings → Security) ── */

export async function getTwoFactorStatus() {
  const response = await api.get('/settings/two-factor');
  return response.data;
}

export async function setupTwoFactor(password) {
  const response = await api.post('/settings/two-factor/setup', { password });
  return response.data;
}

export async function confirmTwoFactor(code) {
  const response = await api.post('/settings/two-factor/confirm', { code });
  return response.data;
}

export async function regenerateRecoveryCodes(password) {
  const response = await api.post('/settings/two-factor/recovery-codes', { password });
  return response.data;
}

export async function disableTwoFactor(password) {
  const response = await api.delete('/settings/two-factor', { data: { password } });
  return response.data;
}

export async function listTrustedDevices() {
  const response = await api.get('/settings/two-factor/trusted-devices');
  return response.data;
}

export async function revokeTrustedDevice(id) {
  const response = await api.delete(`/settings/two-factor/trusted-devices/${id}`);
  return response.data;
}

export async function revokeAllTrustedDevices() {
  const response = await api.delete('/settings/two-factor/trusted-devices');
  return response.data;
}

export async function setOrgTwoFactorRequirement(required) {
  const response = await api.put('/settings/two-factor/org-requirement', { required });
  return response.data;
}
