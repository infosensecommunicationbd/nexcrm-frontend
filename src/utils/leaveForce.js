// "Save Anyway" / "Approve Anyway" for leave requests.
//
// The API refuses a leave save or approval with a 422 when it breaks an
// overridable rule — not enough balance (`errors.leave_balance`) or an overlap
// with another leave (`errors.leave_overlap`). HR may override either by
// resending with `force: true`. Every other 422 (weekend-only dates, a bad
// status, …) is final and is never offered as forceable.
import { getFieldErrors } from './apiError';

// i18n phase 2 note: this module composes NO user-facing copy of its own.
// The confirm dialog's title/confirmLabel are supplied by callers, and the
// message shown is the server's own refusal text (API data — passes through
// untranslated, per the phase-2 rule for server messages). Nothing to move
// into a namespace here.

const FORCEABLE_KEYS = ['leave_balance', 'leave_overlap'];

/**
 * The server's human message when `err` was refused only on an overridable
 * leave rule, else `null`.
 */
export function isForceable(err) {
  if (err?.status !== 422) return null;
  const fields = getFieldErrors(err);
  const keys = Object.keys(fields);
  const forceable = keys.filter((key) => FORCEABLE_KEYS.includes(key));
  if (!forceable.length || forceable.length !== keys.length) return null;
  return fields[forceable[0]] || err?.message || null;
}

/**
 * Run a leave save/approve. `run(force)` performs the request (force=false
 * first). When the server refuses it on an overridable rule, the caller's
 * `confirm` (from useConfirm) asks "… Anyway?" with the server message and, if
 * confirmed, `run(true)` resends with force.
 *
 * Resolves to the API response, or `null` when the user declined the override
 * (pass `rethrowOnDecline: true` to get the original error instead — handy for
 * forms that show it inline). Any other error is re-thrown.
 */
export async function runWithLeaveForce(run, { confirm, title, confirmLabel, rethrowOnDecline = false } = {}) {
  try {
    return await run(false);
  } catch (err) {
    const message = isForceable(err);
    if (!message || typeof confirm !== 'function') throw err;
    const ok = await confirm({ title, message, confirmLabel, variant: 'info' });
    if (!ok) {
      if (rethrowOnDecline) throw err;
      return null;
    }
    return run(true);
  }
}
