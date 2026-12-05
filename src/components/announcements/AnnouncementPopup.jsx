import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';
import AnnouncementView from './AnnouncementView';
import useAuth from '../../hooks/useAuth';
import { useTranslation } from 'react-i18next';
import announcementService from '../../services/announcementService';

// Session flag for the explicit "Remind me next login" choice: it stops the
// pop-up re-opening for the rest of THIS browser session, and clears on a fresh
// login (see useAuth.establishSession) so the next sign-in shows it again.
export const ANNOUNCE_SKIP_KEY = 'nexcrm_announce_skipped';

// Once the pop-up has been shown this browser session, don't surface it again on
// any AppLayout remount / navigation — at most once per session. Cleared on a
// fresh login (see useAuth.establishSession) so the next sign-in shows it again.
const ANNOUNCE_SHOWN_KEY = 'nexcrm_announce_shown_session';

// Belt-and-suspenders local dismissal cache. The server dismiss calls are
// fire-and-forget, so a failed POST or a wiped session could re-show an
// announcement the user already closed. This localStorage record makes the
// "Don't show again" / "Skip for today" choices stick on the client too.
//   { forever: number[], day: { [id]: 'YYYY-MM-DD' } }
const ANNOUNCE_DISMISS_KEY = 'nexcrm_announce_dismissed';

const today = () => new Date().toISOString().slice(0, 10);

// Safe read — never throws; always returns a well-shaped object.
function readDismissed() {
  try {
    const raw = localStorage.getItem(ANNOUNCE_DISMISS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      forever: Array.isArray(parsed?.forever) ? parsed.forever : [],
      day: parsed?.day && typeof parsed.day === 'object' ? parsed.day : {},
    };
  } catch {
    return { forever: [], day: {} };
  }
}

// Safe write — never throws.
function writeDismissed(next) {
  try { localStorage.setItem(ANNOUNCE_DISMISS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

// Record an id as permanently dismissed.
function recordForever(id) {
  if (id == null) return;
  const cache = readDismissed();
  if (!cache.forever.includes(id)) cache.forever.push(id);
  writeDismissed(cache);
}

// Record one or more ids as dismissed for today only.
function recordDay(ids) {
  const list = (Array.isArray(ids) ? ids : [ids]).filter((id) => id != null);
  if (!list.length) return;
  const cache = readDismissed();
  const d = today();
  list.forEach((id) => { cache.day[id] = d; });
  writeDismissed(cache);
}

// Drop announcements the client has already dismissed (permanently, or for today).
function filterDismissed(list) {
  const cache = readDismissed();
  const d = today();
  return list.filter((a) => {
    if (a?.id == null) return true;
    if (cache.forever.includes(a.id)) return false;
    if (cache.day[a.id] === d) return false;
    return true;
  });
}

/**
 * Global "on login" announcement pop-up. Fetches the announcements that are
 * active today for the signed-in user's organization and shows them one at a
 * time. Mounted once in AppLayout. Skips client + super-admin roles.
 *
 * Closing behaviour:
 *   ✕ / backdrop / "Done"  → hides today's announcements for the rest of today
 *                            (server, per-day) so they DON'T nag again on the
 *                            next login. This is the default close.
 * The 3-dot menu offers finer control:
 *   Remind me next login   → reappears on the next sign-in (this session only)
 *   Skip this for today    → hides just the current one for today, shows the next
 *   Don't show this again  → hidden permanently (server)
 */
export default function AnnouncementPopup() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const { user, isLoading } = useAuth();
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fetchedRef = useRef(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (isLoading || !user) return;
    const roleSlug = user.role?.slug;
    if (roleSlug === 'client' || roleSlug === 'super-admin') return;
    if (fetchedRef.current) return;

    let skipped = false;
    try { skipped = sessionStorage.getItem(ANNOUNCE_SKIP_KEY) === '1'; } catch { /* ignore */ }
    if (skipped) return;

    let shownThisSession = false;
    try { shownThisSession = sessionStorage.getItem(ANNOUNCE_SHOWN_KEY) === '1'; } catch { /* ignore */ }
    if (shownThisSession) return;

    fetchedRef.current = true;
    (async () => {
      try {
        const res = await announcementService.active();
        // Drop anything the client already dismissed (server call may have
        // failed, or this is a fresh session) before showing the queue.
        const list = filterDismissed(res.data || []);
        if (list.length) {
          setQueue(list);
          setIndex(0);
          setOpen(true);
          try { sessionStorage.setItem(ANNOUNCE_SHOWN_KEY, '1'); } catch { /* ignore */ }
        }
      } catch { /* a failed fetch should never block the app */ }
    })();
  }, [user, isLoading]);

  // Close the menu on outside-click / Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => { if (!menuRef.current?.contains(e.target)) setMenuOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const current = queue[index];

  // Advance to the next queued announcement, or close when the queue is empty.
  const advance = () => {
    setMenuOpen(false);
    if (index + 1 < queue.length) {
      setIndex((i) => i + 1);
    } else {
      setOpen(false);
    }
  };

  // Default close (✕ / backdrop): hide every announcement currently in the queue
  // for the rest of today, server-side, so they don't reappear on the next login.
  // Close immediately (optimistic) — the dismiss calls run in the background and a
  // failed one must never block closing.
  const closeForToday = () => {
    setMenuOpen(false);
    setOpen(false);
    // Record locally first (survives a failed/lost server call), then dismiss server-side.
    recordDay(queue.map((a) => a?.id));
    queue
      .filter((a) => a && a.id != null)
      .forEach((a) => { announcementService.dismiss(a.id, 'day').catch(() => {}); });
  };

  // Explicit "Remind me next login": close for this session only (no server
  // dismissal), so the announcement returns on the next sign-in.
  const remindNextLogin = () => {
    setMenuOpen(false);
    try { sessionStorage.setItem(ANNOUNCE_SKIP_KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  };

  const dismissCurrent = async (scope) => {
    if (!current) return advance();
    // Record the choice locally first so it sticks even if the server call fails.
    if (scope === 'forever') recordForever(current.id);
    else if (scope === 'day') recordDay(current.id);
    try { await announcementService.dismiss(current.id, scope); } catch { /* ignore */ }
    advance();
  };

  if (!open || !current) return null;

  const menuItem = 'block w-full px-4 py-2.5 text-start text-sm transition-colors';

  const headerActions = (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        aria-label={t('announcementPopup.options')}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/50 text-white backdrop-blur-sm transition-colors hover:bg-slate-900/70"
      >
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>
      {menuOpen ? (
        <div role="menu" className="absolute end-0 top-10 w-52 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
          <button type="button" role="menuitem" onClick={remindNextLogin} className={`${menuItem} text-slate-700 hover:bg-slate-50`}>{t('announcementPopup.remindNextLogin')}</button>
          <button type="button" role="menuitem" onClick={() => dismissCurrent('day')} className={`${menuItem} text-slate-700 hover:bg-slate-50`}>{t('announcementPopup.skipToday')}</button>
          <button type="button" role="menuitem" onClick={() => dismissCurrent('forever')} className={`${menuItem} text-rose-600 hover:bg-rose-50`}>{t('announcementPopup.dontShowAgain')}</button>
        </div>
      ) : null}
    </div>
  );

  // Close + nav arrows are hidden by default and fade in when hovering the pop-up.
  const hoverBtn = 'inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/60 text-white shadow-lg backdrop-blur-sm opacity-0 transition duration-200 hover:bg-slate-900/80 group-hover:opacity-100 hover:opacity-100';

  // Lightbox-style controls that sit OUTSIDE the card (on the backdrop): the
  // close button (corner), prev/next arrows (sides) and a dots indicator (bottom).
  const outerControls = (
    <>
      <button type="button" aria-label={tc('actions.close')} onClick={closeForToday} className={`absolute -end-8 -top-8 z-30 ${hoverBtn}`}>
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>

      {index > 0 ? (
        <button type="button" aria-label={t('announcementPopup.previous')} onClick={() => setIndex((i) => i - 1)} className={`absolute -start-12 top-1/2 z-30 -translate-y-1/2 ${hoverBtn}`}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
      ) : null}

      {index < queue.length - 1 ? (
        <button type="button" aria-label={t('announcementPopup.next')} onClick={() => setIndex((i) => i + 1)} className={`absolute -end-12 top-1/2 z-30 -translate-y-1/2 ${hoverBtn}`}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      ) : null}

      {queue.length > 1 ? (
        <div className="absolute -bottom-8 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5">
          {queue.map((item, i) => (
            <button
              key={item.id ?? i}
              type="button"
              aria-label={t('announcementPopup.goTo', { number: i + 1 })}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className={`rounded-full transition-all ${i === index ? 'h-2 w-5 bg-white' : 'h-2 w-2 bg-white/40 hover:bg-white/70'}`}
            />
          ))}
        </div>
      ) : null}
    </>
  );

  return (
    <Modal
      isOpen={open}
      onClose={closeForToday}
      title={current.title || t('announcementPopup.fallbackTitle')}
      placement="center"
      hideHeader
      hideClose
      fitContent
      headerActions={headerActions}
      outerControls={outerControls}
    >
      <AnnouncementView announcement={current} />
    </Modal>
  );
}
