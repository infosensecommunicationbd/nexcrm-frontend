import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';

/**
 * Three-dot overflow menu used on detail pages for secondary actions
 * (Edit, Delete, etc.). The menu panel renders via portal so it isn't
 * clipped by ancestor `overflow-hidden` containers (e.g. a table card).
 * Closes on outside-click, Escape, or scroll.
 *
 * Usage:
 *   <KebabMenu items={[
 *     { label: 'Edit', onClick: openEdit },
 *     { label: 'Delete', danger: true, onClick: openDelete },
 *   ]} />
 */
const MENU_WIDTH = 176; // matches w-44
const MENU_ROW_HEIGHT = 36; // rough px per menu item including padding
const MENU_PADDING = 8;

export default function KebabMenu({ items = [], align = 'right', label }) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const measure = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = items.length * MENU_ROW_HEIGHT + MENU_PADDING;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUp = spaceBelow < estimatedHeight + 16 && spaceAbove > spaceBelow;

    let left = align === 'left' ? rect.left : rect.right - MENU_WIDTH;
    // Keep the panel on-screen horizontally
    if (left < 8) left = 8;
    if (left + MENU_WIDTH > window.innerWidth - 8) left = window.innerWidth - MENU_WIDTH - 8;

    // Keep the panel on-screen vertically too — an unclamped top pushed the last
    // items of a long menu permanently below the fold on short (phone) viewports.
    const rawTop = openUp ? rect.top - estimatedHeight - 4 : rect.bottom + 4;

    setPos({
      left,
      top: Math.max(8, Math.min(rawTop, window.innerHeight - estimatedHeight - 8)),
    });
  };

  useLayoutEffect(() => {
    if (open) measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        panelRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    // iOS fires scroll events as momentum settles / the address bar collapses right
    // after the tap that opened the menu — ignore those so the menu doesn't vanish.
    const openedAt = Date.now();
    const onScroll = () => {
      if (Date.now() - openedAt < 250) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  if (!items.length) return null;

  const panel = open && pos ? createPortal(
    <div
      ref={panelRef}
      role="menu"
      style={{ position: 'fixed', top: pos.top, left: pos.left, width: MENU_WIDTH, maxHeight: 'calc(100dvh - 16px)' }}
      // Above Modal (z-[90]) so a menu in a modal footer isn't hidden behind the overlay; below ConfirmDialog (z-[100]) and toasts.
      className="z-[95] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
    >
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            item.onClick?.();
          }}
          disabled={item.disabled}
          className={`flex w-full items-center gap-2 px-3 py-2.5 text-start text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:py-2 ${
            item.danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          {item.icon ? <span className="shrink-0">{item.icon}</span> : null}
          <span>{item.label}</span>
        </button>
      ))}
    </div>,
    document.body
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={label
          ? 'inline-flex min-h-[2.5rem] items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-primary-600 transition-colors hover:bg-primary-50 md:min-h-0'
          : 'inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 md:h-9 md:w-9'}
        aria-label={label || t('ui.moreActions')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label ? (
          <>
            <span>{label}</span>
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
          </>
        ) : (
          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="6" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="12" cy="18" r="1.5" />
          </svg>
        )}
      </button>
      {panel}
    </>
  );
}
