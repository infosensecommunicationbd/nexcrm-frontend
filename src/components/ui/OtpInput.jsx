import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Segmented one-time-code input — a row of single-digit boxes (grouped 3 + 3 by
 * default) like the verification screens of Google/Auth0/etc. Controlled: holds
 * the code as a left-packed numeric string and calls onChange(string). Supports
 * type-to-advance, backspace, paste (fills all), and arrow-key navigation.
 */
export default function OtpInput({
  value = '',
  onChange,
  length = 6,
  groupSize = 3,
  autoFocus = false,
  disabled = false,
  ariaLabel,
}) {
  const { t } = useTranslation('common');
  const resolvedAriaLabel = ariaLabel ?? t('otp.label');
  const refs = useRef([]);

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const emit = (next) => onChange((next || '').replace(/\D/g, '').slice(0, length));

  const setAt = (i, digit) => {
    const arr = [];
    for (let k = 0; k < length; k++) arr.push(value[k] || '');
    arr[i] = digit;
    emit(arr.join('')); // empties collapse → stays left-packed (no gaps)
  };

  const handleChange = (i, e) => {
    const digit = (e.target.value.replace(/\D/g, '').slice(-1)) || '';
    if (!digit) return; // deletions are handled on keydown
    setAt(i, digit);
    if (i < length - 1) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[i]) {
        setAt(i, '');
      } else if (i > 0) {
        setAt(i - 1, '');
        refs.current[i - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && i > 0) {
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowRight' && i < length - 1) {
      refs.current[i + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    emit(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2" onPaste={handlePaste}>
      {Array.from({ length }).map((_, i) => (
        <Fragment key={i}>
          {i > 0 && groupSize && i % groupSize === 0 && (
            <span className="shrink-0 select-none px-0.5 text-xl font-medium text-slate-300" aria-hidden="true">–</span>
          )}
          <input
            ref={(el) => { refs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            value={value[i] || ''}
            disabled={disabled}
            onChange={(e) => handleChange(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onFocus={(e) => e.target.select()}
            aria-label={t('otp.digit', { label: resolvedAriaLabel, number: i + 1 })}
            className={`h-12 min-w-0 max-w-[2.75rem] flex-1 rounded-lg border text-center text-lg font-semibold text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-slate-50 sm:w-11 sm:flex-none ${
              value[i] ? 'border-primary-400' : 'border-slate-300'
            } focus:border-primary-500`}
          />
        </Fragment>
      ))}
    </div>
  );
}
