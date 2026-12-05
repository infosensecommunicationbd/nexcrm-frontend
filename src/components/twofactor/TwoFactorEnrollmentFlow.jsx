import { useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Button, Input } from '../index';
import OtpInput from '../ui/OtpInput';
import { useToast } from '../ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import * as authService from '../../services/authService';
import BackupCodesPanel from './BackupCodesPanel';
import { useTranslation } from 'react-i18next';

/** Slim 3-segment progress bar for the enable wizard. */
function StepHeader({ current, label }) {
  const { t } = useTranslation('auth');
  return (
    <div className="mb-5">
      <div className="flex items-center gap-1.5">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= current ? 'bg-primary-600' : 'bg-slate-200'}`} />
        ))}
      </div>
      <p className="mt-2 text-xs font-medium text-slate-500">{t('enrollment.stepProgress', { current, label })}</p>
    </div>
  );
}

/**
 * Self-contained 2FA enrollment wizard: confirm password → scan QR + enter
 * code → save backup codes. Shared by Settings → Security (inside a Modal) and
 * the mandatory `/setup-2fa` gate (full page). It owns its own step state and
 * calls the setup/confirm endpoints, but deliberately does NOT refresh the
 * global user — the parent's `onComplete` does that on Done, so the user is
 * never pulled off the backup-codes screen mid-flow.
 *
 * Props:
 *  - onComplete: called when the user finishes (saved codes + clicked Done)
 *  - onCancel:   optional; when provided, renders Cancel buttons on steps 1-2
 */
export default function TwoFactorEnrollmentFlow({ onComplete, onCancel }) {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [step, setStep] = useState('password'); // password | scan | codes
  const [password, setPassword] = useState('');
  const [setupData, setSetupData] = useState(null); // { secret, otpauth_uri }
  const [verifyCode, setVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [busy, setBusy] = useState(false);

  const submitPassword = async () => {
    setBusy(true);
    try {
      const res = await authService.setupTwoFactor(password);
      setSetupData(res.data);
      setStep('scan');
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('enrollment.setupStartFailed') }));
    } finally {
      setBusy(false);
    }
  };

  const submitVerify = async () => {
    setBusy(true);
    try {
      const res = await authService.confirmTwoFactor(verifyCode);
      setRecoveryCodes(res.data?.recovery_codes || []);
      setStep('codes');
      toast.success(t('enrollment.enabledSuccess'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('enrollment.codeIncorrectTryAgain') }));
    } finally {
      setBusy(false);
    }
  };

  const copySecret = () => {
    navigator.clipboard?.writeText(setupData?.secret || '');
    toast.success(t('enrollment.setupKeyCopied'));
  };

  if (step === 'password') {
    return (
      <div className="space-y-4">
        <StepHeader current={1} label={t('enrollment.stepConfirmPassword')} />
        <p className="text-sm text-slate-600">{t('enrollment.confirmPasswordIntro')}</p>
        <Input label={t('enrollment.currentPassword')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        <div className="flex justify-end gap-2">
          {onCancel && <Button variant="secondary" onClick={onCancel}>{tc('actions.cancel')}</Button>}
          <Button onClick={submitPassword} disabled={busy || !password}>{busy ? t('enrollment.settingUp') : tc('actions.continue')}</Button>
        </div>
      </div>
    );
  }

  if (step === 'scan' && setupData) {
    return (
      <div className="space-y-4">
        <StepHeader current={2} label={t('enrollment.stepScanCode')} />
        <ol className="list-decimal space-y-1 ps-5 text-sm text-slate-600">
          <li>{t('enrollment.scanStep1')}</li>
          <li>{t('enrollment.scanStep2')}</li>
        </ol>
        <div className="flex justify-center rounded-lg border border-slate-100 bg-white p-4">
          <QRCodeCanvas value={setupData.otpauth_uri} size={196} includeMargin />
        </div>
        <div className="rounded-lg bg-slate-50 p-3 text-center text-sm text-slate-500">
          <p className="mb-1">{t('enrollment.cantScan')}</p>
          <div className="flex items-center justify-center gap-2">
            <code className="break-all rounded bg-white px-2 py-1 font-mono text-xs text-slate-700 ring-1 ring-slate-200">{setupData.secret}</code>
            <button type="button" onClick={copySecret} className="text-xs font-semibold text-primary-600 hover:text-primary-700">{tc('actions.copy')}</button>
          </div>
        </div>
        <p className="text-center text-xs text-slate-400">
          {t('enrollment.noAppYet')}
        </p>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-900">{t('enrollment.sixDigitCode')}</label>
          <OtpInput value={verifyCode} onChange={setVerifyCode} autoFocus ariaLabel={t('enrollment.authenticatorCodeAria')} />
        </div>
        <div className="flex justify-end gap-2">
          {onCancel && <Button variant="secondary" onClick={onCancel}>{tc('actions.cancel')}</Button>}
          <Button onClick={submitVerify} disabled={busy || verifyCode.length !== 6}>{busy ? t('enrollment.verifying') : t('enrollment.verifyEnable')}</Button>
        </div>
      </div>
    );
  }

  if (step === 'codes') {
    return (
      <BackupCodesPanel
        codes={recoveryCodes}
        onDone={onComplete}
        header={<StepHeader current={3} label={t('enrollment.stepSaveBackupCodes')} />}
      />
    );
  }

  return null;
}
