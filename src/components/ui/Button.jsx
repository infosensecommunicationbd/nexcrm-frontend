import { useEffect, useRef, useState } from 'react';

const variants = {
  primary:
    'bg-primary-600 text-white shadow-sm hover:bg-primary-700 focus:ring-primary-500 active:bg-primary-800',
  secondary:
    'bg-white text-primary-600 border border-primary-600 shadow-sm hover:bg-primary-200 focus:ring-primary-500 active:bg-primary-100',
  danger:
    'bg-red-600 text-white shadow-sm hover:bg-red-700 focus:ring-red-500 active:bg-red-800',
  success:
    'bg-emerald-500 text-white shadow-sm hover:bg-emerald-600 focus:ring-emerald-500 active:bg-emerald-700',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:ring-primary-500',
};

// Heights step up below `md` so every button clears the ~44px touch minimum on
// phones, then collapse back to the compact desktop density at `md` and above.
const sizes = {
  sm: 'h-9 md:h-8 gap-1.5 px-2.5 text-xs font-medium',
  md: 'h-11 md:h-9 gap-1.5 px-3.5 text-sm font-medium',
  lg: 'h-12 md:h-10 gap-2 px-5 text-sm font-semibold',
};

function Spinner() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" />
    </svg>
  );
}

/**
 * One tap, one action. When `onClick` returns a promise (any `async` handler),
 * the button disables itself and shows a spinner until that promise settles,
 * so a slow save can't be fired four times by four taps. Pass `loading` to
 * force the same state from the outside (e.g. a form's `saving` flag).
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  loading = false,
  className = '',
  onClick,
  ...props
}) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false); // blocks repeats inside the same tick, before React re-renders
  const mounted = useRef(true);
  // Set true on setup, not just in useRef: StrictMode (dev) runs setup → cleanup
  // → setup, and without re-arming the flag the spinner never cleared for a
  // button that stays on screen after its handler settles.
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleClick = (event) => {
    if (pending || loading || inFlight.current) {
      event.preventDefault();
      return;
    }
    const result = onClick?.(event);
    if (result && typeof result.then === 'function') {
      inFlight.current = true;
      setPending(true);
      // The caller owns the rejection (its own try/catch); we only track settling.
      result.then(() => {}, () => {}).then(() => {
        inFlight.current = false;
        if (mounted.current) setPending(false);
      });
    }
  };

  const busy = pending || loading;
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={handleClick}
      className={`inline-flex items-center justify-center rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}
