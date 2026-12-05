// Sending email in NexCRM always goes through the user's own Gmail account. When
// someone opens a Send dialog (quote, invoice, record email…) before connecting
// Gmail, the compose modal sends them to Settings → Integrations to connect. We
// remember where they were so the Integrations page can offer a one-click
// "Continue sending" back to that quote / invoice once Google is connected —
// sessionStorage survives the round trip through Google's consent screen in the
// same tab, and dies with it, so a stale return never follows the user around.

const KEY = 'nexcrm_gmail_return';
const MAX_AGE_MS = 30 * 60 * 1000; // a connect round-trip takes a minute, not a day

/** The Settings deep link that lands on (and scrolls to) the Google connect card. */
export const GMAIL_CONNECT_PATH = '/settings?tab=integrations&section=google';

export function rememberGmailReturn({ url, label }) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ url, label: label || '', at: Date.now() }));
  } catch { /* private mode / storage blocked — the user simply navigates back by hand */ }
}

/** Read the remembered return (or null when none / expired). Does not clear it. */
export function peekGmailReturn() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.url || typeof data.url !== 'string' || !data.url.startsWith('/')) return null;
    if (!data.at || Date.now() - data.at > MAX_AGE_MS) { clearGmailReturn(); return null; }
    return data;
  } catch {
    return null;
  }
}

export function clearGmailReturn() {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
