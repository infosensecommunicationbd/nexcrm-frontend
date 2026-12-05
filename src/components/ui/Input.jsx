import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sanitizePhone } from '../../utils/phone';

export default function Input({
  label,
  id,
  type = 'text',
  error,
  className = '',
  required = false,
  ...props
}) {
  const { t } = useTranslation('common');
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const isTel = type === 'tel';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  // Phone inputs: sanitise the typed/pasted value BEFORE the caller's onChange
  // sees it, so form state only ever holds digits, spaces and + - . ( ) /.
  // Every other input type passes its handlers through untouched.
  const { onChange, onPaste, inputMode, autoComplete, ...rest } = props;
  const handleChange = isTel
    ? (e) => {
        const clean = sanitizePhone(e.target.value);
        if (clean !== e.target.value) e.target.value = clean;
        onChange?.(e);
      }
    : onChange;
  const handlePaste = isTel
    ? (e) => {
        const input = e.target;
        const raw = e.clipboardData?.getData('text') ?? '';
        const clean = sanitizePhone(raw);
        if (clean !== raw && typeof input.setRangeText === 'function') {
          e.preventDefault();
          input.setRangeText(clean, input.selectionStart ?? 0, input.selectionEnd ?? 0, 'end');
          input.value = sanitizePhone(input.value);
          onChange?.({ ...e, type: 'change', target: input, currentTarget: input });
        }
        onPaste?.(e);
      }
    : onPaste;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700">
          {label}
          {required && <span className="ms-0.5 text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={inputType}
          required={required}
          inputMode={inputMode ?? (isTel ? 'tel' : undefined)}
          autoComplete={autoComplete ?? (isTel ? 'tel' : undefined)}
          className={`block h-11 w-full rounded-lg border bg-white px-3 text-base text-slate-900 placeholder-slate-400 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 md:h-9 md:text-sm ${
            isPassword ? 'pe-10' : ''
          } ${
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
              : 'border-slate-200 hover:border-slate-300 focus:border-primary-400 focus:ring-primary-100'
          }`}
          onChange={handleChange}
          onPaste={handlePaste}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 end-0 flex items-center ps-3 pe-2.5 text-slate-400 transition-colors hover:text-slate-600 md:ps-0"
            tabIndex={-1}
            aria-label={showPassword ? t('ui.hidePassword') : t('ui.showPassword')}
          >
            {showPassword ? (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12c1.292 4.338 5.31 7.5 10.066 7.5.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
              </svg>
            )}
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
