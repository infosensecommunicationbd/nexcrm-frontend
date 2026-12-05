import { useCallback, useRef, useState } from 'react';

/**
 * One-at-a-time guard for async submit handlers that are NOT wired through the
 * shared <Button> (which locks itself): Enter-key adders, raw <button>s, public
 * pages.
 *
 *   const { busy, guard } = useSubmitLock();
 *   const addItem = guard(async () => { ... });
 *   <input disabled={busy} onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }} />
 *   <Button onClick={addItem} loading={busy}>Add</Button>
 *
 * A call made while the previous one is still running is ignored, not queued —
 * that is exactly the double-tap / Enter-spam case that used to create the same
 * record several times. `busy` re-renders (spinner / disabled); the ref blocks
 * repeats inside the same tick, before React has re-rendered.
 */
export default function useSubmitLock() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const guard = useCallback((fn) => async (...args) => {
    if (lock.current) return undefined;
    lock.current = true;
    setBusy(true);
    try {
      return await fn(...args);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, guard };
}
