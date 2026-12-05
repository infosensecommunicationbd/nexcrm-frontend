import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
/**
 * App-wide toast notifications. Mount <ToastProvider> once at the app root, then
 * anywhere call `const toast = useToast(); toast.success('Contact created')`.
 * Replaces the per-page toasts/inline banners so success feedback is consistent.
 */

const ToastContext = createContext(null);

const TONE_STYLES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  error: 'border-red-200 bg-red-50 text-red-700',
  info: 'border-primary-100 bg-white text-slate-800',
};

const TONE_ICON = {
  success: 'M5 13l4 4L19 7',
  error: 'M6 18L18 6M6 6l12 12',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};

function ToastViewport({ toasts, onDismiss }) {
  const { t } = useTranslation('common');
  if (toasts.length === 0) return null;
  return (
    // Phones: dock to the bottom (clear of the header and of any dialog's
    // action row). Desktop keeps the top-right stack.
    <div className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] top-auto z-[200] flex flex-col-reverse gap-2 md:inset-x-auto md:bottom-auto md:end-6 md:top-20 md:w-[min(92vw,22rem)] md:flex-col">
      {toasts.map((toastItem) => (
        <div
          key={toastItem.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-xl animate-fade-slide-in ${TONE_STYLES[toastItem.tone] || TONE_STYLES.info}`}
        >
          <svg className="mt-0.5 h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
            <path strokeLinecap="round" strokeLinejoin="round" d={TONE_ICON[toastItem.tone] || TONE_ICON.info} />
          </svg>
          <span className="min-w-0 flex-1 break-words">{toastItem.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toastItem.id)}
            className="-m-1.5 shrink-0 rounded p-1.5 text-current/60 transition-opacity hover:opacity-70 md:m-0 md:p-0"
            aria-label={t('ui.dismiss')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((message, tone = 'info') => {
    if (!message) return;
    idRef.current += 1;
    const id = idRef.current;
    setToasts((list) => [...list, { id, message, tone }]);
    const ttl = tone === 'error' ? 5000 : 3000;
    setTimeout(() => dismiss(id), ttl);
  }, [dismiss]);

  const api = useMemo(() => ({
    success: (message) => push(message, 'success'),
    error: (message) => push(message, 'error'),
    info: (message) => push(message, 'info'),
    show: push,
  }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

// Safe no-op fallback so a stray useToast() outside the provider never crashes.
const NOOP_TOAST = { success() {}, error() {}, info() {}, show() {} };

export function useToast() {
  return useContext(ToastContext) || NOOP_TOAST;
}

export default ToastProvider;
