import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';
import { ROLES } from '../../constants/roles';
import StarRating from '../ui/StarRating';
import Textarea from '../ui/Textarea';
import feedbackService from '../../services/feedbackService';

// Proactive "rate your experience" card for signed-in users, mounted once at
// the app root. It complements the on-demand FeedbackModal (account menu):
// submissions go to the same POST /feedback endpoint and land in the same
// super-admin Feedback list. Ratings are private — never shown publicly.
//
// Trigger (v1): sustained active use. A visibility-aware ticker accumulates
// engaged seconds in sessionStorage; once a signed-in user passes
// ENGAGE_SECONDS of active time in this browser session, the card appears
// once. (No cheap global "task completed" hook exists in the codebase, so
// engagement timing is the only trigger for now.)
//
// Caps (localStorage): submitting silences the card for good on this browser;
// showing it starts a 30-day snooze, so dismissing, pressing Esc or simply
// navigating away all respect the same window.
//
// Exclusions: signed-out visitors, super-admins and client-portal users never
// see it; admin, auth, onboarding and billing/checkout routes are excluded,
// and an open card closes if the user navigates somewhere excluded.

const ENGAGE_SECONDS = 600; // ~10 minutes of active use
const SUBMITTED_KEY = 'nexcrm_feedback_submitted';
const SNOOZE_KEY = 'nexcrm_feedback_snooze_until';
const ENGAGED_KEY = 'nexcrm_feedback_engaged_seconds';
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

const EXCLUDED_PREFIXES = [
  '/super-admin',
  '/admin',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/accept-invitation',
  '/client-login',
  '/client-dashboard',
  '/two-factor',
  '/setup-2fa',
  '/change-password',
  '/onboarding',
  '/create-organization',
  '/account/billing',
  '/billing',
];

function isExcludedPath(pathname) {
  if (EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  return pathname.includes('checkout');
}

function storageGet(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode etc. */ }
}
function sessionGet(key) {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
}
function sessionSet(key, value) {
  try { window.sessionStorage.setItem(key, value); } catch { /* ignore */ }
}

export default function FeedbackPrompt() {
  const { t, i18n } = useTranslation('feedback');
  const { user } = useAuth();
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const [rating, setRating] = useState(0);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const cardRef = useRef(null);
  const wasVisible = useRef(false);

  const role = user?.role?.slug || user?.role || '';
  const audienceOk = !!user && role !== ROLES.SUPER_ADMIN && role !== ROLES.CLIENT;

  const capped = useCallback(() => {
    if (storageGet(SUBMITTED_KEY)) return true;
    const snoozeUntil = Number(storageGet(SNOOZE_KEY) || 0);
    return snoozeUntil && Date.now() < snoozeUntil;
  }, []);

  const dismiss = useCallback(() => {
    storageSet(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    setVisible(false);
  }, []);

  // Engagement ticker: count only visible seconds, persisted per session.
  useEffect(() => {
    if (!audienceOk || visible || capped()) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const next = (Number(sessionGet(ENGAGED_KEY)) || 0) + 1;
      sessionSet(ENGAGED_KEY, String(next));
      if (next >= ENGAGE_SECONDS && !capped() && !isExcludedPath(window.location.pathname)) {
        // Showing the card starts the 30-day snooze (dismiss, Esc and
        // refresh all respect it), matching the Smorybank prompt's caps.
        storageSet(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
        setVisible(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [audienceOk, visible, capped]);

  // Close quietly when navigating somewhere excluded.
  useEffect(() => {
    if (visible && isExcludedPath(location.pathname)) setVisible(false);
  }, [location.pathname, visible]);

  // Esc closes; focus moves into the card on open and back on close.
  useEffect(() => {
    if (!visible) {
      if (wasVisible.current) {
        wasVisible.current = false;
      }
      return undefined;
    }
    wasVisible.current = true;
    const previouslyFocused = document.activeElement;
    cardRef.current?.querySelector('button')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') dismiss(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previouslyFocused && previouslyFocused !== document.body) previouslyFocused.focus?.();
    };
  }, [visible, dismiss]);

  // Thank-you state auto-closes.
  useEffect(() => {
    if (!done) return undefined;
    const id = setTimeout(() => setVisible(false), 4000);
    return () => clearTimeout(id);
  }, [done]);

  const submit = async () => {
    if (!rating || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await feedbackService.submit({
        rating,
        details: details.trim() || null,
        context: location.pathname,
        locale: i18n.language,
      });
      storageSet(SUBMITTED_KEY, '1');
      setDone(true);
    } catch {
      setError(t('error'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!visible || !audienceOk) return null;

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label={t('question')}
      className="fixed bottom-4 end-4 z-[90] w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="p-4">
        {done ? (
          <div role="status">
            <p className="text-sm font-semibold text-primary-600">{t('thanksTitle')}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{t('thanksBody')}</p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-primary-600">{t('question')}</p>
              <button
                type="button"
                onClick={dismiss}
                aria-label={t('close')}
                className="shrink-0 rounded-md p-1 text-slate-400 hover:text-slate-600"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="mt-2">
              <StarRating value={rating} size={28} onChange={setRating} />
            </div>
            <div className="mt-3">
              <Textarea
                id="feedback-prompt-details"
                label={t('commentLabel')}
                rows={3}
                placeholder={t('commentPlaceholder')}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
            {error && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </div>
            )}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={submit}
                disabled={submitting || !rating}
                className="rounded-lg bg-primary-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-primary-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? t('sending') : t('submit')}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
              >
                {t('dismiss')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
