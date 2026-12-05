import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { resetPassword } from '../../services/authService';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import OtpInput from '../../components/ui/OtpInput';
import { getErrorMessage } from '../../utils/apiError';

export default function ResetPassword() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const location = useLocation();
  // Pre-fill from the emailed invite link (?email=&code=) or from router state.
  const queryParams = new URLSearchParams(location.search);
  const initialEmail = queryParams.get('email') || location.state?.email || '';
  const initialCode = (queryParams.get('code') || '').replace(/\D/g, '').slice(0, 6);

  const [form, setForm] = useState({
    email: initialEmail,
    code: initialCode,
    password: '',
    password_confirmation: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  useAutoDismiss(apiError, setApiError, 6000);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'code' ? value.replace(/\D/g, '').slice(0, 6) : value,
    }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const validate = () => {
    const newErrors = {};
    if (!form.email.trim()) newErrors.email = t('resetPassword.validation.emailRequired');
    if (form.code.length !== 6) newErrors.code = t('resetPassword.validation.codeInvalid');
    if (form.password.length < 8) newErrors.password = t('resetPassword.validation.passwordMin');
    else if (!/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password)) newErrors.password = t('resetPassword.validation.passwordCase');
    else if (!/[0-9]/.test(form.password)) newErrors.password = t('resetPassword.validation.passwordNumber');
    if (form.password !== form.password_confirmation)
      newErrors.password_confirmation = t('resetPassword.validation.passwordsMismatch');
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    const validationErrors = validate();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }
    setIsSubmitting(true);
    try {
      await resetPassword(form);
      navigate(ROUTES.SIGN_IN, {
        state: { resetSuccess: true, email: form.email },
        replace: true,
      });
    } catch (err) {
      setApiError(getErrorMessage(err, { action: 'update', entity: 'your password' }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-1">
        {t('resetPassword.title')}
      </h2>
      <p className="text-sm text-slate-500 text-center mb-6">
        {form.email ? (
          <Trans
            t={t}
            i18nKey="resetPassword.subtitleWithEmail"
            values={{ email: form.email }}
            components={{ email: <span className="font-medium text-slate-700" /> }}
          />
        ) : (
          t('resetPassword.subtitleNoEmail')
        )}
      </p>
      {apiError && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{apiError}</div>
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
          error={errors.email}
          required
        />
        <div>
          <label htmlFor="code" className="mb-2 block text-sm font-medium text-slate-900">{t('resetPassword.codeLabel')}</label>
          <OtpInput
            value={form.code}
            onChange={(v) => {
              setForm((prev) => ({ ...prev, code: v }));
              setErrors((prev) => ({ ...prev, code: '' }));
            }}
            ariaLabel={t('resetPassword.codeLabel')}
          />
          {errors.code && <p className="mt-1 text-center text-sm text-red-600">{errors.code}</p>}
        </div>
        <Input
          label={t('resetPassword.newPassword')}
          id="password"
          name="password"
          type="password"
          placeholder={t('resetPassword.newPasswordPlaceholder')}
          value={form.password}
          onChange={handleChange}
          error={errors.password}
          required
        />
        <Input
          label={t('fields.confirmPassword')}
          id="password_confirmation"
          name="password_confirmation"
          type="password"
          placeholder={t('resetPassword.confirmPasswordPlaceholder')}
          value={form.password_confirmation}
          onChange={handleChange}
          error={errors.password_confirmation}
          required
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? tc('actions.loading') : t('resetPassword.submit')}
        </Button>
      </form>
      <div className="mt-4 text-center text-sm text-slate-500 space-y-2">
        <p>
          <Link to={ROUTES.FORGOT_PASSWORD} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('resetPassword.requestNewCode')}
          </Link>
        </p>
        <p>
          <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('resetPassword.backToSignIn')}
          </Link>
        </p>
      </div>
    </Card>
  );
}
