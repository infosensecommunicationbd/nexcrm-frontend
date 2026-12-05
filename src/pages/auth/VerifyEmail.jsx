import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { resendVerificationCode } from '../../services/authService';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import OtpInput from '../../components/ui/OtpInput';
import { getErrorMessage } from '../../utils/apiError';

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyEmail() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const { verifyEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const initialEmail = location.state?.email || '';

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownTimer = useRef(null);
  useAutoDismiss(error, setError, 6000);
  useAutoDismiss(success, setSuccess);

  useEffect(() => {
    return () => {
      if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    };
  }, []);

  const startCooldown = () => {
    setResendCooldown(RESEND_COOLDOWN_SECONDS);
    cooldownTimer.current = setInterval(() => {
      setResendCooldown((s) => {
        if (s <= 1) {
          clearInterval(cooldownTimer.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      const response = await verifyEmail(email, code);
      const role = response?.data?.user?.role?.slug || '';
      navigate(role === 'client' ? ROUTES.CLIENT_DASHBOARD : ROUTES.DASHBOARD);
    } catch (err) {
      setError(getErrorMessage(err, { fallback: t('verifyEmail.invalidCode') }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setSuccess('');
    if (!email) {
      setError(t('verifyEmail.emailRequiredFirst'));
      return;
    }
    try {
      await resendVerificationCode(email);
      setSuccess(t('verifyEmail.resendSuccess'));
      startCooldown();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'a new code' }));
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-1">
        {t('verifyEmail.title')}
      </h2>
      <p className="text-sm text-slate-500 text-center mb-6">
        {t('verifyEmail.codeSentTo', { email: email || t('verifyEmail.yourEmail') })}
      </p>
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{error}</div>
      )}
      {success && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">{success}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={t('fields.email')}
          id="email"
          name="email"
          type="email"
          placeholder={t('fields.emailPlaceholder')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div>
          <label htmlFor="code" className="mb-2 block text-sm font-medium text-slate-900">{t('verifyEmail.codeLabel')}</label>
          <OtpInput value={code} onChange={setCode} autoFocus ariaLabel={t('verifyEmail.codeLabel')} />
        </div>
        <Button type="submit" className="w-full" disabled={isSubmitting || code.length !== 6}>
          {isSubmitting ? tc('actions.loading') : t('verifyEmail.submit')}
        </Button>
      </form>
      <div className="mt-4 text-center text-sm text-slate-500 space-y-2">
        <p>
          {t('verifyEmail.noCode')}{' '}
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCooldown > 0}
            className="text-primary-600 hover:text-primary-700 font-medium disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            {resendCooldown > 0 ? t('verifyEmail.resendIn', { seconds: resendCooldown }) : t('verifyEmail.resend')}
          </button>
        </p>
        <p>
          <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('verifyEmail.backToSignIn')}
          </Link>
        </p>
      </div>
    </Card>
  );
}
