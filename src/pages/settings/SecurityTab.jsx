import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, Input, Modal, LoadingState, ErrorState } from '../../components';
import Toggle from '../../components/ui/Toggle';
import TwoFactorEnrollmentFlow from '../../components/twofactor/TwoFactorEnrollmentFlow';
import BackupCodesPanel from '../../components/twofactor/BackupCodesPanel';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../constants/routes';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import * as authService from '../../services/authService';
import api from '../../services/api';
import { removeToken } from '../../utils/token';

const EMPTY_PASSWORD = { current_password: '', password: '', password_confirmation: '' };

/**
 * Settings → Security. The single home for account security:
 *  - Two-factor authentication (enable wizard, disable, regenerate, trusted devices)
 *  - Change password
 *  - Org-admin "require 2FA for everyone" toggle
 *  - Danger zone (delete account)
 *
 * The enable wizard + the backup-codes screen are shared with the mandatory
 * `/setup-2fa` gate via <TwoFactorEnrollmentFlow> / <BackupCodesPanel>.
 */
export default function SecurityTab() {
  const { t } = useTranslation('settings');
  const { user, checkAuth } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  // The org-wide "require 2FA for all members" toggle is a tenant-admin feature.
  // Super-admins have no organization, so it doesn't apply to them.
  const roleSlug = user?.role?.slug || user?.role || '';
  const isOrgAdmin = roleSlug === 'organization';
  // The platform super-admin never gets trusted-device tokens (AuthService
  // skips them) and must never self-delete the system account.
  const isSuperAdmin = roleSlug === 'super-admin';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [status, setStatus] = useState(null);

  // Enable wizard
  const [wizardOpen, setWizardOpen] = useState(false);

  // Disable / regenerate
  const [disableOpen, setDisableOpen] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [regenCodesOpen, setRegenCodesOpen] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [modalPassword, setModalPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Change password
  const [pwForm, setPwForm] = useState(EMPTY_PASSWORD);
  const [pwErrors, setPwErrors] = useState({});
  const [pwSaving, setPwSaving] = useState(false);

  // Delete account
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authService.getTwoFactorStatus();
      setStatus(res.data);
    } catch (err) {
      // A failed status load must not render as a false "2FA Off" state.
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'two-factor status' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  /* ── Enable wizard ── */
  // Single close path for the enable modal: refresh the global user (so the
  // app-wide must_setup_2fa / two_factor_enabled flags update) and the local
  // 2FA status card. Fired on Done, Cancel, or backdrop close — harmless if the
  // user enrolled nothing.
  const closeEnable = async () => {
    setWizardOpen(false);
    await checkAuth();
    await refresh();
  };

  /* ── Disable ── */
  const submitDisable = async () => {
    setBusy(true);
    try {
      await authService.disableTwoFactor(modalPassword);
      toast.success(t('security.twoFactorOff'));
      setDisableOpen(false);
      setModalPassword('');
      await checkAuth();
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('security.disableFailed') }));
    } finally {
      setBusy(false);
    }
  };

  /* ── Regenerate backup codes ── */
  const submitRegen = async () => {
    setBusy(true);
    try {
      const res = await authService.regenerateRecoveryCodes(modalPassword);
      setRecoveryCodes(res.data?.recovery_codes || []);
      setModalPassword('');
      setRegenOpen(false);
      setRegenCodesOpen(true); // show the new set
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('security.regenFailed') }));
    } finally {
      setBusy(false);
    }
  };

  /* ── Trusted devices ── */
  const revokeDevice = async (id) => {
    const ok = await confirm({
      title: t('security.removeDeviceTitle'),
      message: t('security.removeDeviceMessage'),
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      const res = await authService.revokeTrustedDevice(id);
      setStatus((s) => ({ ...s, trusted_devices: res.data?.trusted_devices || [] }));
      toast.success(t('security.deviceRemoved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'remove', entity: 'device' }));
    }
  };

  const revokeAllDevices = async () => {
    const ok = await confirm({
      title: t('security.removeAllDevicesTitle'),
      message: t('security.removeAllDevicesMessage'),
      confirmLabel: t('security.removeAll'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await authService.revokeAllTrustedDevices();
      setStatus((s) => ({ ...s, trusted_devices: [] }));
      toast.success(t('security.allDevicesRemoved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'remove', entity: 'devices' }));
    }
  };

  /* ── Org enforcement ── */
  const toggleOrgRequirement = async (required) => {
    const ok = await confirm(required
      ? {
          title: t('security.requireTitle'),
          message: t('security.requireMessage'),
          confirmLabel: t('security.require2fa'),
          variant: 'info',
        }
      : {
          title: t('security.stopRequireTitle'),
          message: t('security.stopRequireMessage'),
          confirmLabel: t('security.turnOff'),
          variant: 'danger',
          requireText: false,
        });
    // The Toggle is controlled by status.org_required, so cancelling (no state
    // change) leaves it in its original position.
    if (!ok) return;
    try {
      await authService.setOrgTwoFactorRequirement(required);
      setStatus((s) => ({ ...s, org_required: required }));
      toast.success(required ? t('security.nowRequired') : t('security.noLongerRequired'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'requirement' }));
    }
  };

  /* ── Change password ── */
  const onPwChange = (e) => {
    const { name, value } = e.target;
    setPwForm((prev) => ({ ...prev, [name]: value }));
    setPwErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };
  const onPasswordSubmit = async (e) => {
    e.preventDefault();
    // Validate the same rule the helper text promises: 8+ chars, mixed case, a number.
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(pwForm.password)) {
      setPwErrors({ password: t('security.passwordRule') });
      return;
    }
    if (pwForm.password !== pwForm.password_confirmation) {
      setPwErrors({ password_confirmation: t('security.passwordMismatch') });
      return;
    }
    setPwErrors({});
    setPwSaving(true);
    try {
      await api.post('/settings/password', pwForm);
      toast.success(t('security.passwordChanged'));
      setPwForm(EMPTY_PASSWORD);
    } catch (err) {
      setPwErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'password' }));
    } finally {
      setPwSaving(false);
    }
  };

  /* ── Delete account ── */
  const onDeleteConfirm = async () => {
    setDeleteSubmitting(true);
    try {
      await api.delete('/settings/account', { data: { password: deletePassword } });
      removeToken();
      window.location.href = ROUTES.SIGN_IN;
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'account' }));
      setDeleteSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState message={t('common:actions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }

  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={refresh} />
      </Card>
    );
  }

  const enabled = !!status?.enabled;
  const remaining = status?.recovery_codes_remaining ?? 0;
  const lowCodes = enabled && remaining <= 3;
  const orgRequired = !!status?.org_required;

  return (
    <div className="w-full space-y-4">
      {/* Mandatory-enrollment banner */}
      {status?.must_setup && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600" />
            <div className="text-sm text-amber-800">
              <p className="font-semibold">{t('security.requiredBannerTitle')}</p>
              <p>{t('security.requiredBannerMessage')}</p>
            </div>
          </div>
          <Button className="flex-shrink-0" onClick={() => setWizardOpen(true)}>{t('security.enableNow')}</Button>
        </div>
      )}

      {/* Two-factor authentication */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldIcon className="h-5 w-5 text-primary-600" />
              <h3 className="text-base font-semibold text-slate-900">{t('security.authenticatorTitle')}</h3>
              <Badge color={enabled ? 'green' : 'gray'}>{enabled ? t('security.on') : t('security.off')}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
              {t('security.authenticatorDescription')}
            </p>
            {enabled && (
              <p className="mt-2 text-sm text-slate-500">
                {t('security.backupCodesRemaining', { count: remaining })}
              </p>
            )}
          </div>
          <div className="flex flex-shrink-0 flex-col gap-2 sm:w-44">
            {enabled ? (
              <>
                <Button variant="secondary" onClick={() => setRegenOpen(true)}>{t('security.regenerateCodes')}</Button>
                {orgRequired ? (
                  <p className="text-center text-xs text-slate-400">
                    {t('security.cannotTurnOff')}
                  </p>
                ) : (
                  <Button variant="danger" onClick={() => { setModalPassword(''); setDisableOpen(true); }}>{t('security.turnOff')}</Button>
                )}
              </>
            ) : (
              <Button onClick={() => setWizardOpen(true)}>{t('security.enableTwoFactor')}</Button>
            )}
          </div>
        </div>

        {lowCodes && (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
            <span>{t('security.backupCodesLow', { count: remaining })}</span>
            <button type="button" onClick={() => setRegenOpen(true)} className="font-semibold underline">
              {t('security.generateNewCodes')}
            </button>
          </div>
        )}
      </Card>

      {/* Trusted devices — never shown to the super-admin: the backend refuses
          to issue "trust this device" tokens for that role, so the list is
          guaranteed empty (permanently-dead UI otherwise). */}
      {enabled && !isSuperAdmin && (
        <Card>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">{t('security.trustedDevices')}</h3>
            {status.trusted_devices?.length > 0 && (
              <Button variant="secondary" size="sm" onClick={revokeAllDevices}>{t('security.removeAll')}</Button>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {t('security.trustedDevicesDescription')}
          </p>
          {status.trusted_devices?.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {status.trusted_devices.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-3">
                  <div className="text-sm">
                    <p className="font-medium text-slate-800">{d.label || t('security.unknownDevice')}</p>
                    <p className="text-slate-500">
                      {t('security.deviceMeta', { ip: d.ip_address || t('security.unknownIp'), lastUsed: d.last_used_at ? new Date(d.last_used_at).toLocaleString() : '—' })}{d.expires_at ? ` · ${t('security.deviceExpires', { date: new Date(d.expires_at).toLocaleDateString() })}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => revokeDevice(d.id)}
                    className="text-sm font-medium text-red-600 hover:text-red-700"
                  >
                    {t('common:actions.remove')}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-400">{t('security.noTrustedDevices')}</p>
          )}
        </Card>
      )}

      {/* Change password */}
      <Card>
        <h3 className="mb-1 text-base font-semibold text-slate-900">{t('security.changePassword')}</h3>
        <p className="mb-4 text-xs text-slate-500">
          {t('security.changePasswordHint')}
        </p>
        <form onSubmit={onPasswordSubmit} className="space-y-4">
          <Input
            label={t('security.currentPassword')}
            id="current_password"
            name="current_password"
            type="password"
            value={pwForm.current_password}
            onChange={onPwChange}
            error={pwErrors.current_password}
            required
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Input label={t('security.newPassword')} id="password" name="password" type="password" value={pwForm.password} onChange={onPwChange} error={pwErrors.password} required />
            <Input label={t('security.confirmNewPassword')} id="password_confirmation" name="password_confirmation" type="password" value={pwForm.password_confirmation} onChange={onPwChange} error={pwErrors.password_confirmation} required />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" disabled={pwSaving}>{pwSaving ? t('security.changing') : t('security.changePassword')}</Button>
            <Button type="button" variant="secondary" onClick={() => setPwForm(EMPTY_PASSWORD)} disabled={pwSaving}>{t('common:actions.cancel')}</Button>
          </div>
        </form>
      </Card>

      {/* Org-admin enforcement */}
      {isOrgAdmin && (
        <Card>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('security.requireForAll')}</h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                {t('security.requireForAllDescription')}
              </p>
            </div>
            <Toggle
              checked={orgRequired}
              onChange={(val) => toggleOrgRequirement(val)}
              label={t('security.requireForAll')}
            />
          </div>
        </Card>
      )}

      {/* Danger zone — hidden for the super-admin: the platform account can
          never delete itself (the backend refuses it too). */}
      {!isSuperAdmin && (
      <Card className="border-red-200">
        <h3 className="mb-1 text-base font-semibold text-red-700">{t('security.dangerZone')}</h3>
        <p className="mb-4 text-xs text-slate-500">
          {t('security.dangerZoneDescription')}
        </p>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-100 bg-red-50/50 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-red-800">{t('security.deleteAccount')}</p>
            <p className="text-xs text-red-600/80">{t('security.transferOwnershipFirst')}</p>
          </div>
          <Button type="button" variant="danger" onClick={() => { setDeletePassword(''); setDeleteOpen(true); }}>
            {t('security.deleteAccount')}
          </Button>
        </div>
      </Card>
      )}

      {/* Enable wizard */}
      <Modal isOpen={wizardOpen} onClose={closeEnable} title={t('security.enableTitle')} size="md">
        <TwoFactorEnrollmentFlow onComplete={closeEnable} onCancel={closeEnable} />
      </Modal>

      {/* Regenerated backup codes */}
      <Modal isOpen={regenCodesOpen} onClose={() => setRegenCodesOpen(false)} title={t('security.newBackupCodes')} size="md">
        <BackupCodesPanel codes={recoveryCodes} onDone={() => setRegenCodesOpen(false)} />
      </Modal>

      {/* Disable modal */}
      <Modal isOpen={disableOpen} onClose={() => setDisableOpen(false)} title={t('security.turnOffTitle')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{t('security.disableMessage')}</p>
          <Input label={t('security.currentPassword')} id="disable_password" name="disable_password" type="password" value={modalPassword} onChange={(e) => setModalPassword(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setDisableOpen(false); setModalPassword(''); }}>{t('common:actions.cancel')}</Button>
            <Button variant="danger" onClick={submitDisable} disabled={busy || !modalPassword}>{busy ? t('security.turningOff') : t('security.turnOff')}</Button>
          </div>
        </div>
      </Modal>

      {/* Regenerate (confirm password) modal */}
      <Modal isOpen={regenOpen} onClose={() => setRegenOpen(false)} title={t('security.regenerateCodes')} size="sm">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{t('security.regenMessage')}</p>
          <Input label={t('security.currentPassword')} id="regen_password" name="regen_password" type="password" value={modalPassword} onChange={(e) => setModalPassword(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setRegenOpen(false); setModalPassword(''); }}>{t('common:actions.cancel')}</Button>
            <Button onClick={submitRegen} disabled={busy || !modalPassword}>{busy ? t('security.generating') : t('security.generateNewCodes')}</Button>
          </div>
        </div>
      </Modal>

      {/* Delete account modal */}
      <Modal
        isOpen={deleteOpen}
        onClose={() => (deleteSubmitting ? null : setDeleteOpen(false))}
        title={t('security.deleteAccount')}
        footer={(
          <>
            <Button type="button" variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleteSubmitting}>{t('common:actions.cancel')}</Button>
            <Button type="button" variant="danger" onClick={onDeleteConfirm} disabled={deleteSubmitting || deletePassword.length === 0}>
              {deleteSubmitting ? t('common:actions.deleting') : t('security.yesDeleteAccount')}
            </Button>
          </>
        )}
      >
        <p className="mb-4 text-sm text-slate-600">
          {t('security.deleteMessage')}
        </p>
        <Input label={t('security.password')} id="delete_password" name="delete_password" type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} autoFocus />
      </Modal>

      <ConfirmDialogEl />
    </div>
  );
}

function ShieldIcon({ className }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
    </svg>
  );
}
