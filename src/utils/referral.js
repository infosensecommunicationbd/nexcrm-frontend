/**
 * Reseller referral capture.
 *
 * A partner's link lands on the site as /?ref=CODE (or any page with
 * ?ref=CODE). The first code we see is stored in localStorage; the sign-up
 * and create-organization flows read it back and send it as `referral_code`,
 * and the backend attributes the new organization to that partner at
 * creation. Absent or unknown codes are simply ignored downstream — this
 * helper never throws and never blocks navigation.
 */
const STORAGE_KEY = 'nexcrm-referral-code';

/** Read ?ref= from the current URL once and remember it. Safe to call on every app boot. */
export function captureReferralCode() {
  try {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && ref.trim()) {
      window.localStorage.setItem(STORAGE_KEY, ref.trim());
    }
  } catch {
    // Storage can be unavailable (private mode); referral is best-effort.
  }
}

/** The stored referral code, or null when the visitor did not arrive via a partner link. */
export function getReferralCode() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

/** Forget the stored code (called after a successful sign-up consumed it). */
export function clearReferralCode() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore — see captureReferralCode.
  }
}
