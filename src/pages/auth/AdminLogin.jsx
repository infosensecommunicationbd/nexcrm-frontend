/**
 * AdminLogin — Separate login page for Super Admin users.
 * Only users with the 'super-admin' role can log in here.
 * Non-super-admin users are logged out and shown an error.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import BrandLogo from '../../components/ui/BrandLogo';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

export default function AdminLogin() {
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
      if (role !== 'super-admin') {
        await logout();
        setError(t('adminLogin.accessDenied'));
        return;
      }
      navigate(ROUTES.SUPER_ADMIN_DASHBOARD);
    } catch (err) {
      if (err?.data?.data?.requires_2fa) {
        navigate(ROUTES.TWO_FACTOR_CHALLENGE, {
          state: { email: form.email, two_factor_token: err.data.data.two_factor_token, origin: 'admin' },
        });
        return;
      }
      setError(getErrorMessage(err, { fallback: t('signIn.invalidCredentials') }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh overflow-y-auto bg-slate-50 flex flex-col items-center justify-start px-4 py-8 sm:justify-center">
      <div className="mb-6 text-center sm:mb-8">
        <BrandLogo variant="full" className="mx-auto h-12 w-auto max-w-[16rem]" />
        <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 shadow-sm">
          <svg className="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
          </svg>
          <span className="text-sm font-medium text-slate-600">{t('adminLogin.panelBadge')}</span>
        </div>
      </div>

      <div className="w-full max-w-md">
        <Card>
          <h2 className="text-xl font-semibold text-slate-900 text-center mb-2">
            {t('adminLogin.title')}
          </h2>
          <p className="text-sm text-slate-500 text-center mb-6">
            {t('adminLogin.subtitle')}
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
              placeholder="admin@example.com"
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
              {isSubmitting ? t('adminLogin.signingIn') : t('adminLogin.signIn')}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-sm text-slate-500">
            <p>
              {t('adminLogin.notAdmin')}{' '}
              <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
                {t('adminLogin.organizationLogin')}
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
