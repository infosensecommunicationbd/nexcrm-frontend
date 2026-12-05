import { useEffect } from 'react';

/**
 * Auto-dismiss a transient message after a delay so banners/notices clear on
 * their own — matching the global toast and the per-page flash pattern. Pairs
 * with a `useState` message: when `value` is truthy a timer clears it via
 * `setter(null)`; the timer is reset/cleaned up if the value changes or the
 * component unmounts.
 *
 * @param {*} value   The current message (string or `{ type|tone, message|text }`), or falsy when hidden.
 * @param {Function} setter  The state setter — pass the bare `useState` setter so its identity is stable.
 * @param {number} [ms]  Override the delay. When omitted, errors get 6s and everything else 4s
 *                       (tone is read from `value.type` / `value.tone` for object messages).
 */
export default function useAutoDismiss(value, setter, ms) {
  useEffect(() => {
    if (!value) return undefined;
    let delay = ms;
    if (delay == null) {
      const tone = value && typeof value === 'object' ? value.type || value.tone : null;
      delay = tone === 'error' ? 6000 : 4000;
    }
    const id = setTimeout(() => setter(null), delay);
    return () => clearTimeout(id);
  }, [value, setter, ms]);
}
