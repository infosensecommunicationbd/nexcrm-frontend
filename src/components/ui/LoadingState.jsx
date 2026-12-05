/**
 * The single, app-wide loading spinner — a thin two-ring spinner (a static slate
 * track with a primary arc rotating over it). This is the ONLY loading animation
 * used across NexCRM; do not hand-roll `animate-spin` boxes elsewhere.
 *
 * - `Spinner` is the bare animated ring for inline / in-button / small-section use.
 * - `LoadingState` (default export) wraps it in a centered column with an optional
 *   message, for full-page and full-area loaders. Pass `className` to control the
 *   wrapper height (defaults to a full-page `min-h-[60dvh]`; use e.g. `py-12` inside
 *   a tab/table) and `spinnerClassName` to size the ring (defaults to `h-10 w-10`).
 */
export function Spinner({ className = 'h-10 w-10' }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      <span className="absolute inset-0 rounded-full border-[2.5px] border-slate-200" />
      <span className="absolute inset-0 rounded-full border-[2.5px] border-primary-600 border-t-transparent animate-spin" />
    </span>
  );
}

export default function LoadingState({
  message,
  className = 'min-h-[60dvh]',
  spinnerClassName = 'h-10 w-10',
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 ${className}`}>
      <Spinner className={spinnerClassName} />
      {message && <p className="text-sm text-slate-400 animate-pulse">{message}</p>}
    </div>
  );
}
