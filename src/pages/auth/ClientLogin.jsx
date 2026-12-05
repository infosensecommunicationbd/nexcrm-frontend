/**
 * ClientLogin — Separate login page for client portal users.
 * Uses the same auth backend but routes to client dashboard after login.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { AuthShell } from '../../layouts/AuthLayout';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

function ClientPortalBadge() {
  const { t } = useTranslation('auth');
  return (
    <div className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-3 py-1">
      <svg className="w-4 h-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
      </svg>
      <span className="text-sm font-medium text-primary-700">{t('clientLogin.badge')}</span>
    </div>
  );
}

export default function ClientLogin() {
  const { t } = useTranslation('auth');
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  useAutoDismiss(error, setError, 6000);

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
      if (role !== 'client') {
        // Non-client logged in on client page — sign them out and show error
        await logout();
        setError(t('clientLogin.clientOnlyError'));
        return;
      }
      navigate(ROUTES.CLIENT_DASHBOARD);
    } catch (err) {
      if (err?.data?.data?.requires_2fa) {
        navigate(ROUTES.TWO_FACTOR_CHALLENGE, {
          state: { email: form.email, two_factor_token: err.data.data.two_factor_token, origin: 'client' },
        });
        return;
      }
      setError(getErrorMessage(err, { fallback: t('signIn.invalidCredentials') }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell caption={<ClientPortalBadge />}>
        <Card>
          <h2 className="text-xl font-semibold text-slate-900 text-center mb-2">
            {t('clientLogin.title')}
          </h2>
          <p className="text-sm text-slate-500 text-center mb-6">
            {t('clientLogin.subtitle')}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label={t('fields.email')}
              id="email"
              name="email"
              type="email"
              placeholder="your@email.com"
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
              {isSubmitting ? t('clientLogin.signingIn') : t('clientLogin.signIn')}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-sm text-slate-500">
            <p>
              {t('clientLogin.notClient')}{' '}
              <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
                {t('clientLogin.organizationLogin')}
              </Link>
            </p>
          </div>
        </Card>
    </AuthShell>
  );
}
