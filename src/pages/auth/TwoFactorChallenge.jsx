import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Checkbox from '../../components/ui/Checkbox';
import OtpInput from '../../components/ui/OtpInput';
import { sendTwoFactorEmailCode } from '../../services/authService';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

const RESEND_COOLDOWN_SECONDS = 60;

// The available verification methods, shown in the "Try another way" chooser.
const METHODS = {
  totp: {
    labelKey: 'twoFactor.methods.totpLabel',
    descKey: 'twoFactor.methods.totpDesc',
    icon: 'M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3M12 18.75h.008v.008H12v-.008Z',
  },
  backup: {
    labelKey: 'twoFactor.methods.backupLabel',
    descKey: 'twoFactor.methods.backupDesc',
    icon: 'M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z',
  },
  email: {
    labelKey: 'twoFactor.methods.emailLabel',
    descKey: 'twoFactor.methods.emailDesc',
    icon: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75',
  },
};
const METHOD_ORDER = ['totp', 'backup', 'email'];

function Glyph({ d, className = 'h-6 w-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

/**
 * Second-factor screen. Reached when /auth/login returns requires_2fa. The primary
 * method (authenticator) is shown with a single "Try another way" link that opens a
 * chooser of the other methods (backup code, email code) — the Google-style flow.
 * Optionally trusts the device for 30 days, then routes by role, re-applying the
 * per-page guard the originating login screen used (origin = signin|admin|client).
 */
export default function TwoFactorChallenge() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const { twoFactorChallenge, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const email = location.state?.email || '';
  const twoFactorToken = location.state?.two_factor_token || '';
  const origin = location.state?.origin || 'signin';
  // The platform admin login is hardened: no email-code fallback, no trusted-device.
  const isAdminOrigin = origin === 'admin';

  const [mode, setMode] = useState('totp'); // totp | backup | email
  const [chooser, setChooser] = useState(false);
  const [code, setCode] = useState('');
  const [rememberDevice, setRememberDevice] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const lastAutoSubmitted = useRef('');
  const cooldownTimer = useRef(null);
  useAutoDismiss(error, setError, 6000);

  useEffect(() => () => { if (cooldownTimer.current) clearInterval(cooldownTimer.current); }, []);

  const isNumeric = mode !== 'backup';
  const codeValid = isNumeric ? code.length === 6 : code.trim().length >= 6;

  const startCooldown = () => {
    setCooldown(RESEND_COOLDOWN_SECONDS);
    cooldownTimer.current = setInterval(() => {
      setCooldown((s) => { if (s <= 1) { clearInterval(cooldownTimer.current); return 0; } return s - 1; });
    }, 1000);
  };

  const routeAfterSuccess = async (role) => {
    if (origin === 'admin' && role !== 'super-admin') {
      await logout();
      setError(t('adminLogin.accessDenied'));
      return;
    }
    if (origin === 'client' && role !== 'client') {
      await logout();
      setError(t('clientLogin.clientOnlyError'));
      return;
    }
    if (origin === 'signin' && role === 'super-admin') {
      await logout();
      setError(t('signIn.superAdminError'));
      return;
    }
    navigate(
      role === 'super-admin'
        ? ROUTES.SUPER_ADMIN_DASHBOARD
        : role === 'client'
          ? ROUTES.CLIENT_DASHBOARD
          : ROUTES.DASHBOARD,
    );
  };

  const runChallenge = async () => {
    if (isSubmitting || !codeValid) return;
    setError('');
    setIsSubmitting(true);
    try {
      const response = await twoFactorChallenge({
        email,
        two_factor_token: twoFactorToken,
        code: code.trim(),
        remember_device: rememberDevice,
      });
      const role = response?.data?.user?.role?.slug || '';
      await routeAfterSuccess(role);
    } catch (err) {
      if (err?.data?.errors?.two_factor_token) {
        navigate(ROUTES.SIGN_IN, { state: { email } });
        return;
      }
      setError(getErrorMessage(err, { fallback: t('twoFactor.codeIncorrect') }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestEmailCode = async () => {
    if (sendingEmail || cooldown > 0) return;
    setError('');
    setSendingEmail(true);
    try {
      await sendTwoFactorEmailCode({ two_factor_token: twoFactorToken });
      setInfo(t('twoFactor.emailSent'));
      startCooldown();
    } catch (err) {
      setError(getErrorMessage(err, { fallback: t('twoFactor.emailSendFailed') }));
    } finally {
      setSendingEmail(false);
    }
  };

  const selectMethod = (key) => {
    setChooser(false);
    setCode('');
    setError('');
    setInfo('');
    lastAutoSubmitted.current = '';
    setMode(key);
    if (key === 'email') requestEmailCode();
  };

  // Auto-submit once a full 6-digit code is entered (authenticator or email).
  useEffect(() => {
    if (!chooser && isNumeric && code.length === 6 && !isSubmitting && code !== lastAutoSubmitted.current) {
      lastAutoSubmitted.current = code;
      runChallenge();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, mode, chooser]);

  const handleSubmit = (e) => { e.preventDefault(); runChallenge(); };

  // Guard: this screen is only reachable mid-login.
  if (!twoFactorToken) {
    return <Navigate to={ROUTES.SIGN_IN} replace />;
  }

  const Shield = (
    <div className="mb-4 flex justify-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
        <Glyph d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
      </span>
    </div>
  );

  // ── "Try another way" chooser ──
  if (chooser) {
    return (
      <Card>
        {Shield}
        <h2 className="mb-1 text-center text-xl font-semibold text-slate-900">{t('twoFactor.tryAnotherWay')}</h2>
        <p className="mb-6 text-center text-sm text-slate-500">{t('twoFactor.chooserSubtitle')}</p>
        <div className="space-y-2.5">
          {METHOD_ORDER.filter((k) => k !== mode && !(isAdminOrigin && k === 'email')).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => selectMethod(k)}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-start transition-colors hover:border-primary-300 hover:bg-primary-50/50"
            >
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Glyph d={METHODS[k].icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{t(METHODS[k].labelKey)}</span>
                <span className="block text-xs text-slate-500">{t(METHODS[k].descKey)}</span>
              </span>
              <Glyph d="m8.25 4.5 7.5 7.5-7.5 7.5" className="h-4 w-4 flex-shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setChooser(false)}
          className="mt-5 w-full text-center text-sm font-medium text-slate-500 hover:text-slate-700"
        >
          {tc('actions.back')}
        </button>
      </Card>
    );
  }

  // ── Primary verification view ──
  const subtitle = mode === 'backup'
    ? t('twoFactor.subtitleBackup')
    : mode === 'email'
      ? t('twoFactor.subtitleEmail')
      : t('twoFactor.subtitleTotp');

  return (
    <Card>
      {Shield}
      <h2 className="mb-1 text-center text-xl font-semibold text-slate-900">{t('twoFactor.title')}</h2>
      <p className="mb-6 text-center text-sm text-slate-500">{subtitle}</p>
      {error && (
        <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>
      )}
      {info && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{info}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'backup' ? (
          <Input
            label={t('twoFactor.backupCodeLabel')}
            id="code"
            name="code"
            autoComplete="one-time-code"
            placeholder="XXXXX-XXXXX"
            maxLength={20}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoFocus
            required
          />
        ) : (
          <div>
            <label className="mb-2 block text-center text-sm font-medium text-slate-900">
              {mode === 'email' ? t('twoFactor.emailCodeLabel') : t('twoFactor.authCodeLabel')}
            </label>
            <OtpInput key={mode} value={code} onChange={setCode} autoFocus />
          </div>
        )}

        {mode === 'email' && (
          <p className="text-sm text-slate-500">
            {t('twoFactor.didntGetIt')}{' '}
            <button
              type="button"
              onClick={requestEmailCode}
              disabled={cooldown > 0 || sendingEmail}
              className="font-medium text-primary-600 hover:text-primary-700 disabled:cursor-not-allowed disabled:text-slate-400"
            >
              {sendingEmail ? t('twoFactor.sending') : cooldown > 0 ? t('verifyEmail.resendIn', { seconds: cooldown }) : t('verifyEmail.resend')}
            </button>
          </p>
        )}

        {!isAdminOrigin && (
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Checkbox
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              aria-label={t('twoFactor.trustDevice')}
            />
            <span className="cursor-pointer select-none" onClick={() => setRememberDevice((v) => !v)}>
              {t('twoFactor.trustDevice')}
            </span>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={isSubmitting || !codeValid}>
          {isSubmitting ? t('twoFactor.verifying') : t('twoFactor.verifyContinue')}
        </Button>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => { setChooser(true); setError(''); setInfo(''); }}
          className="text-sm font-medium text-primary-600 hover:text-primary-700"
        >
          {t('twoFactor.tryAnotherWay')}
        </button>
        <div className="mt-3 border-t border-slate-100 pt-3">
          <Link to={ROUTES.SIGN_IN} className="text-sm text-slate-500 hover:text-slate-700">
            {t('verifyEmail.backToSignIn')}
          </Link>
        </div>
      </div>
    </Card>
  );
}
