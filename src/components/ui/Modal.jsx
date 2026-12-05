import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from './OverlayPortal';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
};

const SLIDE_DURATION_MS = 220;

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'lg',
  placement = 'center', // 'center' | 'right'
  hideHeader = false, // drop the title bar; render a floating close button instead (e.g. image-first modals)
  headerActions = null, // extra controls shown to the LEFT of the floating close (only when hideHeader)
  fitContent = false, // centered only: hug the content's width (no fixed size) and drop body padding
  hideClose = false, // suppress the built-in floating close (e.g. when the caller renders one in outerControls)
  outerControls = null, // centered only: nodes rendered in the overlay AROUND the card (lightbox-style controls)
}) {
  const { t } = useTranslation('common');
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.lg;
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Keep the DOM mounted during the exit animation when sliding.
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isEntered, setIsEntered] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      // Trigger enter on the next frame so the initial transform is the off-screen state.
      const id = requestAnimationFrame(() => setIsEntered(true));
      return () => cancelAnimationFrame(id);
    }
    setIsEntered(false);
    // Allow exit animation before unmounting.
    const t = setTimeout(() => setShouldRender(false), placement === 'right' ? SLIDE_DURATION_MS : 0);
    return () => clearTimeout(t);
  }, [isOpen, placement]);

  useEffect(() => {
    if (!shouldRender) {
      return undefined;
    }

    previousFocusRef.current = document.activeElement;

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onCloseRef.current?.();
      }
    };

    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);

    requestAnimationFrame(() => {
      modalRef.current?.focus();
    });

    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
      previousFocusRef.current?.focus?.();
    };
  }, [shouldRender]);

  if (!shouldRender) {
    return null;
  }

  // Standard bordered header (title + optional actions + plain close).
  const headerBar = (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
      <h2 id="modal-title" className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{title}</h2>
      <div className="flex shrink-0 items-center gap-2">
        {headerActions}
        <button
          onClick={onClose}
          aria-label={t('ui.closeDialog')}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );

  // Floating top-right controls used when hideHeader — sit over the content
  // (e.g. an image), inside the modal's rounded/overflow-hidden container.
  // Optional headerActions render to the LEFT of the close button.
  const floatingClose = (
    <div className="absolute end-3 top-3 z-20 flex items-center gap-2.5">
      {headerActions}
      {!hideClose ? (
        <button
          onClick={onClose}
          aria-label={t('ui.closeDialog')}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/50 text-white backdrop-blur-sm transition-colors hover:bg-slate-900/70"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      ) : null}
    </div>
  );

  if (placement === 'right') {
    return (
      <OverlayPortal>
        <div
          ref={modalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          tabIndex={-1}
          className="fixed inset-0 z-[90]"
        >
          <div
            className={`absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity duration-200 ${
              isEntered ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
            onClick={onClose}
          />
          <div
            className={`absolute end-0 top-0 flex h-[100dvh] w-full ${sizeClass} flex-col bg-white shadow-2xl border-s border-slate-200 transition-transform duration-[220ms] ease-out ${
              isEntered ? 'translate-y-0 md:translate-x-0' : 'translate-y-full md:translate-y-0 md:translate-x-full rtl:md:-translate-x-full'
            }`}
          >
            {hideHeader ? floatingClose : headerBar}
            <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
            {footer ? (
              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] [&>*]:w-full sm:flex-row sm:items-center sm:justify-end sm:[&>*]:w-auto">
                {footer}
              </div>
            ) : null}
          </div>
        </div>
      </OverlayPortal>
    );
  }

  // Phones get the familiar bottom-sheet presentation; from `md` up it's the
  // classic centered card. Lightbox-style modals (fitContent / outerControls)
  // opt out — they must stay centered with their surrounding controls.
  const asSheet = !fitContent && !outerControls;

  const centeredCard = (
    <div
      className={`relative flex max-h-[90dvh] flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl ${
        fitContent ? 'w-fit max-w-[95vw] rounded-xl' : `w-full ${sizeClass} rounded-xl`
      } ${
        asSheet
          ? `rounded-b-none rounded-t-2xl transition-transform duration-[220ms] ease-out md:rounded-b-xl md:rounded-t-xl ${
              isEntered ? 'translate-y-0' : 'translate-y-full md:translate-y-0'
            }`
          : ''
      }`}
    >
      {asSheet ? (
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 md:hidden" aria-hidden="true" />
      ) : null}
      {hideHeader ? floatingClose : headerBar}
      <div className={`overflow-y-auto ${fitContent ? 'p-0' : 'px-4 py-3'}`}>{children}</div>
      {footer ? (
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/60 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] [&>*]:w-full sm:flex-row sm:items-center sm:justify-end sm:[&>*]:w-auto">
          {footer}
        </div>
      ) : null}
    </div>
  );

  return (
    <OverlayPortal>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        className={`fixed inset-0 z-[90] flex justify-center ${
          asSheet ? 'items-end p-0 md:items-center md:p-4' : 'items-center p-4'
        }`}
      >
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" aria-hidden="true" onClick={onClose} />
        {outerControls ? (
          // Frame hugs the card so outerControls position just OUTSIDE its edges.
          // `group` lets controls (e.g. nav arrows) reveal on hover of the card.
          <div className="group relative">
            {centeredCard}
            {outerControls}
          </div>
        ) : centeredCard}
      </div>
    </OverlayPortal>
  );
}
