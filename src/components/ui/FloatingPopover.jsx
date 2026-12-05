import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import OverlayPortal from './OverlayPortal';

const VIEWPORT_MARGIN = 12;

// Module-level registry of currently-open popover panel DOM nodes.
// When a nested popover opens, clicks inside it shouldn't close ancestor popovers,
// so each popover's outside-click handler checks every registered panel.
const OPEN_PANELS = new Set();
const OPEN_ANCHORS = new Set();

function clamp(value, min, max) {
  if (max < min) {
    return min;
  }

  return Math.min(Math.max(value, min), max);
}

function resolvePosition(anchorRect, panelWidth, panelHeight, placement, offset) {
  const vertical = placement.startsWith('top') ? 'top' : 'bottom';
  const horizontal = placement.endsWith('end') ? 'end' : 'start';

  const canFitBelow = anchorRect.bottom + offset + panelHeight <= window.innerHeight - VIEWPORT_MARGIN;
  const canFitAbove = anchorRect.top - offset - panelHeight >= VIEWPORT_MARGIN;

  let top = vertical === 'top'
    ? anchorRect.top - panelHeight - offset
    : anchorRect.bottom + offset;

  if (vertical === 'bottom' && !canFitBelow && canFitAbove) {
    top = anchorRect.top - panelHeight - offset;
  }

  if (vertical === 'top' && !canFitAbove && canFitBelow) {
    top = anchorRect.bottom + offset;
  }

  let left = horizontal === 'end'
    ? anchorRect.right - panelWidth
    : anchorRect.left;

  left = clamp(left, VIEWPORT_MARGIN, window.innerWidth - panelWidth - VIEWPORT_MARGIN);
  top = clamp(top, VIEWPORT_MARGIN, window.innerHeight - panelHeight - VIEWPORT_MARGIN);

  return { top, left };
}

export default function FloatingPopover({
  open,
  anchorRef,
  onClose,
  children,
  className = '',
  placement = 'bottom-start',
  offset = 8,
  matchTriggerWidth = false,
  minWidth,
  maxWidth,
  zIndex = 80,
  group = 'default',
}) {
  const panelRef = useRef(null);
  const popoverId = useId();
  // Keep the latest onClose in a ref so the listener/group effects below don't
  // depend on its identity. Callers commonly pass an inline arrow (a new
  // function every render); depending on it would re-run those effects on every
  // parent re-render — e.g. each keystroke in a search field inside the popover.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [style, setStyle] = useState({
    top: -9999,
    left: -9999,
    width: undefined,
    minWidth,
    maxWidth,
    maxHeight: undefined,
  });

  useLayoutEffect(() => {
    if (!open) {
      return undefined;
    }

    const updatePosition = () => {
      if (!anchorRef?.current || !panelRef.current) {
        return;
      }

      const anchorRect = anchorRef.current.getBoundingClientRect();
      const panelRect = panelRef.current.getBoundingClientRect();
      // Never let the measured panel exceed the viewport: `clamp()` returns its
      // min when max < min, which used to push an oversized panel off-screen
      // with no way to scroll it (very visible on a phone).
      const availableWidth = Math.max(0, window.innerWidth - VIEWPORT_MARGIN * 2);
      const availableHeight = Math.max(0, window.innerHeight - VIEWPORT_MARGIN * 2);
      const rawWidth = matchTriggerWidth ? anchorRect.width : panelRect.width;
      const effectiveWidth = Math.max(
        rawWidth,
        typeof minWidth === 'number' ? minWidth : 0,
        panelRect.width
      );
      const cappedMaxWidth = typeof maxWidth === 'number'
        ? Math.min(maxWidth, availableWidth)
        : availableWidth;
      const panelWidth = Math.min(effectiveWidth, cappedMaxWidth);
      const panelHeight = Math.min(panelRect.height, availableHeight);
      const nextPosition = resolvePosition(anchorRect, panelWidth, panelHeight, placement, offset);

      setStyle({
        top: nextPosition.top,
        left: nextPosition.left,
        width: matchTriggerWidth ? Math.min(anchorRect.width, cappedMaxWidth) : undefined,
        minWidth: typeof minWidth === 'number' ? Math.min(minWidth, cappedMaxWidth) : minWidth,
        maxWidth: cappedMaxWidth,
        maxHeight: availableHeight,
      });
    };

    const handleReposition = () => {
      window.requestAnimationFrame(updatePosition);
    };

    const frame = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [anchorRef, matchTriggerWidth, maxWidth, minWidth, offset, open, placement]);

  // Move focus to the panel once when it opens — but never steal focus from a
  // child that has already claimed it (e.g. a search input the popover focuses
  // itself). Depends only on `open`, so re-renders while open (typing in a
  // search box) never re-trigger this focus.
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) {
        panel.focus();
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    // Register this popover's panel + anchor so nested popovers don't
    // trigger outside-click on their ancestors.
    const panelEl = panelRef.current;
    const anchorEl = anchorRef?.current;
    if (panelEl) OPEN_PANELS.add(panelEl);
    if (anchorEl) OPEN_ANCHORS.add(anchorEl);

    const handlePointerDown = (event) => {
      const target = event.target;

      // Clicks inside our own panel/anchor never close us.
      if (anchorEl?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }

      // Clicks inside ANY other currently-open popover's panel/anchor
      // also shouldn't close us (nested popovers case).
      for (const el of OPEN_PANELS) {
        if (el !== panelRef.current && el.contains(target)) return;
      }
      for (const el of OPEN_ANCHORS) {
        if (el !== anchorEl && el.contains(target)) return;
      }

      onCloseRef.current?.();
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onCloseRef.current?.();
      }
    };

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleEscape);

    return () => {
      if (panelEl) OPEN_PANELS.delete(panelEl);
      if (anchorEl) OPEN_ANCHORS.delete(anchorEl);
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open || !group) {
      return undefined;
    }

    const eventName = 'nexcrm:floating-open';

    const handleSiblingOpen = (event) => {
      if (event.detail?.group === group && event.detail?.id !== popoverId) {
        onCloseRef.current?.();
      }
    };

    document.addEventListener(eventName, handleSiblingOpen);
    const frame = window.requestAnimationFrame(() => {
      document.dispatchEvent(new CustomEvent(eventName, {
        detail: { id: popoverId, group },
      }));
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener(eventName, handleSiblingOpen);
    };
  }, [group, open, popoverId]);

  useEffect(() => {
    if (!open) return undefined;
    const el = panelRef.current;
    if (!el) return undefined;

    const handleWheel = (event) => {
      // Find the nearest scrollable child, or use the panel itself
      let target = event.target;
      let scrollable = null;
      while (target && target !== el) {
        if (target.scrollHeight > target.clientHeight) {
          scrollable = target;
          break;
        }
        target = target.parentElement;
      }

      if (scrollable) {
        const { scrollTop, scrollHeight, clientHeight } = scrollable;
        const atTop = scrollTop <= 0 && event.deltaY < 0;
        const atBottom = scrollTop + clientHeight >= scrollHeight - 1 && event.deltaY > 0;
        if (atTop || atBottom) {
          event.preventDefault();
        }
      } else {
        event.preventDefault();
      }

      event.stopPropagation();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <OverlayPortal>
      <div
        ref={panelRef}
        tabIndex={-1}
        className={className}
        style={{
          position: 'fixed',
          top: style.top,
          left: style.left,
          width: style.width,
          minWidth: style.minWidth,
          maxWidth: style.maxWidth,
          maxHeight: style.maxHeight,
          overflowY: 'auto',
          zIndex,
        }}
      >
        {children}
      </div>
    </OverlayPortal>
  );
}
