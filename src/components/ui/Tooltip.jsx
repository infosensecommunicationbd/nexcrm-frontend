import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import OverlayPortal from './OverlayPortal';

const TooltipContext = createContext(null);
const TOOLTIP_ID = 'nexcrm-global-tooltip';
const SHOW_DELAY = 280;
// Hold this long on a touch screen to reveal an icon-only control's label. Short
// enough to discover, long enough that a normal tap just activates the control.
const TOUCH_REVEAL_DELAY = 450;
const GAP = 10;
const EDGE_PADDING = 12;

function setRef(ref, value) {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
    return;
  }
  ref.current = value;
}

function mergeHandlers(ours, theirs) {
  return (event) => {
    theirs?.(event);
    if (!event.defaultPrevented) {
      ours?.(event);
    }
  };
}

function getPosition(rect, tooltipRect) {
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const maxLeft = viewportWidth - tooltipRect.width - EDGE_PADDING;
  const centeredLeft = rect.left + rect.width / 2 - tooltipRect.width / 2;
  const left = Math.min(Math.max(centeredLeft, EDGE_PADDING), Math.max(maxLeft, EDGE_PADDING));
  const aboveTop = rect.top - tooltipRect.height - GAP;
  const hasSpaceAbove = aboveTop >= EDGE_PADDING;
  const belowTop = rect.bottom + GAP;
  const hasSpaceBelow = belowTop + tooltipRect.height <= viewportHeight - EDGE_PADDING;

  return {
    left,
    top: hasSpaceAbove || !hasSpaceBelow ? Math.max(aboveTop, EDGE_PADDING) : belowTop,
    placement: hasSpaceAbove || !hasSpaceBelow ? 'top' : 'bottom',
    arrowLeft: Math.min(Math.max(rect.left + rect.width / 2 - left, 12), tooltipRect.width - 12),
  };
}

export function TooltipProvider({ children }) {
  const [tooltip, setTooltip] = useState(null);
  const [position, setPosition] = useState(null);
  const tooltipRef = useRef(null);

  const hideTooltip = useCallback(() => {
    setTooltip(null);
    setPosition(null);
  }, []);

  const showTooltip = useCallback((payload) => {
    setTooltip(payload);
    setPosition(null);
  }, []);

  useEffect(() => {
    if (!tooltip || !tooltipRef.current) return undefined;

    const update = () => {
      if (!tooltip?.rect || !tooltipRef.current) return;
      setPosition(getPosition(tooltip.rect, tooltipRef.current.getBoundingClientRect()));
    };

    const frame = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', hideTooltip, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', hideTooltip, true);
    };
  }, [hideTooltip, tooltip]);

  const value = useMemo(() => ({ showTooltip, hideTooltip }), [hideTooltip, showTooltip]);

  return (
    <TooltipContext.Provider value={value}>
      {children}
      <OverlayPortal>
        <div
          id={TOOLTIP_ID}
          ref={tooltipRef}
          role="tooltip"
          className={`nexcrm-tooltip ${position ? 'nexcrm-tooltip-visible' : ''} ${
            position?.placement === 'bottom' ? 'nexcrm-tooltip-bottom' : 'nexcrm-tooltip-top'
          }`}
          style={{
            left: position ? `${position.left}px` : '-9999px',
            top: position ? `${position.top}px` : '-9999px',
            '--tooltip-arrow-left': position ? `${position.arrowLeft}px` : '50%',
          }}
        >
          {tooltip ? (
            <>
              <div className="nexcrm-tooltip-title">{tooltip.title}</div>
              {tooltip.description ? <div className="nexcrm-tooltip-description">{tooltip.description}</div> : null}
              {tooltip.shortcut ? <div className="nexcrm-tooltip-shortcut">{tooltip.shortcut}</div> : null}
            </>
          ) : null}
        </div>
      </OverlayPortal>
    </TooltipContext.Provider>
  );
}

export default function Tooltip({ title, description, shortcut, children, disabled = false }) {
  const context = useContext(TooltipContext);
  const timerRef = useRef(null);
  const triggerRef = useRef(null);
  // Touch devices have no hover, which left every icon-only control unlabelled.
  // A tap shows the tooltip; the next tap elsewhere dismisses it.
  const [touchOpen, setTouchOpen] = useState(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setTouchOpen(false);
    context?.hideTooltip();
  }, [clearTimer, context]);

  const queueShow = useCallback(() => {
    clearTimer();
    if (disabled || !title || !context || !triggerRef.current) return;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      context.showTooltip({ title, description, shortcut, rect });
    }, SHOW_DELAY);
  }, [clearTimer, context, description, disabled, shortcut, title]);

  const showNow = useCallback(() => {
    clearTimer();
    if (disabled || !title || !context || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    if (!rect) return;
    context.showTooltip({ title, description, shortcut, rect });
    setTouchOpen(true);
  }, [clearTimer, context, description, disabled, shortcut, title]);

  // Touch reveal is a LONG press, not a tap: tapping an icon button is meant to
  // activate it (open a menu, submit), and showing the tooltip on touchstart left
  // a label floating over whatever the tap had just opened.
  const touchTimerRef = useRef(null);

  const cancelTouchReveal = useCallback(() => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  }, []);

  const handleTouchStart = useCallback(() => {
    cancelTouchReveal();
    touchTimerRef.current = setTimeout(() => {
      touchTimerRef.current = null;
      showNow();
    }, TOUCH_REVEAL_DELAY);
  }, [cancelTouchReveal, showNow]);

  // The click that follows a tap must not immediately hide what the tap just showed.
  const handleActivate = useCallback(() => {
    cancelTouchReveal();
    if (touchOpen) return;
    hide();
  }, [cancelTouchReveal, hide, touchOpen]);

  useEffect(() => () => { clearTimer(); cancelTouchReveal(); }, [cancelTouchReveal, clearTimer]);

  // Only listen while this tooltip is the one held open by touch.
  useEffect(() => {
    if (!touchOpen) return undefined;
    const handleDocumentTouch = (event) => {
      if (triggerRef.current?.contains(event.target)) return;
      setTouchOpen(false);
      hide();
    };
    document.addEventListener('touchstart', handleDocumentTouch, true);
    return () => document.removeEventListener('touchstart', handleDocumentTouch, true);
  }, [hide, touchOpen]);

  if (!isValidElement(children)) {
    return children;
  }

  return cloneElement(children, {
    ref: (node) => {
      triggerRef.current = node;
      setRef(children.ref, node);
    },
    'aria-describedby': title ? TOOLTIP_ID : children.props['aria-describedby'],
    'aria-label': children.props['aria-label'] || title,
    onMouseEnter: mergeHandlers(queueShow, children.props.onMouseEnter),
    onMouseLeave: mergeHandlers(hide, children.props.onMouseLeave),
    onFocus: mergeHandlers(queueShow, children.props.onFocus),
    onBlur: mergeHandlers(hide, children.props.onBlur),
    onTouchStart: mergeHandlers(handleTouchStart, children.props.onTouchStart),
    onTouchEnd: mergeHandlers(cancelTouchReveal, children.props.onTouchEnd),
    onTouchMove: mergeHandlers(cancelTouchReveal, children.props.onTouchMove),
    onTouchCancel: mergeHandlers(cancelTouchReveal, children.props.onTouchCancel),
    onClick: mergeHandlers(handleActivate, children.props.onClick),
  });
}
