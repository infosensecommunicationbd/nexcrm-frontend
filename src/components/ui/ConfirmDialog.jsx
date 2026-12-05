import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from './OverlayPortal';

function WarningIcon() {
  return (
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
      <svg className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
      </svg>
    </div>
  );
}

function InfoIcon() {
  return (
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-50">
      <svg className="h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
      </svg>
    </div>
  );
}

/**
 * ConfirmDialog - A styled confirmation dialog that replaces window.confirm.
 *
 * Props:
 * - isOpen: boolean
 * - onConfirm: () => void
 * - onCancel: () => void
 * - title: string (e.g. "Delete view")
 * - message: string (e.g. 'Are you sure you want to delete "My View"?')
 * - confirmLabel: string (default "Confirm")
 * - cancelLabel: string (default "Cancel")
 * - variant: 'danger' | 'info' (default 'danger')
 * - requireText: boolean — gate the confirm button behind typing `confirmText`.
 *     Defaults to `true` for the 'danger' variant (so every destructive
 *     confirm requires typing DELETE). Pass `requireText={false}` to opt out.
 * - confirmText: string the user must type to enable confirm (default "DELETE").
 */
export default function ConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  title,
  message = '',
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  requireText,
  confirmText = 'DELETE',
}) {
  const { t } = useTranslation('common');
  title = title ?? t('confirm.title');
  confirmLabel = confirmLabel ?? t('actions.confirm');
  cancelLabel = cancelLabel ?? t('actions.cancel');
  const confirmRef = useRef(null);
  const inputRef = useRef(null);
  const [typed, setTyped] = useState('');

  const isDanger = variant === 'danger';
  // Gate destructive confirms behind a typed word by default; callers can opt out.
  const gated = requireText ?? isDanger;
  const matched = useMemo(
    () => typed.trim().toLowerCase() === String(confirmText).toLowerCase(),
    [typed, confirmText]
  );
  const canConfirm = !gated || matched;

  useEffect(() => {
    if (!isOpen) return undefined;

    setTyped(''); // reset the typed word every time the dialog opens

    const handleEscape = (event) => {
      if (event.key === 'Escape') onCancel?.();
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    requestAnimationFrame(() => {
      // Focus the typing field when gated, otherwise the confirm button.
      if (gated) inputRef.current?.focus();
      else confirmRef.current?.focus();
    });

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onCancel, gated]);

  if (!isOpen) return null;

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
          aria-hidden="true"
          onClick={onCancel}
        />
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-message"
          className="relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="px-6 pb-2 pt-6 text-center">
            {isDanger ? <WarningIcon /> : <InfoIcon />}
            <h3
              id="confirm-title"
              className="mt-4 text-base font-semibold text-slate-900"
            >
              {title}
            </h3>
            {message ? (
              <p id="confirm-message" className="mt-2 text-sm text-slate-500">
                {message}
              </p>
            ) : null}
            {gated ? (
              <div className="mt-4 text-left">
                <label htmlFor="confirm-text-input" className="mb-1 block text-xs font-medium text-slate-600">
                  {t('confirm.typeToConfirm', { text: confirmText })}
                </label>
                <input
                  ref={inputRef}
                  id="confirm-text-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canConfirm) { e.preventDefault(); onConfirm?.(); }
                  }}
                  placeholder={confirmText}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-300 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-100 md:py-2 md:text-sm"
                />
              </div>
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
              ref={confirmRef}
              type="button"
              onClick={() => { if (canConfirm) onConfirm?.(); }}
              disabled={!canConfirm}
              aria-disabled={!canConfirm}
              className={`w-full rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:w-auto sm:py-2 ${
                !canConfirm
                  ? 'cursor-not-allowed bg-slate-300'
                  : isDanger
                    ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-300'
                    : 'bg-primary-600 hover:bg-primary-700 focus-visible:ring-primary-300'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}

/**
 * useConfirm — hook that returns a `confirm(options)` function which opens a
 * styled ConfirmDialog and returns a Promise<boolean>.
 *
 * Usage:
 *   const [confirm, ConfirmDialogEl] = useConfirm();
 *
 *   const ok = await confirm({
 *     title: 'Delete view',
 *     message: 'Are you sure you want to delete "My View"? This cannot be undone.',
 *     confirmLabel: 'Delete',
 *     variant: 'danger',
 *   });
 *   if (!ok) return;
 *   // ... proceed
 *
 * Render <ConfirmDialogEl /> somewhere in your JSX (it renders nothing when closed).
 */
export function useConfirm() {
  const [state, setState] = useState({ isOpen: false, options: {} });
  const resolveRef = useRef(null);

  const confirm = useCallback((options = {}) => {
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setState({ isOpen: true, options });
    });
  }, []);

  const handleConfirm = useCallback(() => {
    resolveRef.current?.(true);
    setState({ isOpen: false, options: {} });
  }, []);

  const handleCancel = useCallback(() => {
    resolveRef.current?.(false);
    setState({ isOpen: false, options: {} });
  }, []);

  const DialogElement = useCallback(
    () => (
      <ConfirmDialog
        isOpen={state.isOpen}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
        {...state.options}
      />
    ),
    [state, handleConfirm, handleCancel]
  );

  return [confirm, DialogElement];
}
