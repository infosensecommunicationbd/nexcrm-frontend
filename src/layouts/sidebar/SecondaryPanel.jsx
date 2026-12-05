/**
 * SecondaryPanel — HubSpot-style submenu dropdown.
 *
 * - No header, no close button — just the item list
 * - Positioned at the Y coordinate of the clicked module button
 * - Content-height (wraps items tightly)
 * - Clamped so it never overflows the viewport bottom
 * - Closes on click-outside, Escape, or route change
 */
import { useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Tooltip from '../../components/ui/Tooltip';
import useIsMobile from '../../hooks/useIsMobile';
import { NavIcon, BookmarkIcon, PlanLockIcon } from './icons';
import { useTranslation } from 'react-i18next';

const PANEL_WIDTH = 260;
const VIEWPORT_PADDING = 8; // px from viewport edges

/**
 * Pick the single best-matching item for the current pathname.
 *
 * An item "matches" if its path is the pathname exactly, or if the pathname
 * starts with `item.path + '/'` (detail pages under a list). When multiple
 * items match — e.g. `/dashboard` and `/dashboard/advanced` both match when
 * you're on `/dashboard/advanced` — the one with the longest matching path
 * wins, so only one row is highlighted.
 */
function pickActivePath(items, pathname) {
  let bestPath = null;
  let bestLength = -1;
  for (const item of items) {
    if (!item?.path) continue;
    const matches = pathname === item.path || pathname.startsWith(item.path + '/');
    if (matches && item.path.length > bestLength) {
      bestPath = item.path;
      bestLength = item.path.length;
    }
  }
  return bestPath;
}

export default function SecondaryPanel({
  items,
  sidebarWidth,
  topOffset,
  onClose,
  bookmarks,
  onToggleBookmark,
  sidebarRef,
}) {
  const panelRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  // Below `md` the flyout becomes a full-width sheet — a fixed 260px panel
  // offset by the 15rem drawer width would sit mostly off a 390px screen.
  const isMobile = useIsMobile();
  const activePath = useMemo(
    () => pickActivePath(items, location.pathname),
    [items, location.pathname]
  );

  /* Clamp top so the panel never overflows viewport bottom */
  const clampedTop = useClampedTop(panelRef, topOffset);

  /* Close on click-outside or Escape */
  useEffect(() => {
    function handleMouseDown(e) {
      if (
        panelRef.current && !panelRef.current.contains(e.target) &&
        sidebarRef.current && !sidebarRef.current.contains(e.target)
      ) {
        onClose();
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, sidebarRef]);

  return createPortal(
    <div
      ref={panelRef}
      className={`fixed bg-[#1C2E4D] rounded-xl shadow-lg shadow-black/20 animate-slide-in-left ${
        isMobile ? 'z-50' : 'z-40'
      }`}
      style={{
        insetInlineStart: isMobile ? VIEWPORT_PADDING : `calc(${sidebarWidth} + 6px)`,
        insetInlineEnd: isMobile ? VIEWPORT_PADDING : undefined,
        top: clampedTop,
        width: isMobile ? 'auto' : PANEL_WIDTH,
        maxHeight: `calc(100dvh - ${VIEWPORT_PADDING * 2}px)`,
      }}
    >
      <nav className="overflow-y-auto overflow-x-hidden p-1.5 space-y-0.5">
        {items.map((item) => (
          <SecondaryItem
            key={item.id}
            item={item}
            isActive={item.path != null && item.path === activePath}
            isBookmarked={bookmarks.includes(item.path)}
            onToggleBookmark={onToggleBookmark}
            onNavigate={(path) => { navigate(path); onClose(); }}
          />
        ))}
      </nav>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/*  Clamp the panel top so it stays within the viewport                */
/* ------------------------------------------------------------------ */

function useClampedTop(panelRef, rawTop) {
  // On first render we don't know the panel height yet, so use rawTop.
  // After paint we can measure and adjust if it overflows.
  const clamped = Math.max(VIEWPORT_PADDING, rawTop);

  useEffect(() => {
    if (!panelRef.current) return;
    const el = panelRef.current;
    const rect = el.getBoundingClientRect();
    const overflow = rect.bottom - (window.innerHeight - VIEWPORT_PADDING);
    if (overflow > 0) {
      const newTop = Math.max(VIEWPORT_PADDING, clamped - overflow);
      el.style.top = `${newTop}px`;
    }
  });

  return clamped;
}

/* ------------------------------------------------------------------ */
/*  Individual submenu item                                            */
/* ------------------------------------------------------------------ */

function SecondaryItem({ item, isActive, isBookmarked, onToggleBookmark, onNavigate }) {
  const { t } = useTranslation('nav');
  const displayLabel = item.labelKey ? t(item.labelKey, { defaultValue: item.label }) : item.label;
  if (item.comingSoon) {
    return (
      <Tooltip title={`${displayLabel} — ${t('sidebar.comingSoon')}`}>
        <button
          onClick={() => onNavigate(item.path)}
          className="group/item w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-400 hover:bg-[#B8CCE8] hover:text-[#1C2E4D] transition-colors"
        >
          <NavIcon name={item.icon} className="w-4 h-4 flex-shrink-0 opacity-40 [&_*]:stroke-[2]" />
          <span className="truncate">{displayLabel}</span>
          <span className="ms-auto text-[10px] font-medium text-slate-300 bg-white/10 rounded px-1.5 py-0.5 flex-shrink-0">
            {t('sidebar.soon')}
          </span>
        </button>
      </Tooltip>
    );
  }

  return (
    <div
      className={`group/item flex items-center rounded-lg transition-colors ${
        isActive
          ? 'bg-[#2B3E62] text-white font-semibold'
          : 'text-slate-200 hover:bg-[#B8CCE8] hover:text-[#1C2E4D]'
      }`}
    >
      <button
        onClick={() => onNavigate(item.path)}
        className="flex-1 flex items-center gap-3 ps-3 pe-2 py-2.5 text-sm"
      >
        <NavIcon name={item.icon} className="w-4 h-4 flex-shrink-0 opacity-90 [&_*]:stroke-[2]" />
        <span className="truncate">{displayLabel}</span>
        {item.planLocked && <PlanLockIcon className="ms-auto w-3.5 h-3.5 flex-shrink-0 opacity-70" />}
      </button>
      <Tooltip title={isBookmarked ? t('sidebar.removeBookmark') : t('sidebar.bookmarkThis')}>
        <button
          onClick={(e) => { e.stopPropagation(); onToggleBookmark(item.path); }}
          className={`pe-3 ps-1 py-2.5 transition-opacity flex-shrink-0 ${
            isBookmarked
              ? 'text-primary-200 hover:text-primary-300'
              : 'opacity-0 group-hover/item:opacity-70 hover:!opacity-100'
          }`}
        >
          <BookmarkIcon filled={isBookmarked} />
        </button>
      </Tooltip>
    </div>
  );
}
