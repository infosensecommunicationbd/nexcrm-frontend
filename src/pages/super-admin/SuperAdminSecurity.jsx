import { useMemo, useState } from 'react';
import { Button } from '../../components';
import ProfileTab from '../settings/ProfileTab';
import SecurityTab from '../settings/SecurityTab';
import ActiveSessionsPanel from '../settings/ActiveSessionsPanel';
import { SettingsSaveContext } from '../settings/settingsSaveContext';
import { useTranslation } from 'react-i18next';

/**
 * My Account for the platform super-admin, inside the Super Admin panel —
 * profile (name / avatar / email), two-factor authentication, change password,
 * and active-session management. Reuses the shared Settings tabs (which adapt
 * to the super-admin: no org-wide "require 2FA" toggle, no trusted devices,
 * no danger-zone delete for the system account).
 *
 * ProfileTab surfaces its Save through SettingsSaveContext (normally the
 * Settings shell header) — a minimal provider here renders that Save button
 * in this page's section header instead.
 */
export default function SuperAdminSecurity() {
  const { t } = useTranslation('admin');
  const [saveReg, setSaveReg] = useState(null);
  const saveCtx = useMemo(() => ({ register: setSaveReg }), []);

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">{t('security.myAccount')}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {t('security.myAccountDesc')}
        </p>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">{t('security.profile')}</h2>
          {saveReg && (
            <Button size="sm" onClick={() => saveReg.onSave?.()} disabled={saveReg.saving}>
              {saveReg.saving ? t('shared.saving') : t('security.saveChanges')}
            </Button>
          )}
        </div>
        <SettingsSaveContext.Provider value={saveCtx}>
          <ProfileTab />
        </SettingsSaveContext.Provider>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-600">{t('security.securitySection')}</h2>
        <SecurityTab />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-600">{t('security.activeSessions')}</h2>
        <ActiveSessionsPanel />
      </section>
    </div>
  );
}
