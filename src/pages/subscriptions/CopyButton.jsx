import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Small copy-to-clipboard icon button with a transient "copied" check.
 * Used for non-secret values (username, link). For secrets use PasswordCell.
 */
export default function CopyButton({ value, title, label }) {
  const { t } = useTranslation('billing');
  const [copied, setCopied] = useState(false);

  const copy = async (e) => {
    e?.stopPropagation?.();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={title ?? t('vaultCells.copy')}
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors ${
        copied ? 'text-emerald-600' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
      }`}
    >
      {copied ? (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      ) : (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75M8.25 6.75h7.5a1.125 1.125 0 0 1 1.125 1.125v0M8.25 6.75A2.25 2.25 0 0 1 10.5 4.5h3a2.25 2.25 0 0 1 2.25 2.25m-7.5 0h7.5M18 9.75v9a2.25 2.25 0 0 1-2.25 2.25" />
        </svg>
      )}
      {label && <span>{copied ? t('vaultCells.copied') : label}</span>}
    </button>
  );
}
