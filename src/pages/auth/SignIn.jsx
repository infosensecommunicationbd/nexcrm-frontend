import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { getErrorMessage } from '../../utils/apiError';

export default function SignIn() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: location.state?.email || '', password: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(location.state?.resetSuccess ? t('signIn.resetSuccess') : '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  useAutoDismiss(error, setError, 6000);
  useAutoDismiss(success, setSuccess);

  useEffect(() => {
    if (location.state?.resetSuccess) {
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Optional ?redirect=/some/in-app/path (e.g. the accept-invitation page sends
  // an existing account here to sign in and come back to join). Same-origin
  // paths only — never an absolute URL, so the param can't bounce people off-site.
  const redirectParam = new URLSearchParams(location.search).get('redirect');
  const redirectTo = redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
    ? redirectParam
    : null;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const response = await login(form.email, form.password);
      const role = response?.data?.user?.role?.slug || '';
      if (role === 'super-admin') {
        await logout();
        setError(t('signIn.superAdminError'));
        return;
      }
      navigate(redirectTo || (role === 'client' ? ROUTES.CLIENT_DASHBOARD : ROUTES.DASHBOARD));
    } catch (err) {
      if (err?.data?.data?.requires_verification) {
        navigate(ROUTES.VERIFY_EMAIL, { state: { email: form.email } });
        return;
      }
      if (err?.data?.data?.requires_2fa) {
        navigate(ROUTES.TWO_FACTOR_CHALLENGE, {
          state: { email: form.email, two_factor_token: err.data.data.two_factor_token, origin: 'signin' },
        });
        return;
      }
      setError(getErrorMessage(err, { fallback: t('signIn.invalidCredentials') }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-6">
        {t('signIn.title')}
      </h2>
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
          value={form.email}
          onChange={handleChange}
          required
        />
        <Input
          label={t('fields.password')}
          id="password"
          name="password"
          type="password"
          placeholder={t('signIn.passwordPlaceholder')}
          value={form.password}
          onChange={handleChange}
          required
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? tc('actions.loading') : t('signIn.title')}
        </Button>
      </form>
      <div className="mt-4 text-center text-sm text-slate-500 space-y-2">
        <p>
          <Link to={ROUTES.FORGOT_PASSWORD} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('signIn.forgotPasswordLink')}
          </Link>
        </p>
        <p>
          {t('signIn.noAccount')}{' '}
          <Link to={ROUTES.SIGN_UP} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('signIn.signUpLink')}
          </Link>
        </p>
      </div>
      {/* The platform admin sign-in (ROUTES.ADMIN_LOGIN) is reached by URL only — it isn't advertised here. */}
      <div className="mt-4 pt-4 border-t border-slate-100 text-center text-sm text-slate-500">
        <p>
          {t('signIn.clientPrompt')}{' '}
          <Link to={ROUTES.CLIENT_LOGIN} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('signIn.clientLoginLink')}
          </Link>
        </p>
      </div>
    </Card>
  );
}
