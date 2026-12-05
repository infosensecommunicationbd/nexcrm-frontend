import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { forgotPassword } from '../../services/authService';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { ROUTES } from '../../constants/routes';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { getErrorMessage } from '../../utils/apiError';

export default function ForgotPassword() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  useAutoDismiss(error, setError, 6000);
  useAutoDismiss(success, setSuccess);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      await forgotPassword(email);
      setSuccess(t('forgotPassword.success'));
      setTimeout(() => {
        navigate(ROUTES.RESET_PASSWORD, { state: { email } });
      }, 1200);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'your request' }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-6">
        {t('forgotPassword.title')}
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
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? tc('actions.loading') : t('forgotPassword.submit')}
        </Button>
      </form>
      <div className="mt-4 text-center text-sm text-slate-500 space-y-2">
        <p>
          {t('forgotPassword.hasCode')}{' '}
          <Link to={ROUTES.RESET_PASSWORD} state={{ email }} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('forgotPassword.enterCode')}
          </Link>
        </p>
        <p>
          {t('forgotPassword.backTo')}{' '}
          <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
            {t('signIn.title')}
          </Link>
        </p>
      </div>
    </Card>
  );
}
