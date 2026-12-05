import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import BackButton from '../ui/BackButton';
import KebabMenu from '../ui/KebabMenu';
import PageHeader from '../ui/PageHeader';

/**
 * Shared hybrid detail-page chrome for every CRM record (Contact, Company, Lead,
 * Deal, Client). A persistent slim identity + actions header that stays visible
 * across tabs, plus a sticky full-width compact tab bar (Projects-page style),
 * then full-width tab content.
 *
 * Props:
 *  - pageTitle            // sets the browser/app title (no visual output)
 *  - avatar               // node: icon / initials / logo (~40px)
 *  - title                // record name (string or node)
 *  - badges               // node: status/priority/etc. badges after the title
 *  - subtitle             // node: compact meta line (domain · owner · counts…)
 *  - onBack, backLabel    // compact icon-only BackButton (label = tooltip only)
 *  - actions              // node: primary buttons (right side)
 *  - menuItems            // [{ label, onClick, danger }] → kebab
 *  - headerMiddle         // optional node between identity and actions (e.g. progress ring)
 *  - headerExtra          // optional slim row under the identity (progress / pipeline)
 *  - tabs                 // [{ key, label, icon (svg path d), count }]
 *  - activeTab, onTabChange
 *  - flash                // { message, tone } | null
 *  - children             // active tab content
 */
export default function RecordDetailShell({
  pageTitle,
  avatar,
  title,
  badges,
  subtitle,
  onBack,
  backLabel,
  actions,
  menuItems = [],
  headerMiddle = null,
  headerExtra,
  tabs = [],
  activeTab,
  onTabChange,
  children,
  // When true, the persistent identity+actions header is not rendered (the page
  // supplies its own header inside a tab). The tab bar becomes the top element.
  hideHeader = false,
}) {
  const { t } = useTranslation('records');
  const resolvedBackLabel = backLabel ?? t('common:actions.back');
  // Tab-bar horizontal-scroll affordance: show a left/right chevron whenever the
  // tab strip overflows, so hidden tabs (e.g. the last few of a long set) are
  // discoverable instead of silently clipped behind the edge.
  const tabScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollAffordance = useCallback(() => {
    const el = tabScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const scrollTabs = useCallback((dir) => {
    const el = tabScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.6), behavior: 'smooth' });
  }, []);

  useEffect(() => {
    updateScrollAffordance();
    window.addEventListener('resize', updateScrollAffordance);
    return () => window.removeEventListener('resize', updateScrollAffordance);
  }, [updateScrollAffordance, tabs.length]);

  return (
    <div className="min-h-full">
      {pageTitle != null && <PageHeader title={pageTitle} />}

      {/* Persistent identity + actions header (visible on every tab) */}
      {!hideHeader && (
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Floor the identity width below md so the title can't squash to a few
              characters when the action cluster shares the row. */}
          <div className="flex min-w-[60%] flex-1 items-center gap-2 md:min-w-0">
            {onBack ? <BackButton onClick={onBack} label={resolvedBackLabel} className="-ms-1" /> : null}
            {avatar && <div className="shrink-0">{avatar}</div>}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900">{title}</h1>
                {badges}
              </div>
              {subtitle && <div className="mt-0.5 text-xs text-slate-500">{subtitle}</div>}
            </div>
          </div>
          {headerMiddle ? (
            <div className="flex shrink-0 items-center justify-center px-1">
              {headerMiddle}
            </div>
          ) : null}
          {(actions || menuItems.length > 0) && (
            <div className="flex w-full flex-wrap items-center justify-end gap-1.5 md:w-auto md:flex-nowrap">
              {actions}
              {menuItems.length > 0 && <KebabMenu items={menuItems} align="right" />}
            </div>
          )}
        </div>
        {headerExtra && <div className="mt-2.5 border-t border-slate-100 pt-2.5">{headerExtra}</div>}
      </div>
      )}

      {/* Sticky compact tab bar */}
      <div className="sticky top-0 z-20 -mx-2 mt-2 border-b border-slate-200 bg-white/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:-mx-2.5 sm:px-2.5">
        <div className="relative">
          {/* Left scroll chevron — shown only when there are tabs scrolled off the left */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollTabs(-1)}
              aria-label={t('detail.scrollTabsLeft')}
              className="absolute start-0 top-0 bottom-0 z-10 hidden items-center bg-gradient-to-r from-white via-white/95 to-transparent pe-5 md:flex"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:text-primary-600">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
              </span>
            </button>
          )}

          <nav
            ref={tabScrollRef}
            onScroll={updateScrollAffordance}
            className="-mb-px flex gap-0 overflow-x-auto scroll-smooth px-0.5"
            aria-label={t('detail.recordTabs')}
          >
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={`group inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-xs font-medium transition-all md:py-2 ${
                  activeTab === tab.key
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                {tab.icon && (
                  <svg className="hidden h-3.5 w-3.5 flex-shrink-0 sm:block" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={tab.icon} />
                  </svg>
                )}
                <span className="whitespace-nowrap">{tab.label}</span>
                {tab.count != null && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    activeTab === tab.key ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Right scroll chevron — signals (and reveals) tabs hidden past the right edge */}
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollTabs(1)}
              aria-label={t('detail.scrollTabsRight')}
              className="absolute end-0 top-0 bottom-0 z-10 hidden items-center justify-end bg-gradient-to-l from-white via-white/95 to-transparent ps-5 md:flex"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:text-primary-600">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 pb-6">{children}</div>
    </div>
  );
}
