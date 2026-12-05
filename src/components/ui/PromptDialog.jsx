import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from './OverlayPortal';

function EditIcon() {
  return (
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50">
      <svg className="h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
      </svg>
    </div>
  );
}

/**
 * PromptDialog — A styled text-input dialog that replaces window.prompt.
 *
 * Props:
 * - isOpen: boolean
 * - onSubmit: (value: string) => void
 * - onCancel: () => void
 * - title: string (e.g. "Rename view")
 * - message: string (optional helper text)
 * - label: string (input label, e.g. "Name")
 * - placeholder: string
 * - defaultValue: string
 * - confirmLabel: string (default "Save")
 * - cancelLabel: string (default "Cancel")
 * - validate: (value: string) => string | null (return error message or null)
 */
export default function PromptDialog({
  isOpen,
  onSubmit,
  onCancel,
  title,
  message = '',
  label = '',
  placeholder = '',
  defaultValue = '',
  confirmLabel,
  cancelLabel,
  validate,
}) {
  const { t } = useTranslation('common');
  title = title ?? t('confirm.promptTitle');
  confirmLabel = confirmLabel ?? t('actions.save');
  cancelLabel = cancelLabel ?? t('actions.cancel');
  const inputRef = useRef(null);
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    setValue(defaultValue);
    setError(null);

    const handleEscape = (event) => {
      if (event.key === 'Escape') onCancel?.();
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
      cancelAnimationFrame(frame);
    };
  }, [isOpen, onCancel, defaultValue]);

  if (!isOpen) return null;

  const handleSubmit = (event) => {
    event?.preventDefault?.();
    const trimmed = value.trim();
    if (validate) {
      const err = validate(trimmed);
      if (err) {
        setError(err);
        return;
      }
    }
    onSubmit?.(trimmed);
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
          aria-hidden="true"
          onClick={onCancel}
        />
        <form
          onSubmit={handleSubmit}
          role="dialog"
          aria-modal="true"
          aria-labelledby="prompt-title"
          className="relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="px-6 pb-2 pt-6 text-center">
            <EditIcon />
            <h3
              id="prompt-title"
              className="mt-4 text-base font-semibold text-slate-900"
            >
              {title}
            </h3>
            {message ? (
              <p className="mt-2 text-sm text-slate-500">{message}</p>
            ) : null}
          </div>
          <div className="px-6 pt-4">
            {label ? (
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {label}
              </label>
            ) : null}
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              placeholder={placeholder}
              className={`block h-11 w-full rounded-lg border px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 md:h-9 md:text-sm ${
                error
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-slate-200 focus:border-primary-500 focus:ring-primary-500'
              }`}
            />
            {error ? (
              <p className="mt-1 text-sm text-red-600">{error}</p>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-200 sm:w-auto sm:py-2"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              className="w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 sm:w-auto sm:py-2"
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </OverlayPortal>
  );
}

/**
 * usePrompt — hook that returns a `prompt(options)` function which opens a
 * styled PromptDialog and returns a Promise<string | null>.
 *
 * Usage:
 *   const [prompt, PromptDialogEl] = usePrompt();
 *
 *   const next = await prompt({
 *     title: 'Rename view',
 *     label: 'View name',
 *     defaultValue: view.name,
 *     confirmLabel: 'Rename',
 *   });
 *   if (next === null) return;
 *   // ... proceed with next
 *
 * Render <PromptDialogEl /> somewhere in your JSX (it renders nothing when closed).
 * Resolves with the trimmed string on submit, or `null` on cancel / escape / empty.
 */
export function usePrompt() {
  const [state, setState] = useState({ isOpen: false, options: {} });
  const resolveRef = useRef(null);

  const prompt = useCallback((options = {}) => {
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setState({ isOpen: true, options });
    });
  }, []);

  const handleSubmit = useCallback((value) => {
    resolveRef.current?.(value || null);
    setState({ isOpen: false, options: {} });
  }, []);

  const handleCancel = useCallback(() => {
    resolveRef.current?.(null);
    setState({ isOpen: false, options: {} });
  }, []);

  const DialogElement = useCallback(
    () => (
      <PromptDialog
        isOpen={state.isOpen}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
        {...state.options}
      />
    ),
    [state, handleSubmit, handleCancel]
  );

  return [prompt, DialogElement];
}
