import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button';

// `variant` only changes the default heading; the message line carries the
// specifics. Existing `<ErrorState message onRetry />` callers are unaffected.
export default function ErrorState({ message, onRetry, title, variant = 'error' }) {
  const { t } = useTranslation('common');
  const heading = title || (variant === 'offline' ? t('states.offlineTitle') : t('states.errorTitle'));

  // Auto-retry once the app shell reports the API is reachable again
  // (ServerStatusBanner's `nexcrm:server-online`): this component only renders
  // while an error is on screen, so the signal is the cue to try again.
  const onRetryRef = useRef(onRetry);
  onRetryRef.current = onRetry;
  useEffect(() => {
    const onServerOnline = () => { if (typeof onRetryRef.current === 'function') onRetryRef.current(); };
    window.addEventListener('nexcrm:server-online', onServerOnline);
    return () => window.removeEventListener('nexcrm:server-online', onServerOnline);
  }, []);
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <svg className="w-12 h-12 text-red-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <h3 className="text-sm font-medium text-slate-900">{heading}</h3>
      <p className="mt-1 text-sm text-slate-500">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          {t('actions.retry')}
        </Button>
      )}
    </div>
  );
}
