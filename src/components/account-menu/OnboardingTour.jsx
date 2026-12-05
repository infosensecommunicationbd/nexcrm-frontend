import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';

/**
 * Lightweight, self-contained first-run tour.
 *
 * No tour library — just a dimmed overlay that spotlights an anchor element
 * (located by a `data-tour` selector) and a small tooltip card with
 * Skip / Next / Got it. Steps whose anchor can't be found are skipped, and the
 * whole thing is a no-op (and never blocks the UI) if nothing resolves.
 *
 * Controlled by the parent: render it with `run` true to start; it calls
 * `onFinish()` when the user skips, completes, or no step can render.
 */

const STEPS = [
  {
    selector: '[data-tour="primary-nav"]',
    placement: 'right',
    titleKey: 'account.tour.findTitle',
    bodyKey: 'account.tour.findBody',
  },
  {
    selector: '[data-tour="setup-card"]',
    placement: 'bottom',
    titleKey: 'account.tour.setupTitle',
    bodyKey: 'account.tour.setupBody',
  },
  {
    selector: '[data-tour="quick-add"]',
    placement: 'bottom',
    titleKey: 'account.tour.quickTitle',
    bodyKey: 'account.tour.quickBody',
  },
];

const PAD = 8; // spotlight padding around the anchor
const GAP = 12; // gap between the anchor and the tooltip
const CARD_W = 320;

function getRect(selector) {
  const el = typeof document !== 'undefined' ? document.querySelector(selector) : null;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // Treat a zero-size / off-screen element as missing.
  if (r.width === 0 && r.height === 0) return null;
  return r;
}

// Place the tooltip near the spotlight, clamped to the viewport.
function tooltipStyle(rect, placement) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let top;
  let left;

  if (placement === 'right') {
    left = rect.right + GAP;
    top = rect.top;
  } else if (placement === 'left') {
    left = rect.left - GAP - CARD_W;
    top = rect.top;
  } else if (placement === 'bottom') {
    left = rect.left + rect.width / 2 - CARD_W / 2;
    top = rect.bottom + GAP;
  } else {
    // top
    left = rect.left + rect.width / 2 - CARD_W / 2;
    top = rect.top - GAP;
  }

  left = Math.max(12, Math.min(left, vw - CARD_W - 12));
  top = Math.max(12, Math.min(top, vh - 180));
  return { top, left, width: CARD_W };
}

export default function OnboardingTour({ run, onFinish }) {
  const { t } = useTranslation(['nav', 'common']);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);

  const total = STEPS.length;
  const step = STEPS[index];

  // Advance past any step whose anchor isn't on screen; finish if none remain.
  const resolveFrom = useCallback((start) => {
    if (!run) return;
    for (let i = start; i < total; i += 1) {
      const r = getRect(STEPS[i].selector);
      if (r) {
        setIndex(i);
        setRect(r);
        return;
      }
    }
    onFinish?.();
  }, [run, total, onFinish]);

  // Kick off (and re-resolve when the run flips on). A small delay lets the
  // dashboard card mount before we measure.
  useEffect(() => {
    if (!run) return undefined;
    const id = window.setTimeout(() => resolveFrom(0), 350);
    return () => window.clearTimeout(id);
  }, [run, resolveFrom]);

  // Keep the spotlight glued to the anchor on resize/scroll.
  useLayoutEffect(() => {
    if (!run || !step) return undefined;
    const update = () => {
      const r = getRect(step.selector);
      if (r) setRect(r);
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [run, step]);

  if (!run || !step || !rect) return null;

  const isLast = index >= total - 1;

  const next = () => {
    if (isLast) { onFinish?.(); return; }
    resolveFrom(index + 1);
  };

  const spotlight = {
    top: rect.top - PAD,
    left: rect.left - PAD,
    width: rect.width + PAD * 2,
    height: rect.height + PAD * 2,
  };
  const card = tooltipStyle(rect, step.placement);

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[120]" role="dialog" aria-modal="true" aria-label={t('account.tour.welcome')}>
        {/* Spotlight: a transparent box whose huge box-shadow dims everything
            around the anchor. Clicking the dim area skips the tour. */}
        <button
          type="button"
          aria-label={t('account.tour.skipTour')}
          onClick={() => onFinish?.()}
          className="absolute cursor-default rounded-xl ring-2 ring-primary-300 transition-all duration-200"
          style={{ ...spotlight, boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)' }}
        />

        {/* Tooltip card */}
        <div
          className="absolute rounded-xl border border-slate-200 bg-white p-4 shadow-2xl"
          style={card}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">{t(step.titleKey)}</p>
            <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary-600">
              {index + 1}/{total}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{t(step.bodyKey)}</p>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onFinish?.()}
              className="text-xs font-medium text-slate-400 transition-colors hover:text-slate-600"
            >
              {t('account.tour.skip')}
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700"
            >
              {isLast ? t('account.tour.gotIt') : t('actions.next', { ns: 'common' })}
              {!isLast && (
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
