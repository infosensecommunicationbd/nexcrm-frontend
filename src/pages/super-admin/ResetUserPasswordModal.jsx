import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Modal } from '../../components';
import { useToast } from '../../components/ui/Toast';
import Toggle from '../../components/ui/Toggle';
import superAdminService from '../../services/superAdminService';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';

const MODES = ['email', 'generate', 'manual'];

const MODE_LABELS = {
  email: ['users.resetModeEmail', 'users.resetModeEmailHint'],
  generate: ['users.resetModeGenerate', 'users.resetModeGenerateHint'],
  manual: ['users.resetModeManual', 'users.resetModeManualHint'],
};

const SUBMIT_LABELS = {
  email: 'users.resetModeEmail',
  generate: 'users.resetSubmitGenerate',
  manual: 'users.resetSubmitManual',
};

const initialForm = { mode: 'email', password: '', password_confirmation: '', requireChange: true };

/**
 * Super Admin → Users → Reset Password.
 *
 * Three ways to reset a user's password: email them the normal reset code,
 * have NexCRM generate a temporary password (shown here ONCE), or type one.
 * The last two can require the user to choose their own password the next time
 * they sign in. `user` = the row being reset; null closes the dialog.
 */
export default function ResetUserPasswordModal({ user, onClose, onDone }) {
  const { t } = useTranslation('admin');
  const { t: ta } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // After "generate": { password, mustChange } — the one-time reveal.
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  // Fresh dialog for every user; never carry a typed or generated password over.
  useEffect(() => {
    setForm(initialForm);
    setErrors({});
    setResult(null);
    setCopied(false);
    setSaving(false);
    savingRef.current = false;
  }, [user?.id]);

  const close = () => {
    if (savingRef.current) return;
    setResult(null);
    setForm(initialForm);
    onClose();
  };

  const setMode = (mode) => {
    setForm((prev) => ({ ...prev, mode }));
    setErrors({});
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '', general: '' }));
  };

  const validate = () => {
    if (form.mode !== 'manual') return {};
    const next = {};
    if (form.password.length < 8) next.password = ta('resetPassword.validation.passwordMin');
    else if (!/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password)) next.password = ta('resetPassword.validation.passwordCase');
    else if (!/[0-9]/.test(form.password)) next.password = ta('resetPassword.validation.passwordNumber');
    if (form.password !== form.password_confirmation) {
      next.password_confirmation = ta('resetPassword.validation.passwordsMismatch');
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!user || savingRef.current) return;
    const validationErrors = validate();
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      return;
    }

    const payload = { mode: form.mode };
    if (form.mode !== 'email') payload.require_change = form.requireChange;
    if (form.mode === 'manual') {
      payload.password = form.password;
      payload.password_confirmation = form.password_confirmation;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await superAdminService.resetUserPassword(user.id, payload);
      savingRef.current = false;
      setSaving(false);
      onDone?.();
      if (form.mode === 'generate') {
        // Keep the dialog open: this is the only time the password is shown.
        setResult({ password: res.data?.temporary_password || '', mustChange: !!res.data?.must_change_password });
        return;
      }
      toast.success(form.mode === 'email'
        ? t('users.resetEmailSentToast', { email: user.email })
        : t('users.resetDoneToast', { name: user.name }));
      setForm(initialForm);
      onClose();
    } catch (err) {
      savingRef.current = false;
      setSaving(false);
      const fieldErrors = getFieldErrors(err);
      setErrors({
        ...fieldErrors,
        general: Object.keys(fieldErrors).length ? '' : getErrorMessage(err, { action: 'update', entity: 'the password' }),
      });
    }
  };

  const copyPassword = async () => {
    if (!result?.password) return;
    try {
      await navigator.clipboard.writeText(result.password);
      setCopied(true);
      toast.success(t('users.resetPasswordCopied'));
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked — the password is on screen to copy by hand */ }
  };

  const setsPassword = form.mode !== 'email';

  return (
    <Modal
      isOpen={!!user}
      onClose={close}
      title={result ? t('users.resetGeneratedTitle') : t('users.resetPasswordButton')}
      size="md"
      footer={result ? (
        <Button onClick={close}>{tc('actions.done')}</Button>
      ) : (
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {tc('actions.cancel')}
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? t('users.resetting') : t(SUBMIT_LABELS[form.mode])}
          </Button>
        </>
      )}
    >
      {user && result && (
        <div>
          <p className="text-sm text-slate-600">{t('users.resetGeneratedIntro', { name: user.name })}</p>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <code
              data-testid="temporary-password"
              dir="ltr"
              className="min-w-0 flex-1 select-all break-all font-mono text-base font-semibold tracking-wide text-slate-900"
            >
              {result.password}
            </code>
            <Button size="sm" variant="secondary" onClick={copyPassword}>
              {copied ? tc('actions.copied') : t('users.resetCopyPassword')}
            </Button>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {result.mustChange ? t('users.resetGeneratedMustChange') : t('users.resetGeneratedNoChange')}
          </p>
          <p className="mt-2 text-xs text-slate-500">{t('users.resetSignOutNote')}</p>
        </div>
      )}

      {user && !result && (
        <form onSubmit={handleSubmit} noValidate>
          <p className="mb-3 text-sm text-slate-600">
            {t('users.resetPasswordFor', { name: user.name, email: user.email })}
          </p>

          {!user.is_active && (
            <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {t('users.resetDisabledNote')}
            </p>
          )}
          {!user.email_verified_at && (
            <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {t('users.resetUnverifiedNote')}
            </p>
          )}
          {errors.general && (
            <p role="alert" className="mb-3 text-sm text-red-600">{errors.general}</p>
          )}

          <div role="radiogroup" aria-label={t('users.resetPasswordButton')} className="space-y-2">
            {MODES.map((mode) => {
              const selected = form.mode === mode;
              const [labelKey, hintKey] = MODE_LABELS[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-mode={mode}
                  onClick={() => setMode(mode)}
                  disabled={saving}
                  className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                    selected ? 'border-primary-500 bg-primary-50' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-primary-600' : 'border-slate-300'
                    }`}
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-primary-600" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900">{t(labelKey)}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{t(hintKey)}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {form.mode === 'manual' && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="admin-reset-password"
                name="password"
                type="password"
                label={t('users.resetNewPassword')}
                placeholder={t('users.resetPasswordPlaceholder')}
                autoComplete="new-password"
                value={form.password}
                onChange={handleChange}
                error={errors.password}
                required
              />
              <Input
                id="admin-reset-password-confirmation"
                name="password_confirmation"
                type="password"
                label={t('users.resetConfirmPassword')}
                autoComplete="new-password"
                value={form.password_confirmation}
                onChange={handleChange}
                error={errors.password_confirmation}
                required
              />
            </div>
          )}

          {setsPassword && (
            <>
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                <Toggle
                  id="admin-reset-require-change"
                  checked={form.requireChange}
                  onChange={(value) => setForm((prev) => ({ ...prev, requireChange: value }))}
                  disabled={saving}
                  label={t('users.resetRequireChange')}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{t('users.resetRequireChange')}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{t('users.resetRequireChangeHint')}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{t('users.resetSignOutNote')}</p>
            </>
          )}
        </form>
      )}
    </Modal>
  );
}
